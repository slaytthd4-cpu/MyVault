// Cartes à ranger (issue #4) : regroupement par série et rangement sans duplication.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { validateCollection } = require("../server/collection-validation.cjs");

const nodes = new Map();
const context = {
  console,
  Map,
  Set,
  Intl,
  setTimeout: () => 0,
  clearTimeout() {},
  document: {
    querySelector(selector) {
      if (!nodes.has(selector))
        nodes.set(selector, {
          addEventListener() {},
          classList: { toggle() {} },
          style: {},
        });
      return nodes.get(selector);
    },
    querySelectorAll: () => [],
  },
};
vm.createContext(context);
for (const file of [
  "core/dom.js",
  "core/state.js",
  "binders/model.js",
  "catalog/set-logos.js",
  "catalog/images.js",
  "catalog/catalog.js",
  "collection/to-sort.js",
])
  vm.runInContext(fs.readFileSync("dist/js/" + file, "utf8"), context, {
    filename: file,
  });
const run = (code) => vm.runInContext(code, context);
const plain = (value) => JSON.parse(JSON.stringify(value));

const catalogCards = [
  {
    id: "sv01-002",
    setId: "sv01",
    setName: "Écarlate et Violet",
    localId: "2",
    name: "Herbizarre",
  },
  {
    id: "sv01-010",
    setId: "sv01",
    setName: "Écarlate et Violet",
    localId: "10",
    name: "Salamèche",
  },
  {
    id: "sv01-001",
    setId: "sv01",
    setName: "Écarlate et Violet",
    localId: "1",
    name: "Bulbizarre",
  },
  {
    id: "base1-58",
    setId: "base1",
    setName: "Set de Base",
    localId: "58",
    name: "Pikachu",
  },
  {
    id: "orph-1",
    setId: "orph",
    setName: "Extension sans fiche",
    localId: "1",
    name: "Orpheline",
  },
];
const catalogSets = [
  { id: "sv01", name: "Écarlate et Violet" },
  { id: "base1", name: "Set de Base" },
];
run(`catalog = ${JSON.stringify({ cards: catalogCards, sets: catalogSets })};
  byCard = new Map(catalog.cards.map((c) => [c.id, c]));
  bySet = new Map(catalog.sets.map((s) => [s.id, s]));`);
const groupsOf = (cards) =>
  plain(
    run(
      `unsortedGroups(${JSON.stringify(cards)}, byCard, bySet, ["sv01", "base1"])`,
    ),
  );

// 0 carte (et collection absente) : aucun groupe.
assert.deepEqual(groupsOf([]), []);
assert.deepEqual(plain(run("unsortedGroups(undefined, byCard, bySet)")), []);

const cards = [
  {
    id: "r1",
    cardId: "sv01-010",
    name: "Salamèche",
    variant: "Reverse",
    binder: "",
    qty: 3,
  },
  {
    id: "r2",
    cardId: "sv01-010",
    name: "Salamèche",
    variant: "non précisée",
    binder: "",
    qty: 1,
  },
  {
    id: "r3",
    cardId: "sv01-001",
    name: "Bulbizarre",
    variant: "Normale",
    qty: 1,
  },
  {
    id: "r4",
    cardId: "base1-58",
    name: "Pikachu",
    variant: "Holographique",
    binder: "",
    qty: 2,
  },
  {
    id: "placed",
    cardId: "sv01-002",
    name: "Herbizarre",
    variant: "Normale",
    binder: "b1",
    qty: 1,
  },
  { id: "manual", name: "Saisie libre", set: "Ancien set", qty: 4 },
  {
    id: "gone",
    cardId: "retiree-1",
    name: "Carte retirée",
    binder: "",
    qty: 1,
  },
  { id: "orphan", cardId: "orph-1", name: "Orpheline", binder: "" },
];
const before = JSON.stringify(cards);
const groups = groupsOf(cards);
assert.equal(
  JSON.stringify(cards),
  before,
  "les données du compte ne sont pas modifiées",
);

