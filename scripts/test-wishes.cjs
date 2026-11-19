// Issue #6 : supprimer un souhait, renommer ou supprimer une liste, sans
// jamais toucher aux cartes possédées ni aux réservations des classeurs.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { validateCollection } = require("../server/collection-validation.cjs");

const plain = (value) => JSON.parse(JSON.stringify(value));
const fixture = () => ({
  cards: [
    { id: "c1", cardId: "sv01-001", name: "Bulbizarre", binder: "b", qty: 1 },
    { id: "c2", cardId: "sv01-002", name: "Herbizarre", binder: "", qty: 3 },
  ],
  binders: [
    {
      id: "b",
      name: "Classeur",
      pageSize: 9,
      pageCount: 1,
      slots: [
        {
          recordId: "c1",
          cardId: "sv01-001",
          name: "Bulbizarre",
          reserved: false,
        },
        { cardId: "sv01-004", name: "Salamèche", reserved: true },
        null,
        {
          cardId: "sv01-005",
          name: "Reptincel",
          variant: "Reverse",
          reserved: true,
        },
      ],
    },
  ],
  wishes: [
    {
      id: "w1",
      name: "À trouver",
      entries: [
        { cardId: "sv01-004", name: "Salamèche" },
        { cardId: "sv01-006", name: "Dracaufeu" },
        { cardId: "sv01-004", name: "Salamèche" },
        { name: "Saisie manuelle" },
      ],
    },
    { id: "w2", name: "Cadeaux", entries: [{ cardId: "sv01-006" }] },
    { id: "w3", name: "Vide", entries: [] },
  ],
  lists: [],
});

function load(extra = "") {
  const context = { console, structuredClone, Error, AbortSignal };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync("dist/js/core/state.js", "utf8"), context);
  vm.runInContext(
    `var toasts = [], renders = 0, closed = 0;
    function toast(m) { toasts.push(m); }
    function render() { renders++; }
    function closeModal() { closed++; }
    function isBulkSelection() { return false; }
    var binderMove = null;
    var crypto = { randomUUID: () => "new-list" };
    ${extra}
    ${fs.readFileSync("dist/js/wishes/wishes.js", "utf8")}`,
    context,
  );
  return context;
}
const run = (context, code) => vm.runInContext(code, context);
const setState = (context, state) =>
  run(context, "state = " + JSON.stringify(state) + "; ready = true;");
// Les cartes possédées et les classeurs (cases, réservations) sont intacts.
function untouched(context, before) {
  const now = plain(run(context, "state"));
  assert.deepEqual(now.cards, before.cards, "cartes possédées inchangées");
  assert.deepEqual(now.binders, before.binders, "classeurs et réservations");
  validateCollection(now);
  return now;
}

