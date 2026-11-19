"""Associe chaque carte du catalogue à son produit Cardmarket (idProduct).

Les prix viennent ensuite uniquement du fichier officiel de Cardmarket
(price_guide_6.json), qui identifie les cartes par ce numéro. TCGdex ne sert
qu'ici, une fois, pour trouver la correspondance carte → idProduct.

Résultat : catalogue/cardmarket-ids.json ({ "sv03.5-006": 733601, ... }), puis
le champ « cm » est ajouté aux cartes de dist/data/catalog.json.
Les correspondances déjà connues sont gardées : relancer ne refait que les manquantes.

Versions : TCGdex donne parfois le produit de la version normale à toutes les
versions d'une carte (normale, illustration alternative, rare secrète…). Avec la
liste officielle des produits Cardmarket (products_singles_6.json), chaque version
reçoit son propre produit, dans l'ordre des numéros. Si le nombre de versions ne
correspond pas, seule la plus petite garde son produit : mieux vaut aucun prix
qu'un prix faux.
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
PRODUCTS_URL = "https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json"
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


def number(card):
    digits = "".join(ch for ch in card["localId"] if ch.isdigit())
    return (int(digits or 0), card["localId"])


def fix_versions(cards, mapping):
    """Donne à chaque version d'une carte son propre produit Cardmarket."""
    with urllib.request.urlopen(PRODUCTS_URL, timeout=120) as response:
        products = json.load(response)["products"]
    by_id = {p["idProduct"]: p for p in products}
    versions = {}
    for p in products:
        versions.setdefault((p["idExpansion"], p["idMetacard"]), []).append(p["idProduct"])
    groups = {}
    for card in cards:
        if mapping.get(card["id"]):
            groups.setdefault(mapping[card["id"]], []).append(card)
    fixed = dropped = 0
    for product, group in groups.items():
        if len(group) < 2:
            continue
        group.sort(key=number)
        p = by_id.get(product)
        candidates = sorted(versions.get((p["idExpansion"], p["idMetacard"]), [])) if p else []
        if len(candidates) == len(group):
            for card, candidate in zip(group, candidates):
                mapping[card["id"]] = candidate
            fixed += len(group)
        else:
            for card in group[1:]:
                mapping[card["id"]] = None
            dropped += len(group) - 1
    # Dernière sécurité : un produit ne doit jamais servir à deux cartes.
    owners = {}
    for card in sorted(cards, key=lambda c: (c["setId"], number(c))):
        product = mapping.get(card["id"])
        if not product:
            continue
        if product in owners:
            mapping[card["id"]] = None
            dropped += 1
        else:
            owners[product] = card["id"]
    print(f"Versions : {fixed} cartes corrigées, {dropped} sans prix (version incertaine).")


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
    fix_versions(catalog["cards"], mapping)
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
