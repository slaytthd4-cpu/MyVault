function owned(id) {
  return state.cards
    .filter((c) => c.cardId === id)
    .reduce((n, c) => n + Number(c.qty || 1), 0);
}
function countsBySet() {
  const counts = new Map(),
    seen = new Set();
  for (const { cardId } of state.cards) {
    if (seen.has(cardId)) continue;
    const card = byCard.get(cardId);
    if (!card) continue;
    seen.add(cardId);
    const series = catalogSetId(card.setId);
    counts.set(series, (counts.get(series) || 0) + 1);
  }
  return counts;
}
function collectionCountLabel(id) {
  const quantity = owned(id);
  return quantity
    ? `Mes exemplaires · ${quantity}`
    : "Pas encore dans ta collection";
}
function addInventoryCopy(c, variant, quantity = 1, details) {
  const record =
    !details &&
    state.cards.find(
      (x) =>
        x.cardId === c.id &&
        x.variant === variant &&
        !x.binder &&
        !x.details &&
        x.qty + quantity <= 100000,
    );
  if (record) record.qty += quantity;
  else
    state.cards.push({
      id: crypto.randomUUID(),
      cardId: c.id,
      name: c.name,
      set: c.setId,
      variant,
      binder: "",
      qty: quantity,
      ...(details ? { details } : {}),
    });
}
async function addOwned(
  c,
  variant = "non précisée",
  binder = "",
  quantity = 1,
  details,
) {
  const target = binder && state.binders.find((entry) => entry.id === binder);
  if (binder && !target) {
    toast("Ce classeur n’est plus disponible.");
    return false;
  }
  if (
    target &&
    quantity >
      Math.min(
        40000 - state.cards.length,
        target.pageSize * 5000 - target.slots.filter(Boolean).length,
      )
  ) {
    toast(
      "Il reste trop peu de places pour ajouter cette quantité au classeur.",
    );
    return false;
  }
  const ok = await CollectionSync.change(() => {
    if (target) {
      const plan = BinderModel.bulkPlan(target, quantity);
      for (const position of plan.positions) {
        const record = BinderModel.put(
          state,
          target,
          position,
          c,
          variant,
          "new",
          crypto.randomUUID(),
        );
        if (details) record.details = details;
      }
      target.pageCount = plan.pages;
      return;
    }
    addInventoryCopy(c, variant, quantity, details);
  });
  if (!ok) return false;
  if (["Extension", "Catalogue", "Mes cartes"].includes(page) && $("#cardgrid"))
    drawCards();
  if (!["Extension", "Catalogue", "Mes cartes"].includes(page)) render();
  toast(
    (quantity === 1 ? "Carte ajoutée" : `${quantity} exemplaires ajoutés`) +
      (binder ? " au classeur" : " à votre collection"),
  );
  return ok;
}
// Retire un exemplaire d'une ligne de la collection ; la dernière libère sa
// case de classeur. Utilisé par la fiche et par la page des doubles.
function removeOneCopy(recordId) {
  return CollectionSync.change(() => {
    const x = state.cards.find((x) => x.id === recordId);
    if (!x) throw Error("Cet exemplaire n’est plus disponible.");
    if (--x.qty > 0) return;
    const binder = state.binders.find((entry) => entry.id === x.binder);
    if (binder) {
      const index = binder.slots.findIndex((slot) => slot?.recordId === x.id);
      if (index >= 0) binder.slots[index] = null;
    }
    state.cards = state.cards.filter((y) => y !== x);
  });
}
const copyCurrency = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});
// Détails d'un exemplaire, toujours visibles et alignés dans la fiche.
function copyFacts(details) {
  if (!details) return "";
  const money = (cents) =>
    Number.isInteger(cents) ? copyCurrency.format(cents / 100) : "";
  const rows = [
    ["Acheté", money(details.purchasePriceCents)],
    ["Valeur estimée", money(details.estimatedValueCents)],
    [
      "Date d’achat",
      typeof details.purchaseDate === "string"
        ? details.purchaseDate.split("-").reverse().join("/")
        : "",
    ],
    ["Provenance", details.source],
    ["État", details.condition],
    ["Gradation", details.grade],
    ["Notes", details.notes],
  ].filter(([, value]) => value);
  return rows.length
    ? `<dl class="copy-facts">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`
    : "";
}
function savedCopyDetails(details) {
  if (!details) return "";
  const rows = [
    ["État", details.condition],
    ["Gradation", details.grade],
    [
      "Prix d’achat unitaire",
      Number.isInteger(details.purchasePriceCents)
        ? copyCurrency.format(details.purchasePriceCents / 100)
        : "",
    ],
    [
      "Valeur estimée unitaire",
      Number.isInteger(details.estimatedValueCents)
        ? copyCurrency.format(details.estimatedValueCents / 100)
        : "",
    ],
    [
      "Date d’achat",
      typeof details.purchaseDate === "string"
        ? details.purchaseDate.split("-").reverse().join("/")
        : "",
    ],
    ["Provenance", details.source],
    ["Notes", details.notes],
  ].filter(([, value]) => value);
  if (!rows.length) return "";
  return `<details class="saved-copy-details"><summary>Détails enregistrés</summary><dl>${rows.map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join("")}</dl></details>`;
}
function drawCopies(c) {
  const copies = state.cards.filter((x) => x.cardId === c.id);
  $("#copies").innerHTML = copies.length
    ? copies
        .map((x) => {
          const binder =
            state.binders.find((b) => b.id === x.binder)?.name ||
            "Cartes à ranger";
          const facts = copyFacts(x.details);
          return `<article class="copy-card"><div class="copy-head"><span class="copy-variant">${esc(x.variant && x.variant !== "non précisée" ? x.variant : "Version non précisée")}</span><span class="copy-qty">×${x.qty}</span><button class="copy-remove" type="button" data-minus="${esc(x.id)}" aria-label="Retirer un exemplaire">−</button></div><p class="copy-binder">${esc(binder)}</p>${facts}</article>`;
        })
        .join("")
    : "";
  document.querySelectorAll("[data-minus]").forEach(
    (b) =>
      (b.onclick = async () => {
        const ok = await removeOneCopy(b.dataset.minus);
        if (!ok) return;
        if ($("#owncount") && activeCard === c.id) {
          $("#owncount").textContent = collectionCountLabel(c.id);
          if ($("#owned-mini")) $("#owned-mini").innerHTML = ownedMini(c.id);
          drawCopies(c);
        }
        if ($("#cardgrid")) drawCards();
      }),
  );
}
function stats() {
  const counts = countsBySet();
  const known = new Set(
    state.cards.filter((c) => c.cardId).map((c) => c.cardId),
  );
  const total = state.cards.reduce((n, c) => n + Number(c.qty || 1), 0);
  $("#main").innerHTML =
    `<section class="collection-value" id="collection-value" aria-live="polite"></section><section class="value-history" id="value-history"></section><button type="button" class="doubles-link" id="doubles-link" hidden></button><div class="statgrid">${[
      [total, "Exemplaires"],
      [known.size, "Cartes du catalogue"],
      [state.binders.length, "Classeurs"],
    ]
      .map(([n, t]) => `<div class="stat"><b>${n}</b><small>${t}</small></div>`)
      .join("")}</div><h2>Vos séries commencées</h2>${
      catalog.sets
        .filter((s) => counts.get(s.id))
        .map(
          (s) =>
            `<button class="collectionitem" data-set="${esc(s.id)}"><div><h3>${esc(s.name)}</h3><small>${counts.get(s.id)} / ${s.available} cartes possédées</small></div><span class="arrow">›</span></button>`,
        )
        .join("") ||
      '<div class="empty">Ajoutez vos premières cartes depuis le catalogue.</div>'
    }`;
  document
    .querySelectorAll("#main > [data-set], .collectionitem[data-set]")
    .forEach((b) => (b.onclick = () => openSet(b.dataset.set)));
  renderCollectionValue($("#collection-value"));
  renderValueHistory($("#value-history"));
  showDoublesLink($("#doubles-link"));
}

// Raccourci vers « Mes doubles » (Statistiques et accueil), s'il y en a.
function showDoublesLink(button) {
  const { extra } = doublesSummary();
  if (!button || !extra) return;
  button.hidden = false;
  button.innerHTML = `<span class="doubles-link-icon" aria-hidden="true">⇄</span><span><b>Mes doubles</b><small>${extra} carte${extra > 1 ? "s" : ""} en trop à vendre ou échanger</small></span><i aria-hidden="true">›</i>`;
  button.onclick = () => go("Doubles");
}
