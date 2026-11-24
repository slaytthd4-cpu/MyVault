const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const roster = require("./roster.js");

const resolveDuelAction = require("./battle.js");
const actions = ["type", "charge", "guard", "swap"];
function fresh(id) {
  return { id, turn: 1, teams: [null, null], active: 0, guarded: null, winner: null, log: "" };
}
function reject(message) {
  throw Object.assign(new Error(message), { status: 409 });
}
function view(match, seat) {
  const other = 1 - seat;
  return {
    id: match.id, turn: match.turn, seat, winner: match.winner, log: match.log,
    mine: match.teams[seat], enemy: match.teams[seat] ? match.teams[other] : null,
    opponentReady: Boolean(match.teams[other]),
    invitation: match.invitation || null,
    lastMove: match.lastMove || null,
    waiting: match.active !== seat,
  };
}
function takeTurn(match, seat, move) {
  match.lastMove = move;
  match.log = resolveDuelAction(match.teams, seat, move, match.guarded, roster);
  match.guarded = move === "guard" ? seat : null;
  match.active = 1 - seat;
  match.turn++;
  if (!match.teams[match.active].length) match.winner = seat;
}

function resume(match) {
  if (!Array.isArray(match.moves)) return match;
  // Une partie de la première version peut avoir un choix déjà confirmé.
  const pending = match.moves.findIndex(Boolean);
  match.active = (match.turn - 1) % 2;
  match.turn = 2 * match.turn - 1;
  match.guarded = null;
  if (pending >= 0 && match.winner === null) takeTurn(match, pending, match.moves[pending]);
  delete match.moves;
  return match;
}
function apply(match, seat, body) {
  if (!body || body.id !== match.id) reject("La partie a changé.");
  if (body.action === "rematch" && match.winner !== null) return fresh(randomUUID());
  if (body.action === "invite" && match.winner !== null) match = fresh(randomUUID());
  if (match.winner !== null) reject("Le duel est terminé.");
  if (body.action === "invite") {
    if (!match.teams.every(Boolean)) {
      match.invitation ||= { code: randomUUID(), sender: seat, accepted: false };
    }
    return match;
  }
  if (body.action === "accept") {
    if (!match.invitation || seat === (match.invitation.sender ?? 0) || body.code !== match.invitation.code)
      reject("Invitation expirée.");
    match.invitation.accepted = true;
    return match;
  }
  if (body.action === "join") {
    if (match.invitation && seat !== (match.invitation.sender ?? 0) && !match.invitation.accepted)
      reject("Accepte l’invitation avant de choisir ton équipe.");
    const team = body.team;
    if (match.teams[seat] || !Array.isArray(team) || team.length !== 2 ||
        new Set(team).size !== 2 || !team.every(i => Number.isInteger(i) && i >= 0 && i < roster.length))
      reject("Équipe non valide.");
    match.teams[seat] = team.map(index => ({ index, hp: 60 }));
  } else if (body.action === "forfeit") {
    if (!match.teams.every(Boolean)) reject("Le combat n’a pas commencé.");
    match.winner = 1 - seat;
    match.log = "Le combat se termine par abandon.";
    match.lastMove = null;
  } else if (body.action === "move") {
    if (!match.teams.every(Boolean) || body.turn !== match.turn || match.active !== seat ||
        !actions.includes(body.move) || (body.move === "swap" && match.teams[seat].length < 2))
      reject("Action indisponible.");
    takeTurn(match, seat, body.move);
  } else reject("Action inconnue.");
  return match;
}
function createMatchStore(db, file) {
  async function read() {
    try { return resume(JSON.parse(await fs.readFile(file, "utf8"))); }
    catch (error) { if (error.code === "ENOENT") return fresh("initial"); throw error; }
  }
  return {
    async view(seat) { return view(await read(), seat); },
    async act(seat, body) {
      return db.transaction(async tx => {
        // Un seul tour peut être validé à la fois, même avec deux processus Node.
        await tx.query("SELECT pg_advisory_xact_lock(76582431)");
        const previous = await read();
        const previousCode = previous.invitation?.code;
        const next = apply(previous, seat, body);
        const tmp = file + "." + randomUUID();
        try {
          await fs.writeFile(tmp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
          await fs.rename(tmp, file);
        } finally { await fs.rm(tmp, { force: true }); }
        return { ...view(next, seat), createdInvitation: Boolean(next.invitation && next.invitation.code !== previousCode) };
      });
    },
  };
}
module.exports = { createMatchStore, fresh, apply, view, resume };
