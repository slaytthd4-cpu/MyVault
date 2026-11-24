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
