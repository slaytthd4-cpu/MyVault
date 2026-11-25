// Duels entre amis (migration 012, /api/duels, docs/COMBATS.md étape 4).
//
// Le serveur est l'arbitre : il garde l'état complet du combat (équipes,
// choix secrets), le fait avancer avec le même moteur que l'entraînement
// (dist/js/duel/engine.js) et n'envoie à chaque joueur que sa propre vue :
// son équipe complète, et seulement le Pokémon adverse en jeu.
//
// Déroulé : invitation (5 min) → choix des équipes en secret (2 min) →
// combat, 2 min par tour → fin (K.O., abandon ou temps écoulé) → revanche.
// Les délais sont vérifiés à chaque lecture : le joueur absent perd.
const { HttpError } = require("./security.cjs");
const { collectionTransaction } = require("./collection.cjs");
const E = require("../dist/js/duel/engine.js");
const D = require("../dist/js/duel/data.js");

const TEAM_SIZE = 3;
const INVITE_MS = 5 * 60 * 1000;
const TURN_MS = 2 * 60 * 1000;
const OPEN = ["invited", "teams", "battle"];
const uuid = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);

function duelId(value) {
  if (!uuid(value)) throw new HttpError(404, "Duel introuvable.");
  return value;
}

const conflict = (message) => new HttpError(409, message);

// ---------- Règles (sans base de données, testables seules) ----------

function freshState(now) {
  return {
    v: 1,
    teams: [null, null],
    battle: null,
    choices: [null, null],
    round: 0,
    events: [],
    deadline: now + INVITE_MS,
    winner: null,
    reason: null,
    rematchId: null,
  };
}

// Place du joueur : 0 pour celui qui défie, 1 pour l'ami défié.
function seatOf(row, me) {
  if (row.challenger_id === me) return 0;
  if (row.opponent_id === me) return 1;
  throw new HttpError(404, "Duel introuvable.");
}

// Les joueurs dont on attend une action (choix de l'équipe ou du tour).
function awaited(row) {
  const s = row.state;
  if (row.status === "teams") return [0, 1].filter((seat) => !s.teams[seat]);
  if (row.status !== "battle") return [];
  return [0, 1].filter(
    (seat) =>
      !s.choices[seat] &&
      (s.battle.phase === "choose" || E.needsReplacement(s.battle, seat)),
  );
}

function finish(row, winner, reason, events = []) {
  const s = row.state;
  row.status = "over";
  s.winner = winner;
  s.reason = reason;
  s.deadline = null;
  s.choices = [null, null];
  s.round++;
  s.events = events;
}

// Temps écoulé : l'invitation expire ; un joueur qui n'a pas choisi perd.
function applyTimeout(row, now) {
  const s = row.state;
  // Combat commencé avec l'ancien moteur (6 Pokémon) : clos sans vainqueur.
  if (row.status === "battle" && s.battle && s.battle.version !== 2) {
    finish(row, null, "update");
    return true;
  }
  if (!OPEN.includes(row.status) || !s.deadline || now < s.deadline)
    return false;
  if (row.status === "invited") {
    row.status = "expired";
    s.deadline = null;
    return true;
  }
  const late = awaited(row);
  if (row.status === "teams" && late.length === 2) {
    row.status = "expired";
    s.deadline = null;
    return true;
  }
  if (late.length === 1) finish(row, 1 - late[0], "timeout");
  else if (late.length === 2) finish(row, null, "timeout");
  else s.deadline = now + TURN_MS; // ne devrait pas arriver : on relance le délai
  return true;
}

function validTeam(team) {
  return (
    Array.isArray(team) &&
    team.length === TEAM_SIZE &&
    new Set(team).size === TEAM_SIZE &&
    team.every((id) => typeof id === "string" && Object.hasOwn(D.species, id))
  );
}

function validChoice(choice) {
  if (!choice || typeof choice !== "object" || Array.isArray(choice))
    return null;
  if (choice.type === "move" && Number.isInteger(choice.slot))
    return { type: "move", slot: choice.slot };
  if (choice.type === "switch" && Number.isInteger(choice.to))
    return { type: "switch", to: choice.to };
  return null;
}