// --- WishModel ----------------------------------------------------------
{
  const ctx = load();
  const before = fixture();
  validateCollection(plain(before));
  setState(ctx, before);
  const M = (code) => run(ctx, code);

  // Souhait identifié par sa position et sa carte : un seul retiré.
  M("WishModel.removeEntry(state, 'w1', 2, { cardId: 'sv01-004' })");
  let now = untouched(ctx, before);
  assert.deepEqual(
    now.wishes[0].entries.map((e) => e.cardId || e.name),
    ["sv01-004", "sv01-006", "Saisie manuelle"],
  );
  // Position périmée (liste changée entre-temps) : retrouvé par sa carte.
  M("WishModel.removeEntry(state, 'w1', 0, { cardId: 'sv01-006' })");
  now = untouched(ctx, before);
  assert.deepEqual(
    now.wishes[0].entries.map((e) => e.cardId || e.name),
    ["sv01-004", "Saisie manuelle"],
  );
  // Le même souhait dans une autre liste n'est pas touché.
  assert.deepEqual(now.wishes[1].entries, [{ cardId: "sv01-006" }]);
  // Fiche manuelle sans référence.
  M("WishModel.removeEntry(state, 'w1', 1, { name: 'Saisie manuelle' })");
  now = untouched(ctx, before);
  assert.deepEqual(now.wishes[0].entries, [
    { cardId: "sv01-004", name: "Salamèche" },
  ]);

  // Refus sans aucun changement.
  const snapshot = JSON.stringify(M("state"));
  for (const [code, message] of [
    [
      "WishModel.removeEntry(state, 'w1', 0, { cardId: 'sv01-999' })",
      /n’est plus dans la liste/,
    ],
    [
      "WishModel.removeEntry(state, 'w3', 0, { cardId: 'sv01-004' })",
      /n’est plus dans la liste/,
    ],
    [
      "WishModel.removeEntry(state, 'absente', 0, { cardId: 'sv01-004' })",
      /n’est plus disponible/,
    ],
    ["WishModel.renameList(state, 'w2', '   ')", /1 à 70/],
    ["WishModel.renameList(state, 'w2', 'x'.repeat(71))", /1 à 70/],
    ["WishModel.renameList(state, 'w2', 'a\\nb')", /1 à 70/],
    ["WishModel.renameList(state, 'absente', 'Nom')", /n’est plus disponible/],
    ["WishModel.removeList(state, 'absente')", /n’est plus disponible/],
  ]) {
    assert.throws(() => M(code), message, code);
    assert.equal(JSON.stringify(M("state")), snapshot, code);
  }

  // Renommer : espaces retirés, 70 caractères acceptés.
  assert.equal(
    M("WishModel.renameList(state, 'w2', '  Pour Noël  ')"),
    "Pour Noël",
  );
  M(`WishModel.renameList(state, 'w3', ${JSON.stringify("é".repeat(70))})`);
  now = untouched(ctx, before);
  assert.deepEqual(
    now.wishes.map((w) => w.name),
    ["À trouver", "Pour Noël", "é".repeat(70)],
  );

  // Supprimer une liste vide puis une liste remplie.
  assert.deepEqual(plain(M("WishModel.removeList(state, 'w3')")), {
    name: "é".repeat(70),
    entries: 0,
  });
  assert.deepEqual(plain(M("WishModel.removeList(state, 'w1')")), {
    name: "À trouver",
    entries: 1,
  });
  now = untouched(ctx, before);
  assert.deepEqual(now.wishes, [
    { id: "w2", name: "Pour Noël", entries: [{ cardId: "sv01-006" }] },
  ]);
  // Dernière liste : la collection reste valide sans aucun souhait.
  M("WishModel.removeList(state, 'w2')");
  now = untouched(ctx, before);
  assert.deepEqual(now.wishes, []);
}

// --- Fiches manuelles : jamais la mauvaise (revue de la PR #11) --------
{
  const ctx = load();
  const base = () => ({
    ...fixture(),
    wishes: [
      {
        id: "m",
        name: "Manuelles",
        entries: [
          { name: "Carte A" },
          { name: "Carte B" },
          { cardId: "sv01-004", name: "Salamèche" },
          { cardId: "sv01-004", name: "Salamèche" },
        ],
      },
    ],
  });
  const names = () =>
    plain(run(ctx, "state.wishes[0].entries")).map(
      (e) => e.name + (e.cardId ? "*" : ""),
    );
  const remove = (index, expected) =>
    run(
      ctx,
      `WishModel.removeEntry(state, "m", ${index}, ${JSON.stringify(expected)})`,
    );

  // Cas de la revue : « Carte B » confirmée à l'index 1, mais la liste a été
  // réordonnée avant l'envoi : l'index 1 contient désormais « Carte A ».
  setState(ctx, base());
  run(ctx, "state.wishes[0].entries.reverse()"); // Salamèche*, Salamèche*, B, A
  run(
    ctx,
    "state.wishes[0].entries.splice(1, 0, state.wishes[0].entries.pop())",
  ); // Salamèche*, A, Salamèche*, B
  assert.deepEqual(names(), ["Salamèche*", "Carte A", "Salamèche*", "Carte B"]);
  remove(1, { name: "Carte B" });
  assert.deepEqual(
    names(),
    ["Salamèche*", "Carte A", "Salamèche*"],
    "B retirée, jamais A",
  );
  untouched(ctx, base());

  // Index exact toujours prioritaire.
  setState(ctx, base());
  remove(0, { name: "Carte A" });
  assert.deepEqual(names(), ["Carte B", "Salamèche*", "Salamèche*"]);

  // Fiche manuelle déjà retirée ailleurs : refus, rien d'autre n'est retiré.
  setState(ctx, base());
  run(ctx, "state.wishes[0].entries.splice(1, 1)"); // B supprimée sur un autre appareil
  const before = JSON.stringify(run(ctx, "state"));
  assert.throws(
    () => remove(1, { name: "Carte B" }),
    /n’est plus dans la liste/,
  );
  assert.equal(JSON.stringify(run(ctx, "state")), before);

  // Un nom proche ou des champs différents ne correspondent pas.
  setState(ctx, base());
  for (const expected of [
    { name: "carte b" },
    { name: "Carte B " },
    { name: "Carte B", set: "Ancien set" },
    {},
    null,
  ])
    assert.throws(() => remove(1, expected), /n’est plus dans la liste/);
  assert.deepEqual(names(), ["Carte A", "Carte B", "Salamèche*", "Salamèche*"]);

  // Deux fiches manuelles identiques : à la bonne position, une seule retirée…
  const twins = base();
  twins.wishes[0].entries = [
    { name: "Carte A" },
    { name: "Double" },
    { name: "Double" },
  ];
  setState(ctx, twins);
  remove(2, { name: "Double" });
  assert.deepEqual(names(), ["Carte A", "Double"]);
  // … mais si la position ne correspond plus et que le choix est ambigu : refus.
  setState(ctx, twins);
  run(ctx, "state.wishes[0].entries.reverse()"); // Double, Double, Carte A
  const ambiguous = JSON.stringify(run(ctx, "state"));
  assert.throws(() => remove(2, { name: "Double" }), /rouvre-la/);
  assert.equal(
    JSON.stringify(run(ctx, "state")),
    ambiguous,
    "aucune suppression",
  );
  // Position périmée mais une seule fiche correspondante : retirée.
  setState(ctx, twins);
  run(ctx, "state.wishes[0].entries.splice(1, 1)"); // Carte A, Double
  remove(2, { name: "Double" });
  assert.deepEqual(names(), ["Carte A"]);

  // Doublon référencé : un seul retiré, même avec une position périmée.
  setState(ctx, base());
  remove(2, { cardId: "sv01-004", name: "Salamèche" });
  assert.deepEqual(names(), ["Carte A", "Carte B", "Salamèche*"]);
  setState(ctx, base());
  remove(0, { cardId: "sv01-004" });
  assert.deepEqual(names(), ["Carte A", "Carte B", "Salamèche*"]);
  untouched(ctx, base());
}

