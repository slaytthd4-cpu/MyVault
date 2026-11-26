"""Fabrique dist/js/duel/pokedex.js : les 151 premiers Pokémon et leurs capacités,
avec les valeurs de la quatrième génération (HeartGold / SoulSilver).

Source : les fichiers CSV du projet PokeAPI (https://github.com/PokeAPI/pokeapi,
dossier data/v2/csv), téléchargés dans un dossier. Ce sont des chiffres de règles
(statistiques, types, puissance…) et des noms français ; aucun fichier de jeu.

    python3 -I scripts/build-duel-data.py /chemin/vers/csv

- Statistiques, types et talents : valeurs actuelles corrigées par les tables
  « past » de PokeAPI pour retrouver celles de la 4e génération (ex. Mélofée
  est de type Normal, Ectoplasma a Lévitation).
- Capacités : puissance, précision, PP, priorité et type de la 4e génération
  (journal des changements de PokeAPI appliqué à l'envers).
- 4 capacités par Pokémon, comme le jeu pour un Pokémon sauvage ou d'un
  dresseur : les 4 dernières apprises par niveau jusqu'au niveau 50 dans
  HeartGold / SoulSilver, en sautant celles que le moteur ne gère pas encore.
"""
import csv
import json
import pathlib
import sys

SRC = pathlib.Path(sys.argv[1])
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "dist/js/duel/pokedex.js"
REVIEW = len(sys.argv) > 2 and pathlib.Path(sys.argv[2])
LEVEL = 50
LAST = 151
FRENCH = "5"
HGSS = "10"


def rows(name):
    with open(SRC / f"{name}.csv", encoding="utf-8") as f:
        return list(csv.DictReader(f))


types = {t["id"]: t["identifier"] for t in rows("types")}
stat_keys = {"1": "hp", "2": "atk", "3": "def", "4": "spa", "5": "spd", "6": "spe"}
groups = {g["id"]: int(g["order"]) for g in rows("version_groups")}
HGSS_ORDER = groups[HGSS]

# ---------- Pokémon ----------

names = {r["pokemon_species_id"]: r["name"] for r in rows("pokemon_species_names") if r["local_language_id"] == FRENCH}
base = {}
for r in rows("pokemon_stats"):
    if int(r["pokemon_id"]) <= LAST and r["stat_id"] in stat_keys:
        base.setdefault(r["pokemon_id"], {})[stat_keys[r["stat_id"]]] = int(r["base_stat"])
# Valeurs passées : on garde celle valable en 4e génération (la plus ancienne
# génération de fin de validité qui est >= 4).
past = {}
for r in rows("pokemon_stats_past"):
    if int(r["pokemon_id"]) <= LAST and r["stat_id"] in stat_keys and int(r["generation_id"]) >= 4:
        key = (r["pokemon_id"], stat_keys[r["stat_id"]])
        if key not in past or int(r["generation_id"]) < past[key][0]:
            past[key] = (int(r["generation_id"]), int(r["base_stat"]))
for (pid, stat), (_, value) in past.items():
    base[pid][stat] = value

poke_types = {}
for r in sorted(rows("pokemon_types"), key=lambda r: int(r["slot"])):
    if int(r["pokemon_id"]) <= LAST:
        poke_types.setdefault(r["pokemon_id"], []).append(types[r["type_id"]])
past_types = {}
for r in sorted(rows("pokemon_types_past"), key=lambda r: int(r["slot"])):
    if int(r["pokemon_id"]) <= LAST and int(r["generation_id"]) >= 4:
        past_types.setdefault(r["pokemon_id"], {}).setdefault(int(r["generation_id"]), []).append(types[r["type_id"]])
for pid, by_gen in past_types.items():
    poke_types[pid] = by_gen[min(by_gen)]

abilities = {a["id"]: a["identifier"] for a in rows("abilities")}
ability_names = {abilities[r["ability_id"]]: r["name"] for r in rows("ability_names") if r["local_language_id"] == FRENCH}
ability = {}
for r in rows("pokemon_abilities"):
    if int(r["pokemon_id"]) <= LAST and r["slot"] == "1":
        ability[r["pokemon_id"]] = abilities[r["ability_id"]]
