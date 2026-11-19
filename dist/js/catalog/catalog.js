const cardNumberOrder = new Intl.Collator("fr", {
  numeric: true,
  sensitivity: "base",
});
function compareCardNumbers(a, b) {
  const x = String(a.localId || ""),
    y = String(b.localId || "");
  const nx = /^\d/.test(x),
    ny = /^\d/.test(y);
  return (
    (nx === ny ? 0 : nx ? -1 : 1) ||
    cardNumberOrder.compare(x, y) ||
    cardNumberOrder.compare(a.id, b.id)
  );
}
function sortCatalogueCards() {
  catalog.sets.sort(
    (a, b) =>
      (Date.parse(b.releaseDate) || 0) - (Date.parse(a.releaseDate) || 0),
  );
  const order = new Map(catalog.sets.map((s, i) => [s.id, i]));
  catalog.cards.sort(
    (a, b) =>
      (order.get(a.setId) ?? Infinity) - (order.get(b.setId) ?? Infinity) ||
      compareCardNumbers(a, b),
  );
}
function setLogo(s) {
  if (!s) return "";
  const code = setLogos[s.id],
    url = code
      ? `assets/set-logos/${code}.png`
      : s.logo
        ? s.logo + ".webp"
        : "";
  return `<span class="set-logo" aria-hidden="true">${url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false">` : ""}<span ${url ? "hidden" : ""}>${esc(setCode(s))}</span></span>`;
}
function setCode(s) {
  return setLogos[s.id] || imageMap[s.id] || s.id.toUpperCase();
}
const collectionBlockOrder = [
  "Méga-Évolution",
  "Écarlate et Violet",
  "Épée et Bouclier",
  "Soleil et Lune",
  "XY",
  "Noir et Blanc",
  "Appel des légendes",
  "HeartGold SoulSilver",
  "Platine",
  "Diamant et Perle",
  "EX",
  "Wizards",
  "Promos",
  "Ligue Pokémon",
  "Jumbos",
  "Kit du Dresseur",
  "World Championships",
  "McDonald's",
  "Divers",
];
async function loadCatalog() {
  loadError = false;
  ready = false;
  render();
  try {
    const r = await fetch("data/catalog.json", {
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw Error();
    catalog = await r.json();
    if (!Array.isArray(catalog.cards) || !Array.isArray(catalog.sets))
      throw Error();
    sortCatalogueCards();
    byCard = new Map(catalog.cards.map((c) => [c.id, c]));
    bySet = new Map(catalog.sets.map((s) => [s.id, s]));
    ready = true;
  } catch {
    loadError = true;
  }
  render();
}