// Deux séries dans l'ordre du catalogue, extension sans fiche, puis série inconnue.
assert.deepEqual(
  groups.map((g) => [g.key, g.name, g.copies, g.references]),
  [
    ["sv01", "Écarlate et Violet", 5, 2],
    ["base1", "Set de Base", 2, 1],
    ["orph", "Extension sans fiche", 1, 1],
    ["unknown", "Série inconnue", 5, 2],
  ],
);
// Tri par numéro, plusieurs variantes conservées séparément, quantités réelles.
assert.deepEqual(
  groups[0].items.map((i) => [i.record.id, i.record.variant, i.qty]),
  [
    ["r3", "Normale", 1],
    ["r2", "non précisée", 1],
    ["r1", "Reverse", 3],
  ],
);
// L'exemplaire déjà rangé n'apparaît nulle part.
assert(!groups.some((g) => g.items.some((i) => i.record.id === "placed")));
// Fiches manuelles et cartes absentes du catalogue : « Série inconnue ».
assert.deepEqual(
  groups[3].items.map((i) => [i.record.id, i.card, i.qty]),
  [
    ["gone", null, 1],
    ["manual", null, 4],
  ],
);
assert.equal(groups[2].items[0].qty, 1, "quantité absente = 1, comme owned()");

// Réservations et souhaits ne comptent pas : ils ne sont pas dans state.cards.
const state = {
  cards: plain(cards).filter((c) => c.id !== "placed"),
  binders: [
    {
      id: "b1",
      name: "Classeur",
      pageSize: 9,
      pageCount: 1,
      slots: [
        {
          cardId: "sv01-010",
          name: "Salamèche",
          variant: "Reverse",
          reserved: true,
        },
        null,
        { cardId: "base1-58", name: "Pikachu", reserved: true },
      ],
    },
    { id: "full", name: "Plein", pageSize: 9, pageCount: 1, slots: [] },
  ],
  wishes: [{ id: "w", name: "À trouver", entries: [{ cardId: "sv01-002" }] }],
  lists: [],
};
state.cards.push(cards.find((c) => c.id === "placed"));
state.binders[0].slots[1] = {
  recordId: "placed",
  cardId: "sv01-002",
  name: "Herbizarre",
  variant: "Normale",
  reserved: false,
};
for (let i = 0; i < 9; i++) {
  state.cards.push({
    id: "f" + i,
    cardId: "sv01-001",
    name: "Bulbizarre",
    variant: "Normale",
    binder: "full",
    qty: 1,
  });
  state.binders[1].slots.push({
    recordId: "f" + i,
    cardId: "sv01-001",
    name: "Bulbizarre",
    variant: "Normale",
    reserved: false,
  });
}
state.cards.find((c) => c.id === "orphan").qty = 1;
validateCollection(plain(state));
run("state = " + JSON.stringify(state));
const totalCopies = () =>
  run("state.cards.reduce((n, c) => n + Number(c.qty || 1), 0)");
const copiesBefore = totalCopies();
const sortedCopies = () =>
  plain(run("unsortedGroups(state.cards, byCard, bySet, ['sv01', 'base1'])"))
    .filter((g) => g.key !== "unknown")
    .reduce((n, g) => n + g.copies, 0);
assert.equal(sortedCopies(), 8, "réservations et souhaits exclus");

