// Consultation et export de la sauvegarde historique `myvault-v1` (issue #1).
// Vérifie la lecture seule, les cas limites et l'absence d'effet sur le compte.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");

const ACCOUNT = "00000000-0000-4000-8000-000000000001";
const records = new Map();
let writes = 0,
  readError = false;
const downloads = [];

function element(name) {
  return {
    name,
    innerHTML: "",
    textContent: "",
    style: {},
    open: false,
    classList: { toggle() {} },
    addEventListener() {},
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  };
}
const fixed = new Map(
  ["#settings", "#modal", "#modalbody", "#toast", ".close"].map((s) => [
    s,
    element(s),
  ]),
);
const dynamic = new Map();
const context = {
  console,
  Map,
  Set,
  Blob,
  setTimeout: () => 0,
  clearTimeout() {},
  localStorage: {
    getItem(key) {
      if (readError) throw new Error("SecurityError");
      return records.has(key) ? records.get(key) : null;
    },
    setItem() {
      writes++;
      throw new Error("Écriture interdite pendant ce test");
    },
    removeItem() {
      writes++;
      throw new Error("Suppression interdite pendant ce test");
    },
    clear() {
      writes++;
      throw new Error("Suppression interdite pendant ce test");
    },
  },
  URL: {
    createObjectURL(blob) {
      downloads.push({ blob });
      return "blob:test";
    },
    revokeObjectURL() {},
  },
  document: {
    querySelector(selector) {
      if (fixed.has(selector)) return fixed.get(selector);
      const id = selector.slice(1);
      if (!fixed.get("#modalbody").innerHTML.includes(`id="${id}"`))
        return null;
      if (!dynamic.has(selector)) dynamic.set(selector, element(selector));
      return dynamic.get(selector);
    },
    querySelectorAll: () => [],
    createElement() {
      return {
        click() {
          downloads.at(-1).name = this.download;
        },
      };
    },
  },
  bindImages() {},
  CollectionSync: {
    revision: 7,
    change() {
      throw new Error("La collection du compte ne doit pas être modifiée");
    },
  },
};
vm.createContext(context);
for (const file of ["core/storage.js", "core/dom.js", "core/state.js"])
  vm.runInContext(fs.readFileSync("dist/js/" + file, "utf8"), context);
vm.runInContext(
  fs.readFileSync("dist/js/core/settings.js", "utf8") +
    ";this.legacyBackupDialog=legacyBackupDialog;this.openLegacyBackup=openLegacyBackup",
  context,
);
const run = (code) => vm.runInContext(code, context);
const storage = run("CollectionStorage");
storage.useAccount(ACCOUNT);

// Compte déjà non vide : sa collection en ligne et sa sauvegarde locale propre.
const accountState = {
  cards: [{ id: "c1", cardId: "sv01-001", name: "Compte", qty: 2 }],
  binders: [{ id: "b1", name: "Classeur du compte", slots: [] }],
  wishes: [],
  lists: [],
};
run("state = " + JSON.stringify(accountState) + "; ready = true;");
const accountKey = "myvault-v1:account:" + ACCOUNT;
records.set(accountKey, JSON.stringify({ ...accountState, binders: [] }));
const accountRaw = records.get(accountKey);

const modalHtml = () => fixed.get("#modalbody").innerHTML;
const settingsHtml = () => {
  dynamic.clear();
  fixed.get("#settings").onclick();
  return modalHtml();
};
async function exported() {
  const last = downloads.at(-1);
  return {
    name: last.name,
    type: last.blob.type,
    text: await last.blob.text(),
  };
}

