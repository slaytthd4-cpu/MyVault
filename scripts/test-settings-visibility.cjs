// Vérifie que la gestion de la collection est exclusivement en ligne dans l’UI.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const settings = { onclick: null };
let rendered = null;
const context = {
  $: (selector) => {
    assert.equal(selector, "#settings");
    return settings;
  },
  state: { cards: [], binders: [], wishes: [], lists: [] },
  catalog: { cards: Array(10), sets: Array(2) },
  modal: (html) => { rendered = html; },
  CollectionStorage: {
    load() { throw new Error("Le stockage local ne doit pas être lu pour afficher Informations."); },
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync("dist/js/core/settings.js", "utf8"), context);
settings.onclick();
assert.match(rendered, /sauvegardée sur ton compte/);
assert.match(rendered, /10 cartes et 2 extensions/);
assert.doesNotMatch(rendered, /id="(?:export|export-local|preview-local|legacy-open)"/);
assert.doesNotMatch(rendered, /Importer|Exporter|export JSON/);
console.log("PASS: Informations sans boutons d'import/export ; aucune lecture du stockage local.");
