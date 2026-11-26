/**
 * Progression de L'Aventure DexVault (docs/AVENTURE.md) : expérience, niveaux,
 * capacités apprises, évolutions et objets.
 *
 * Un Pokémon de l'aventure est un petit objet JSON, facile à sauvegarder :
 *   { species, level, exp, moves: ["ember", …], hp, status, pp: [35, …] }
 * hp, status et pp sont facultatifs (absents = en pleine forme).
 *
 * Toutes les fonctions sont pures : elles renvoient un nouveau Pokémon et la
 * liste de ce qui s'est passé (niveau gagné, capacité apprise ou à choisir,
 * évolution proposée), sans jamais modifier ce qu'on leur donne.
 * C'est le serveur qui fait foi ; le téléphone s'en sert pour l'affichage.
 *
 * Partagé par le téléphone (variable globale DuelProgression) et par le serveur (require).
 */
(function (root) {
  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("./data.js") : root.DuelData;
  const E = node ? require("./engine.js") : root.DuelEngine;

  const MAX_LEVEL = 100;
  const MAX_MOVES = 4;
  // Environ deux fois plus d'expérience que le vrai jeu (décision du propriétaire).
  const EXP_BOOST = 2;
  // Combat contre un dresseur : × 1,5 comme dans la 4e génération.
  const TRAINER_BONUS = 1.5;

  const clone = (value) => JSON.parse(JSON.stringify(value));

  function speciesOf(id) {
    const sp = D.species[id];
    if (!sp) throw new Error("Pokémon inconnu : " + id);
    return sp;
  }

  function checkLevel(level) {
    if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL)
      throw new Error("Niveau invalide : " + level);
  }

  // ---------- Expérience ----------

  // Expérience totale qu'il faut avoir pour être à ce niveau.
  function expForLevel(id, level) {
    checkLevel(level);
    return D.growth[speciesOf(id).growth][level];
  }

  // Niveau correspondant à une expérience totale.
  function levelForExp(id, exp) {
    const curve = D.growth[speciesOf(id).growth];
    let level = 1;
    while (level < MAX_LEVEL && exp >= curve[level + 1]) level++;
    return level;
  }

  // Expérience gagnée en battant un Pokémon : formule de la 4e génération
  // (expérience de base × niveau ÷ 7, × 1,5 contre un dresseur, partagée
  // entre les Pokémon qui ont participé), puis multipliée par EXP_BOOST.
  function expGain(defeated, options = {}) {
    const sp = speciesOf(defeated.species);
    checkLevel(defeated.level);
    const shared = Math.max(1, options.participants || 1);
    const bonus = options.wild ? 1 : TRAINER_BONUS;
    const base = Math.floor(
      (bonus * sp.baseExp * defeated.level) / (7 * shared),
    );
    return Math.max(1, base * EXP_BOOST);
  }

  // Part de la barre bleue d'expérience remplie vers le niveau suivant (0 à 1).
  function expProgress(mon) {
    if (mon.level >= MAX_LEVEL) return 1;
    const from = expForLevel(mon.species, mon.level);
    const to = expForLevel(mon.species, mon.level + 1);
    return Math.min(1, Math.max(0, (mon.exp - from) / (to - from)));
  }

  // ---------- Capacités ----------

  // Capacités apprises exactement à ce niveau (dans l'ordre du jeu).
  function movesAt(id, level) {
    return speciesOf(id)
      .learnset.filter(([at]) => at === level)
      .map(([, move]) => move);
  }

  // Les 4 dernières capacités apprises jusqu'à ce niveau, comme un Pokémon
  // sauvage du jeu (sans doublon). Jamais vide.
  function defaultMoves(id, level) {
    checkLevel(level);
    const list = [];
    for (const [at, move] of speciesOf(id).learnset) {
      if (at > level) break;
      const known = list.indexOf(move);
      if (known >= 0) list.splice(known, 1);
      list.push(move);
    }
    if (!list.length)
      list.push(speciesOf(id).learnset[0]?.[1] || speciesOf(id).moves[0]);
    return list.slice(-MAX_MOVES);
  }

  // Apprendre une capacité : directement s'il reste une place, sinon en
  // oubliant celle de l'emplacement forget (0 à 3). forget = null : on renonce.
  function learnMove(mon, move, forget = null) {
    if (!D.moves[move]) throw new Error("Capacité inconnue : " + move);
    const next = withDefaults(mon);
    if (next.moves.includes(move)) return next;
    if (next.moves.length < MAX_MOVES) {
      next.moves.push(move);
      next.pp.push(D.moves[move].pp);
      return next;
    }
    if (forget === null) return next;
    if (!Number.isInteger(forget) || forget < 0 || forget >= MAX_MOVES)
      throw new Error("Capacité à oublier invalide.");
    next.moves[forget] = move;
    next.pp[forget] = D.moves[move].pp;
    return next;
  }

  // ---------- Création et soins ----------

  // Nouveau Pokémon (starter, récompense, dresseur adverse) en pleine forme.
  function createPokemon(id, level) {
    speciesOf(id);
    checkLevel(level);
    const moves = defaultMoves(id, level);
    return {
      species: id,
      level,
      exp: expForLevel(id, level),
      moves,
      hp: maxHp({ species: id, level }),
      status: null,
      pp: moves.map((move) => D.moves[move].pp),
    };
  }

  function maxHp(mon) {
    return E.computeStats(speciesOf(mon.species).base, mon.level).hp;
  }

  // Complète hp, status et pp absents (= pleine forme).
  function withDefaults(mon) {
    const next = clone(mon);
    if (next.exp === undefined)
      next.exp = expForLevel(next.species, next.level);
    if (next.hp === undefined) next.hp = maxHp(next);
    if (next.status === undefined) next.status = null;
    if (!next.pp) next.pp = next.moves.map((move) => D.moves[move].pp);
    return next;
  }

  // Centre Pokémon gratuit : PV, statut et PP au maximum.
  function heal(mon) {
    const next = clone(mon);
    next.hp = maxHp(next);
    next.status = null;
    delete next.sleepTurns;
    next.pp = next.moves.map((move) => D.moves[move].pp);
    return next;
  }

  const isAble = (mon) => withDefaults(mon).hp > 0;

  // Entrée d'équipe pour le moteur de combat (E.createBattle).
  function toBattleEntry(mon) {
    const full = withDefaults(mon);
    const entry = {
      species: full.species,
      level: full.level,
      moves: full.moves,
      hp: full.hp,
      status: full.status,
      pp: full.pp,
    };
    if (full.status === "sleep" && full.sleepTurns)
      entry.sleepTurns = full.sleepTurns;
    return entry;
  }

  // Après un combat : on récupère PV, statut et PP du moteur.
  // Les modifications de stats, la confusion, Morphing… disparaissent.
  function fromBattle(mon, battleMon) {
    const next = withDefaults(mon);
    next.hp = battleMon.hp;
    next.status = battleMon.hp > 0 ? battleMon.status : null;
    if (next.status === "sleep") next.sleepTurns = battleMon.sleepTurns;
    else delete next.sleepTurns;
    next.pp = next.moves.map((move, i) => {
      const used = battleMon.moves[i];
      return used && used.id === move ? used.pp : next.pp[i];
    });
    return next;
  }

  // ---------- Gain d'expérience et niveaux ----------

  // Ajoute de l'expérience. Renvoie { mon, events } avec, dans l'ordre :
  //   { type: "level", level, stats: { hp: +3, atk: +2, … } }
  //   { type: "learn", move }    capacité apprise toute seule (moins de 4)
  //   { type: "choose", move }   il faut choisir une capacité à oublier
  //   { type: "evolve", to }     évolution proposée (on peut l'annuler)
  // Les PV augmentent d'autant que les PV max, comme dans le jeu.
  function gainExp(mon, amount) {
    if (!Number.isInteger(amount) || amount < 0)
      throw new Error("Expérience invalide.");
    let next = withDefaults(mon);
    const events = [];
    if (next.level >= MAX_LEVEL) return { mon: next, events };
    const curve = D.growth[speciesOf(next.species).growth];
    next.exp = Math.min(next.exp + amount, curve[MAX_LEVEL]);
    while (next.level < MAX_LEVEL && next.exp >= curve[next.level + 1]) {
      const before = E.computeStats(speciesOf(next.species).base, next.level);
      next.level++;
      const after = E.computeStats(speciesOf(next.species).base, next.level);
      if (next.hp > 0) next.hp += after.hp - before.hp;
      const stats = Object.fromEntries(
        Object.keys(after).map((key) => [key, after[key] - before[key]]),
      );
      events.push({ type: "level", level: next.level, stats });
      next = learnAt(next, next.level, events);
    }
    const to = evolutionByLevel(next.species, next.level);
    if (to && events.length) events.push({ type: "evolve", to });
    return { mon: next, events };
  }

  function learnAt(mon, level, events) {
    let next = mon;
    for (const move of movesAt(next.species, level)) {
      if (next.moves.includes(move)) continue;
      if (next.moves.length < MAX_MOVES) {
        next = learnMove(next, move);
        events.push({ type: "learn", move });
      } else events.push({ type: "choose", move });
    }
    return next;
  }

  // ---------- Évolutions ----------

  // Espèce vers laquelle ce Pokémon évolue à ce niveau (ou null).
  // Les évolutions par échange (Kadabra, Machopeur, Gravalanch, Spectrum)
  // se font par niveau : voir docs/AVENTURE.md.
  function evolutionByLevel(id, level) {
    const rule = (speciesOf(id).evolutions || []).find(
      (e) => e.level && level >= e.level,
    );
    return rule ? rule.to : null;
  }

  // Espèce obtenue avec cette pierre (ou null : la pierre n'a pas d'effet).
  function evolutionByItem(id, item) {
    const rule = (speciesOf(id).evolutions || []).find((e) => e.item === item);
    return rule ? rule.to : null;
  }

  // Fait évoluer : nouvelle espèce, mêmes niveau, expérience et capacités.
  // Les PV perdus restent perdus ; les capacités apprises au niveau actuel
  // par la nouvelle espèce sont proposées, comme dans le jeu.
  function evolve(mon, to) {
    const from = withDefaults(mon);
    const sp = speciesOf(from.species);
    if (!(sp.evolutions || []).some((e) => e.to === to))
      throw new Error(`${sp.name} ne peut pas évoluer en ${to}.`);
    const lost = maxHp(from) - from.hp;
    let next = { ...from, species: to };
    next.hp = from.hp > 0 ? Math.max(1, maxHp(next) - lost) : 0;
    const events = [{ type: "evolved", from: from.species, to }];
    next = learnAt(next, next.level, events);
    return { mon: next, events };
  }

  // ---------- Objets ----------

  // Utiliser un objet du Sac sur un Pokémon. Renvoie { mon, events } ou une
  // erreur si l'objet n'aurait aucun effet (l'objet n'est alors pas consommé).
  function useItem(mon, itemId) {
    const item = D.items[itemId];
    if (!item) throw new Error("Objet inconnu : " + itemId);
    const next = withDefaults(mon);
    const max = maxHp(next);
    if (item.kind === "heal") {
      if (next.hp <= 0 || next.hp >= max)
        throw new Error("Ça n'aura aucun effet.");
      const before = next.hp;
      next.hp = Math.min(max, next.hp + item.heal);
      return {
        mon: next,
        events: [{ type: "heal", amount: next.hp - before }],
      };
    }
    if (item.kind === "cure") {
      if (next.hp <= 0 || !next.status)
        throw new Error("Ça n'aura aucun effet.");
      next.status = null;
      delete next.sleepTurns;
      return { mon: next, events: [{ type: "cure" }] };
    }
    if (item.kind === "revive") {
      if (next.hp > 0) throw new Error("Ça n'aura aucun effet.");
      next.hp = Math.floor(max / 2);
      next.status = null;
      return { mon: next, events: [{ type: "revive", amount: next.hp }] };
    }
    if (item.kind === "stone") {
      const to = evolutionByItem(next.species, itemId);
      if (!to) throw new Error("Ça n'aura aucun effet.");
      return evolve(next, to);
    }
    throw new Error("Objet inutilisable.");
  }

  const api = {
    MAX_LEVEL,
    EXP_BOOST,
    expForLevel,
    levelForExp,
    expGain,
    expProgress,
    movesAt,
    defaultMoves,
    learnMove,
    createPokemon,
    maxHp,
    heal,
    isAble,
    toBattleEntry,
    fromBattle,
    gainExp,
    evolutionByLevel,
    evolutionByItem,
    evolve,
    useItem,
  };
  if (node) module.exports = api;
  else root.DuelProgression = api;
})(typeof window !== "undefined" ? window : globalThis);