(async () => {
  // 1. Clé absente : rien n'est proposé.
  assert.deepEqual({ ...storage.inspectLegacy() }, { status: "absent" });
  assert(!settingsHtml().includes("legacy-open"));
  context.openLegacyBackup();
  assert.match(fixed.get("#toast").textContent, /Aucune ancienne sauvegarde/);

  // 2. Stockage inaccessible (navigation privée, blocage) : pas d'erreur.
  readError = true;
  assert.deepEqual({ ...storage.inspectLegacy() }, { status: "unavailable" });
  readError = false;

  // 3. JSON corrompu ou format inattendu : export brut, sans récapitulatif.
  for (const raw of ["{broken", "[]", "12", "null", '{"cards":"x"}']) {
    records.set("myvault-v1", raw);
    const info = storage.inspectLegacy();
    assert.equal(info.status, "corrupt", raw);
    assert.equal(info.raw, raw);
    assert.equal(info.summary, undefined);
  }
  records.set("myvault-v1", "{broken");
  assert(settingsHtml().includes('id="legacy-open"'));
  dynamic.clear();
  context.openLegacyBackup();
  assert.match(modalHtml(), /illisible/);
  assert.doesNotMatch(modalHtml(), /legacy-summary/);
  run('$("#legacy-download").onclick()');
  assert.deepEqual(await exported(), {
    name: "myvault-sauvegarde-historique-illisible.txt",
    type: "text/plain",
    text: "{broken",
  });

  // 4. Sauvegarde vide : récapitulatif à zéro, export possible.
  for (const raw of [
    "{}",
    '{"cards":[],"binders":[],"wishes":[],"lists":[]}',
  ]) {
    records.set("myvault-v1", raw);
    const info = storage.inspectLegacy();
    assert.equal(info.status, "empty");
    assert.deepEqual(
      { ...info.summary },
      {
        records: 0,
        copies: 0,
        binders: 0,
        wishLists: 0,
        wishEntries: 0,
        lists: 0,
      },
    );
  }
  dynamic.clear();
  context.openLegacyBackup();
  assert.match(modalHtml(), /ne contient aucune carte/);

  // 5. Sauvegarde remplie : récapitulatif et export identique à l'octet près.
  const legacy = {
    cards: [
      {
        id: "a",
        cardId: "base1-4",
        name: "<img src=x onerror=alert(1)>",
        qty: 3,
      },
      { id: "b", name: "Saisie manuelle", set: "Base", qty: "2" },
      { id: "c", cardId: "base1-58", name: "Pikachu" },
      { id: "d", cardId: "base1-1", name: "Quantité invalide", qty: -4 },
    ],
    binders: [{ id: "x", name: "Mon classeur secret", slots: [] }],
    wishes: [
      {
        id: "w",
        name: "À trouver",
        entries: [{ cardId: "a" }, { cardId: "b" }],
      },
      { id: "v", name: "Vide" },
    ],
    lists: [],
    autreChamp: { conserve: true },
  };
  const legacyRaw = JSON.stringify(legacy);
  records.set("myvault-v1", legacyRaw);
  const info = storage.inspectLegacy();
  assert.equal(info.status, "valid");
  assert.equal(info.raw, legacyRaw);
  assert.deepEqual(
    { ...info.summary },
    {
      records: 4,
      copies: 7,
      binders: 1,
      wishLists: 2,
      wishEntries: 2,
      lists: 0,
    },
  );
  const settings = settingsHtml();
  assert(settings.includes('id="legacy-open"'));
  // L'export du compte et l'import existant restent inchangés.
  assert(settings.includes('id="export"'));
  assert(settings.includes('id="export-local"'));
  assert(!settings.includes('id="preview-local"'), "compte déjà synchronisé");
  // Le contenu n'est pas affiché avant une action explicite.
  assert.doesNotMatch(settings, /Pikachu|Mon classeur secret|base1/);
  run('$("#legacy-open").onclick()');
  const dialog = modalHtml();
  assert.match(dialog, /<b>7<\/b> exemplaire\(s\)/);
  assert.match(dialog, /<b>1<\/b> classeur\(s\)/);
  assert.match(dialog, /<b>2<\/b> liste\(s\) de souhaits/);
  assert.match(dialog, /n’est rattachée à aucun compte/);
  assert.match(dialog, /n’est pas proposé/);
  // Récapitulatif chiffré seulement : ni noms de cartes ni balises injectées.
  assert.doesNotMatch(dialog, /Pikachu|Mon classeur secret|<img|onerror/);
  assert(!dialog.includes("import-local"));
  run('$("#legacy-download").onclick()');
  assert.deepEqual(await exported(), {
    name: "myvault-sauvegarde-historique.json",
    type: "application/json",
    text: legacyRaw,
  });

  // 6. Le texte du dialogue reste correct pour des valeurs inattendues.
  const html = context.legacyBackupDialog({
    status: "valid",
    summary: {
      records: "<b>",
      copies: 1,
      binders: 0,
      wishLists: 0,
      wishEntries: 0,
      lists: 1,
    },
  });
  assert(html.includes("&lt;b&gt;"));
  assert(html.includes("autre(s) liste(s)"));

  // 7. Aucun effet sur le compte, le stockage ou la synchronisation.
  assert.equal(writes, 0, "aucune écriture dans localStorage");
  assert.equal(records.get("myvault-v1"), legacyRaw, "clé historique intacte");
  assert.equal(
    records.get(accountKey),
    accountRaw,
    "sauvegarde du compte intacte",
  );
  assert.equal(run("JSON.stringify(state)"), JSON.stringify(accountState));
  assert.equal(run("CollectionSync.revision"), 7);
  assert.equal(storage.accountId, ACCOUNT);
  // `load()` continue de lire uniquement la clé du compte connecté.
  assert.equal(storage.load().cards[0].name, "Compte");
  assert.equal(storage.load().binders.length, 0);

  console.log(
    "PASS: sauvegarde historique myvault-v1 en lecture seule ; clé absente, stockage bloqué, JSON corrompu, sauvegarde vide ou remplie, export fidèle, compte non vide inchangé.",
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
