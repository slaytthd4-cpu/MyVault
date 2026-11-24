const assert = require("node:assert/strict");
const { applySoulSilverPatch } = require("../../server/duel/ds/patch.js");

// Ce petit correctif utilise les quatre types de copie, dont une copie recouvrante.
const source = Uint8Array.from([10, 11, 12, 13]);
const actions = [0x84, 0x81, 42, 0x82, 0x86, 0x8b, 0x84];
const patch = Uint8Array.from([66, 80, 83, 49, 0x84, 0x87, 0x80, ...actions, ...new Uint8Array(12)]);
const target = new Uint8Array(7);
applySoulSilverPatch(source, patch, target);
assert.deepEqual([...target], [10, 11, 42, 13, 42, 13, 42]);
assert.throws(() => applySoulSilverPatch(source, patch.slice(0, -1), target));
assert.throws(() => applySoulSilverPatch(source, patch, new Uint8Array(3)));
console.log("Correctif DS : copies source, littérale, relative et recouvrante vérifiées.");
