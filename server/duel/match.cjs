const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const roster = require("./roster.js");

const strong = { Plante: "Eau", Eau: "Feu", Feu: "Plante", Électrik: "Eau" };
const actions = ["type", "charge", "guard", "swap"];
function fresh(id) {
  return { id, turn: 1, teams: [null, null], moves: [null, null], winner: null, log: "" };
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
    waiting: match.moves[seat] !== null,
  };
}
function resolveTurn(match) {
  const { teams, moves, turn } = match;
  const notes = [];
  for (const seat of [0, 1]) {
    if (moves[seat] === "swap") teams[seat].reverse();
    const name = roster[teams[seat][0].index][0];
    if (moves[seat] === "swap") notes.push(name + " entre en jeu.");
    if (moves[seat] === "guard") notes.push(name + " se protège.");
  }
  const first = (turn - 1) % 2;
  for (const seat of [first, 1 - first]) {
    const move = moves[seat], other = 1 - seat;
    const attacker = teams[seat][0], target = teams[other][0];
    if (!attacker.hp || (move !== "type" && move !== "charge")) continue;
    const [name, type, attack] = roster[attacker.index];
    const targetType = roster[target.index][1];
    let power = 14;
    if (move === "type") power = strong[type] === targetType ? 23 : strong[targetType] === type ? 8 : 16;
    const loss = Math.min(target.hp, Math.ceil(power * (moves[other] === "guard" ? 0.3 : 1)));
    target.hp -= loss;
    notes.push(name + " utilise " + (move === "charge" ? "Charge" : attack) + " (−" + loss + " PV).");
    if (target.hp === 0) notes.push(roster[target.index][0] + " est K.O.");
  }
  for (const seat of [0, 1]) {
    match.teams[seat] = teams[seat].filter(f => f.hp > 0);
    if (!match.teams[seat].length) match.winner = 1 - seat;
  }
  match.turn++;
  match.moves = [null, null];
  match.log = notes.join(" ");
}
function apply(match, seat, body) {
  if (!body || body.id !== match.id) reject("La partie a changé.");
  if (body.action === "rematch" && match.winner !== null) return fresh(randomUUID());
  if (match.winner !== null) reject("Le duel est terminé.");
  if (body.action === "invite") {
    if (seat !== 0 || match.teams[1]) reject("Invitation indisponible.");
    match.invitation ||= { code: randomUUID(), accepted: false };
    return match;
  }
  if (body.action === "accept") {
    if (seat !== 1 || !match.invitation || body.code !== match.invitation.code)
      reject("Invitation expirée.");
    match.invitation.accepted = true;
    return match;
  }
  if (body.action === "join") {
    if (seat === 1 && match.invitation && !match.invitation.accepted)
      reject("Accepte l’invitation avant de choisir ton équipe.");
    const team = body.team;
    if (match.teams[seat] || !Array.isArray(team) || team.length !== 2 ||
        new Set(team).size !== 2 || !team.every(i => Number.isInteger(i) && i >= 0 && i < roster.length))
      reject("Équipe non valide.");
    match.teams[seat] = team.map(index => ({ index, hp: 60 }));
  } else if (body.action === "move") {
    if (!match.teams.every(Boolean) || body.turn !== match.turn || match.moves[seat] ||
        !actions.includes(body.move) || (body.move === "swap" && match.teams[seat].length < 2))
      reject("Action indisponible.");
    match.moves[seat] = body.move;
    if (match.moves.every(Boolean)) resolveTurn(match);
  } else reject("Action inconnue.");
  return match;
}
function createMatchStore(db, file) {
  async function read() {
    try { return JSON.parse(await fs.readFile(file, "utf8")); }
    catch (error) { if (error.code === "ENOENT") return fresh("initial"); throw error; }
  }
  return {
    async view(seat) { return view(await read(), seat); },
    async act(seat, body) {
      return db.transaction(async tx => {
        // Un seul tour peut être validé à la fois, même avec deux processus Node.
        await tx.query("SELECT pg_advisory_xact_lock(76582431)");
        const next = apply(await read(), seat, body);
        const tmp = file + "." + randomUUID();
        try {
          await fs.writeFile(tmp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
          await fs.rename(tmp, file);
        } finally { await fs.rm(tmp, { force: true }); }
        return view(next, seat);
      });
    },
  };
}
module.exports = { createMatchStore, fresh, apply, view };
