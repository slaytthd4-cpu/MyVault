"""Associe chaque carte du catalogue à son produit Cardmarket (idProduct).

Les prix viennent ensuite uniquement du fichier officiel de Cardmarket
(price_guide_6.json), qui identifie les cartes par ce numéro. TCGdex ne sert
qu'ici, une fois, pour trouver la correspondance carte → idProduct.

Résultat : catalogue/cardmarket-ids.json ({ "sv03.5-006": 733601, ... }), puis
le champ « cm » est ajouté aux cartes de dist/data/catalog.json.
Les correspondances déjà connues sont gardées : relancer ne refait que les manquantes.
Usage : python3 catalogue/import-cardmarket-ids.py (accès à api.tcgdex.net requis).
"""
import concurrent.futures
import json
import pathlib
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
MAPPING = ROOT / "catalogue/cardmarket-ids.json"
CATALOG = ROOT / "dist/data/catalog.json"


def fetch(card_id):
    url = "https://api.tcgdex.net/v2/fr/cards/" + urllib.parse.quote(card_id, safe="")
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                data = json.load(response)
            product = ((data.get("pricing") or {}).get("cardmarket") or {}).get("idProduct")
            return card_id, product if isinstance(product, int) and product > 0 else None
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return card_id, None
        except Exception:
            pass
        time.sleep(1 + attempt * 2)
    return card_id, "erreur"


def main():
    catalog = json.loads(CATALOG.read_text())
    mapping = json.loads(MAPPING.read_text()) if MAPPING.exists() else {}
    todo = [c["id"] for c in catalog["cards"] if c["id"] not in mapping]
    errors = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for i, (card_id, product) in enumerate(pool.map(fetch, todo), 1):
            if product == "erreur":
                errors += 1
            else:
                mapping[card_id] = product
            if i % 1000 == 0:
                print(i, "/", len(todo), flush=True)
    MAPPING.write_text(json.dumps(dict(sorted(mapping.items())), indent=0) + "\n")
    found = 0
    for card in catalog["cards"]:
        product = mapping.get(card["id"])
        if product:
            card["cm"] = product
            found += 1
        else:
            card.pop("cm", None)
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")))
    print(f"{found} cartes sur {len(catalog['cards'])} liées à Cardmarket ; {errors} erreurs (à relancer).")


if __name__ == "__main__":
    main()
