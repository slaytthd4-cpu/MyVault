// Recherche de cartes (dist/js/catalog/fuzzy-search.js) sur le vrai catalogue :
// mots dans n'importe quel ordre, accents et tirets ignorés, puis recherche
// approchante quand rien ne correspond exactement.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");

const catalog = JSON.parse(fs.readFileSync("dist/data/catalog.json", "utf8"));
const ctx = {
  catalog,
  ready: true,
  norm: (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase(),
};
vm.createContext(ctx);
vm.runInContext(
  fs.readFileSync("dist/js/catalog/fuzzy-search.js", "utf8") +
    "\nthis.cardSearch = cardSearch; this.typoDistance = typoDistance;",
  ctx,
);
let checks = 0;
const find = (query) => {
  const search = ctx.cardSearch(query);
  let found = catalog.cards.filter((c) => search.test(c));
  if (!found.length && search.relax())
    found = catalog.cards.filter((c) => search.test(c));
  return { search, names: [...new Set(found.map((c) => c.name))], found };
};
const expect = (query, fuzzy, name, label) => {
  const { search, names } = find(query);
  assert.equal(search.fuzzy, fuzzy, label + " (approchante ?)");
  assert(
    names.some((n) => n === name || n.startsWith(name)),
    `${label} : ${name} attendu, trouvé ${names.slice(0, 5).join(", ")}`,
  );
  checks++;
  return search;
};

expect("dracaufeu ex", false, "Dracaufeu-ex", "Tiret ignoré");
expect("ex dracaufeu", false, "Dracaufeu-ex", "Mots dans n'importe quel ordre");
expect("evoli", false, "Évoli", "Accents ignorés");
expect("PIKACHU", false, "Pikachu", "Majuscules ignorées");
const s1 = expect("dracofeu", true, "Dracaufeu", "Lettre remplacée");
assert.match(s1.suggestion, /Dracaufeu/);
checks++;
expect("pikahcu", true, "Pikachu", "Lettres inversées");
expect("mewtow", true, "Mewtwo", "Lettres inversées (Mewtwo)");
expect("salamech", false, "Salamèche", "Début du nom suffit");
expect("slameche", true, "Salamèche", "Lettre en moins");
expect("dracofeu ex", true, "Dracaufeu-ex", "Faute + autre mot exact");
expect("ronflexx", true, "Ronflex", "Lettre en trop");

const none = find("xqzwvk");
assert.equal(none.found.length, 0, "Mot inventé : aucun résultat");
assert.equal(none.search.fuzzy, false);
checks++;
assert.equal(find("abc").search.fuzzy, false, "Mot court : pas d'approximation");
checks++;
// Le numéro reste exact : « 125 » ne devient pas « 126 ».
const numbers = find("125").found;
assert(numbers.length && numbers.every((c) => /125/.test(c.localId + c.id)));
checks++;
assert.equal(ctx.typoDistance("pikachu", "pikahcu", 2), 1);
assert.equal(ctx.typoDistance("dracaufeu", "dracofeu", 2), 2);
checks += 2;
// Rapide : recherche approchante sur tout le catalogue.
const start = process.hrtime.bigint();
find("dracofeu salamech pikahcu");
const ms = Number(process.hrtime.bigint() - start) / 1e6;
assert(ms < 1500, `trop lent : ${ms} ms`);
checks++;
console.log(
  `PASS: recherche — ${checks} contrôles (ordre des mots, accents, tirets, fautes de frappe, mots inventés, numéros exacts, ${Math.round(ms)} ms sur ${catalog.cards.length} cartes).`,
);