// Applique l'action d'un joueur. Modifie row (status, state) ; renvoie
// { notify } si l'autre joueur doit être prévenu.
function play(row, seat, body, now, random = Math.random) {
  const s = row.state;
  const action = body?.action;
  if (action === "accept" || action === "decline") {
    if (row.status !== "invited")
      throw conflict("Cette invitation n’est plus valable.");
    if (seat !== 1) throw conflict("C’est à ton ami de répondre.");
    if (action === "decline") {
      row.status = "declined";
      s.deadline = null;
      return {};
    }
    row.status = "teams";
    s.deadline = now + TURN_MS;
    return {};
  }
  if (action === "cancel") {
    if (row.status !== "invited" || seat !== 0)
      throw conflict("Cette invitation n’est plus valable.");
    row.status = "cancelled";
    s.deadline = null;
    return {};
  }
  if (action === "team") {
    if (row.status !== "teams")
      throw conflict("Le choix des équipes est terminé.");
    if (s.teams[seat]) throw conflict("Ton équipe est déjà choisie.");
    if (!validTeam(body.team))
      throw new HttpError(400, "Choisis 3 Pokémon différents.");
    s.teams[seat] = body.team.slice();
    if (s.teams.every(Boolean)) {
      // Entrée en jeu des deux premiers Pokémon et talents d'entrée (Intimidation).
      const started = E.start(E.createBattle(s.teams));
      s.battle = started.state;
      row.status = "battle";
      s.round++;
      s.events = started.events;
      s.deadline = now + TURN_MS;
    }
    return {};
  }
  if (action === "choice") {
    if (row.status !== "battle")
      throw conflict("Le combat n’est pas en cours.");
    if (body.turn !== s.battle.turn || body.round !== s.round)
      throw conflict("Ce tour est déjà joué. Recharge le combat.");
    if (!awaited(row).includes(seat))
      throw conflict(
        s.choices[seat]
          ? "Ton choix est déjà enregistré."
          : "Ce n’est pas à toi de choisir.",
      );
    const choice = validChoice(body.choice);
    const problem = choice
      ? E.validateChoice(s.battle, seat, choice)
      : "Choix manquant.";
    if (problem) throw new HttpError(400, problem);
    s.choices[seat] = choice;
    if (awaited(row).length) return {};
    const { state, events } = E.resolveTurn(s.battle, s.choices, random);
    s.battle = state;
    s.choices = [null, null];
    s.round++;
    s.events = events;
    if (state.phase === "over") {
      row.status = "over";
      s.winner = state.winner;
      s.reason = state.winner === null ? "draw" : "ko";
      s.deadline = null;
    } else s.deadline = now + TURN_MS;
    return {};
  }
  if (action === "forfeit") {
    if (row.status === "invited") throw conflict("Le duel n’a pas commencé.");
    if (!OPEN.includes(row.status)) throw conflict("Le duel est terminé.");
    const events = s.battle ? E.forfeit(s.battle, seat).events.slice(0, 1) : [];
    finish(row, 1 - seat, "forfeit", events);
    return {};
  }
  throw new HttpError(400, "Action inconnue.");
}

// ---------- Vue d'un joueur ----------

// Le Pokémon adverse : seulement ce qui se voit à l'écran.
function maskMon(mon) {
  return {
    species: mon.species,
    level: mon.level,
    stats: { hp: mon.stats.hp },
    hp: mon.hp,
    status: mon.status,
    moves: [],
    stages: mon.stages,
    // Seulement l'apparence (Morphing) : le reste de l'état adverse est caché.
    volatile: { transformed: mon.volatile.transformed || null },
  };
}

