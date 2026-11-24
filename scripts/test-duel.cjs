const assert = require("node:assert/strict");
const { fresh, apply, view } = require("../server/duel/match.cjs");

const match = fresh("sample");
const command = (seat, action, fields = {}) =>
  apply(match, seat, { id: match.id, action, ...fields });
assert.throws(() => command(0, "join", { team: [0, 0] }));
command(0, "join", { team: [0, 1] });
assert.equal(view(match, 1).enemy, null);
command(1, "join", { team: [2, 4] });
const move = (seat, choice, turn = match.turn) => command(seat, "move", { turn, move: choice });
move(0, "type");
assert.equal(view(match, 1).waiting, false);
assert.equal(view(match, 1).moves, undefined);
assert.throws(() => move(0, "charge"));
move(1, "guard");
assert.equal(match.teams[1][0].hp, 53);
assert.throws(() => move(1, "guard", 1));
move(1, "swap");
move(0, "charge");
assert.equal(match.teams[1][0].index, 4);
for (let i = 0; i < 20 && match.winner === null; i++) {
  move(1, "charge");
  move(0, "charge");
}
assert.notEqual(match.winner, null);
const next = command(1, "rematch");
assert.notEqual(next.id, match.id);
assert.throws(() => apply(next, 0, { action: "join", team: [1, 2], id: match.id }));
console.log("Duel privé : équipes, secret des choix, tours, K.O. et revanche OK.");

const invited = fresh("duo");
const act = (seat, action, fields) => apply(invited, seat, { id: invited.id, action, ...fields });
assert.throws(() => act(1, "invite"));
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