// --- putWish : jamais de repli silencieux vers « À trouver » -------------
(async () => {
  // `change` imite CollectionSync : exécute la modification, false si erreur.
  const ctx = load(`var CollectionSync = {
      before: null,
      async change(mutate) {
        const previous = structuredClone(state);
        try { if (this.before) this.before(); mutate(); return true; }
        catch (e) { state = previous; toast(e.message); return false; }
      },
    };`);
  const before = fixture();
  setState(ctx, before);
  const card = { id: "sv01-010", name: "Chenipan" };

  // Liste demandée supprimée sur un autre appareil : refus explicite.
  assert.equal(await ctx.putWish(card, "absente"), false);
  assert.match(run(ctx, "toasts.at(-1)"), /n’est plus disponible/);
  assert.deepEqual(plain(run(ctx, "state")), before);

  // Liste supprimée pendant l'envoi : la modification échoue, pas de repli.
  run(ctx, "CollectionSync.before = () => WishModel.removeList(state, 'w2')");
  assert.equal(await ctx.putWish(card, "w2"), false);
  assert.match(run(ctx, "toasts.at(-1)"), /n’est plus disponible/);
  assert.deepEqual(plain(run(ctx, "state")), before, "rien d'ajouté ailleurs");
  run(ctx, "CollectionSync.before = null");

  // Liste précise existante.
  assert.equal(await ctx.putWish(card, "w2"), true);
  let now = untouched(ctx, before);
  assert.deepEqual(now.wishes[1].entries.at(-1), {
    cardId: "sv01-010",
    name: "Chenipan",
  });
  assert.deepEqual(now.wishes[0], before.wishes[0]);
  // Doublon dans la même liste refusé.
  assert.equal(await ctx.putWish(card, "w2"), false);
  assert.match(run(ctx, "toasts.at(-1)"), /déjà/);

  // Sans liste précisée (fiche carte) : « À trouver », comportement inchangé.
  assert.equal(await ctx.putWish(card, null), true);
  now = untouched(ctx, before);
  assert.equal(now.wishes[0].entries.at(-1).cardId, "sv01-010");
  // … et créée si elle n'existe plus.
  run(ctx, "WishModel.removeList(state, 'w1')");
  assert.equal(
    await ctx.putWish({ id: "sv01-011", name: "Chrysacier" }, null),
    true,
  );
  now = untouched(ctx, before);
  assert.deepEqual(now.wishes.at(-1), {
    id: "new-list",
    name: "À trouver",
    entries: [{ cardId: "sv01-011", name: "Chrysacier" }],
  });

  // --- Synchronisation réelle : erreur, conflit, succès --------------------
  const sync = load(
    fs.readFileSync("dist/js/core/collection-sync.js", "utf8") +
      `;const elements = {};
      function $(s) { return (elements[s] ||= { open: false, inert: false }); }
      async function authRequest() { return { user: { id: "u1" }, csrf: "t" }; }
      var Account = { user: { id: "u1" }, csrf: "t" };`,
  );
  const respond = (status, data) => ({
    status,
    ok: status < 400,
    headers: { get: () => "application/json" },
    json: async () => data,
  });
  const reset = (revision) => {
    setState(sync, before);
    run(
      sync,
      `CollectionSync.revision = ${revision}; CollectionSync.busy = false;`,
    );
  };
  const removeList = () =>
    run(sync, "CollectionSync.change(() => WishModel.removeList(state, 'w1'))");

  // Erreur réseau : aucune fausse confirmation, retour à l'état précédent.
  reset(2);
  sync.fetch = async (path, options) => {
    if (options.method === "POST") throw new Error("réseau coupé");
    return respond(200, { accountId: "u1", revision: 2, state: before });
  };
  assert.equal(await removeList(), false);
  assert.deepEqual(plain(run(sync, "state")), before);
  assert.match(run(sync, "toasts.at(-1)"), /non confirmée/);
  assert(!run(sync, "toasts").some((m) => /supprimée|retiré|renommée/.test(m)));

  // Renommage refusé par le serveur (400) : nom d'origine conservé.
  reset(2);
  sync.fetch = async (path, options) =>
    options.method === "POST"
      ? respond(400, {
          error: "La collection contient des données non valides.",
        })
      : respond(200, { accountId: "u1", revision: 2, state: before });
  assert.equal(
    await run(
      sync,
      "CollectionSync.change(() => WishModel.renameList(state, 'w2', 'Nouveau'))",
    ),
    false,
  );
  assert.equal(run(sync, "state.wishes[1].name"), "Cadeaux");
  assert.match(run(sync, "toasts.at(-1)"), /non valides/);

  // Conflit : liste supprimée sur un autre appareil, version en ligne rechargée.
  reset(2);
  const remote = plain(before);
  remote.wishes.splice(1, 1);
  sync.fetch = async (path, options) =>
    options.method === "POST"
      ? respond(409, { error: "La collection a changé sur un autre appareil." })
      : respond(200, { accountId: "u1", revision: 3, state: remote });
  assert.equal(
    await run(
      sync,
      "CollectionSync.change(() => WishModel.removeEntry(state, 'w2', 0, { cardId: 'sv01-006' }))",
    ),
    false,
  );
  assert.deepEqual(plain(run(sync, "state")), remote);
  assert.equal(run(sync, "CollectionSync.revision"), 3);
  // Nouvel essai sur la version rechargée : refus clair, aucun envoi.
  let posts = 0;
  sync.fetch = async (path, options) => {
    if (options.method === "POST") posts++;
    return respond(200, { accountId: "u1", revision: 3, state: remote });
  };
  assert.equal(
    await run(
      sync,
      "CollectionSync.change(() => WishModel.removeEntry(state, 'w2', 0, { cardId: 'sv01-006' }))",
    ),
    false,
  );
  assert.equal(posts, 0, "rien n'est envoyé pour une liste disparue");
  assert.deepEqual(plain(run(sync, "state")), remote);

  // Succès : collection envoyée valide, cartes et classeurs identiques.
  reset(5);
  const sent = [];
  sync.fetch = async (path, options) => {
    sent.push(JSON.parse(options.body));
    return respond(200, { revision: 6 });
  };
  assert.equal(await removeList(), true);
  assert.equal(sent.length, 1);
  validateCollection(sent[0].state);
  assert.deepEqual(sent[0].state.cards, before.cards);
  assert.deepEqual(sent[0].state.binders, before.binders);
  assert.deepEqual(
    sent[0].state.wishes.map((w) => w.id),
    ["w2", "w3"],
  );
  assert.equal(run(sync, "CollectionSync.revision"), 6);

  console.log(
    "PASS: souhaits ; retrait d'un souhait (doublons, position périmée, fiches manuelles réordonnées ou identiques jamais confondues), renommage, suppression de listes vides et remplies, cartes et réservations intactes, liste disparue sans repli vers « À trouver », erreur et conflit de synchronisation.",
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
