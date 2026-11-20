// Raretés : chaque rareté du catalogue a un nom français, un symbole et un
// effet holo connus ; les doublons de la source sont fusionnés.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const context = { console, document: {}, window: {} };
vm.createContext(context);
for (const file of [
  "dist/js/catalog/rarities.js",
  "dist/js/catalog/filters.js",
])
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
const run = (code) => vm.runInContext(code, context);
const raw = run("Object.keys(cardFilterMetadata.rarities)");
const table = run("rarityTable");
for (const name of raw) {
  const key = run(`canonicalRarity(${JSON.stringify(name)})`);
  assert(table[key], "rareté sans nom français : " + name);
  assert(
    run(`rarityRank.has(${JSON.stringify(key)})`),
    "rareté non classée : " + key,
  );
}
assert.equal(run('canonicalRarity("Rare Holo")'), "Holo Rare");
assert.equal(run('rarityLabel("Rare Holo")'), "Rare holo");
const index = run("cardRarities()");
assert(
  ![...index.values()].includes("Rare Holo"),
  "doublon Rare Holo fusionné",
);
assert.equal(run('raritySymbol("Hyper rare", "sv03")'), "★★★");
assert.equal(run('rarityHolo("Commune")'), "");
assert.equal(run('rarityHolo("Shiny rare")'), "shiny");
assert.equal(run('rarityHolo("Hyper rare")'), "gold");
const css = fs.readFileSync("dist/css/card-gallery.css", "utf8");
for (const tier of new Set(
  Object.values(table)
    .map((r) => r[4])
    .filter(Boolean),
))
  assert.match(
    css,
    new RegExp(`\\.holo-${tier} \\.holo-shine`),
    "effet sans style : " + tier,
  );
console.log(
  `PASS: raretés — ${raw.length} noms de la source, ${new Set(raw.map((r) => run(`canonicalRarity(${JSON.stringify(r)})`))).size} raretés en français, effets holo stylés.`,
);
