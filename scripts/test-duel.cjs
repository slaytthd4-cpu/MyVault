const assert = require("node:assert/strict");
const { fresh, apply, view, resume } = require("../server/duel/match.cjs");

const roster = require("../server/duel/roster.js");
const { resolveDuelRound } = require("../server/duel/battle.js");

const match = fresh("sample");
const command = (seat, action, fields = {}) =>
  apply(match, seat, { id: match.id, action, ...fields });
assert.throws(() => command(0, "join", { team: [0, 0] }));
command(0, "join", { team: [3, 1] });
assert.equal(view(match, 1).enemy, null);
command(1, "join", { team: [4, 2] });
const move = (seat, choice, turn = match.turn) => command(seat, "move", { turn, move: choice });
const before = structuredClone(view(match, 0));
move(1, "type");
assert.deepEqual(view(match, 0), before);
assert.equal(view(match, 1).waiting, true);
assert.throws(() => move(1, "charge"));
assert.equal(match.turn, 1);
move(0, "type");
assert.equal(match.turn, 2);
assert.equal(view(match, 1).waiting, false);
assert.deepEqual(match.lastRound.events.map(e => e.seat), [1, 0]);
assert.deepEqual(match.lastRound.events[0].teams.map(team => team[0].hp), [44, 60]);
assert.deepEqual(match.teams.map(team => team[0].hp), [44, 44]);
assert.deepEqual(view(match, 0).lastRound, view(match, 1).lastRound);
assert.throws(() => move(0, "type", 1));
move(0, "charge");
move(1, "guard");
assert.equal(match.teams[1][0].hp, 44);
assert.deepEqual(match.lastRound.events.map(e => e.move), ["guard", "charge"]);
move(0, "type");
move(1, "swap");
assert.deepEqual(match.lastRound.events.map(e => e.move), ["swap", "type"]);
assert.equal(match.teams[1][0].index, 2);
assert.equal(match.teams[1][0].hp, 37);

for (let i = 0; i < 30 && match.winner === null; i++) {
  move(0, "charge");
  move(1, "charge");
}
assert.notEqual(match.winner, null);
const next = command(1, "rematch");
assert.notEqual(next.id, match.id);
assert.equal(next.rules, "ds");
assert.throws(() => apply(next, 0, { action: "join", team: [1, 2], id: match.id }));

const team = (index, hp = 60) => [{ index, hp }];
const knockedOut = [team(3, 5).concat(team(1)), team(4)];
const events = resolveDuelRound(knockedOut, ["type", "type"], roster);
assert.deepEqual(events.map(e => [e.seat, e.move]), [[1, "type"], [0, "swap"]]);
assert.equal(events[0].teams[0][0].hp, 0);
assert.equal(events[0].ko, true);
assert.deepEqual(knockedOut.map(t => t[0].hp), [60, 60]);
const faster = resolveDuelRound([team(2), team(3)], ["charge", "charge"], roster);
assert.deepEqual(faster.map(e => e.seat), [1, 0]);
for (const [roll, first] of [[0.1, 0], [0.9, 1]]) {
  const tie = resolveDuelRound([team(3), team(3)], ["charge", "charge"], roster, () => roll);
  assert.equal(tie[0].seat, first);
}
const repeatedGuard = [team(2), team(3)];
for (let i = 0; i < 6; i++) resolveDuelRound(repeatedGuard, ["guard", "charge"], roster, () => 0.1);
assert.equal(repeatedGuard[0][0].hp, 60);
resolveDuelRound(repeatedGuard, ["guard", "charge"], roster, () => 0.9);
assert.equal(repeatedGuard[0][0].hp, 46);
console.log("Duel DS : choix secrets, priorité, Vitesse, égalité, Abri, changement et K.O. OK.");

const invited = fresh("duo");
const act = (seat, action, fields) => apply(invited, seat, { id: invited.id, action, ...fields });

act(0, "join", { team: [1, 2] });
act(0, "invite");
const code = view(invited, 1).invitation.code;
act(0, "invite");
assert.equal(invited.invitation.code, code);
assert.throws(() => act(0, "accept", { code }));
assert.throws(() => act(1, "accept", { code: "expired" }));
assert.throws(() => act(1, "join", { team: [0, 3] }));
act(1, "accept", { code });
act(1, "accept", { code });
act(1, "join", { team: [0, 3] });
assert.deepEqual(invited.teams[0].map(f => f.index), [1, 2]);

// Partie enregistrée avec le tout premier format, avant le mode alterné.
const legacy = { id: "legacy", teams: structuredClone(invited.teams), moves: [null, "charge"], turn: 2, winner: null };
resume(legacy);
assert.equal(legacy.teams[0][0].hp, 46);
assert.equal(legacy.active, 0);
assert.equal(legacy.turn, 4);
resume(legacy);
assert.equal(legacy.teams[0][0].hp, 46);

assert.equal(view(legacy, 0).rules, "alternating");
assert.throws(() => apply(legacy, 1, { id: legacy.id, action: "move", move: "type", turn: 4 }));
apply(legacy, 0, { id: legacy.id, action: "move", move: "charge", turn: 4 });
assert.equal(legacy.teams[1][0].hp, 46);
apply(legacy, 1, { id: legacy.id, action: "forfeit" });
assert.equal(apply(legacy, 1, { id: legacy.id, action: "rematch" }).rules, "ds");

const reverse = fresh("reverse");
const inviteFrom = (seat, action, more = {}) => apply(reverse, seat, { id: reverse.id, action, ...more });
inviteFrom(1, "invite");
const reverseCode = reverse.invitation.code;
inviteFrom(0, "invite");
assert.equal(reverse.invitation.sender, 1);
assert.equal(reverse.invitation.code, reverseCode);
assert.throws(() => inviteFrom(1, "accept", { code: reverseCode }));
assert.throws(() => inviteFrom(0, "join", { team: [0, 2] }));
inviteFrom(0, "accept", { code: reverseCode });
inviteFrom(0, "join", { team: [0, 2] });
inviteFrom(1, "join", { team: [1, 3] });
inviteFrom(0, "move", { move: "charge", turn: 1 });
assert.equal(reverse.turn, 1);
inviteFrom(1, "move", { move: "charge", turn: 1 });
assert.equal(reverse.turn, 2);

for (const seat of [0, 1]) {
  const duel = fresh("abandon");
  const act = (player, action, fields) => apply(duel, player, { id: duel.id, action, ...fields });
  act(0, "join", { team: [0, 1] });
  assert.throws(() => act(0, "forfeit"));
  act(1, "join", { team: [2, 3] });
  assert.throws(() => act(seat, "forfeit", { id: "ancienne-partie" }));
  act(seat, "move", { move: "type", turn: 1 });
  act(seat, "forfeit");
  assert.deepEqual(duel.choices, [null, null]);
  for (const player of [0, 1]) {
    assert.equal(view(duel, player).winner, 1 - seat);
    assert.match(view(duel, player).log, /abandon/);
    assert.throws(() => act(player, "forfeit"));
    assert.throws(() => act(player, "move", { turn: 1, move: "charge" }));
  }
  assert.equal(act(seat, "rematch").winner, null);
}