// Vue du joueur assis en `seat`, retournée pour qu'il soit toujours à la place 0.
function viewFor(row, seat, now, names) {
  const s = row.state;
  const flip = (x) =>
    x === null || x === undefined ? x : seat === 0 ? x : 1 - x;
  const mine = seat;
  const foe = 1 - seat;
  let battle = null;
  if (s.battle) {
    const foeSide = s.battle.sides[foe];
    battle = {
      version: s.battle.version,
      turn: s.battle.turn,
      phase: s.battle.phase,
      winner: flip(s.battle.winner),
      sides: [
        s.battle.sides[mine],
        { active: 0, team: [maskMon(foeSide.team[foeSide.active])] },
      ],
    };
  }
  const events = (s.events || []).map((event) => ({
    ...event,
    seat: flip(event.seat),
    view:
      event.view && (seat === 0 ? event.view : [event.view[1], event.view[0]]),
  }));
  return {
    id: row.id,
    status: row.status,
    revision: row.revision,
    role: seat === 0 ? "challenger" : "opponent",
    me: names[mine],
    foe: names[foe],
    round: s.round,
    events,
    battle,
    team: s.teams[mine],
    foeTeamReady: Boolean(s.teams[foe]),
    waiting:
      Boolean(s.choices[mine]) ||
      (row.status === "teams" && Boolean(s.teams[mine])),
    mustAct: awaited(row).includes(mine),
    remainingMs: s.deadline ? Math.max(0, s.deadline - now) : null,
    winner:
      row.status === "over"
        ? s.winner === null
          ? "draw"
          : s.winner === mine
            ? "me"
            : "foe"
        : null,
    reason: s.reason,
    rematchId: s.rematchId,
  };
}

// ---------- Base de données ----------

async function names(tx, row) {
  const { rows } = await tx.query(
    `SELECT u.id, u.display_name, p.handle FROM myvault.users u
     LEFT JOIN myvault.profiles p ON p.user_id = u.id WHERE u.id = ANY($1::uuid[])`,
    [[row.challenger_id, row.opponent_id]],
  );
  const byId = new Map(
    rows.map((r) => [
      r.id,
      { id: r.id, displayName: r.display_name, handle: r.handle || null },
    ]),
  );
  const unknown = (id) => ({ id, displayName: "Un dresseur", handle: null });
  return [row.challenger_id, row.opponent_id].map(
    (id) => byId.get(id) || unknown(id),
  );
}

async function lockDuel(tx, id) {
  const { rows } = await tx.query(
    "SELECT id, challenger_id, opponent_id, status, revision, state FROM myvault.duels WHERE id = $1 FOR UPDATE",
    [duelId(id)],
  );
  if (!rows.length) throw new HttpError(404, "Duel introuvable.");
  return rows[0];
}

async function save(tx, row) {
  await tx.query(
    "UPDATE myvault.duels SET status = $2, state = $3::jsonb, revision = revision + 1, updated_at = now() WHERE id = $1",
    [row.id, row.status, JSON.stringify(row.state)],
  );
  row.revision++;
}

// Duels ouverts (et terminés depuis peu) du joueur, pour la liste des amis.
async function listDuels(db, me, now = Date.now()) {
  return collectionTransaction(db, me, async (tx) => {
    const { rows } = await tx.query(
      `SELECT d.id, d.challenger_id, d.opponent_id, d.status, d.state, d.revision,
         u.display_name, p.handle
       FROM myvault.duels d
       JOIN myvault.users u ON u.id = CASE WHEN d.challenger_id = $1 THEN d.opponent_id ELSE d.challenger_id END
       LEFT JOIN myvault.profiles p ON p.user_id = u.id
       WHERE $1 IN (d.challenger_id, d.opponent_id) AND d.status IN ('invited', 'teams', 'battle')
       ORDER BY d.updated_at DESC LIMIT 20`,
      [me],
    );
    const list = [];
    for (const row of rows) {
      if (applyTimeout(row, now)) await save(tx, row);
      if (!OPEN.includes(row.status)) continue;
      list.push({
        id: row.id,
        status: row.status,
        role: row.challenger_id === me ? "challenger" : "opponent",
        friend: {
          id: row.challenger_id === me ? row.opponent_id : row.challenger_id,
          displayName: row.display_name,
          handle: row.handle || null,
        },
        remainingMs: row.state.deadline
          ? Math.max(0, row.state.deadline - now)
          : null,
      });
    }
    return { duels: list };
  });
}

