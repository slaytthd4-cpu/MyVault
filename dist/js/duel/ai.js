/**
 * Adversaire de l'entraînement : choisit une action raisonnable, sans tricher
 * (il ne connaît que ce qu'un joueur voit : Pokémon en jeu, types, statut).
 *
 * - En général, la capacité la plus utile (dégâts attendus, statut à poser) ;
 *   de temps en temps une autre, pour rester surprenant.
 * - Change de Pokémon seulement si aucune de ses attaques ne fait effet.
 * - Après un K.O., envoie le Pokémon le mieux placé face à l'adversaire.
 */
(function (root) {
  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("./data.js") : root.DuelData;
  const E = node ? require("./engine.js") : root.DuelEngine;

  function moveScore(state, seat, moveId) {
    const move = D.moves[moveId];
    const user = E.activeOf(state, seat);
    const foe = E.activeOf(state, 1 - seat);
    const factor = E.effectiveness(move.type, foe);
    const accuracy = (move.accuracy ?? 100) / 100;
    if (move.category !== "status") {
      if (factor === 0) return 0;
      if (move.fixedDamage) return move.fixedDamage * accuracy;
      if (move.levelDamage) return user.level * accuracy;
      const stab = D.species[user.species].types.includes(move.type) ? 1.5 : 1;
      const physical = move.category === "physical";
      const ratio = physical
        ? user.stats.atk / foe.stats.def
        : user.stats.spa / foe.stats.spd;
      // Même ordre de grandeur que la formule de dégâts, au niveau 50.
      let score = (move.power * ratio * 0.44 + 2) * stab * factor * accuracy;
      if (score >= foe.hp) score += 40; // Achève l'adversaire.
      if (move.priority > 0 && score >= foe.hp) score += 20;
      return score;
    }
    const effect = move.effect || {};
    if (move.protect) return user.volatile.protectStreak ? 0 : 8;
    if (effect.status) {
      if (foe.status || (move.respectsImmunity && factor === 0)) return 0;
      if (
        effect.status === "poison" &&
        D.species[foe.species].types.some(
          (t) => t === "poison" || t === "steel",
        )
      )
        return 0;
      return 30 * accuracy;
    }
    if (effect.leechSeed)
      return foe.volatile.leechSeed ||
        D.species[foe.species].types.includes("grass")
        ? 0
        : 28 * accuracy;
    if (effect.stat) {
      const target = effect.target === "self" ? user : foe;
      const stage = target.stages[effect.stat];
      const room = effect.change > 0 ? stage < 2 : stage > -2;
      return room ? 12 : 0;
    }
    return 5;
  }

  // Pokémon de l'équipe le mieux placé face au Pokémon adverse en jeu.
  function bestSwitch(state, seat, options) {
    const foe = E.activeOf(state, 1 - seat);
    const foeTypes = D.species[foe.species].types;
    const side = state.sides[seat];
    let best = options[0];
    let bestValue = -Infinity;
    for (const index of options) {
      const mon = side.team[index];
      const types = D.species[mon.species].types;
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

  // Équipe de l'ordinateur : n Pokémon différents tirés au hasard.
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
