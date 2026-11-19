// Issue #5 : supprimer un classeur ou une page sans perdre de cartes.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { validateCollection } = require("../server/collection-validation.cjs");

const context = { console, structuredClone, Error };
vm.createContext(context);
vm.runInContext(
  fs.readFileSync("dist/js/binders/model.js", "utf8") + ";this.M=BinderModel",
  context,
);
const M = context.M;
const plain = (value) => JSON.parse(JSON.stringify(value));
const copies = (state) =>
  state.cards.reduce((n, record) => n + Number(record.qty || 1), 0);
const owned = (state) =>
  JSON.stringify(
    state.cards
      .map((r) => [r.id, r.cardId, r.variant, Number(r.qty || 1)])
      .sort(),
  );
const card = (id, binder = "", qty = 1) => ({
  id,
  cardId: "sv01-" + id.replace(/\D/g, "").padStart(3, "0"),
  name: "Carte " + id,
  variant: "Normale",
  binder,
  qty,
});
// Identifiants sans point : indépendant de la PR #9 (non fusionnée).
const neutral = (state) => validateCollection(plain(state));
const slot = (record) => ({
  recordId: record.id,
  cardId: record.cardId,
  name: record.name,
  variant: record.variant,
  reserved: false,
});
const reservation = (n) => ({
  cardId: "sv01-9" + n,
  name: "Réservée",
  reserved: true,
});

// --- Pages --------------------------------------------------------------
// Un classeur garde toujours au moins une page.
for (const size of [9, 12]) {
  const b = { id: "b", name: "B", pageSize: size, pageCount: 1, slots: [] };
  assert.throws(() => M.removePage(b, 0), /au moins une page/);
  assert.equal(b.pageCount, 1);
}

for (const size of [9, 12]) {
  // 3 pages : page 1 occupée (avec un trou), page 2 vide, page 3 réservée.
  const a = card("a1", "b"),
    c = card("c3", "b");
  const state = {
    cards: [a, c, card("u9")],
    binders: [
      {
        id: "b",
        name: "Classeur",
        pageSize: size,
        pageCount: 4,
        slots: [],
      },
    ],
    wishes: [],
    lists: [],
  };
  const b = state.binders[0];
  b.slots[0] = slot(a);
  b.slots[2] = slot(c);
  b.slots[2 * size + 1] = reservation(1);
  neutral(state);
  assert.deepEqual(plain(M.pageContent(b, 0)), { cards: 2, reserved: 0 });
  assert.deepEqual(plain(M.pageContent(b, 1)), { cards: 0, reserved: 0 });
  assert.deepEqual(plain(M.pageContent(b, 2)), { cards: 0, reserved: 1 });

  // Pages occupées ou réservées : refus, sans aucun changement.
  const before = JSON.stringify(state);
  assert.throws(() => M.removePage(b, 0), /vide/);
  assert.throws(() => M.removePage(b, 2), /vide/);
  assert.throws(() => M.removePage(b, 4), /n’existe plus/);
  assert.throws(() => M.removePage(b, -1), /n’existe plus/);
  assert.throws(() => M.removePage(b, 1.5), /n’existe plus/);
  assert.equal(JSON.stringify(state), before);

  // Page vide au milieu : les pages suivantes avancent, ordre et trous gardés.
  M.removePage(b, 1);
  assert.equal(b.pageCount, 3);
  assert.equal(b.slots[0].recordId, "a1");
  assert.equal(b.slots[1] ?? null, null);
  assert.equal(b.slots[2].recordId, "c3");
  assert.equal(b.slots[size + 1].cardId, "sv01-91");
  assert.equal(b.slots[size + 1].reserved, true);
  assert.equal(owned(state), owned(JSON.parse(before)), "cartes intactes");
  neutral(state);

  // Dernière page vide (au-delà des cases enregistrées).
  M.removePage(b, 2);
  assert.equal(b.pageCount, 2);
  assert.equal(b.slots[size + 1].reserved, true);
  neutral(state);
}