// Défier un ami. Si un duel est déjà ouvert entre les deux, on le renvoie.
async function createDuel(db, me, body, now = Date.now(), rematchOf = null) {
  const friend = body?.friend;
  if (!uuid(friend) || friend === me) throw new HttpError(400, "Ami inconnu.");
  return collectionTransaction(db, me, async (tx) => {
    const { rows: friends } = await tx.query(
      `SELECT 1 FROM myvault.friendships WHERE status = 'accepted'
       AND LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
       AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid)`,
      [me, friend],
    );
    if (!friends.length)
      throw new HttpError(403, "Tu ne peux défier que tes amis.");
    const { rows: open } = await tx.query(
      `SELECT id, challenger_id, opponent_id, status, revision, state FROM myvault.duels
       WHERE status IN ('invited', 'teams', 'battle')
       AND LEAST(challenger_id, opponent_id) = LEAST($1::uuid, $2::uuid)
       AND GREATEST(challenger_id, opponent_id) = GREATEST($1::uuid, $2::uuid) FOR UPDATE`,
      [me, friend],
    );
    if (open.length) {
      const row = open[0];
      if (applyTimeout(row, now)) await save(tx, row);
      if (OPEN.includes(row.status)) return { id: row.id, created: false };
    }
    const {
      rows: [created],
    } = await tx.query(
      "INSERT INTO myvault.duels(challenger_id, opponent_id, status, state) VALUES ($1, $2, 'invited', $3::jsonb) RETURNING id",
      [me, friend, JSON.stringify(freshState(now))],
    );
    if (rematchOf) {
      rematchOf.state.rematchId = created.id;
      await save(tx, rematchOf);
    }
    return { id: created.id, created: true, notify: friend };
  });
}

async function readDuel(db, me, id, now = Date.now()) {
  return collectionTransaction(db, me, async (tx) => {
    const row = await lockDuel(tx, id);
    const seat = seatOf(row, me);
    if (applyTimeout(row, now)) await save(tx, row);
    return viewFor(row, seat, now, await names(tx, row));
  });
}

async function actOnDuel(
  db,
  me,
  id,
  body,
  now = Date.now(),
  random = Math.random,
) {
  if (body?.action === "rematch") return rematch(db, me, id, now);
  return collectionTransaction(db, me, async (tx) => {
    const row = await lockDuel(tx, id);
    const seat = seatOf(row, me);
    if (applyTimeout(row, now)) await save(tx, row);
    else {
      play(row, seat, body, now, random);
      await save(tx, row);
    }
    const view = viewFor(row, seat, now, await names(tx, row));
    // L'ami défié est prévenu quand on accepte ou refuse (pas de notification).
    return view;
  });
}

// Revanche : un nouveau duel, proposé par celui qui la demande. Si l'autre
// l'a déjà proposée, on renvoie la sienne (il n'y a plus qu'à l'accepter).
async function rematch(db, me, id, now) {
  const previous = await collectionTransaction(db, me, async (tx) => {
    const row = await lockDuel(tx, id);
    const seat = seatOf(row, me);
    if (OPEN.includes(row.status)) throw conflict("Le duel n’est pas terminé.");
    return { row, friend: seat === 0 ? row.opponent_id : row.challenger_id };
  });
  if (previous.row.state.rematchId) {
    const existing = await collectionTransaction(db, me, (tx) =>
      tx.query("SELECT id, status FROM myvault.duels WHERE id = $1", [
        previous.row.state.rematchId,
      ]),
    );
    const found = existing.rows[0];
    if (found && OPEN.includes(found.status))
      return { rematchId: found.id, created: false };
  }
  const result = await createDuel(
    db,
    me,
    { friend: previous.friend },
    now,
    previous.row,
  );
  return {
    rematchId: result.id,
    created: result.created,
    notify: result.notify,
  };
}

module.exports = {
  TEAM_SIZE,
  INVITE_MS,
  TURN_MS,
  freshState,
  play,
  applyTimeout,
  viewFor,
  listDuels,
  createDuel,
  readDuel,
  actOnDuel,
};
