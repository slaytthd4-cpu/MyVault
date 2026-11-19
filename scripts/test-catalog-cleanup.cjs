const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const catalog = JSON.parse(fs.readFileSync("dist/data/catalog.json", "utf8")),
  ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync("dist/js/catalog/maintenance.js", "utf8"), ctx);
const previous = {
  cards: [
    {
      id: "a",
      cardId: "2018sm-fr-38",
      qty: 3,
      binder: "b1",
      variant: "Reverse",
    },
    {
      id: "b",
      cardId: "2018sm-fr-39",
      qty: 2,
      binder: "b2",
      variant: "Normale",
    },
    { id: "manual", name: "Manuelle", qty: 4 },
  ],
  binders: [{ id: "b1", name: "Mon classeur" }],
  wishes: [{ entries: [{ cardId: "2018sm-fr-38" }] }],
};
const raw = JSON.stringify(previous),
  next = ctx.migrateCatalogueCollection(previous, catalog);
assert.equal(JSON.stringify(previous), raw);
assert.equal(next.cards[0].cardId, "2018sm-fr-39");
assert.equal(next.cards[0].qty, 3);
assert.equal(next.cards[0].binder, "b1");
assert.equal(next.cards[0].variant, "Reverse");
assert.equal(next.cards[1].qty, 2);
assert.equal(next.cards[1].binder, "b2");
assert.equal(next.cards[2].name, "Manuelle");
assert.equal(next.wishes[0].entries[0].cardId, "2018sm-fr-39");
assert.equal(
  JSON.stringify(ctx.migrateCatalogueCollection(next, catalog)),
  JSON.stringify(next),
);
assert.equal(
  new Set(catalog.cards.map((c) => c.id)).size,
  catalog.cards.length,
);
for (const set of catalog.sets)
  assert.equal(
    set.available,
    catalog.cards.filter((c) => c.setId === set.id).length,
  );
assert.equal(
  catalog.cards.filter(
    (c) => c.setId === "2018sm-fr" && c.name === "Passerouge",
  ).length,
  1,
);
assert.equal(
  catalog.cards.filter((c) => c.setId === "2018sm-fr" && c.name === "Ponchiot")
    .length,
  1,
);
assert.equal(
  catalog.cards.filter(
    (c) => c.setId === "2019sm-fr" && c.name === "Taupiqueur d'Alola",
  ).length,
  2,
);
assert.equal(
  catalog.cards.filter((c) => c.imageUnavailable || (!c.image && !c.scanUrl))
    .length,
  1,
);
console.log(
  "PASS: migration preserves quantities, variants, binders, wishes and manual entries; repeat migration stable; catalogue IDs and counts valid.",
);
