// Badges à niveaux (dist/js/collection/badges.js) : seuils, niveau atteint,
// progression vers le suivant, comptage des cartes (copies, différentes,
// extensions commencées et complètes, raretés spéciales).
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");

const cards = [
  { id: "a-1", setId: "a", rarity: "Commune" },
  { id: "a-2", setId: "a", rarity: "Illustration rare" },
  { id: "b-1", setId: "b", rarity: "Hyper rare" },
  { id: "b-2", setId: "b", rarity: "Commune" },
];
const ctx = {
  byCard: new Map(cards.map((c) => [c.id, c])),
  bySet: new Map([
    ["a", { id: "a", available: 2 }],
    ["b", { id: "b", available: 5 }],
  ]),
  catalogSetId: (id) => id,
  cardRarities: () => new Map(cards.map((c) => [c.id, c.rarity])),
  rarityHolo: (r) => ({ "Illustration rare": "art", "Hyper rare": "gold" })[r] || "",
  historyAxis: new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
};
vm.createContext(ctx);
vm.runInContext(
  fs.readFileSync("dist/js/collection/badges.js", "utf8") +
    "\nthis.badgeMetrics = badgeMetrics; this.badgeLevel = badgeLevel; this.badgeSummary = badgeSummary; this.BADGE_FAMILIES = BADGE_FAMILIES; this.badgeGrid = badgeGrid;",
  ctx,
);
let checks = 0;
const check = (a, b, label) => {
  assert.deepEqual(a, b, label);
  checks++;
};
const family = (id) => ctx.BADGE_FAMILIES.find((f) => f.id === id);

const m = ctx.badgeMetrics({
  cards: [
    { cardId: "a-1", qty: 3 },
    { cardId: "a-2", qty: 1 },
    { cardId: "b-1", qty: 2 },
    { cardId: "inconnue", qty: 5 },
  ],
  filed: 4,
  value: 120,
  friends: null,
});
check(
  { ...m },
  { copies: 11, distinct: 3, started: 2, complete: 1, special: 2, filed: 4, value: 120, friends: null },
  "Chiffres de la collection",
);
const collector = family("collector");
check(ctx.badgeLevel(collector, { copies: 0 }).tier, -1, "Aucun niveau");
check(ctx.badgeLevel(collector, { copies: 49 }).tier, -1, "Juste avant le bronze");
check(ctx.badgeLevel(collector, { copies: 50 }).tier, 0, "Bronze au seuil exact");
check(ctx.badgeLevel(collector, { copies: 250 }).tier, 1, "Argent");
check(ctx.badgeLevel(collector, { copies: 1000 }).tier, 2, "Or");
const top = ctx.badgeLevel(collector, { copies: 99999 });
check([top.tier, top.next, top.progress], [3, null, 1], "Diamant : niveau maximum");
const mid = ctx.badgeLevel(collector, { copies: 150 });
check([mid.tier, mid.next, mid.progress], [0, 250, 0.5], "Progression vers l'argent");
check(ctx.badgeLevel(family("treasurer"), { value: null }), null, "Valeur inconnue : pas de niveau");
check(ctx.badgeLevel(family("completist"), m).tier, 0, "Une extension complète : bronze");
check(ctx.badgeLevel(family("hunter"), m).tier, 0, "Cartes spéciales comptées");
const summary = ctx.badgeSummary({ copies: 5000, distinct: 0, started: 0, complete: 0, special: 0, filed: 0, value: 0, friends: 0 });
check([summary.earned, summary.total], [4, 32], "4 niveaux sur 32");
for (const f of ctx.BADGE_FAMILIES)
  assert(f.steps.every((s, i) => i === 0 || s > f.steps[i - 1]), "Seuils croissants : " + f.id);
checks++;
const friendGrid = ctx.badgeGrid({ ...m, friends: null }, { self: false });
assert(!friendGrid.includes("Sociable"), "Le nombre d'amis d'un ami n'est pas affiché");
checks++;
console.log(`PASS: badges — ${checks} contrôles (seuils, niveaux, progression, comptage, valeur inconnue, vue d'un ami).`);
