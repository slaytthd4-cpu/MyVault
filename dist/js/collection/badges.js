/**
 * Badges à niveaux (bronze, argent, or, diamant), calculés à partir de la
 * collection : rien n'est enregistré, ils sont donc toujours à jour (cartes
 * ajoutées ou retirées). Visibles par soi (Compte → Mes badges) et par ses
 * amis qui voient déjà sa collection (onglet « Badges » de sa collection).
 * Un badge débloqué pendant un ajout est fêté (CollectionSync.change).
 */
const BADGE_TIERS = [
  { key: "bronze", label: "Bronze" },
  { key: "silver", label: "Argent" },
  { key: "gold", label: "Or" },
  { key: "diamond", label: "Diamant" },
];

const BADGE_GOALS = ["le bronze", "l’argent", "l’or", "le diamant"];

const BADGE_FAMILIES = [
  { id: "collector", icon: "🗂️", name: "Collectionneur", unit: ["carte", "cartes"], steps: [50, 250, 1000, 5000], metric: "copies" },
  { id: "encyclopedist", icon: "📖", name: "Encyclopédiste", unit: ["carte différente", "cartes différentes"], steps: [25, 150, 600, 2500], metric: "distinct" },
  { id: "explorer", icon: "🧭", name: "Explorateur", unit: ["extension commencée", "extensions commencées"], steps: [3, 10, 25, 60], metric: "started" },
  { id: "completist", icon: "🏆", name: "Complétiste", unit: ["extension complète", "extensions complètes"], steps: [1, 3, 10, 25], metric: "complete" },
  { id: "hunter", icon: "✨", name: "Chasseur de raretés", unit: ["carte spéciale", "cartes spéciales"], hint: "Illustrations rares, cartes dorées et chromatiques", steps: [1, 15, 60, 200], metric: "special" },
  { id: "archivist", icon: "📒", name: "Archiviste", unit: ["carte rangée", "cartes rangées"], hint: "Cartes rangées dans un classeur", steps: [25, 200, 1000, 4000], metric: "filed" },
  { id: "treasurer", icon: "💶", name: "Trésorier", unit: ["", ""], hint: "Valeur estimée de la collection (cote Cardmarket)", steps: [100, 500, 2500, 10000], metric: "value" },
  { id: "social", icon: "👥", name: "Sociable", unit: ["ami", "amis"], steps: [1, 5, 15, 30], metric: "friends" },
];

// Chiffres de la collection utiles aux badges. `cards` : [{ cardId, qty }] ;
// `filed` : nombre de cartes rangées ; `value` et `friends` : null si inconnus.
function badgeMetrics({ cards, filed, value = null, friends = null }) {
  const distinct = new Set();
  let copies = 0;
  for (const x of cards) {
    copies += Number(x.qty || 1);
    if (x.cardId && byCard.has(x.cardId)) distinct.add(x.cardId);
  }
  const sets = new Map();
  const rarities = cardRarities();
  let special = 0;
  for (const id of distinct) {
    const card = byCard.get(id);
    const setId = catalogSetId(card.setId);
    sets.set(setId, (sets.get(setId) || 0) + 1);
    if (["art", "gold", "shiny"].includes(rarityHolo(rarities.get(id) || "")))
      special++;
  }
  let complete = 0;
  for (const [id, have] of sets) {
    const set = bySet.get(id);
    if (set?.available && have >= set.available) complete++;
  }
  return {
    copies,
    distinct: distinct.size,
    started: sets.size,
    complete,
    special,
    filed,
    value,
    friends,
  };
}

function myBadgeMetrics(source = state) {
  const prices = source.cards
    .filter((r) => r.cardId)
    .every((r) => marketPrices.has(r.cardId));
  return badgeMetrics({
    cards: source.cards,
    filed: source.cards
      .filter((r) => r.binder)
      .reduce((n, r) => n + Number(r.qty || 1), 0),
    value: prices ? collectionValuation(source.cards).value : null,
    friends: Friends.data ? Friends.data.friends.length : null,
  });
}

// Niveau atteint dans une famille (-1 : aucun) et ce qu'il reste à faire.
function badgeLevel(family, metrics) {
  const amount = metrics[family.metric];
  if (amount === null || amount === undefined) return null;
  let tier = -1;
  family.steps.forEach((step, i) => amount >= step && (tier = i));
  const next = family.steps[tier + 1] ?? null;
  const previous = tier >= 0 ? family.steps[tier] : 0;
  return {
    amount,
    tier,
    next,
    progress: next ? Math.max(0, (amount - previous) / (next - previous)) : 1,
  };
}

function badgeSummary(metrics) {
  const levels = BADGE_FAMILIES.map((f) => ({ family: f, level: badgeLevel(f, metrics) }));
  return {
    levels,
    earned: levels.reduce((n, x) => n + ((x.level?.tier ?? -1) + 1), 0),
    total: BADGE_FAMILIES.length * BADGE_TIERS.length,
  };
}

// « 1 extension commencée », « 3 extensions commencées » (0 et 1 au singulier).
const badgeUnit = (family, n) => family.unit[n > 1 ? 1 : 0];
const badgeNumber = (family, n) =>
  family.metric === "value"
    ? historyAxis.format(n)
    : Number(n).toLocaleString("fr-FR");

// Médaille : couleur du niveau, ou grise si aucun niveau.
function badgeMedal(family, tier, size = "") {
  const key = tier >= 0 ? BADGE_TIERS[tier].key : "locked";
  return `<span class="badge-medal ${key} ${size}" aria-hidden="true"><span>${family.icon}</span></span>`;
}