past_ability = {}
for r in rows("pokemon_abilities_past"):
    if int(r["pokemon_id"]) <= LAST and r["slot"] == "1" and r["ability_id"] and int(r["generation_id"]) >= 4:
        g = int(r["generation_id"])
        if r["pokemon_id"] not in past_ability or g < past_ability[r["pokemon_id"]][0]:
            past_ability[r["pokemon_id"]] = (g, abilities[r["ability_id"]])
for pid, (_, value) in past_ability.items():
    ability[pid] = value

# ---------- Capacités (valeurs de la 4e génération) ----------

moves = {m["id"]: dict(m) for m in rows("moves")}
for change in sorted(rows("move_changelog"), key=lambda c: -groups[c["changed_in_version_group_id"]]):
    if groups[change["changed_in_version_group_id"]] <= HGSS_ORDER:
        continue
    move = moves[change["move_id"]]
    for field in ("type_id", "power", "pp", "accuracy", "priority", "effect_id", "effect_chance"):
        if change[field]:
            move[field] = change[field]
meta = {m["move_id"]: m for m in rows("move_meta")}
stat_changes = {}
for r in rows("move_meta_stat_changes"):
    stat_changes.setdefault(r["move_id"], {})[stat_keys.get(r["stat_id"], {"7": "acc", "8": "eva"}.get(r["stat_id"]))] = int(r["change"])
move_names = {r["move_id"]: r["name"] for r in rows("move_names") if r["local_language_id"] == FRENCH}
contact = {r["move_id"] for r in rows("move_flag_map") if r["move_flag_id"] == "1"}
# Description française : la plus ancienne disponible (à partir de Noir et Blanc).
descriptions = {}
for r in rows("move_flavor_text"):
    if r["language_id"] == FRENCH:
        order = groups[r["version_group_id"]]
        if r["move_id"] not in descriptions or order < descriptions[r["move_id"]][0]:
            descriptions[r["move_id"]] = (order, " ".join(r["flavor_text"].split()))
CATEGORY = {"1": "status", "2": "physical", "3": "special"}
AILMENT = {"1": "paralysis", "2": "sleep", "3": "freeze", "4": "burn", "5": "poison", "6": "confusion", "8": "trap", "18": "leech-seed"}

# Effets particuliers gérés par le moteur (numéro d'effet PokeAPI → règle).
SPECIAL_EFFECTS = {
    "8": "selfdestruct", "9": "dream-eater", "37": "tri-attack", "39": "ohko", "41": "half-hp",
    "46": "crash", "81": "recharge", "88": "level-damage", "89": "psywave", "100": "flail",
    "102": "false-swipe", "127": "magnitude", "130": "rapid-spin", "159": "fake-out",
    "186": "revenge", "190": "endeavor", "218": "wake-up-slap", "220": "gyro-ball", "222": "brine",
    "224": "feint", "231": "payback", "232": "assurance", "238": "wring-out", "246": "punishment",
    "249": "sucker-punch",
}
# Capacités uniques gérées une à une (identifiant PokeAPI → règle).
SPECIAL_MOVES = {
    "protect": "protect", "detect": "protect", "rest": "rest", "splash": "nothing",
    "teleport": "nothing", "transform": "transform", "focus-energy": "focus-energy",
    "belly-drum": "belly-drum", "haze": "haze", "swagger": "swagger", "flatter": "swagger",
    "dragon-rage": "fixed-40", "sonic-boom": "fixed-20",
}
# Effets de dégâts simples : la règle vient des métadonnées (statut, peur,
# plusieurs coups, vol de PV, contrecoup, coup critique, stats).
SIMPLE_DAMAGE = {
    "1", "3", "4", "5", "6", "7", "18", "30", "32", "35", "43", "44", "45", "49", "69", "70", "71",
    "73", "74", "77", "78", "104", "106", "126", "129", "140", "141", "147", "148", "150", "151",
    "153", "187", "189", "197", "199", "201", "203", "205", "208", "210", "219", "225", "230",
    "254", "262", "274", "275", "276", "277", "183",
}
# Baisse des stats du lanceur après l'attaque (Close Combat, Tempête Verte…).
SELF_LOWERING = {"205", "230", "183", "219"}
# Low Kick (« Balayage », effet 197) dépend du poids : absent ici, on le laisse de côté.
SIMPLE_DAMAGE.discard("197")