// --- Suppression d'un classeur -----------------------------------------
{
  const full = Array.from({ length: 9 }, (_, i) => card("f" + i, "plein"));
  const grouped = card("g1", "plein", 3); // ancien regroupement qty > 1
  const elsewhere = card("e1", "autre");
  const loose = card("l1", "", 2);
  const state = {
    cards: [...full, grouped, elsewhere, loose],
    binders: [
      {
        id: "plein",
        name: "Classeur rempli",
        pageSize: 12,
        pageCount: 2,
        slots: [
          ...full.map(slot),
          slot(grouped),
          reservation(1),
          reservation(2),
          null,
          reservation(3),
        ],
      },
      {
        id: "autre",
        name: "Autre",
        pageSize: 9,
        pageCount: 1,
        slots: [slot(elsewhere), reservation(4)],
      },
    ],
    wishes: [{ id: "w", name: "À trouver", entries: [{ cardId: "x" }] }],
    lists: [],
  };
  neutral(state);
  const before = plain(state);
  const total = copies(state);

  assert.throws(() => M.removeBinder(state, "inconnu"), /n’existe plus/);
  assert.deepEqual(plain(state), before);

  const result = plain(M.removeBinder(state, "plein"));
  assert.deepEqual(result, { copies: 12, reserved: 3, pages: 2 });
  // Aucun exemplaire supprimé, fusionné ni dupliqué.
  assert.equal(copies(state), total);
  assert.equal(state.cards.length, before.cards.length);
  assert.equal(owned(state), owned(before));
  for (const record of [...full, grouped])
    assert.equal(state.cards.find((r) => r.id === record.id).binder, "");
  assert.equal(state.cards.find((r) => r.id === "g1").qty, 3);
  // L'autre classeur, ses réservations et les souhaits sont intacts.
  assert.deepEqual(plain(state.binders), [before.binders[1]]);
  assert.deepEqual(plain(state.wishes), before.wishes);
  assert.equal(state.cards.find((r) => r.id === "e1").binder, "autre");
  // Plus aucune réservation du classeur supprimé.
  assert(
    !JSON.stringify(state).includes("sv01-91") &&
      !JSON.stringify(state).includes("sv01-93"),
  );
  neutral(state);

  // Classeur vide et dernier classeur.
  const result2 = plain(M.removeBinder(state, "autre"));
  assert.deepEqual(result2, { copies: 1, reserved: 1, pages: 1 });
  assert.equal(state.binders.length, 0);
  assert.equal(copies(state), total);
  assert(state.cards.every((r) => r.binder === ""));
  neutral(state);
}

// --- Changement de format 9 ↔ 12 ---------------------------------------
{
  // Classeur vide : plus d'accumulation de pages.
  const b = { id: "b", name: "B", pageSize: 12, pageCount: 1, slots: [] };
  const formats = [];
  for (let i = 0; i < 6; i++) {
    M.resize(b, b.pageSize === 12 ? 9 : 12);
    formats.push(b.pageSize + "x" + b.pageCount);
  }
  assert.deepEqual(formats, ["9x1", "12x1", "9x1", "12x1", "9x1", "12x1"]);

  // Séquence conservée (trous et réservations), pages ajoutées si besoin.
  const records = Array.from({ length: 20 }, (_, i) => card("s" + i, "seq"));
  const state = {
    cards: records,
    binders: [
      { id: "seq", name: "Seq", pageSize: 12, pageCount: 3, slots: [] },
    ],
    wishes: [],
    lists: [],
  };
  const s = state.binders[0];
  records.forEach((record, i) => (s.slots[i < 10 ? i : i + 5] = slot(record)));
  s.slots[12] = reservation(5);
  s.slots.length = 30; // cases vides enregistrées en fin de tableau
  const sequence = () =>
    JSON.stringify(
      Array.from({ length: 25 }, (_, i) =>
        s.slots[i] ? s.slots[i].recordId || "R" : null,
      ),
    );
  const expected = sequence();
  const seen = [];
  for (let i = 0; i < 5; i++) {
    M.resize(s, s.pageSize === 12 ? 9 : 12);
    seen.push(s.pageSize + "x" + s.pageCount);
    assert.equal(sequence(), expected, "ordre, trous et réservations");
    assert(s.slots.length <= s.pageSize * s.pageCount);
    neutral(state);
  }
  // 25 cases utilisées : 12x3 → 9x3 (27 cases) puis stable.
  assert.deepEqual(seen, ["9x3", "12x3", "9x3", "12x3", "9x3"]);

  // Classeur plein en 12 : passer en 9 ajoute une page, une seule fois.
  const big = {
    id: "big",
    name: "Big",
    pageSize: 12,
    pageCount: 3,
    slots: Array.from({ length: 36 }, (_, i) => reservation(i)),
  };
  const bigSeen = [];
  for (let i = 0; i < 4; i++) {
    M.resize(big, big.pageSize === 12 ? 9 : 12);
    bigSeen.push(big.pageSize + "x" + big.pageCount);
  }
  assert.deepEqual(bigSeen, ["9x4", "12x4", "9x4", "12x4"]);
  // La page vide ainsi créée peut être supprimée.
  M.removePage(big, 3);
  assert.equal(big.pageCount, 3);
  assert.equal(big.slots.length, 36);
}

