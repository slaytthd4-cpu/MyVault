const assert = require("node:assert/strict");
const { fresh, apply, view, resume } = require("../server/duel/match.cjs");

const match = fresh("sample");
const command = (seat, action, fields = {}) =>
  apply(match, seat, { id: match.id, action, ...fields });
assert.throws(() => command(0, "join", { team: [0, 0] }));
command(0, "join", { team: [0, 1] });
assert.equal(view(match, 1).enemy, null);
command(1, "join", { team: [2, 4] });
const move = (seat, choice, turn = match.turn) => command(seat, "move", { turn, move: choice });
assert.throws(() => move(1, "charge"));
move(0, "type");
assert.equal(match.teams[1][0].hp, 37);
assert.equal(view(match, 0).waiting, true);
assert.equal(view(match, 1).waiting, false);
assert.throws(() => move(0, "charge"));
move(1, "guard");
move(0, "type");
assert.equal(match.teams[1][0].hp, 30);
assert.throws(() => move(1, "guard", 1));
move(1, "swap");
assert.equal(match.teams[1][0].index, 4);
for (let i = 0; i < 30 && match.winner === null; i++) move(match.active, "charge");
assert.notEqual(match.winner, null);
const next = command(1, "rematch");
assert.notEqual(next.id, match.id);
assert.throws(() => apply(next, 0, { action: "join", team: [1, 2], id: match.id }));
console.log("Duel privé : équipes, alternance immédiate, tours, K.O. et revanche OK.");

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

const legacy = { ...invited, moves: [null, "charge"], turn: 2 };
resume(legacy);
assert.equal(legacy.teams[0][0].hp, 46);
assert.equal(legacy.active, 0);
assert.equal(legacy.turn, 4);
resume(legacy);
assert.equal(legacy.teams[0][0].hp, 46);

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
assert.equal(reverse.turn, 2);

for (const seat of [0, 1]) {
  const duel = fresh("abandon");
  const act = (player, action, fields) => apply(duel, player, { id: duel.id, action, ...fields });
  act(0, "join", { team: [0, 1] });
  assert.throws(() => act(0, "forfeit"));
  act(1, "join", { team: [2, 3] });
  assert.throws(() => act(seat, "forfeit", { id: "ancienne-partie" }));
  act(seat, "forfeit");
  for (const player of [0, 1]) {
    assert.equal(view(duel, player).winner, 1 - seat);
    assert.match(view(duel, player).log, /abandon/);
    assert.throws(() => act(player, "forfeit"));
    assert.throws(() => act(player, "move", { turn: 1, move: "charge" }));
  }
  assert.equal(act(seat, "rematch").winner, null);
}