def build_move(mid):
    m, x = moves[mid], meta[mid]
    ident = m["identifier"]
    cat, ailment = x["meta_category_id"], x["meta_ailment_id"]
    out = {
        "name": move_names.get(mid, ident),
        "type": types[m["type_id"]],
        "category": CATEGORY[m["damage_class_id"]],
        "power": int(m["power"]) if m["power"] else None,
        "accuracy": int(m["accuracy"]) if m["accuracy"] else None,
        "pp": int(m["pp"]),
        "description": descriptions.get(mid, (0, ""))[1],
    }
    if int(m["priority"]):
        out["priority"] = int(m["priority"])
    if mid in contact:
        out["contact"] = True
    special = SPECIAL_MOVES.get(ident) or SPECIAL_EFFECTS.get(m["effect_id"])
    if special:
        out["special"] = special
    elif cat in ("0", "4", "6", "7", "8"):
        if m["effect_id"] not in SIMPLE_DAMAGE and not (cat == "8" and m["effect_id"] == "4"):
            return None
    elif cat == "1":
        if ailment not in AILMENT:
            return None
    elif cat not in ("2", "3"):
        return None
    if cat in ("3",) and not special:
        if m["effect_id"] not in ("33", "133", "215"):
            return None
        out["heal"] = int(x["healing"])
    if int(x["crit_rate"] or 0):
        out["crit"] = int(x["crit_rate"])
    if x["min_hits"]:
        out["hits"] = [int(x["min_hits"]), int(x["max_hits"])]
    if int(x["drain"] or 0):
        out["drain"] = int(x["drain"])
    if int(x["flinch_chance"] or 0):
        out["flinch"] = int(x["flinch_chance"])
    if ailment in AILMENT and cat in ("1", "4", "5"):
        out["ailment"] = {"status": AILMENT[ailment], "chance": int(x["ailment_chance"] or 0) or 100}
        if cat == "1":
            out["ailment"]["chance"] = 100
    if m["effect_id"] == "37":
        out["ailment"] = {"status": "tri-attack", "chance": 20}
    if m["effect_id"] == "203":
        out["ailment"] = {"status": "poison", "chance": 30}
    if mid in stat_changes and cat in ("2", "5", "6", "7"):
        changes = stat_changes[mid]
        if cat == "5":
            target = "foe"
        elif cat == "2":
            # Gain pour le lanceur, perte pour l'adversaire (Rugissement, Mimi-Queue…).
            target = "self" if all(v > 0 for v in changes.values()) else "foe"
        else:
            target = "self" if cat == "7" or m["effect_id"] in SELF_LOWERING else "foe"
        out["stats"] = {"target": target, "changes": changes, "chance": int(x["stat_chance"] or 0) or 100}
    if ident == "sheer-cold" or ident == "fissure" or ident == "horn-drill" or ident == "guillotine":
        out["special"] = "ohko"
    return out


# ---------- Choix des 4 capacités ----------

learned = {}
learned_all = {}  # toutes les capacités apprises par niveau, du niveau 1 au niveau 100
other = {}  # CT, maître des capacités, reproduction (HeartGold / SoulSilver)
for r in rows("pokemon_moves"):
    if r["version_group_id"] != HGSS or int(r["pokemon_id"]) > LAST:
        continue
    if r["pokemon_move_method_id"] == "1":
        level = int(r["level"] or 0)
        learned_all.setdefault(r["pokemon_id"], set()).add((level, r["move_id"]))
        if level <= LEVEL:
            learned.setdefault(r["pokemon_id"], []).append((level, int(r["order"] or 0), r["move_id"]))
    elif r["pokemon_move_method_id"] in ("2", "3", "4"):
        other.setdefault(r["pokemon_id"], set()).add(r["move_id"])
evolves_from = {r["id"]: r["evolves_from_species_id"] for r in rows("pokemon_species")}