// Rangement d'un exemplaire parmi 3 : la case réservée est sautée, aucune duplication.
run("nextId = () => 'new-' + (++globalThis.idCount)");
context.idCount = 0;
let placed = plain(run("sortIntoBinder(state, 'b1', 'r1', nextId)"));
assert.deepEqual(placed, { index: 3, page: 0 });
let after = plain(run("state"));
assert.equal(
  totalCopies(),
  copiesBefore,
  "le total d'exemplaires est inchangé",
);
assert.equal(after.cards.find((c) => c.id === "r1").qty, 2);
assert.equal(after.cards.find((c) => c.id === "r1").binder, "");
const moved = after.cards.find((c) => c.id === "new-1");
assert.deepEqual(
  [moved.cardId, moved.variant, moved.qty, moved.binder],
  ["sv01-010", "Reverse", 1, "b1"],
);
assert.deepEqual(after.binders[0].slots[3], {
  recordId: "new-1",
  cardId: "sv01-010",
  name: "Salamèche",
  variant: "Reverse",
  reserved: false,
});
assert.equal(after.binders[0].slots[0].reserved, true, "réservation conservée");
assert.equal(sortedCopies(), 7);
validateCollection(after);

// Exemplaire unique : déplacé tel quel (même identifiant), il quitte la liste.
placed = plain(run("sortIntoBinder(state, 'b1', 'r3', nextId)"));
assert.equal(placed.index, 4);
after = plain(run("state"));
assert.equal(after.cards.find((c) => c.id === "r3").binder, "b1");
assert.equal(after.binders[0].slots[4].recordId, "r3");
assert.equal(totalCopies(), copiesBefore);
assert(
  !plain(run("unsortedGroups(state.cards, byCard, bySet)")).some((g) =>
    g.items.some((i) => i.record.id === "r3"),
  ),
);
validateCollection(after);

// Classeur plein : une page est ajoutée, les cases existantes sont préservées.
placed = plain(run("sortIntoBinder(state, 'full', 'r4', nextId)"));
assert.deepEqual(placed, { index: 9, page: 1 });
after = plain(run("state"));
assert.equal(after.binders[1].pageCount, 2);
assert.equal(after.binders[1].slots[0].recordId, "f0");
assert.equal(totalCopies(), copiesBefore);
validateCollection(after);

// Refus : saisie manuelle, exemplaire déjà rangé, classeur ou exemplaire inconnu.
const snapshot = JSON.stringify(run("state"));
for (const [binder, record, message] of [
  ["b1", "manual", /plus disponible/],
  ["b1", "placed", /plus disponible/],
  ["b1", "absent", /plus disponible/],
  ["absent", "r2", /classeur/],
]) {
  assert.throws(
    () =>
      run(
        `sortIntoBinder(state, ${JSON.stringify(binder)}, ${JSON.stringify(record)}, nextId)`,
      ),
    message,
  );
  assert.equal(
    JSON.stringify(run("state")),
    snapshot,
    "aucun changement partiel",
  );
}

// Rendu : état vide, groupes, fiche manuelle sans bouton, texte échappé.
run("state = { cards: [], binders: [], wishes: [], lists: [] }");
let html = run("toSortSection()");
assert.match(html, /Cartes à ranger/);
assert.match(html, /Toutes tes cartes sont rangées/);
run(
  "state = " +
    JSON.stringify({
      cards: [
        {
          id: "x1",
          cardId: "sv01-010",
          name: "Salamèche",
          variant: "<b>V</b>",
          binder: "",
          qty: 2,
        },
        { id: "x2", name: "<img src=x onerror=alert(1)>", qty: 1 },
      ],
      binders: [],
      wishes: [],
      lists: [],
    }),
);
html = run("toSortSection()");
assert.match(html, /3 exemplaires/);
assert.match(html, /× 2 à ranger/);
assert.match(html, /data-card="sv01-010"/);
assert.match(html, /data-sort-record="x1"/);
assert.match(html, /Série inconnue/);
assert.match(html, /Saisie manuelle/);
assert.equal((html.match(/data-sort-record=/g) || []).length, 1);
assert(!html.includes("<img src=x") && !html.includes("<b>V</b>"));
assert(html.includes("&lt;b&gt;V&lt;/b&gt;"));

console.log(
  "PASS: cartes à ranger ; 0 carte, deux séries, variantes, séries inconnues, quantités, exemplaires rangés, réservations et souhaits exclus, rangement sans duplication.",
);
