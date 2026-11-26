/**
 * Moteur de combat DexVault, règles de quatrième génération.
 *
 * Fonctionnement d'un tour, comme sur DS :
 *   1. chaque joueur choisit en secret (attaque ou changement) ;
 *   2. quand les deux choix sont là, resolveTurn() décide de l'ordre
 *      (changement d'abord, puis priorité, puis Vitesse, puis tirage au sort) ;
 *   3. le résultat est une liste d'événements à jouer un par un à l'écran
 *      (describe() donne le texte en français, du point de vue de chaque joueur) ;
 *   4. si un Pokémon est K.O., son dresseur choisit le remplaçant (phase « replace »).
 *
 * Les capacités sont décrites par des données (pokedex.js) : puissance,
 * précision, statut infligé, peur, plusieurs coups, vol de PV, contrecoup,
 * statistiques modifiées, soin, et une règle « special » pour les cas à part
 * (Morphing, Repos, Gigotage, Croc Fatal…). Les talents utiles en combat sont
 * gérés ici ; les autres n'ont pas d'effet.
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
  const MAJOR = ["paralysis", "sleep", "burn", "poison", "freeze"];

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

  function freshVolatile() {
    return {
      protectStreak: 0,
      protected: false,
      flinch: false,
      leechSeed: false,
      confusion: 0,
      trap: 0,
      recharge: false,
      focus: false,
      flashFire: false,
      transformed: null,
      activeTurns: 0,
      hitBy: null,
    };
  }

  // Une entrée d'équipe : "pikachu", ou { species, moves } (tests, réglages),
  // ou un Pokémon de L'Aventure qui garde ses blessures d'un combat à l'autre :
  // { species, level, moves, hp, status, sleepTurns, pp: [PP restants par capacité] }.
  function createMon(entry, level = LEVEL) {
    const id = typeof entry === "string" ? entry : entry?.species;
    const sp = D.species[id];
    if (!sp) throw new Error("Pokémon inconnu : " + id);
    const own = typeof entry === "object" ? entry : {};
    if (own.level !== undefined) level = own.level;
    if (!Number.isInteger(level) || level < 1 || level > 100)
      throw new Error("Niveau invalide : " + level);
    const stats = computeStats(sp.base, level);
    const list = own.moves || sp.moves;
    if (!Array.isArray(list) || list.length < 1 || list.length > 4)
      throw new Error("Il faut de 1 à 4 capacités.");
    for (const move of list)
      if (!D.moves[move] || move === "struggle")
        throw new Error("Capacité inconnue : " + move);
    const hp = own.hp === undefined ? stats.hp : own.hp;
    if (!Number.isInteger(hp) || hp < 0 || hp > stats.hp)
      throw new Error("PV invalides : " + hp);
    const status = own.status || null;
    if (status !== null && !MAJOR.includes(status))
      throw new Error("Statut inconnu : " + status);
    const pp = list.map((move, i) => {
      const max = D.moves[move].pp;
      const left = own.pp ? own.pp[i] : max;
      if (!Number.isInteger(left) || left < 0 || left > max)
        throw new Error("PP invalides : " + move);
      return left;
    });
    return {
      species: id,
      level,
      stats,
      types: sp.types.slice(),
      ability: sp.ability,
      hp,
      status: hp > 0 ? status : null,
      sleepTurns:
        status === "sleep" && hp > 0
          ? Math.min(Math.max(own.sleepTurns ?? 2, 1), 4)
          : 0,
      moves: list.map((move, i) => ({ id: move, pp: pp[i] })),
      stages: freshStages(),
      volatile: freshVolatile(),
    };
  }

  // teams : [["eevee", "pikachu"], ["squirtle", "gengar"]], de 1 à 6 Pokémon chacun.
  // Le premier Pokémon encore debout entre en jeu.
  function createBattle(teams, options = {}) {
    if (!Array.isArray(teams) || teams.length !== 2)
      throw new Error("Il faut deux équipes.");
    for (const team of teams)
      if (!Array.isArray(team) || team.length < 1 || team.length > 6)
        throw new Error("Une équipe compte de 1 à 6 Pokémon.");
    const sides = teams.map((team) => {
      const mons = team.map((entry) =>
        createMon(entry, options.level || LEVEL),
      );
      const active = mons.findIndex((mon) => mon.hp > 0);
      if (active < 0) throw new Error("Aucun Pokémon n'est apte à combattre.");
      return { active, team: mons };
    });
    return { version: 2, turn: 1, phase: "choose", winner: null, sides };
  }

  // ---------- Petits outils ----------

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const activeOf = (state, seat) =>
    state.sides[seat].team[state.sides[seat].active];
  const nameOf = (mon) => D.species[mon.species].name;
  const typesOf = (mon) => mon.types || D.species[mon.species].types;
  const abilityOf = (mon) =>
    mon.ability === undefined ? D.species[mon.species].ability : mon.ability;
  const hasType = (mon, type) => typesOf(mon).includes(type);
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
        sprite: mon.volatile.transformed || mon.species,
        hp: mon.hp,
        maxHp: mon.stats.hp,
        status: mon.status,
      };
    });
  }

  // ---------- Choix possibles ----------

  function trapped(mon) {
    return mon.hp > 0 && mon.volatile.trap > 0;
  }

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
      // Pris au piège (Ligotage, Danse Flammes…) : pas de changement possible.
      switches: trapped(mon) ? [] : switches,
      struggle: !hasPP(mon),
      mustReplace: false,
      trapped: trapped(mon),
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
    if (choice.type === "switch") {
      if (actions.trapped) return "Ton Pokémon est pris au piège !";
      return actions.switches.includes(choice.to)
        ? null
        : "Ce Pokémon ne peut pas entrer en jeu.";
    }
    return "Action inconnue.";
  }

  // ---------- Début du combat ----------

  // Entrée en jeu des deux premiers Pokémon (l'adversaire d'abord, comme sur
  // console) et talents d'entrée (Intimidation).
  function start(state) {
    const next = clone(state);
    const events = [];
    const log = (event) => events.push({ ...event, view: snapshot(next) });
    for (const seat of [1, 0])
      log({
        type: "switch-in",
        seat,
        species: activeOf(next, seat).species,
      });
    for (const seat of [0, 1]) onEntry(next, seat, log);
    return { state: next, events };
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
      volatile.hitBy = null;
    }

    const order = actionOrder(next, choices, rng);
    const turn = { choices, order, acted: [false, false] };
    for (let index = 0; index < order.length; index++) {
      const seat = order[index];
      const choice = choices[seat];
      turn.acted[seat] = true;
      if (choice.type === "switch") {
        switchIn(next, seat, choice.to, log, true);
        continue;
      }
      const user = activeOf(next, seat);
      if (user.hp === 0) continue; // K.O. avant d'agir : l'attaque est annulée.
      const isLast = index === order.length - 1;
      useMove(next, seat, choice, rng, log, isLast, turn);
      if (sideDefeated(next, 1 - seat) || sideDefeated(next, seat)) break;
    }

    endOfTurn(next, order, rng, log);
    for (const seat of [0, 1]) activeOf(next, seat).volatile.activeTurns++;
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
    // Statistiques, confusion, Vampigraine, piège et Morphing s'arrêtent ;
    // les statuts (paralysie, sommeil…) restent.
    resetOnLeave(leaving);
    side.active = to;
    log({ type: "switch-in", seat, species: side.team[to].species });
    onEntry(state, seat, log);
  }

  function resetOnLeave(mon) {
    mon.stages = freshStages();
    if (mon.volatile.transformed) {
      const sp = D.species[mon.species];
      const hp = mon.stats.hp;
      mon.stats = { ...computeStats(sp.base, mon.level), hp };
      mon.types = sp.types.slice();
      mon.ability = sp.ability;
      mon.moves = mon.original;
      delete mon.original;
    }
    mon.volatile = freshVolatile();
  }

  // Talents qui agissent à l'entrée en jeu.
  function onEntry(state, seat, log) {
    const mon = activeOf(state, seat);
    const foe = activeOf(state, 1 - seat);
    if (mon.hp === 0 || foe.hp === 0) return;
    if (abilityOf(mon) === "intimidate") {
      log({ type: "ability", seat, ability: "intimidate" });
      lowerStat(foe, 1 - seat, "atk", -1, log, false);
    }
  }

  // ---------- Une capacité ----------

  function useMove(state, seat, choice, rng, log, isLast, turn) {
    const user = activeOf(state, seat);
    const foeSeat = 1 - seat;
    const target = activeOf(state, foeSeat);
    const move = moveOf(state, seat, choice);

    if (move.special !== "protect") user.volatile.protectStreak = 0;
    if (!canAct(user, seat, rng, log)) return;

    // Pression (talent adverse) : la capacité coûte 2 PP.
    if (move.id === "struggle") log({ type: "no-pp", seat });
    else {
      const slot = user.moves[choice.slot];
      slot.pp = Math.max(
        0,
        slot.pp - (abilityOf(target) === "pressure" ? 2 : 1),
      );
    }
    log({ type: "move", seat, move: move.id });

    if (confusedHit(user, seat, rng, log)) return;

    // Capacités sans cible ou sur le lanceur.
    if (selfMove(state, seat, move, rng, log, isLast)) {
      if (move.special === "selfdestruct") faintSelf(user, seat, log);
      return;
    }

    if (target.hp === 0) {
      log({ type: "fail", seat });
      return;
    }

    // Feinte ne marche que contre un Pokémon qui se protège (4e génération).
    let brokeProtect = false;
    if (target.volatile.protected) {
      if (move.special === "feint") {
        brokeProtect = true;
        target.volatile.protected = false;
        log({ type: "feint", seat: foeSeat });
      } else {
        log({ type: "protected", seat: foeSeat });
        if (move.special === "selfdestruct") faintSelf(user, seat, log);
        if (move.special === "crash") crash(user, seat, move, target, rng, log);
        return;
      }
    }

    // Conditions particulières.
    if (
      (move.special === "fake-out" && user.volatile.activeTurns > 0) ||
      (move.special === "dream-eater" && target.status !== "sleep") ||
      (move.special === "sucker-punch" &&
        !suckerPunchWorks(state, foeSeat, turn)) ||
      (move.special === "feint" && !brokeProtect)
    ) {
      log({ type: "fail", seat });
      return;
    }

    // Immunités : types (capacités offensives, et Cage-Éclair) et talents.
    const typeFactor = effectiveness(move.type, target);
    const statusMove = move.category === "status";
    const respectsTypes =
      !statusMove || (move.type === "electric" && move.ailment);
    if (typeFactor === 0 && respectsTypes) {
      log({ type: "immune", seat: foeSeat });
      if (move.special === "selfdestruct") faintSelf(user, seat, log);
      if (move.special === "crash") crash(user, seat, move, target, rng, log);
      return;
    }
    if (absorbedByAbility(user, target, foeSeat, move, log)) {
      if (move.special === "selfdestruct") faintSelf(user, seat, log);
      return;
    }

    // Précision.
    if (!hits(user, target, move, rng)) {
      log({ type: "miss", seat: foeSeat, by: seat });
      if (move.special === "crash") crash(user, seat, move, target, rng, log);
      if (move.special === "selfdestruct") faintSelf(user, seat, log);
      return;
    }

    if (statusMove) {
      applyStatusMove(state, move, user, seat, target, foeSeat, rng, log);
      return;
    }

    attack(
      state,
      move,
      user,
      seat,
      target,
      foeSeat,
      typeFactor,
      rng,
      log,
      isLast,
      turn,
    );
    if (move.special === "selfdestruct") faintSelf(user, seat, log);
  }

  // Sommeil, gel, recharge, peur et paralysie peuvent empêcher d'agir.
  function canAct(user, seat, rng, log) {
    if (user.volatile.recharge) {
      user.volatile.recharge = false;
      log({ type: "recharge", seat });
      return false;
    }
    if (user.status === "sleep") {
      if (user.sleepTurns > 0) {
        user.sleepTurns--;
        log({ type: "asleep", seat });
        return false;
      }
      user.status = null;
      log({ type: "wake", seat });
    }
    if (user.status === "freeze") {
      if (chance(rng, 20)) {
        user.status = null;
        log({ type: "thaw", seat });
      } else {
        log({ type: "frozen", seat });
        return false;
      }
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

  // Confusion : une fois sur deux, le Pokémon se blesse (puissance 40, sans type).
  function confusedHit(user, seat, rng, log) {
    if (!user.volatile.confusion) return false;
    user.volatile.confusion--;
    if (!user.volatile.confusion) {
      log({ type: "confusion-end", seat });
      return false;
    }
    log({ type: "confused", seat });
    if (!chance(rng, 50)) return false;
    const attack = user.stats.atk * stageMultiplier(user.stages.atk);
    const defense = user.stats.def * stageMultiplier(user.stages.def);
    let damage =
      Math.floor(
        Math.floor(
          (Math.floor((2 * user.level) / 5 + 2) * 40 * attack) / defense,
        ) / 50,
      ) + 2;
    damage = Math.floor((damage * randomInt(rng, 85, 100)) / 100);
    user.hp = Math.max(0, user.hp - Math.max(1, damage));
    log({ type: "hurt-itself", seat });
    if (user.hp === 0) log({ type: "faint", seat });
    return true;
  }

  function faintSelf(user, seat, log) {
    if (user.hp === 0) return;
    user.hp = 0;
    log({ type: "faint", seat });
  }

  // Pied Sauté, Pied Voltige : raté, le lanceur s'écrase (moitié des dégâts prévus).
  function crash(user, seat, move, target, rng, log) {
    if (user.hp === 0) return;
    const expected = computeDamage(
      user,
      target,
      move,
      Math.max(1, effectiveness(move.type, target)),
      rng,
      {},
    ).damage;
    const lost = Math.max(
      1,
      Math.min(Math.floor(expected / 2), Math.floor(target.stats.hp / 2)),
    );
    user.hp = Math.max(0, user.hp - lost);
    log({ type: "crash", seat, amount: lost });
    if (user.hp === 0) log({ type: "faint", seat });
  }

  function suckerPunchWorks(state, foeSeat, turn) {
    const choice = turn.choices[foeSeat];
    if (turn.acted[foeSeat] || !choice || choice.type !== "move") return false;
    return moveOf(state, foeSeat, choice).category !== "status";
  }

  // Lévitation, Absorb Eau, Absorb Volt, Torche : la capacité n'a pas d'effet.
  function absorbedByAbility(user, target, foeSeat, move, log) {
    const ability = abilityOf(target);
    const heal = () => {
      const amount = Math.min(
        target.stats.hp - target.hp,
        Math.floor(target.stats.hp / 4),
      );
      target.hp += amount;
      log({ type: "ability-heal", seat: foeSeat, ability, amount });
    };
    if (
      ability === "levitate" &&
      move.type === "ground" &&
      move.category !== "status"
    ) {
      log({ type: "ability-immune", seat: foeSeat, ability });
      return true;
    }
    if (
      ability === "water-absorb" &&
      move.type === "water" &&
      move.special !== "fixed"
    ) {
      heal();
      return true;
    }
    if (
      ability === "volt-absorb" &&
      move.type === "electric" &&
      move.category !== "status"
    ) {
      heal();
      return true;
    }
    if (
      ability === "flash-fire" &&
      move.type === "fire" &&
      (move.category !== "status" || move.ailment)
    ) {
      if (target.status === "freeze") return false;
      target.volatile.flashFire = true;
      log({ type: "ability-immune", seat: foeSeat, ability });
      return true;
    }
    return false;
  }

  function hits(user, target, move, rng) {
    if (move.accuracy === null || move.accuracy === undefined) return true;
    if (move.special === "ohko") {
      if (target.level > user.level) return false;
      return (
        randomInt(rng, 1, 100) <= move.accuracy + user.level - target.level
      );
    }
    const stage = Math.max(
      -6,
      Math.min(6, user.stages.acc - target.stages.eva),
    );
    let needed = move.accuracy * accuracyMultiplier(stage);
    if (abilityOf(user) === "compound-eyes") needed *= 1.3;
    return randomInt(rng, 1, 100) <= Math.floor(needed);
  }

  // Capacités du lanceur sur lui-même (ou sur le terrain). Renvoie true si traitée.
  function selfMove(state, seat, move, rng, log, isLast) {
    const user = activeOf(state, seat);
    const foe = activeOf(state, 1 - seat);
    switch (move.special) {
      case "protect": {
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
        return true;
      }
      case "nothing":
        log({ type: "nothing", seat });
        return true;
      case "rest":
        if (
          user.hp === user.stats.hp ||
          ["insomnia", "vital-spirit"].includes(abilityOf(user))
        ) {
          log({ type: "fail", seat });
          return true;
        }
        user.hp = user.stats.hp;
        user.status = "sleep";
        user.sleepTurns = 2;
        log({ type: "rest", seat });
        return true;
      case "focus-energy":
        if (user.volatile.focus) log({ type: "fail", seat });
        else {
          user.volatile.focus = true;
          log({ type: "focus", seat });
        }
        return true;
      case "belly-drum":
        if (user.hp <= Math.floor(user.stats.hp / 2) || user.stages.atk >= 6) {
          log({ type: "fail", seat });
          return true;
        }
        user.hp -= Math.floor(user.stats.hp / 2);
        user.stages.atk = 6;
        log({ type: "belly-drum", seat });
        return true;
      case "haze":
        user.stages = freshStages();
        foe.stages = freshStages();
        log({ type: "haze", seat });
        return true;
      case "transform": {
        if (
          foe.hp === 0 ||
          foe.volatile.transformed ||
          user.volatile.transformed
        ) {
          log({ type: "fail", seat });
          return true;
        }
        // Copie types, statistiques (sauf PV), talent, modifications et capacités (5 PP).
        user.original = user.moves;
        user.moves = foe.moves.map((m) => ({
          id: m.id,
          pp: Math.min(5, D.moves[m.id].pp),
        }));
        user.stats = { ...foe.stats, hp: user.stats.hp };
        user.types = typesOf(foe).slice();
        user.ability = abilityOf(foe);
        user.stages = { ...foe.stages };
        user.volatile.transformed = foe.volatile.transformed || foe.species;
        log({ type: "transform", seat, into: user.volatile.transformed });
        return true;
      }
    }
    if (move.category === "status" && move.heal) {
      if (user.hp === user.stats.hp) {
        log({ type: "fail", seat });
        return true;
      }
      const amount = Math.min(
        user.stats.hp - user.hp,
        Math.floor((user.stats.hp * move.heal) / 100),
      );
      user.hp += amount;
      log({ type: "heal", seat, amount });
      return true;
    }
    if (
      move.category === "status" &&
      move.stats?.target === "self" &&
      !move.ailment
    ) {
      let changed = false;
      for (const [stat, change] of Object.entries(move.stats.changes))
        changed = applyStage(user, seat, stat, change, log, true) || changed;
      if (!changed)
        log({
          type: "stat-limit",
          seat,
          stat: Object.keys(move.stats.changes)[0],
          change: 1,
        });
      return true;
    }
    return false;
  }

  // Coup critique : 1/16, 1/8 (capacité à taux élevé), 1/4 avec Puissance…
  function critOdds(user, move) {
    const stage = (move.crit || 0) + (user.volatile.focus ? 2 : 0);
    return [1 / 16, 1 / 8, 1 / 4, 1 / 3, 1 / 2][Math.min(stage, 4)];
  }

  // Puissance des capacités qui dépendent de la situation.
  function powerOf(move, user, target, turn, seat) {
    const ratio = (mon) => mon.hp / mon.stats.hp;
    switch (move.special) {
      case "flail": {
        const p = Math.floor((48 * user.hp) / user.stats.hp);
        return p <= 1
          ? 200
          : p <= 4
            ? 150
            : p <= 9
              ? 100
              : p <= 16
                ? 80
                : p <= 32
                  ? 40
                  : 20;
      }
      case "magnitude":
        return turn.magnitude;
      case "gyro-ball":
        return Math.min(
          150,
          Math.floor((25 * speedOf(target)) / Math.max(1, speedOf(user))) + 1,
        );
      case "brine":
        return ratio(target) <= 0.5 ? move.power * 2 : move.power;
      case "payback":
        return turn.acted[1 - seat] ? move.power * 2 : move.power;
      case "assurance":
      case "revenge":
        return user.volatile.hitBy === 1 - seat ||
          target.volatile.hitBy === seat
          ? move.power * 2
          : move.power;
      case "wring-out":
        return Math.floor((120 * target.hp) / target.stats.hp) + 1;
      case "punishment": {
        const up = Object.values(target.stages).reduce(
          (n, s) => n + Math.max(0, s),
          0,
        );
        return Math.min(200, 60 + 20 * up);
      }
      case "wake-up-slap":
        return target.status === "sleep" ? move.power * 2 : move.power;
    }
    return move.power;
  }

  // Formule de dégâts de la quatrième génération, arrondie à chaque étape.
  function computeDamage(user, target, move, typeFactor, rng, turn, seat) {
    switch (move.special) {
      case "fixed-40":
        return { damage: 40, crit: false };
      case "fixed-20":
        return { damage: 20, crit: false };
      case "level-damage":
        return { damage: user.level, crit: false };
      case "half-hp":
        return { damage: Math.max(1, Math.floor(target.hp / 2)), crit: false };
      case "psywave":
        return {
          damage: Math.max(
            1,
            Math.floor((user.level * randomInt(rng, 50, 150)) / 100),
          ),
          crit: false,
        };
      case "endeavor":
        return { damage: Math.max(0, target.hp - user.hp), crit: false };
      case "ohko":
        return { damage: target.hp, crit: false, ohko: true };
    }

    const physical = move.category === "physical";
    const atkKey = physical ? "atk" : "spa";
    const defKey = physical ? "def" : "spd";
    const noCrit = ["shell-armor", "battle-armor"].includes(abilityOf(target));
    const crit = !noCrit && rng() < critOdds(user, move);
    // Un coup critique ignore les baisses de l'attaquant et les hausses du défenseur.
    const atkStage = crit
      ? Math.max(0, user.stages[atkKey])
      : user.stages[atkKey];
    const defStage = crit
      ? Math.min(0, target.stages[defKey])
      : target.stages[defKey];
    let attack = Math.floor(user.stats[atkKey] * stageMultiplier(atkStage));
    let defense = Math.floor(target.stats[defKey] * stageMultiplier(defStage));
    if (physical && abilityOf(user) === "guts" && user.status)
      attack = Math.floor(attack * 1.5);
    if (move.special === "selfdestruct")
      defense = Math.max(1, Math.floor(defense / 2));

    let power = powerOf(
      move,
      user,
      target,
      turn || { acted: [false, false] },
      seat,
    );
    const pinch = {
      overgrow: "grass",
      blaze: "fire",
      torrent: "water",
      swarm: "bug",
    }[abilityOf(user)];
    if (pinch === move.type && user.hp <= Math.floor(user.stats.hp / 3))
      power = Math.floor(power * 1.5);
    if (move.type === "fire" && user.volatile.flashFire)
      power = Math.floor(power * 1.5);
    if (
      abilityOf(target) === "thick-fat" &&
      (move.type === "fire" || move.type === "ice")
    )
      power = Math.floor(power / 2);

    let damage = Math.floor(
      Math.floor(
        (Math.floor((2 * user.level) / 5 + 2) * power * attack) / defense,
      ) / 50,
    );
    if (physical && user.status === "burn" && abilityOf(user) !== "guts")
      damage = Math.floor(damage / 2);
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

  // Nombre de coups : 2 à 5 (2 et 3 souvent, 4 et 5 plus rarement), ou fixe.
  function hitCount(move, rng) {
    if (!move.hits) return 1;
    const [min, max] = move.hits;
    if (min === max) return min;
    const roll = rng();
    return roll < 0.375 ? 2 : roll < 0.75 ? 3 : roll < 0.875 ? 4 : 5;
  }

  function attack(
    state,
    move,
    user,
    seat,
    target,
    foeSeat,
    typeFactor,
    rng,
    log,
    isLast,
    turn,
  ) {
    if (move.special === "magnitude") {
      const roll = randomInt(rng, 1, 100);
      const table = [
        [5, 4, 10],
        [15, 5, 30],
        [35, 6, 50],
        [65, 7, 70],
        [85, 8, 90],
        [95, 9, 110],
        [100, 10, 150],
      ];
      const [, level, power] = table.find(([limit]) => roll <= limit);
      turn.magnitude = power;
      log({ type: "magnitude", seat, level });
    }
    if (move.special === "ohko") {
      if (abilityOf(target) === "sturdy") {
        log({ type: "ability-immune", seat: foeSeat, ability: "sturdy" });
        return;
      }
    }
    const count = hitCount(move, rng);
    let total = 0;
    let done = 0;
    for (let i = 0; i < count && target.hp > 0 && user.hp > 0; i++) {
      const hit = computeDamage(
        user,
        target,
        move,
        typeFactor,
        rng,
        turn,
        seat,
      );
      let dealt = Math.min(hit.damage, target.hp);
      // Faux-Chage laisse toujours au moins 1 PV.
      if (move.special === "false-swipe" && dealt >= target.hp)
        dealt = target.hp - 1;
      if (move.special === "endeavor" && dealt === 0) {
        log({ type: "fail", seat });
        return;
      }
      target.hp -= dealt;
      total += dealt;
      done++;
      target.volatile.hitBy = seat;
      if (hit.crit) log({ type: "crit", seat: foeSeat });
      log({
        type: "damage",
        seat: foeSeat,
        amount: dealt,
        factor: typeFactor,
        crit: hit.crit,
      });
      if (hit.ohko) log({ type: "ohko", seat: foeSeat });
      contactAbility(user, seat, target, foeSeat, move, rng, log);
    }
    if (move.hits && done > 1)
      log({ type: "hits", seat: foeSeat, count: done });
    if (
      !move.special ||
      ![
        "fixed-40",
        "fixed-20",
        "level-damage",
        "half-hp",
        "psywave",
        "endeavor",
        "ohko",
      ].includes(move.special)
    ) {
      if (typeFactor > 1)
        log({ type: "effective", seat: foeSeat, value: typeFactor });
      if (typeFactor < 1)
        log({ type: "not-effective", seat: foeSeat, value: typeFactor });
    }

    // Un Pokémon gelé touché par une capacité Feu dégèle.
    if (target.status === "freeze" && move.type === "fire" && target.hp > 0) {
      target.status = null;
      log({ type: "thaw", seat: foeSeat });
    }
    if (
      move.special === "wake-up-slap" &&
      target.status === "sleep" &&
      target.hp > 0
    ) {
      target.status = null;
      log({ type: "wake", seat: foeSeat });
    }

    // Vol de PV (Méga-Sangsue, Dévorêve) ou contrecoup (Damoclès, Lutte).
    if (move.drain > 0 && total > 0 && user.hp > 0) {
      const amount = Math.min(
        user.stats.hp - user.hp,
        Math.max(1, Math.floor((total * move.drain) / 100)),
      );
      user.hp += amount;
      log({ type: "drain-hp", seat: foeSeat, by: seat, amount });
    }
    if (
      move.drain < 0 &&
      total > 0 &&
      user.hp > 0 &&
      (abilityOf(user) !== "rock-head" || move.id === "struggle")
    ) {
      const recoil = Math.max(1, Math.floor((total * -move.drain) / 100));
      user.hp = Math.max(0, user.hp - recoil);
      log({ type: "recoil", seat, amount: recoil });
    }

    // Effets secondaires (Écran Poudre les bloque, sauf sur le lanceur).
    const shielded = abilityOf(target) === "shield-dust";
    if (target.hp > 0 && !shielded) {
      if (move.ailment && chance(rng, move.ailment.chance)) {
        const status =
          move.ailment.status === "tri-attack"
            ? ["burn", "freeze", "paralysis"][randomInt(rng, 0, 2)]
            : move.ailment.status;
        inflict(target, foeSeat, status, rng, log, true, seat);
      }
      if (
        move.flinch &&
        !isLast &&
        abilityOf(target) !== "inner-focus" &&
        chance(rng, move.flinch)
      )
        target.volatile.flinch = true;
    }
    if (
      move.stats &&
      (move.stats.target === "self" ? user.hp > 0 : target.hp > 0 && !shielded)
    ) {
      if (chance(rng, move.stats.chance)) {
        const who =
          move.stats.target === "self" ? [user, seat] : [target, foeSeat];
        for (const [stat, change] of Object.entries(move.stats.changes))
          if (change > 0 || who[0] === user)
            applyStage(who[0], who[1], stat, change, log, true);
          else lowerStat(who[0], who[1], stat, change, log, true);
      }
    }
    if (move.special === "rapid-spin" && user.hp > 0) {
      user.volatile.leechSeed = false;
      user.volatile.trap = 0;
    }
    if (move.special === "recharge" && user.hp > 0)
      user.volatile.recharge = true;

    if (target.hp === 0) log({ type: "faint", seat: foeSeat });
    if (user.hp === 0) log({ type: "faint", seat });
  }

  // Talents déclenchés par une capacité de contact.
  function contactAbility(user, seat, target, foeSeat, move, rng, log) {
    if (!move.contact || user.hp === 0 || user.status || !chance(rng, 30))
      return;
    const ability = abilityOf(target);
    const status = {
      static: "paralysis",
      "poison-point": "poison",
      "flame-body": "burn",
      "effect-spore": ["sleep", "paralysis", "poison"][randomInt(rng, 0, 2)],
    }[ability];
    if (!status) return;
    log({ type: "ability", seat: foeSeat, ability });
    inflict(user, seat, status, rng, log, true);
  }

  function applyStatusMove(state, move, user, seat, target, foeSeat, rng, log) {
    if (move.special === "swagger") {
      const [stat, change] = Object.entries(
        move.stats?.changes || { atk: 2 },
      )[0];
      applyStage(target, foeSeat, stat, change, log, true);
      inflict(target, foeSeat, "confusion", rng, log, false, seat);
      return;
    }
    if (move.ailment) {
      inflict(target, foeSeat, move.ailment.status, rng, log, false, seat);
      return;
    }
    if (move.stats) {
      let changed = false;
      for (const [stat, change] of Object.entries(move.stats.changes))
        changed =
          lowerStat(target, foeSeat, stat, change, log, false) || changed;
      return;
    }
    log({ type: "fail", seat });
  }

  // Statut ou état infligé. silent : effet secondaire, qui ne dit rien s'il ne prend pas.
  function inflict(mon, seat, status, rng, log, silent, bySeat) {
    const types = typesOf(mon);
    const ability = abilityOf(mon);
    const fail = (kind = "fail") => {
      if (!silent) log({ type: kind, seat, status });
      return false;
    };
    if (mon.hp === 0) return false;
    if (status === "confusion") {
      if (mon.volatile.confusion) return fail("already-status");
      if (ability === "own-tempo")
        return silent
          ? false
          : (log({ type: "ability-immune", seat, ability }), false);
      mon.volatile.confusion = randomInt(rng, 2, 5); // 1 à 4 tours de confusion
      log({ type: "status", seat, status });
      return true;
    }
    if (status === "leech-seed") {
      if (mon.volatile.leechSeed || types.includes("grass")) return fail();
      mon.volatile.leechSeed = true;
      log({ type: "seeded", seat });
      return true;
    }
    if (status === "trap") {
      if (mon.volatile.trap) return false;
      mon.volatile.trap = randomInt(rng, 2, 5);
      log({ type: "trapped", seat });
      return true;
    }
    const immune =
      (status === "burn" && types.includes("fire")) ||
      (status === "freeze" && types.includes("ice")) ||
      (status === "poison" &&
        (types.includes("poison") || types.includes("steel"))) ||
      (status === "paralysis" && ability === "limber") ||
      (status === "sleep" && ["insomnia", "vital-spirit"].includes(ability)) ||
      (status === "poison" && ability === "immunity");
    if (mon.status)
      return fail(mon.status === status ? "already-status" : "fail");
    if (immune) return fail();
    mon.status = status;
    if (status === "sleep") {
      // Endormi de 1 à 4 tours (moitié avec Matinal) ; au réveil, il agit dans le même tour.
      mon.sleepTurns = randomInt(rng, 1, 4);
      if (ability === "early-bird")
        mon.sleepTurns = Math.floor(mon.sleepTurns / 2);
    }
    log({ type: "status", seat, status });
    return true;
  }

  // Baisse infligée par l'adversaire : Corps Sain, Hyper Cutter et Regard Vif protègent.
  function lowerStat(mon, seat, stat, change, log, silent) {
    const ability = abilityOf(mon);
    if (change < 0 && mon.hp > 0) {
      const blocked =
        ["clear-body", "white-smoke"].includes(ability) ||
        (ability === "hyper-cutter" && stat === "atk") ||
        (ability === "keen-eye" && stat === "acc");
      if (blocked) {
        if (!silent) log({ type: "ability-immune", seat, ability });
        return false;
      }
    }
    return applyStage(mon, seat, stat, change, log, silent);
  }

  function applyStage(mon, seat, stat, change, log, silent = false) {
    if (mon.hp === 0) return false;
    const before = mon.stages[stat];
    const after = Math.max(-6, Math.min(6, before + change));
    if (after === before) {
      if (!silent) log({ type: "stat-limit", seat, stat, change });
      return false;
    }
    mon.stages[stat] = after;
    log({ type: "stat", seat, stat, change: after - before });
    return true;
  }

  // Fin du tour (dans l'ordre de jeu) : Vampigraine, brûlure, poison, piège, Mue.
  function endOfTurn(state, order, rng, log) {
    const eighth = (mon) => Math.max(1, Math.floor(mon.stats.hp / 8));
    for (const seat of order) {
      const mon = activeOf(state, seat);
      if (mon.hp === 0) continue;
      if (mon.volatile.leechSeed) {
        const foe = activeOf(state, 1 - seat);
        if (foe.hp > 0) {
          const amount = Math.min(mon.hp, eighth(mon));
          mon.hp -= amount;
          foe.hp = Math.min(foe.stats.hp, foe.hp + amount);
          log({ type: "drain", seat, amount });
          if (mon.hp === 0) {
            log({ type: "faint", seat });
            continue;
          }
        }
      }
      if (mon.status === "burn" || mon.status === "poison") {
        const amount = Math.min(mon.hp, eighth(mon));
        mon.hp -= amount;
        log({ type: "residual", seat, cause: mon.status, amount });
        if (mon.hp === 0) {
          log({ type: "faint", seat });
          continue;
        }
      }
      if (mon.volatile.trap) {
        mon.volatile.trap--;
        if (mon.volatile.trap === 0) log({ type: "trap-end", seat });
        else {
          const amount = Math.min(
            mon.hp,
            Math.max(1, Math.floor(mon.stats.hp / 16)),
          );
          mon.hp -= amount;
          log({ type: "trap-damage", seat, amount });
          if (mon.hp === 0) {
            log({ type: "faint", seat });
            continue;
          }
        }
      }
      if (abilityOf(mon) === "shed-skin" && mon.status && chance(rng, 30)) {
        mon.status = null;
        log({ type: "ability-cure", seat, ability: "shed-skin" });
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
    const ability = () => D.abilityNames[event.ability] || event.ability;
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
      case "feint":
        return `${who} n’est plus protégé !`;
      case "fail":
        return "Mais cela échoue !";
      case "nothing":
        return "Mais rien ne se passe !";
      case "immune":
        return `Ça n’affecte pas ${who}…`;
      case "miss":
        return `${who} évite l’attaque !`;
      case "crit":
        return "Coup critique !";
      case "damage":
        return null; // La jauge descend, sans texte.
      case "hits":
        return `Touché ${event.count} fois !`;
      case "effective":
        return "C’est super efficace !";
      case "not-effective":
        return "Ce n’est pas très efficace…";
      case "ohko":
        return "K.O. en un coup !";
      case "magnitude":
        return `Ampleur ${event.level} !`;
      case "recoil":
        return `${who} subit le contrecoup !`;
      case "crash":
        return `${who} s’écrase par terre !`;
      case "drain-hp":
        return `${monName(event.seat)} se fait voler son énergie !`;
      case "faint":
        return `${who} est K.O. !`;
      case "recharge":
        return `${who} doit se reposer !`;
      case "asleep":
        return `${who} dort profondément.`;
      case "wake":
        return `${who} se réveille !`;
      case "frozen":
        return `${who} est gelé !`;
      case "thaw":
        return `${who} dégèle !`;
      case "confused":
        return `${who} est confus !`;
      case "confusion-end":
        return `${who} n’est plus confus !`;
      case "hurt-itself":
        return "Il se blesse dans sa confusion !";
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
          freeze: `${who} est gelé !`,
          confusion: `${who} devient confus !`,
        }[event.status];
      case "already-status":
        return {
          paralysis: `${who} est déjà paralysé !`,
          burn: `${who} est déjà brûlé !`,
          poison: `${who} est déjà empoisonné !`,
          sleep: `${who} dort déjà !`,
          freeze: `${who} est déjà gelé !`,
          confusion: `${who} est déjà confus !`,
        }[event.status];
      case "residual":
        return event.cause === "burn"
          ? `${who} souffre de sa brûlure !`
          : `${who} souffre du poison !`;
      case "seeded":
        return `${who} est infecté !`;
      case "drain":
        return `Vampigraine draine l’énergie ${of(who)} !`;
      case "trapped":
        return `${who} est pris au piège !`;
      case "trap-damage":
        return `${who} est blessé par le piège !`;
      case "trap-end":
        return `${who} se libère !`;
      case "rest":
        return `${who} s’endort et récupère tous ses PV !`;
      case "heal":
        return `${who} récupère des PV !`;
      case "focus":
        return `${who} se concentre !`;
      case "belly-drum":
        return `${who} sacrifie des PV et monte son Attaque au maximum !`;
      case "haze":
        return "Les changements de statistiques ont été annulés !";
      case "transform":
        return `${who} se transforme en ${D.species[event.into].name} !`;
      case "ability":
        return `${capital(ability())} ${of(who)} agit !`;
      case "ability-immune":
        return `${capital(ability())} ${of(who)} le protège !`;
      case "ability-heal":
        return `${capital(ability())} ${of(who)} lui rend des PV !`;
      case "ability-cure":
        return `${capital(ability())} ${of(who)} soigne son statut !`;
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
    MAJOR,
    computeStats,
    createBattle,
    start,
    availableActions,
    validateChoice,
    needsReplacement,
    resolveTurn,
    forfeit,
    describe,
    prompt,
    effectiveness,
    activeOf,
    typesOf,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
  else root.DuelEngine = engine;
})(typeof globalThis !== "undefined" ? globalThis : this);