def recent_first(pid):
    """Capacités apprises par niveau, de la plus récente à la plus ancienne."""
    order = []
    for _, _, mid in sorted(learned.get(pid, [])):
        if mid in order:
            order.remove(mid)
        order.append(mid)
    return list(reversed(order))


def usable(mid):
    if mid not in built:
        built[mid] = build_move(mid)
    return built[mid] is not None


def strength(pid, mid):
    """Pour compléter : d'abord les attaques de son type, puis les plus puissantes."""
    move = built[mid]
    stab = move["type"] in poke_types[pid]
    power = move["power"] or 0
    return (move["category"] != "status", stab, power, -int(mid))

built, skipped, species = {}, {}, {}
completed = {}
for pid in sorted(base, key=int):
    chosen = []
    for mid in recent_first(pid):
        if not usable(mid):
            skipped.setdefault(mid, []).append(pid)
            continue
        chosen.append(mid)
        if len(chosen) == 4:
            break
    chosen.reverse()
    # Moins de 4 : capacités de l'évolution précédente (gardées en évoluant),
    # puis CT, maître des capacités et reproduction, les plus fortes de son type d'abord.
    added = []
    ancestor = evolves_from.get(pid)
    while len(chosen) + len(added) < 4 and ancestor:
        for mid in recent_first(ancestor):
            if len(chosen) + len(added) < 4 and mid not in chosen and mid not in added and usable(mid):
                added.append(mid)
        ancestor = evolves_from.get(ancestor)
    if len(chosen) + len(added) < 4:
        # Dévorêve ne sert que contre un Pokémon endormi : pas en complément.
        extra = sorted((m for m in other.get(pid, ()) if m not in chosen and m not in added and usable(m)
                        and built[m].get("special") != "dream-eater"),
                       key=lambda m: strength(pid, m), reverse=True)
        added += extra[: 4 - len(chosen) - len(added)]
    if added:
        completed[names[pid]] = [move_names.get(m, m) for m in added]
    chosen = added + chosen
    ident = None
    species[pid] = {
        "dex": int(pid),
        "name": names[pid],
        "types": poke_types[pid],
        "base": base[pid],
        "ability": ability.get(pid),
        "moves": [moves[m]["identifier"] for m in chosen],
    }

# ---------- Progression (L'Aventure DexVault, docs/AVENTURE.md) ----------

ident_of = {r["id"]: r["identifier"] for r in rows("pokemon_species")}
growth_of = {r["id"]: r["growth_rate_id"] for r in rows("pokemon_species")}
growth_names = {r["id"]: r["identifier"] for r in rows("growth_rates")}
base_exp = {r["species_id"]: int(r["base_experience"]) for r in rows("pokemon") if r["is_default"] == "1"}
STONES = {"fire-stone", "water-stone", "thunder-stone", "leaf-stone", "moon-stone"}
TRADE_LEVEL = 36  # évolutions par échange faites par niveau (décision du propriétaire)
item_ident = {r["id"]: r["identifier"] for r in rows("items")}
evolutions = {}
for r in rows("pokemon_evolution"):
    to = r["evolved_species_id"]
    if int(to) > LAST or r["region_id"] or r["evolution_trigger_id"] not in ("1", "2", "3"):
        continue
    source = evolves_from.get(to)
    if not source:
        continue
    if r["evolution_trigger_id"] == "1" and r["minimum_level"]:
        rule = {"to": ident_of[to], "level": int(r["minimum_level"])}
    elif r["evolution_trigger_id"] == "2":
        rule = {"to": ident_of[to], "level": TRADE_LEVEL, "trade": True}
    elif r["evolution_trigger_id"] == "3" and item_ident.get(r["trigger_item_id"]) in STONES:
        rule = {"to": ident_of[to], "item": item_ident[r["trigger_item_id"]]}
    else:
        continue
    if rule not in evolutions.setdefault(source, []):
        evolutions[source].append(rule)