// --- Synchronisation : erreur de sauvegarde et modification simultanée ---
(async () => {
  const sync = { console, structuredClone, Error, AbortSignal };
  vm.createContext(sync);
  vm.runInContext(fs.readFileSync("dist/js/core/state.js", "utf8"), sync);
  vm.runInContext(
    fs.readFileSync("dist/js/binders/model.js", "utf8") +
      fs.readFileSync("dist/js/core/collection-sync.js", "utf8") +
      `;var binderMove = null;
      const elements = {};
      function $(s) { return (elements[s] ||= { open: false, inert: false }); }
      function isBulkSelection() { return false; }
      function closeModal() {}
      function render() { globalThis.renders++; }
      function toast(m) { globalThis.toasts.push(m); }
      async function authRequest() { return { user: { id: "u1" }, csrf: "t" }; }
      var Account = { user: { id: "u1" }, csrf: "t" };
      this.Sync = CollectionSync;`,
    sync,
  );
  sync.renders = 0;
  sync.toasts = [];
  const respond = (status, data) => ({
    status,
    ok: status < 400,
    headers: { get: () => "application/json" },
    json: async () => data,
  });
  const initial = {
    cards: [card("a1", "b"), card("u2")],
    binders: [
      {
        id: "b",
        name: "B",
        pageSize: 9,
        pageCount: 2,
        slots: [],
      },
    ],
    wishes: [],
    lists: [],
  };
  initial.binders[0].slots[0] = slot(initial.cards[0]);
  const reset = (revision) => {
    vm.runInContext(
      `state = ${JSON.stringify(initial)}; ready = true; CollectionSync.revision = ${revision}; CollectionSync.busy = false;`,
      sync,
    );
  };
  const current = () => plain(vm.runInContext("state", sync));
  const removeBinder = () =>
    sync.Sync.change(() =>
      vm.runInContext("BinderModel.removeBinder(state, 'b')", sync),
    );

  // 1. Échec réseau de l'écriture : retour exact à l'état précédent.
  reset(4);
  const requests = [];
  sync.fetch = async (path, options) => {
    requests.push([options.method, path]);
    if (options.method === "POST") throw new Error("réseau coupé");
    return respond(200, { accountId: "u1", revision: 4, state: initial });
  };
  assert.equal(await removeBinder(), false);
  assert.deepEqual(current(), initial, "classeur et rangement restaurés");
  assert.equal(sync.Sync.revision, 4);
  assert.match(sync.toasts.at(-1), /non confirmée/);

  // 2. Échec d'une suppression de page : la page est restaurée.
  reset(4);
  assert.equal(
    await sync.Sync.change(() =>
      vm.runInContext("BinderModel.removePage(state.binders[0], 1)", sync),
    ),
    false,
  );
  assert.equal(current().binders[0].pageCount, 2);

  // 3. Modification simultanée sur un autre appareil : conflit 409,
  //    la version en ligne est rechargée, rien n'est écrasé.
  reset(4);
  const remote = plain(initial);
  remote.binders[0].name = "Renommé sur le téléphone";
  sync.fetch = async (path, options) =>
    options.method === "POST"
      ? respond(409, { error: "La collection a changé sur un autre appareil." })
      : respond(200, { accountId: "u1", revision: 5, state: remote });
  assert.equal(await removeBinder(), false);
  assert.deepEqual(current(), remote);
  assert.equal(sync.Sync.revision, 5);
  assert.match(sync.toasts.at(-1), /autre appareil/);

  // 4. Une seule action à la fois : un second clic pendant l'envoi est ignoré.
  reset(5);
  let release;
  const sent = [];
  sync.fetch = (path, options) => {
    sent.push(JSON.parse(options.body));
    return new Promise((resolve) => (release = resolve));
  };
  const first = removeBinder();
  assert.equal(await removeBinder(), false, "second envoi refusé");
  await new Promise((r) => setImmediate(r));
  release(respond(200, { revision: 6 }));
  assert.equal(await first, true);
  assert.equal(sent.length, 1);
  // 5. Succès : la collection envoyée est valide côté serveur et complète.
  assert.equal(sent[0].revision, 5);
  neutral(sent[0].state);
  assert.equal(sent[0].state.binders.length, 0);
  assert.equal(copies(sent[0].state), copies(initial));
  assert(sent[0].state.cards.every((r) => r.binder === ""));
  assert.equal(sync.Sync.revision, 6);
  assert.deepEqual(current(), sent[0].state);

  console.log(
    "PASS: suppression de classeurs et de pages ; 1/9/12 pages, pages occupées ou réservées refusées, exemplaires regroupés conservés, format 9↔12 sans accumulation, erreur de sauvegarde, conflit et double clic.",
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
