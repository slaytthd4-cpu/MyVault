/**
 * Données des combats DexVault : table des types, noms des types, puis les
 * 151 Pokémon et leurs capacités (pokedex.js, chargé avant ce fichier).
 *
 * Les valeurs suivent les règles de la quatrième génération (statistiques de
 * base, puissance, précision, PP, priorité). Aucun fichier du jeu n'est repris :
 * ce sont des chiffres de règles.
 *
 * Partagé par le téléphone (script classique, variable globale DuelData) et
 * par le serveur (require).
 */
(function (root) {
  // Efficacité de l'attaquant sur le défenseur (valeurs différentes de 1).
  const typeChart = {
    normal: { rock: 0.5, ghost: 0, steel: 0.5 },
    fire: {
      fire: 0.5,
      water: 0.5,
      grass: 2,
      ice: 2,
      bug: 2,
      rock: 0.5,
      dragon: 0.5,
      steel: 2,
    },
    water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: {
      water: 2,
      electric: 0.5,
      grass: 0.5,
      ground: 0,
      flying: 2,
      dragon: 0.5,
    },
    grass: {
      fire: 0.5,
      water: 2,
      grass: 0.5,
      poison: 0.5,
      ground: 2,
      flying: 0.5,
      bug: 0.5,
      rock: 2,
      dragon: 0.5,
      steel: 0.5,
    },
    ice: {
      fire: 0.5,
      water: 0.5,
      grass: 2,
      ice: 0.5,
      ground: 2,
      flying: 2,
      dragon: 2,
      steel: 0.5,
    },
    fighting: {
      normal: 2,
      ice: 2,
      poison: 0.5,
      flying: 0.5,
      psychic: 0.5,
      bug: 0.5,
      rock: 2,
      ghost: 0,
      dark: 2,
      steel: 2,
    },
    poison: {
      grass: 2,
      poison: 0.5,
      ground: 0.5,
      rock: 0.5,
      ghost: 0.5,
      steel: 0,
    },
    ground: {
      fire: 2,
      electric: 2,
      grass: 0.5,
      poison: 2,
      flying: 0,
      bug: 0.5,
      rock: 2,
      steel: 2,
    },
    flying: {
      electric: 0.5,
      grass: 2,
      fighting: 2,
      bug: 2,
      rock: 0.5,
      steel: 0.5,
    },
    psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug: {
      fire: 0.5,
      grass: 2,
      fighting: 0.5,
      poison: 0.5,
      flying: 0.5,
      psychic: 2,
      ghost: 0.5,
      dark: 2,
      steel: 0.5,
    },
    rock: {
      fire: 2,
      ice: 2,
      fighting: 0.5,
      ground: 0.5,
      flying: 2,
      bug: 2,
      steel: 0.5,
    },
    ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5, steel: 0.5 },
    dragon: { dragon: 2, steel: 0.5 },
    dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, steel: 0.5 },
    steel: {
      fire: 0.5,
      water: 0.5,
      electric: 0.5,
      ice: 2,
      rock: 2,
      steel: 0.5,
    },
  };

  const typeNames = {
    normal: "Normal",
    fire: "Feu",
    water: "Eau",
    electric: "Électrik",
    grass: "Plante",
    ice: "Glace",
    fighting: "Combat",
    poison: "Poison",
    ground: "Sol",
    flying: "Vol",
    psychic: "Psy",
    bug: "Insecte",
    rock: "Roche",
    ghost: "Spectre",
    dragon: "Dragon",
    dark: "Ténèbres",
    steel: "Acier",
  };

  // Les 151 premiers Pokémon et leurs capacités viennent de pokedex.js,
  // fabriqué par scripts/build-duel-data.py (données PokeAPI, 4e génération) :
  // species[id] = { dex, name, types, base, ability, moves, learnset, growth, baseExp, evolvesFrom?, evolutions? }
  // moves[id] = { name, type, category, power, accuracy, pp, priority?, contact?,
  //   crit?, hits?, drain?, flinch?, ailment?, stats?, heal?, special?, description }
  const P =
    typeof module !== "undefined" && module.exports
      ? require("./pokedex.js")
      : root.DuelPokedex;
  const species = P.species;
  const abilityNames = P.abilities;
  const moves = {
    ...P.moves,
    // Utilisée seule quand toutes les capacités sont à 0 PP. Sans type en
    // 4e génération : touche tout le monde ; le lanceur perd 1/4 des dégâts.
    struggle: {
      name: "Lutte",
      type: null,
      category: "physical",
      power: 50,
      accuracy: null,
      pp: 0,
      contact: true,
      drain: -25,
      description:
        "Utilisée quand il ne reste plus de PP. Blesse aussi le lanceur.",
    },
  };

  // Progression de L'Aventure : courbes d'expérience et objets (docs/AVENTURE.md).
  const growth = P.growth;
  const items = P.items;
  const data = {
    typeChart,
    typeNames,
    species,
    abilityNames,
    moves,
    growth,
    items,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = data;
  else root.DuelData = data;
})(typeof globalThis !== "undefined" ? globalThis : this);