learn_skipped = set()
for pid, sp in species.items():
    learnset = []
    for level, mid in sorted(learned_all.get(pid, ()), key=lambda x: (x[0], int(x[1]))):
        if usable(mid):
            learnset.append([level, moves[mid]["identifier"]])
        else:
            learn_skipped.add(mid)
    sp["learnset"] = learnset
    sp["growth"] = growth_names[growth_of[pid]]
    sp["baseExp"] = base_exp[pid]
    if evolves_from.get(pid) and int(evolves_from[pid]) <= LAST:
        sp["evolvesFrom"] = ident_of[evolves_from[pid]]
    if pid in evolutions:
        sp["evolutions"] = sorted(evolutions[pid], key=lambda e: e["to"])

# Expérience totale pour atteindre chaque niveau (index = niveau, 1 à 100).
growth = {}
for r in rows("experience"):
    growth.setdefault(growth_names[r["growth_rate_id"]], [0] * 101)[int(r["level"])] = int(r["experience"])

# Objets gagnés en récompense : Potions, soins de statut, pierres d'évolution.
ITEMS = {
    "potion": {"kind": "heal", "heal": 20},
    "super-potion": {"kind": "heal", "heal": 50},
    "hyper-potion": {"kind": "heal", "heal": 200},
    "full-heal": {"kind": "cure"},
    "revive": {"kind": "revive"},
    "fire-stone": {"kind": "stone"},
    "water-stone": {"kind": "stone"},
    "thunder-stone": {"kind": "stone"},
    "leaf-stone": {"kind": "stone"},
    "moon-stone": {"kind": "stone"},
}
item_id = {v: k for k, v in item_ident.items()}
item_names = {r["item_id"]: r["name"] for r in rows("item_names") if r["local_language_id"] == FRENCH}
item_text = {}
for r in rows("item_flavor_text"):
    if r["language_id"] == FRENCH:
        order = groups[r["version_group_id"]]
        if r["item_id"] not in item_text or order < item_text[r["item_id"]][0]:
            item_text[r["item_id"]] = (order, " ".join(r["flavor_text"].split()))
items = {
    ident: {"name": item_names[item_id[ident]], **rule, "description": item_text.get(item_id[ident], (0, ""))[1]}
    for ident, rule in ITEMS.items()
}

used = sorted({m for s in species.values() for m in s["moves"]} | {m for s in species.values() for _, m in s["learnset"]})
by_ident = {moves[mid]["identifier"]: mid for mid in moves}
move_table = {ident: built[by_ident[ident]] for ident in used}
ids = {pid: s for pid, s in species.items()}
species_by_ident = {}
for r in rows("pokemon_species"):
    if r["id"] in ids:
        species_by_ident[r["identifier"]] = ids[r["id"]]

OUT.write_text(
    "// Fichier fabriqué par scripts/build-duel-data.py (données PokeAPI, 4e génération).\n"
    "// Ne pas modifier à la main : relancer le script.\n"
    "(function (root) {\n"
    f"  const pokedex = {json.dumps({'species': species_by_ident, 'moves': move_table, 'abilities': {a: ability_names[a] for a in sorted({s['ability'] for s in species.values()})}, 'growth': growth, 'items': items}, ensure_ascii=False, indent=1)};\n"
    '  if (typeof module !== "undefined" && module.exports) module.exports = pokedex;\n'
    "  else root.DuelPokedex = pokedex;\n"
    '})(typeof globalThis !== "undefined" ? globalThis : this);\n',
    encoding="utf-8",
)
few = {s["name"]: len(s["moves"]) for s in species.values() if len(s["moves"]) < 4}
print(f"{len(species)} Pokémon, {len(move_table)} capacités, écrit dans {OUT.relative_to(ROOT)}")
print("Moins de 4 capacités :", few)
print("Complétés :", completed)
print(f"Progression : {sum(len(s['learnset']) for s in species.values())} apprentissages par niveau, "
      f"{sum(len(s.get('evolutions', [])) for s in species.values())} évolutions, {len(growth)} courbes, {len(items)} objets ; "
      f"{len(learn_skipped)} capacités apprises par niveau laissées de côté")
print("Capacités laissées de côté :", ", ".join(f"{move_names.get(m, m)} ({len(p)})" for m, p in sorted(skipped.items(), key=lambda x: -len(x[1]))))
if REVIEW:
    REVIEW.write_text(json.dumps({"species": species_by_ident, "moves": move_table, "abilities": ability_names}, ensure_ascii=False), encoding="utf-8")