// Grille de toutes les familles (page Mes badges, ou collection d'un ami).
function badgeGrid(metrics, { self = true } = {}) {
  return `<div class="badge-grid">${badgeSummary(metrics)
    .levels.map(({ family, level }) => {
      if (!level)
        return self || family.metric !== "friends"
          ? `<div class="badge-card unknown">${badgeMedal(family, -1)}<span class="badge-text"><b>${family.name}</b><small>${family.metric === "value" ? (self ? "Valeur en cours de calcul…" : "Valeur privée") : "Indisponible"}</small></span></div>`
          : "";
      const tier = level.tier;
      return `<div class="badge-card${tier >= 0 ? " earned " + BADGE_TIERS[tier].key : ""}">
        ${badgeMedal(family, tier)}
        <span class="badge-text">
          <b>${family.name}${tier >= 0 ? ` <em>${BADGE_TIERS[tier].label}</em>` : ""}</b>
          <small>${family.hint ? family.hint + " · " : ""}${badgeNumber(family, level.amount)} ${badgeUnit(family, level.amount)}</small>
          ${
            level.next
              ? `<span class="badge-bar"><i style="width:${Math.round(level.progress * 100)}%"></i></span><small class="badge-next">${badgeNumber(family, level.next)} ${badgeUnit(family, level.next)} pour ${BADGE_GOALS[tier + 1]}</small>`
              : '<small class="badge-next max">Niveau maximum atteint 💎</small>'
          }
          <span class="badge-steps">${family.steps
            .map(
              (step, i) =>
                `<i class="${BADGE_TIERS[i].key}${i <= tier ? " on" : ""}" title="${BADGE_TIERS[i].label} : ${badgeNumber(family, step)}"></i>`,
            )
            .join("")}</span>
        </span>
      </div>`;
    })
    .join("")}</div>`;
}

// Résumé de la page Compte : médailles obtenues, un appui ouvre Mes badges.
function badgeStrip(metrics) {
  const { levels, earned, total } = badgeSummary(metrics);
  const won = levels
    .filter((x) => (x.level?.tier ?? -1) >= 0)
    .sort((a, b) => b.level.tier - a.level.tier);
  return `<button type="button" class="badge-strip" id="badges-open">
    <span class="badge-strip-head"><b>🏅 Mes badges</b><small>${earned} / ${total} niveaux</small></span>
    <span class="badge-strip-medals">${
      won.length
        ? won.map((x) => badgeMedal(x.family, x.level.tier, "small")).join("")
        : '<small class="badge-strip-empty">Ajoute des cartes pour gagner tes premiers badges</small>'
    }</span>
    <i aria-hidden="true">›</i>
  </button>`;
}

function badgesView() {
  // Les cotes servent au badge Trésorier.
  const ids = state.cards.filter((r) => r.cardId).map((r) => r.cardId);
  const draw = () => {
    if (page !== "Badges") return;
    const metrics = myBadgeMetrics();
    const { earned, total } = badgeSummary(metrics);
    $("#main").innerHTML = `<section class="badges-page">
      <div class="catalog-selection-tools"><button class="back" id="back" type="button">← Mon compte</button></div>
      <div class="badges-hero"><span class="badges-hero-count"><b>${earned}</b> / ${total}</span><span>niveaux obtenus · bronze, argent, or puis diamant</span></div>
      ${badgeGrid(metrics)}
      <p class="note">Les badges sont calculés à partir de ta collection : ils suivent tes ajouts et tes retraits. Tes amis les voient s’ils peuvent voir ta collection.</p>
    </section>`;
    $("#back").onclick = () => go("Compte");
  };
  draw();
  if (!Friends.data) Friends.load().then(draw);
  loadMarketPrices(ids).then(draw);
}

// Fête les niveaux gagnés par une modification de la collection.
const Badges = {
  celebrateNew(previous) {
    try {
      const before = badgeSummary(myBadgeMetrics(previous)).levels;
      const after = badgeSummary(myBadgeMetrics(state)).levels;
      const gained = after.filter(
        (x, i) => (x.level?.tier ?? -1) > (before[i].level?.tier ?? -1),
      );
      if (!gained.length) return;
      const best = gained.sort((a, b) => b.level.tier - a.level.tier)[0];
      // Après la bulle d'ajout de carte (2,6 s).
      setTimeout(() => showBadgeUnlock(best.family, best.level.tier, gained.length), 2900);
    } catch {
      /* jamais bloquant */
    }
  },
};

function showBadgeUnlock(family, tier, count) {
  document.querySelector(".badge-unlock")?.remove();
  const box = document.createElement("button");
  box.type = "button";
  box.className = "badge-unlock " + BADGE_TIERS[tier].key;
  box.setAttribute("role", "status");
  box.innerHTML = `${badgeMedal(family, tier, "big")}<span><small>Badge débloqué !</small><b>${family.name} · ${BADGE_TIERS[tier].label}</b>${count > 1 ? `<small>et ${count - 1} autre${count > 2 ? "s" : ""}</small>` : ""}</span><span class="badge-unlock-sparks" aria-hidden="true">${"<i></i>".repeat(10)}</span>`;
  box.onclick = () => {
    box.remove();
    go("Badges");
  };
  ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append(box);
  navigator.vibrate?.([30, 50, 30]);
  setTimeout(() => box.classList.add("leaving"), 4200);
  setTimeout(() => box.remove(), 4700);
}
