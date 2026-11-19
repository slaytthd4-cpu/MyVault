const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const records = new Map();
let blocked = false;
const context = {
  localStorage: {
    getItem(key) {
      return records.get(key) ?? null;
    },
    setItem(key, value) {
      if (blocked) throw new Error("quota");
      records.set(key, value);
    },
  },
};
vm.createContext(context);
vm.runInContext(
  fs.readFileSync("dist/js/core/storage.js", "utf8") +
    ";this.adapter=CollectionStorage",
  context,
);
const storage = context.adapter;
assert.equal(
  JSON.stringify(storage.load()),
  JSON.stringify({ cards: [], binders: [], wishes: [], lists: [] }),
);
for (const raw of ["broken", "null", "12", "[]"]) {
  records.set(storage.key, raw);
  assert.equal(storage.load().cards.length, 0);
}
const state = {
  cards: [{ id: "a", qty: 2, variant: "Reverse" }],
  binders: [{ id: "b", slots: [null, { recordId: "a" }] }],
  wishes: [{ entries: [{ cardId: "x" }] }],
  lists: [],
};
storage.save(state);
assert.equal(JSON.stringify(storage.load()), JSON.stringify(state));
const original = records.get(storage.key);
storage.setItem("backup", original);
blocked = true;
assert.throws(() => storage.save({ cards: [] }), /quota/);
assert.equal(records.get(storage.key), original);
assert.equal(records.get("backup"), original);
blocked = false;
storage.useAccount("00000000-0000-4000-8000-000000000001");
assert.equal(storage.load().cards.length, 0);
storage.save({
  cards: [{ id: "account-a" }],
  binders: [],
  wishes: [],
  lists: [],
});
storage.setItem("myvault-before-catalog-cleanup-v1", "account-a-backup");
storage.useAccount("00000000-0000-4000-8000-000000000002");
assert.equal(storage.load().cards.length, 0);
assert.equal(storage.getItem("myvault-before-catalog-cleanup-v1"), null);
storage.useAccount("00000000-0000-4000-8000-000000000001");
assert.equal(storage.load().cards[0].id, "account-a");
storage.useAccount(null);
assert.equal(JSON.stringify(storage.load()), JSON.stringify(state));
assert.throws(() => storage.useAccount("bad-id"), /Identité/);
console.log(
  "PASS: defaults, malformed state, persisted holdings/slots/wishes, backup and write failure propagation.",
);
