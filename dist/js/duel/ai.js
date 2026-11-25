/**
 * Adversaire de l'entraînement : choisit une action raisonnable, sans tricher
 * (il ne connaît que ce qu'un joueur voit : Pokémon en jeu, types, statut).
 *
 * - En général, la capacité la plus utile (dégâts attendus, statut à poser,
 *   soin quand ses PV sont bas, coup de grâce) ; de temps en temps une autre,
 *   pour rester surprenant.
 * - Évite les capacités sans effet (immunité, Dévorêve sur un Pokémon éveillé…).
 * - Change de Pokémon seulement si aucune de ses attaques ne fait effet.
 * - Après un K.O., envoie le Pokémon le mieux placé face à l'adversaire.
 */
(function (root) {
  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("./data.js") : root.DuelData;
  const E = node ? require("./engine.js") : root.DuelEngine;

  // Puissance « typique » des capacités à puissance variable.
  const ESTIMATED = {
    flail: 60,
    magnitude: 70,
    "gyro-ball": 60,
    "wring-out": 60,
    punishment: 60,
  };
  const FIXED = {
    "fixed-40": 40,
    "fixed-20": 20,
    "level-damage": 50,
    psywave: 50,
  };

  function moveScore(state, seat, moveId) {
    const move = D.moves[moveId];
    const user = E.activeOf(state, seat);
    const foe = E.activeOf(state, 1 - seat);
    const factor = E.effectiveness(move.type, foe);
    const accuracy = (move.accuracy ?? 100) / 100;
    const foeAbility = foe.ability ?? D.species[foe.species].ability;
    const special = move.special;

    if (special === "nothing") return 0;
    if (special === "dream-eater" && foe.status !== "sleep") return 0;
    if (special === "fake-out" && user.volatile.activeTurns > 0) return 0;
    if (special === "transform") return user.volatile.transformed ? 0 : 60;
    if (special === "rest")
      return user.hp < user.stats.hp * 0.4 && !user.status ? 70 : 0;
    if (special === "protect") return user.volatile.protectStreak ? 0 : 6;
    if (special === "focus-energy") return user.volatile.focus ? 0 : 6;
    if (special === "belly-drum")
      return user.hp > user.stats.hp * 0.75 && user.stages.atk < 2 ? 25 : 0;
    if (special === "haze")
      return Object.values(foe.stages).some((s) => s > 1) ? 30 : 0;
    if (special === "selfdestruct")
      return user.hp < user.stats.hp * 0.25 ? 90 : 0;
    if (special === "ohko")
      return foeAbility === "sturdy" || factor === 0 ? 0 : 35;
    if (special === "half-hp")
      return factor === 0 ? 0 : Math.floor(foe.hp / 2) * accuracy;
    if (special === "endeavor") return Math.max(0, foe.hp - user.hp) * 0.8;

    // Absorbé par un talent adverse : inutile.
    if (
      (foeAbility === "levitate" &&
        move.type === "ground" &&
        move.category !== "status") ||
      (foeAbility === "water-absorb" && move.type === "water") ||
      (foeAbility === "volt-absorb" &&
        move.type === "electric" &&
        move.category !== "status") ||
      (foeAbility === "flash-fire" && move.type === "fire")
    )
      return 0;

    if (move.category !== "status") {
      if (factor === 0) return 0;
      if (FIXED[special]) return FIXED[special] * accuracy;
      const power = ESTIMATED[special] || move.power || 40;
      const stab = move.type && E.typesOf(user).includes(move.type) ? 1.5 : 1;
      const physical = move.category === "physical";
      const ratio = physical
        ? user.stats.atk / foe.stats.def
        : user.stats.spa / foe.stats.spd;
      const hits = move.hits
        ? move.hits[0] === move.hits[1]
          ? move.hits[0]
          : 3
        : 1;
      // Même ordre de grandeur que la formule de dégâts, au niveau 50.
      let score = (power * ratio * 0.44 + 2) * stab * factor * accuracy * hits;
      if (special === "recharge") score *= 0.7;
      if (move.drain < 0) score *= 0.85;
      if (move.drain > 0 && user.hp < user.stats.hp / 2) score *= 1.3;
      if (special === "fake-out") score += 25; // fait peur au premier tour
      if (score >= foe.hp) score += 40; // achève l'adversaire
      if (move.priority > 0 && score >= foe.hp) score += 20;
      return score;
    }

    if (move.heal)
      return user.hp < user.stats.hp * 0.5
        ? 55
        : user.hp < user.stats.hp * 0.8
          ? 10
          : 0;
    if (special === "swagger")
      return foe.volatile.confusion ? 0 : 18 * accuracy;
    const ailment = move.ailment?.status;
    if (ailment) {
      if (ailment === "confusion")
        return foe.volatile.confusion ? 0 : 22 * accuracy;
      if (ailment === "leech-seed")
        return foe.volatile.leechSeed || E.typesOf(foe).includes("grass")
          ? 0
          : 28 * accuracy;
      if (foe.status) return 0;
      if (move.type === "electric" && factor === 0) return 0;
      if (
        ailment === "poison" &&
        E.typesOf(foe).some((t) => t === "poison" || t === "steel")
      )
        return 0;
      return (ailment === "sleep" ? 40 : 30) * accuracy;
    }
    if (move.stats) {
      const target = move.stats.target === "self" ? user : foe;
      const entries = Object.entries(move.stats.changes);
      const room = entries.some(([stat, change]) =>
        change > 0 ? target.stages[stat] < 2 : target.stages[stat] > -2,
      );
      return room ? 12 : 0;
    }
    return 3;
  }

  // Pokémon de l'équipe le mieux placé face au Pokémon adverse en jeu.
  function bestSwitch(state, seat, options) {
    const foe = E.activeOf(state, 1 - seat);
    const foeTypes = E.typesOf(foe);
    const side = state.sides[seat];
    let best = options[0];
    let bestValue = -Infinity;
    for (const index of options) {
      const mon = side.team[index];
      const types = E.typesOf(mon);
      // Ce qu'il inflige (ses types sur l'adversaire) moins ce qu'il subit.
      const attack = Math.max(...types.map((t) => E.effectiveness(t, foe)));
      const defense = Math.max(...foeTypes.map((t) => E.effectiveness(t, mon)));
      const value = attack - defense + mon.hp / mon.stats.hp;
      if (value > bestValue) {
        bestValue = value;
        best = index;
      }
    }
    return best;
  }

  function choose(state, seat, rng = Math.random) {
    const actions = E.availableActions(state, seat);
    if (state.phase === "replace")
      return actions.mustReplace
        ? { type: "switch", to: bestSwitch(state, seat, actions.switches) }
        : null;
    if (actions.struggle) return { type: "move", slot: 0 };
    const usable = actions.moves
      .filter((m) => m.usable)
      .map((m) => ({ ...m, score: moveScore(state, seat, m.id) }));
    usable.sort((a, b) => b.score - a.score);
    if (usable[0].score === 0 && actions.switches.length)
      return { type: "switch", to: bestSwitch(state, seat, actions.switches) };
    const useful = usable.filter((m) => m.score > 0);
    const pool = useful.length ? useful : usable;
    // Trois fois sur quatre le meilleur choix, sinon une autre capacité utile.
    const pick =
      rng() < 0.75 || pool.length === 1
        ? pool[0]
        : pool[1 + Math.floor(rng() * (pool.length - 1))];
    return { type: "move", slot: pick.slot };
  }

  // Équipe de l'ordinateur : n Pokémon différents tirés au hasard parmi les 151.
  function pickTeam(size, rng = Math.random) {
    const ids = Object.keys(D.species);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids.slice(0, size);
  }

  const ai = { choose, pickTeam, moveScore };
  if (node) module.exports = ai;
  else root.DuelAI = ai;
})(typeof globalThis !== "undefined" ? globalThis : this);
