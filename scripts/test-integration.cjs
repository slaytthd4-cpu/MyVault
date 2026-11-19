// Issue #12 : les quatre évolutions (#9, #7, #10, #11) fonctionnent ensemble.
// Parcours transversal sur les vrais modules, avec de vraies références du
// catalogue contenant un point, et validation serveur à chaque étape.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { validateCollection } = require("../server/collection-validation.cjs");

const catalogData = JSON.parse(
  fs.readFileSync("dist/data/catalog.json", "utf8"),
);
const context = { console, Map, Set, Intl, structuredClone, Error };
context.document = {
  querySelector: () => ({
    addEventListener() {},
    classList: { toggle() {} },
    style: {},
  }),
  querySelectorAll: () => [],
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
  "wishes/wishes.js",
])
  vm.runInContext(fs.readFileSync("dist/js/" + file, "utf8"), context, {
    filename: file,
  });
const run = (code) => vm.runInContext(code, context);
const plain = (value) => JSON.parse(JSON.stringify(value));
run(`catalog = ${JSON.stringify({ cards: catalogData.cards, sets: catalogData.sets })};
  sortCatalogueCards();
  byCard = new Map(catalog.cards.map((c) => [c.id, c]));
  bySet = new Map(catalog.sets.map((s) => [s.id, s]));`);

const ref = (id) => {
  const card = catalogData.cards.find((c) => c.id === id);
  assert(card, "carte du catalogue : " + id);
  return card;
};
const bulbizarre = ref("sv03.5-001"),
  zarbi = ref("exu-%3F"),
  zenith = ref("swsh12.5-001");

const state = {
  cards: [
    {
      id: "c151",
      cardId: bulbizarre.id,
      name: bulbizarre.name,
      set: bulbizarre.setId,
      variant: "Reverse",
      binder: "",
      qty: 2,
    },
    {
      id: "czarbi",
      cardId: zarbi.id,
      name: zarbi.name,
      set: zarbi.setId,
      variant: "non précisée",
      binder: "",
      qty: 1,
    },
  ],
  binders: [
    { id: "b", name: "Classeur", pageSize: 9, pageCount: 3, slots: [] },
  ],
  wishes: [
    {
      id: "w",
      name: "À trouver",
      entries: [
        { cardId: zenith.id, name: zenith.name },
        { name: "Saisie manuelle A" },
        { name: "Saisie manuelle B" },
      ],
    },
  ],
  lists: [],
};
// Réservation sur la page 2 (case 10), page 3 vide.
state.binders[0].slots[10] = {
  cardId: zenith.id,
  name: zenith.name,
  reserved: true,
};
run("state = " + JSON.stringify(state));
const now = () => plain(run("state"));
const check = () => validateCollection(now());
const copies = () => now().cards.reduce((n, c) => n + Number(c.qty || 1), 0);
const toSort = () =>
  plain(
    run(
      "unsortedGroups(state.cards, byCard, bySet, catalog.sets.map((s) => s.id))",
    ),
  );
const reservations = () =>
  now().binders.flatMap((b) =>
    b.slots.filter((s) => s?.reserved).map((s) => s.cardId),
  );

// #9 : références avec point et Zarbi acceptées par le serveur.
check();
const total = copies();
assert.equal(total, 3);

// #7 : les cartes possédées non rangées apparaissent par série.
let groups = toSort();
assert.deepEqual(
  groups.map((g) => [g.key, g.copies]).sort(),
  [
    [bulbizarre.setId, 2],
    [zarbi.setId, 1],
  ].sort(),
);
assert.equal(
  groups.find((g) => g.key === bulbizarre.setId).name,
  bulbizarre.setName,
);

// #7 : ranger un exemplaire de 151 → case 1, total inchangé.
assert.deepEqual(
  plain(run("sortIntoBinder(state, 'b', 'c151', () => 'placed-151')")),
  {
    index: 0,
    page: 0,
  },
);
check();
assert.equal(copies(), total);
groups = toSort();
assert.equal(groups.find((g) => g.key === bulbizarre.setId).copies, 1);

// #10 : page réservée refusée, page vide supprimée, réservation conservée.
assert.throws(() => run("BinderModel.removePage(state.binders[0], 1)"), /vide/);
run("BinderModel.removePage(state.binders[0], 2)");
assert.equal(now().binders[0].pageCount, 2);
assert.deepEqual(reservations(), [zenith.id]);
check();

// #10 : changement de format sans accumulation de pages.
run(
  "BinderModel.resize(state.binders[0], 12); BinderModel.resize(state.binders[0], 9);",
);
assert.equal(now().binders[0].pageCount, 2);
assert.equal(now().binders[0].slots[0].recordId, "placed-151");
assert.equal(now().binders[0].slots[10].reserved, true);
check();

// #10 + #7 : supprimer le classeur → la carte rangée réapparaît « à ranger ».
const removed = plain(run("BinderModel.removeBinder(state, 'b')"));
assert.deepEqual(removed, { copies: 1, reserved: 1, pages: 2 });
check();
assert.equal(copies(), total, "aucune carte perdue");
assert.deepEqual(reservations(), []);
groups = toSort();
assert.equal(groups.find((g) => g.key === bulbizarre.setId).copies, 2);
assert.equal(
  groups.reduce((n, g) => n + g.copies, 0),
  total,
);
// Les souhaits ne sont pas touchés par les opérations de classeur.
assert.deepEqual(now().wishes, state.wishes);

// #11 : retirer un souhait (fiche manuelle B), renommer, supprimer la liste.
const cardsBefore = now().cards;
run("WishModel.removeEntry(state, 'w', 2, { name: 'Saisie manuelle B' })");
assert.deepEqual(
  now().wishes[0].entries.map((e) => e.cardId || e.name),
  [zenith.id, "Saisie manuelle A"],
);
run("WishModel.renameList(state, 'w', '  Recherches  ')");
assert.equal(now().wishes[0].name, "Recherches");
check();
run("WishModel.removeList(state, 'w')");
assert.deepEqual(now().wishes, []);
assert.deepEqual(
  now().cards,
  cardsBefore,
  "cartes intactes après les souhaits",
);
check();

// Toutes les fonctions sont déclarées une seule fois dans le même contexte.
assert.equal(
  run(
    "[typeof unsortedGroups, typeof sortIntoBinder, typeof WishModel.removeEntry, typeof BinderModel.removeBinder, typeof BinderModel.removePage].join()",
  ),
  "function,function,function,function,function",
);

console.log(
  "PASS: intégration #9 + #7 + #10 + #11 ; références avec point et Zarbi, cartes à ranger, rangement, pages, format, suppression de classeur sans perte, souhaits et listes, validation serveur à chaque étape.",
);
