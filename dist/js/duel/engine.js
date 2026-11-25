/**
 * Moteur de combat MyVault, règles de quatrième génération.
 *
 * Fonctionnement d'un tour, comme sur DS :
 *   1. chaque joueur choisit en secret (attaque, changement ou abandon) ;
 *   2. quand les deux choix sont là, resolveTurn() décide de l'ordre
 *      (changement d'abord, puis priorité, puis Vitesse, puis tirage au sort) ;
 *   3. le résultat est une liste d'événements à jouer un par un à l'écran
 *      (describe() donne le texte en français, du point de vue de chaque joueur) ;
 *   4. si un Pokémon est K.O., son dresseur choisit le remplaçant (phase « replace »).
 *
 * Le moteur ne modifie jamais l'état reçu : il renvoie un nouvel état.
 * Le hasard passe par une fonction rng() (0 ≤ x < 1) pour pouvoir tester.
 *
 * Partagé par le téléphone (variable globale DuelEngine) et par le serveur (require).
 */
(function (root) {
  const D =
    typeof module !== "undefined" && module.exports
      ? require("./data.js")
      : root.DuelData;
  const STATS = ["atk", "def", "spa", "spd", "spe"];
  const STAGES = ["atk", "def", "spa", "spd", "spe", "acc", "eva"];
  const LEVEL = 50;

  // ---------- Création ----------

  // IV et EV à 0, nature neutre : mêmes statistiques pour tout le monde,
  // faciles à vérifier (Évoli 115 PV, Pikachu 95 PV au niveau 50).
  function computeStats(base, level) {
    const stats = { hp: Math.floor((2 * base.hp * level) / 100) + level + 10 };
    for (const key of STATS)
      stats[key] = Math.floor((2 * base[key] * level) / 100) + 5;
    return stats;
  }

  function freshStages() {
    return Object.fromEntries(STAGES.map((key) => [key, 0]));
  }

  function createMon(id, level = LEVEL) {
    const sp = D.species[id];
    if (!sp) throw new Error("Pokémon inconnu : " + id);
    const stats = computeStats(sp.base, level);
    return {
      species: id,
      level,
      stats,
      hp: stats.hp,
      status: null,
      sleepTurns: 0,
      moves: sp.moves.map((move) => ({ id: move, pp: D.moves[move].pp })),
      stages: freshStages(),
      volatile: freshVolatile(),
    };
  }

  function freshVolatile() {
    return {
      protectStreak: 0,
      protected: false,
      flinch: false,
      leechSeed: false,
    };
  }

  // teams : [["eevee", "pikachu"], ["squirtle", "gengar"]], de 1 à 6 Pokémon chacun.
  function createBattle(teams, options = {}) {
    if (!Array.isArray(teams) || teams.length !== 2)
      throw new Error("Il faut deux équipes.");
    for (const team of teams)
      if (!Array.isArray(team) || team.length < 1 || team.length > 6)
        throw new Error("Une équipe compte de 1 à 6 Pokémon.");
    return {
      version: 1,
      turn: 1,
      phase: "choose",
      winner: null,
      sides: teams.map((team) => ({
        active: 0,
        team: team.map((id) => createMon(id, options.level || LEVEL)),
      })),
    };
  }

  // ---------- Petits outils ----------

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const activeOf = (state, seat) =>
    state.sides[seat].team[state.sides[seat].active];
  const nameOf = (mon) => D.species[mon.species].name;
  const typesOf = (mon) => D.species[mon.species].types;
  const abilityOf = (mon) => D.species[mon.species].ability;
  const randomInt = (rng, min, max) =>
    min + Math.floor(rng() * (max - min + 1));
  const chance = (rng, percent) => rng() * 100 < percent;

  function stageMultiplier(stage) {
    return stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage);
  }

  function accuracyMultiplier(stage) {
    return stage >= 0 ? (3 + stage) / 3 : 3 / (3 - stage);
  }

  function effectiveness(moveType, defender) {
    if (!moveType) return 1; // Lutte n'a pas de type.
    return typesOf(defender).reduce(
      (total, type) => total * (D.typeChart[moveType][type] ?? 1),
      1,
    );
  }

  function speedOf(mon) {
    let speed = Math.floor(mon.stats.spe * stageMultiplier(mon.stages.spe));
    if (mon.status === "paralysis") speed = Math.floor(speed / 4);
    return speed;
  }

  function hasPP(mon) {
    return mon.moves.some((move) => move.pp > 0);
  }

  function snapshot(state) {
    return state.sides.map((side, seat) => {
      const mon = activeOf(state, seat);
      return {
        species: mon.species,
        hp: mon.hp,
        maxHp: mon.stats.hp,
        status: mon.status,
      };
    });
  }

  // ---------- Choix possibles ----------

  // Ce que le joueur peut faire maintenant (pour l'écran et pour la validation).
  function availableActions(state, seat) {
    const side = state.sides[seat];
    if (state.phase === "over")
      return { moves: [], switches: [], struggle: false, mustReplace: false };
    const switches = side.team
      .map((mon, index) => ({ index, mon }))
      .filter(({ index, mon }) => index !== side.active && mon.hp > 0)
      .map(({ index }) => index);
    if (state.phase === "replace")
      return {
        moves: [],
        switches: needsReplacement(state, seat) ? switches : [],
        struggle: false,
        mustReplace: needsReplacement(state, seat),
      };
    const mon = activeOf(state, seat);
    return {
      moves: mon.moves.map((move, slot) => ({
        slot,
        id: move.id,
        pp: move.pp,
        usable: move.pp > 0,
      })),
      switches,
      struggle: !hasPP(mon),
      mustReplace: false,
    };
  }

  function needsReplacement(state, seat) {
    const side = state.sides[seat];
    return (
      activeOf(state, seat).hp === 0 && side.team.some((mon) => mon.hp > 0)
    );
  }

  // Renvoie null si le choix est valable, sinon la raison (en français).
  function validateChoice(state, seat, choice) {
    if (state.phase === "over") return "Le combat est terminé.";
    if (!choice || typeof choice !== "object") return "Choix manquant.";
    const actions = availableActions(state, seat);
    if (state.phase === "replace") {
      if (!actions.mustReplace) return "Tu n’as pas de Pokémon à remplacer.";
      if (choice.type !== "switch" || !actions.switches.includes(choice.to))
        return "Choisis un Pokémon en état de se battre.";
      return null;
    }
    if (choice.type === "move") {
      if (actions.struggle) return null; // Plus de PP : Lutte, quelle que soit la case touchée.
      const move = actions.moves[choice.slot];
      if (!Number.isInteger(choice.slot) || !move) return "Capacité inconnue.";
      if (!move.usable) return "Plus de PP pour cette capacité.";
      return null;
    }
    if (choice.type === "switch")
      return actions.switches.includes(choice.to)
        ? null
        : "Ce Pokémon ne peut pas entrer en jeu.";
    return "Action inconnue.";
  }

  // ---------- Abandon (bouton Fuite) ----------

  function forfeit(state, seat) {
    const next = clone(state);
    if (next.phase === "over") return { state: next, events: [] };
    next.phase = "over";
    next.winner = 1 - seat;
    const events = [
      { type: "forfeit", seat, view: snapshot(next) },
      { type: "win", seat: 1 - seat, view: snapshot(next) },
    ];
    return { state: next, events };
  }

  // ---------- Résolution d'un tour ----------

  function resolveTurn(state, choices, rng = Math.random) {
    for (const seat of [0, 1]) {
      const needed = state.phase === "choose" || needsReplacement(state, seat);
      if (!needed) continue;
      const problem = validateChoice(state, seat, choices[seat]);
      if (problem) throw Object.assign(new Error(problem), { seat });
    }
    const next = clone(state);
    const events = [];
    const log = (event) => {
      // Un Pokémon K.O. perd son statut (il n'est plus affiché).
      if (event.type === "faint") {
        const mon = activeOf(next, event.seat);
        mon.status = null;
        mon.sleepTurns = 0;
      }
      events.push({ ...event, view: snapshot(next) });
    };

    if (next.phase === "replace") {
      for (const seat of [0, 1])
        if (needsReplacement(next, seat))
          switchIn(next, seat, choices[seat].to, log, false);
      next.phase = "choose";
      return { state: next, events };
    }

    for (const seat of [0, 1]) {
      const volatile = activeOf(next, seat).volatile;
      volatile.protected = false;
      volatile.flinch = false;
    }

    const order = actionOrder(next, choices, rng);
    for (let index = 0; index < order.length; index++) {
      const seat = order[index];
      const choice = choices[seat];
      if (choice.type === "switch") {
        switchIn(next, seat, choice.to, log, true);
        continue;
      }
      const user = activeOf(next, seat);
      if (user.hp === 0) continue; // K.O. avant d'agir : l'attaque est annulée.
      const isLast = index === order.length - 1;
      useMove(next, seat, choice, rng, log, isLast);
      if (sideDefeated(next, 1 - seat) || sideDefeated(next, seat)) break;
    }

    endOfTurn(next, order, log);
    finishTurn(next, log);
    return { state: next, events };
  }

  function actionOrder(state, choices, rng) {
    const key = (seat) => {
      const choice = choices[seat];
      if (choice.type === "switch") return [1, 0, 0];
      return [
        0,
        moveOf(state, seat, choice).priority || 0,
        speedOf(activeOf(state, seat)),
      ];
    };
    const [a, b] = [key(0), key(1)];
    for (let i = 0; i < 3; i++)
      if (a[i] !== b[i]) return a[i] > b[i] ? [0, 1] : [1, 0];
    return rng() < 0.5 ? [0, 1] : [1, 0];
  }

  function moveOf(state, seat, choice) {
    const mon = activeOf(state, seat);
    if (!hasPP(mon)) return { id: "struggle", ...D.moves.struggle };
    const id = mon.moves[choice.slot].id;
    return { id, ...D.moves[id] };
  }

  function switchIn(state, seat, to, log, withdraw) {
    const side = state.sides[seat];
    const leaving = side.team[side.active];
    if (withdraw) log({ type: "withdraw", seat, species: leaving.species });
    // Les modifications de statistiques et la Vampigraine s'arrêtent ; les statuts restent.
    leaving.stages = freshStages();
    leaving.volatile = freshVolatile();
    side.active = to;
    log({ type: "switch-in", seat, species: side.team[to].species });
  }

  function useMove(state, seat, choice, rng, log, isLast) {
    const user = activeOf(state, seat);
    const foeSeat = 1 - seat;
    const target = activeOf(state, foeSeat);
    const move = moveOf(state, seat, choice);

    if (move.id !== "protect") user.volatile.protectStreak = 0;
    if (!canAct(user, seat, rng, log)) return;

    if (move.id === "struggle") log({ type: "no-pp", seat });
    else user.moves[choice.slot].pp--;
    log({ type: "move", seat, move: move.id });

    if (move.protect) {
      // Chaque Abri réussi d'affilée divise les chances par deux. Échoue si l'on agit en dernier.
      const odds = 1 / 2 ** Math.min(user.volatile.protectStreak, 3);
      if (!isLast && rng() < odds) {
        user.volatile.protected = true;
        user.volatile.protectStreak++;
        log({ type: "protect", seat });
      } else {
        user.volatile.protectStreak = 0;
        log({ type: "fail", seat });
      }
      return;
    }

    if (move.effect && move.effect.target === "self") {
      applyStage(user, seat, move.effect.stat, move.effect.change, log);
      return;
    }

    if (target.volatile.protected) {
      log({ type: "protected", seat: foeSeat });
      return;
    }

    // Les capacités de statut ignorent les immunités de type, sauf Cage-Éclair.
    const typeFactor = effectiveness(move.type, target);
    if (
      typeFactor === 0 &&
      (move.category !== "status" || move.respectsImmunity)
    ) {
      log({ type: "immune", seat: foeSeat });
      return;
    }

    if (move.accuracy !== null && move.accuracy !== undefined) {
      const stage = Math.max(
        -6,
        Math.min(6, user.stages.acc - target.stages.eva),
      );
      const needed = Math.floor(move.accuracy * accuracyMultiplier(stage));
      if (randomInt(rng, 1, 100) > needed) {
        log({ type: "miss", seat: foeSeat, by: seat });
        return;
      }
    }

    if (move.category === "status") {
      applyStatusMove(move, seat, target, foeSeat, rng, log);
      return;
    }

    const hit = computeDamage(user, target, move, typeFactor, rng);
    const dealt = Math.min(hit.damage, target.hp);
    target.hp -= dealt;
    if (hit.crit) log({ type: "crit", seat: foeSeat });
    // factor et crit : pour le bruitage de l'impact (plus fort si super efficace).
    log({
      type: "damage",
      seat: foeSeat,
      amount: dealt,
      factor: typeFactor,
      crit: hit.crit,
    });
    if (typeFactor > 1)
      log({ type: "effective", seat: foeSeat, value: typeFactor });
    if (typeFactor < 1)
      log({ type: "not-effective", seat: foeSeat, value: typeFactor });

    if (move.recoil) {
      const recoil = Math.max(1, Math.floor(dealt * move.recoil));
      user.hp = Math.max(0, user.hp - recoil);
      log({ type: "recoil", seat, amount: recoil });
    }

    if (target.hp > 0 && move.secondary && chance(rng, move.secondary.chance)) {
      const effect = move.secondary;
      if (effect.status)
        inflictStatus(target, foeSeat, effect.status, rng, log, true);
      if (effect.stat)
        applyStage(target, foeSeat, effect.stat, effect.change, log, true);
      if (effect.flinch && !isLast) target.volatile.flinch = true;
    }

    // Statik : 30 % de chances de paralyser qui la touche.
    if (
      move.contact &&
      abilityOf(target) === "static" &&
      user.hp > 0 &&
      !user.status &&
      chance(rng, 30)
    ) {
      log({ type: "ability", seat: foeSeat, ability: "static" });
      inflictStatus(user, seat, "paralysis", rng, log, true);
    }

    if (target.hp === 0) log({ type: "faint", seat: foeSeat });
    if (user.hp === 0) log({ type: "faint", seat });
  }

  // Sommeil, peur et paralysie peuvent empêcher d'agir.
  function canAct(user, seat, rng, log) {
    if (user.status === "sleep") {
      if (user.sleepTurns > 0) {
        user.sleepTurns--;
        log({ type: "asleep", seat });
        return false;
      }
      user.status = null;
      log({ type: "wake", seat });
    }
    if (user.volatile.flinch) {
      log({ type: "flinch", seat });
      return false;
    }
    if (user.status === "paralysis" && chance(rng, 25)) {
      log({ type: "fully-paralyzed", seat });
      return false;
    }
    return true;
  }

  // Formule de dégâts de la quatrième génération, arrondie à chaque étape.
  function computeDamage(user, target, move, typeFactor, rng) {
    if (move.fixedDamage) return { damage: move.fixedDamage, crit: false };
    if (move.levelDamage) return { damage: user.level, crit: false };

    const physical = move.category === "physical";
    const atkKey = physical ? "atk" : "spa";
    const defKey = physical ? "def" : "spd";
    const critOdds = move.highCrit ? 1 / 8 : 1 / 16;
    const crit = rng() < critOdds;
    // Un coup critique ignore les baisses de l'attaquant et les hausses du défenseur.
    const atkStage = crit
      ? Math.max(0, user.stages[atkKey])
      : user.stages[atkKey];
    const defStage = crit
      ? Math.min(0, target.stages[defKey])
      : target.stages[defKey];
    const attack = Math.floor(user.stats[atkKey] * stageMultiplier(atkStage));
    const defense = Math.floor(
      target.stats[defKey] * stageMultiplier(defStage),
    );

    let power = move.power;
    const pinch = { overgrow: "grass", blaze: "fire", torrent: "water" }[
      abilityOf(user)
    ];
    if (pinch === move.type && user.hp <= Math.floor(user.stats.hp / 3))
      power = Math.floor(power * 1.5);

    let damage = Math.floor(
      Math.floor(
        (Math.floor((2 * user.level) / 5 + 2) * power * attack) / defense,
      ) / 50,
    );
    if (physical && user.status === "burn") damage = Math.floor(damage / 2);
    damage += 2;
    if (crit) damage *= 2;
    damage = Math.floor((damage * randomInt(rng, 85, 100)) / 100);
    if (move.type && typesOf(user).includes(move.type))
      damage = Math.floor(damage * 1.5);
    for (const type of typesOf(target)) {
      const factor = move.type ? (D.typeChart[move.type][type] ?? 1) : 1;
      damage = Math.floor(damage * factor);
    }
    return { damage: Math.max(1, damage), crit };
  }

  function applyStatusMove(move, seat, target, foeSeat, rng, log) {
    const effect = move.effect;
    if (effect.stat)
      applyStage(target, foeSeat, effect.stat, effect.change, log);
    else if (effect.status)
      inflictStatus(target, foeSeat, effect.status, rng, log, false);
    else if (effect.leechSeed) {
      if (target.volatile.leechSeed || typesOf(target).includes("grass"))
        log({ type: "fail", seat });
      else {
        target.volatile.leechSeed = true;
        log({ type: "seeded", seat: foeSeat });
      }
    }
  }

  // silent : effet secondaire d'une attaque, qui ne dit rien s'il ne prend pas.
  function inflictStatus(mon, seat, status, rng, log, silent) {
    const types = typesOf(mon);
    const immune =
      (status === "burn" && types.includes("fire")) ||
      (status === "poison" &&
        (types.includes("poison") || types.includes("steel")));
    if (mon.status || immune) {
      if (!silent)
        log({
          type: mon.status === status ? "already-status" : "fail",
          seat,
          status,
        });
      return false;
    }
    mon.status = status;
    // Endormi de 1 à 4 tours ; au réveil, il agit dans le même tour.
    if (status === "sleep") mon.sleepTurns = randomInt(rng, 1, 4);
    log({ type: "status", seat, status });
    return true;
  }

  function applyStage(mon, seat, stat, change, log, silent = false) {
    const before = mon.stages[stat];
    const after = Math.max(-6, Math.min(6, before + change));
    if (after === before) {
      if (!silent) log({ type: "stat-limit", seat, stat, change });
      return;
    }
    mon.stages[stat] = after;
    log({ type: "stat", seat, stat, change: after - before });
  }

  // Dégâts de fin de tour : brûlure, poison, Vampigraine (dans l'ordre de jeu).
  function endOfTurn(state, order, log) {
    for (const seat of order) {
      const mon = activeOf(state, seat);
      if (mon.hp === 0) continue;
      if (mon.status === "burn" || mon.status === "poison") {
        const amount = Math.min(
          mon.hp,
          Math.max(1, Math.floor(mon.stats.hp / 8)),
        );
        mon.hp -= amount;
        log({ type: "residual", seat, cause: mon.status, amount });
        if (mon.hp === 0) {
          log({ type: "faint", seat });
          continue;
        }
      }
      if (mon.volatile.leechSeed) {
        const foe = activeOf(state, 1 - seat);
        if (foe.hp === 0) continue;
        const amount = Math.min(
          mon.hp,
          Math.max(1, Math.floor(mon.stats.hp / 8)),
        );
        mon.hp -= amount;
        foe.hp = Math.min(foe.stats.hp, foe.hp + amount);
        log({ type: "drain", seat, amount });
        if (mon.hp === 0) log({ type: "faint", seat });
      }
    }
  }

  function sideDefeated(state, seat) {
    return state.sides[seat].team.every((mon) => mon.hp === 0);
  }

  function finishTurn(state, log) {
    state.turn++;
    const defeated = [0, 1].filter((seat) => sideDefeated(state, seat));
    if (defeated.length) {
      state.phase = "over";
      // Les deux équipes tombent en même temps : match nul.
      state.winner = defeated.length === 2 ? null : 1 - defeated[0];
      log(
        defeated.length === 2
          ? { type: "draw" }
          : { type: "win", seat: state.winner },
      );
      return;
    }
    state.phase = [0, 1].some((seat) => needsReplacement(state, seat))
      ? "replace"
      : "choose";
  }

  // ---------- Textes ----------

  const statNames = {
    atk: "l’Attaque",
    def: "la Défense",
    spa: "l’Attaque Spé.",
    spd: "la Défense Spé.",
    spe: "la Vitesse",
    acc: "la Précision",
    eva: "l’Esquive",
  };

  // viewer : la place du joueur qui lit (0 ou 1), ou null pour un texte neutre.
  function describe(event, state, viewer = null) {
    const foe = viewer !== null && event.seat !== viewer;
    const monName = (seat, species) => {
      const id =
        species || event.view?.[seat]?.species || activeOf(state, seat).species;
      return (
        D.species[id].name +
        (viewer !== null && seat !== viewer ? " adverse" : "")
      );
    };
    const who =
      event.seat === undefined ? "" : monName(event.seat, event.species);
    const of = (name) =>
      (/^[aeiouyéèêàâîôûAEIOUYÉÈÊÀÂÎÔÛ]/.test(name) ? "d’" : "de ") + name;
    const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
    switch (event.type) {
      case "switch-in":
        return viewer === null
          ? `${who} entre en jeu !`
          : foe
            ? `Le dresseur adverse envoie ${D.species[event.species].name} !`
            : `En avant, ${who} !`;
      case "withdraw":
        return viewer === null
          ? `${who} revient.`
          : foe
            ? `Le dresseur adverse rappelle ${D.species[event.species].name} !`
            : `Reviens, ${who} !`;
      case "move":
        return `${who} utilise ${D.moves[event.move].name} !`;
      case "no-pp":
        return `${who} n’a plus de capacité !`;
      case "protect":
      case "protected":
        return `${who} se protège !`;
      case "fail":
        return "Mais cela échoue !";
      case "immune":
        return `Ça n’affecte pas ${who}…`;
      case "miss":
        return `${who} évite l’attaque !`;
      case "crit":
        return "Coup critique !";
      case "damage":
        return null; // La jauge descend, sans texte.
      case "effective":
        return "C’est super efficace !";
      case "not-effective":
        return "Ce n’est pas très efficace…";
      case "recoil":
        return `${who} subit le contrecoup !`;
      case "faint":
        return `${who} est K.O. !`;
      case "asleep":
        return `${who} dort profondément.`;
      case "wake":
        return `${who} se réveille !`;
      case "flinch":
        return `${who} a peur et ne peut pas attaquer !`;
      case "fully-paralyzed":
        return `${who} est paralysé ! Il ne peut pas attaquer !`;
      case "status":
        return {
          paralysis: `${who} est paralysé ! Il aura du mal à attaquer !`,
          burn: `${who} est brûlé !`,
          poison: `${who} est empoisonné !`,
          sleep: `${who} s’endort !`,
        }[event.status];
      case "already-status":
        return {
          paralysis: `${who} est déjà paralysé !`,
          burn: `${who} est déjà brûlé !`,
          poison: `${who} est déjà empoisonné !`,
          sleep: `${who} dort déjà !`,
        }[event.status];
      case "residual":
        return event.cause === "burn"
          ? `${who} souffre de sa brûlure !`
          : `${who} souffre du poison !`;
      case "seeded":
        return `${who} est infecté !`;
      case "drain":
        return `Vampigraine draine l’énergie ${of(who)} !`;
      case "ability":
        return `${capital(D.abilityNames[event.ability])} ${of(who)} agit !`;
      case "stat": {
        const stat = `${capital(statNames[event.stat])} ${of(who)}`;
        const amount = Math.abs(event.change) >= 2 ? " beaucoup" : "";
        return event.change > 0
          ? `${stat}${amount} augmente !`
          : `${stat}${amount} baisse !`;
      }
      case "stat-limit":
        return `${capital(statNames[event.stat])} ${of(who)} ne peut plus ${event.change > 0 ? "augmenter" : "baisser"} !`;
      case "forfeit":
        return viewer === null
          ? "Un dresseur abandonne le combat."
          : foe
            ? "Ton adversaire abandonne le combat."
            : "Tu as abandonné le combat.";
      case "win":
        return viewer === null
          ? "Le combat est terminé."
          : foe
            ? "Ton adversaire remporte le duel."
            : "Tu remportes le duel !";
      case "draw":
        return "Match nul !";
      default:
        return null;
    }
  }

  // Le texte d'en-tête quand c'est au joueur de choisir.
  function prompt(state, seat) {
    if (state.phase === "replace" && needsReplacement(state, seat))
      return "Quel Pokémon envoyer ?";
    return `Que doit faire ${nameOf(activeOf(state, seat))} ?`;
  }

  const engine = {
    LEVEL,
    computeStats,
    createBattle,
    availableActions,
    validateChoice,
    needsReplacement,
    resolveTurn,
    forfeit,
    describe,
    prompt,
    effectiveness,
    activeOf,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
  else root.DuelEngine = engine;
})(typeof globalThis !== "undefined" ? globalThis : this);
