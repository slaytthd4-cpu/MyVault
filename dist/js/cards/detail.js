async function cardDetail(
  id,
  sequence,
  initialTab = "Collection",
  onBack = null,
  placeFor = null, // { html, bind() } ou (carte) => { … } : options selon l'endroit
) {
  const c = byCard.get(id);
  if (!c) return;
  const place = typeof placeFor === "function" ? placeFor(c) : placeFor;
  sequence ||= galleryCards(c);
  let tab = initialTab;
  modal(
    `<div class="card-detail-heading">
      <h2 id="gallery-title" tabindex="-1">${esc(c.name)}</h2>
      <div class="detail-shortcuts">
        <button type="button" id="gallery-wish" aria-label="Souhaiter cette carte" title="Souhaiter cette carte"><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#nav-icon-heart"></use></svg></button>
      </div>
      <p>${esc(c.setName)} <span class="card-number">${cardNumber(c)}</span></p>
      ${c.editionLabel ? `<p>${esc(c.editionLabel)}</p>` : ""}

    </div>
    ${galleryStage(c, sequence)}
    <div class="card-detail-controls">
      <div class="card-facts" id="cardmeta" aria-live="polite">${detailFacts(c)}</div>
      ${place ? `<section class="detail-place${place.compact ? " compact" : ""}" aria-label="Où se trouve cette carte">${place.html}</section>` : ""}
      <section class="detail-price" aria-label="Prix Cardmarket">
        <div class="detail-price-top"><span class="detail-owned" id="owned-mini">${ownedMini(id)}</span><button class="detail-add" id="own" type="button" aria-haspopup="dialog" aria-label="Ajouter à ma collection"><span aria-hidden="true">＋</span> Ajouter</button></div>
        <div id="detail-price" aria-live="polite">${priceBlock(c)}</div>
      </section>
      ${marketLinks(c)}
      ${isBulkSelection() ? '<button class="primary" id="pickbulk" type="button"></button>' : ""}
      ${choiceButtons("Gérer cette carte", ["Collection", "Souhaits"], tab, "data-detail-tab")}
      <section id="detail-collection" aria-label="Ma collection">
      ${c.imageUnavailable ? '<p class="note">Le scan de cette version reste à vérifier.</p>' : ""}
      <h3 class="copies-title" id="owncount" aria-live="polite">${collectionCountLabel(id)}</h3>
      <div id="copies" class="copy-list"></div>
      </section>
      <section id="detail-wishes" aria-label="Mes souhaits" hidden>
        <div id="wish-lists"></div>
        <button class="secondary" id="wish" type="button">♡ Ajouter aux souhaits</button>
      </section>
      <p class="note">Les illustrations appartiennent à leurs ayants droit.</p>
    </div>`,
    onBack,
  );
  $("#gallery-title").focus({ preventScroll: true });
  place?.bind?.();
  activeCard = id;
  const meta = $("#cardmeta");
  function navigate(next) {
    cardDetail(
      next.id,
      sequence,
      tab,
      onBack,
      typeof placeFor === "function" ? placeFor : null,
    );
  }
  if ($("#pickbulk")) {
    const pick = $("#pickbulk");
    pick.textContent = selectedCards.has(id)
      ? "Retirer de la sélection"
      : "Sélectionner cette carte";
    pick.onclick = () => {
      bulkToggle(id);
      closeModal();
    };
  }
  function showTab(value) {
    tab = value;
    $("#detail-collection").hidden = tab !== "Collection";
    $("#detail-wishes").hidden = tab !== "Souhaits";
    document
      .querySelectorAll("[data-detail-tab]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.detailTab === tab)),
      );
  }
  function showWishes() {
    $("#gallery-wish").setAttribute("aria-pressed", String(wished(id)));
    $("#gallery-wish").setAttribute(
      "aria-label",
      wished(id)
        ? "Voir mes souhaits pour cette carte"
        : "Souhaiter cette carte",
    );
    const lists = state.wishes.filter((w) =>
      w.entries?.some((entry) => entry.cardId === id),
    );
    $("#wish-lists").innerHTML = lists.length
      ? lists
          .map(
            (w) => `<div class="copyrow"><strong>${esc(w.name)}</strong>
      <button data-remove-wish="${esc(w.id)}" aria-label="Retirer de ${esc(w.name)}">−</button></div>`,
          )
          .join("")
      : '<p class="note">Cette carte ne figure dans aucun de tes souhaits.</p>';
    const target =
      context?.key === "wishes"
        ? state.wishes.find((w) => w.id === context.id)
        : state.wishes.find((w) => w.name === "À trouver");
    $("#wish").hidden = !!target && lists.includes(target);
    $("#wish").textContent =
      "Ajouter à la liste « " + (target?.name || "À trouver") + " »";
    $("#wish-lists")
      .querySelectorAll("[data-remove-wish]")
      .forEach(
        (button) =>
          (button.onclick = async () => {
            const ok = await CollectionSync.change(() => {
              const list = state.wishes.find(
                (w) => w.id === button.dataset.removeWish,
              );
              if (list)
                list.entries = list.entries.filter((e) => e.cardId !== id);
            });
            if (ok && activeCard === id) {
              showWishes();
              if ($("#cardgrid")) drawCards();
            }
          }),
      );
  }
  document
    .querySelectorAll("[data-detail-tab]")
    .forEach((b) => (b.onclick = () => showTab(b.dataset.detailTab)));
  showTab(tab);
  showWishes();
  bindGallery(c, sequence, navigate);
  $("#gallery-wish").onclick = () => {
    showTab("Souhaits");
    if (!wished(id)) $("#wish").click();
  };
  $("#own").onclick = () =>
    openCopyForm(c, () => {
      if ($("#modal").open && meta.isConnected) {
        $("#owncount").textContent = collectionCountLabel(id);
        $("#owned-mini").innerHTML = ownedMini(id);
        drawCopies(c);
      }
    });
  $("#wish").onclick = async () => {
    if (await putWish(c, context?.key === "wishes" ? context.id : null)) {
      if (activeCard === id) showWishes();
      if ($("#cardgrid")) drawCards();
    }
  };
  drawCopies(c);
  let d = {};
  loadMarketPrices([id]).then(() => {
    if (activeCard === id && $("#detail-price")?.isConnected)
      $("#detail-price").innerHTML = priceBlock(c);
  });
  function bindIllustrator() {
    const artist = meta.querySelector("[data-open-illustrator]");
    if (artist)
      artist.onclick = () =>
        openIllustratorNamed(artist.dataset.openIllustrator);
  }
  try {
    d = await fetchCardDetails(c, 18000);
    if (activeCard !== id || !$("#modal").open || !meta.isConnected) return;
    meta.innerHTML = detailFacts(c, d);
    bindIllustrator();
  } catch {
    if (meta.isConnected && activeCard === id && !meta.hasChildNodes())
      meta.textContent = "Détails de la carte temporairement indisponibles.";
  }
}

function detailFacts(card, details = {}) {
  const facts = [];
  const rarity = details.rarity || cardRarities().get(card.id);
  if (rarity && rarity !== "Sans Rareté") {
    const label = esc(rarityLabel(rarity));
    const gold = [
      "Illustration rare",
      "Illustration spéciale rare",
      "Méga Hyper Rare",
      "Hyper rare",
    ].includes(rarity);
    const modern = /^(sv|me)/.test(card.setId);
    const symbols = {
      Commune: "●",
      "Peu Commune": "◆",
      Rare: "★",
      "Double rare": "★★",
      "Ultra Rare": modern ? "★★" : "☆",
      "Illustration rare": "★",
      "Illustration spéciale rare": "★★",
      "Hyper rare": modern ? "★★★" : "☆",
      "Méga Hyper Rare": "★",
      "Mega Attack Rare": "★★",
      "Holo Rare": "★",
      "Rare Holo": "★",
      "Shiny rare": "✦",
      "Chromatique ultra rare": "✦✦",
    };
    let tone = gold ? "gold" : "";
    if (rarity === "Méga Hyper Rare") tone = "mega-gold";
    if (rarity === "Ultra Rare") tone = "silver";
    if (rarity === "Mega Attack Rare") tone = "mega-attack";
    facts.push(
      `<span class="rarity-mark ${tone}" role="img" aria-label="${label}" title="${label}">${symbols[rarity] || "☆"}</span>`,
    );
  }
  if (details.illustrator)
    facts.push(
      `<button type="button" class="illustrator-link" data-open-illustrator="${esc(details.illustrator)}" title="Voir toutes les cartes de cet illustrateur"><i role="img" aria-label="Illustration de">✒️</i>${esc(details.illustrator)}</button>`,
    );
  return facts.join("");
}

// Encadré des prix : uniquement le fichier officiel de Cardmarket.
function priceBlock(card) {
  const price = marketPrices.get(card.id);
  if (!marketPrices.has(card.id))
    return '<p class="detail-price-wait">Prix Cardmarket…</p>';
  if (!price)
    return '<p class="detail-price-wait">Pas de cote Cardmarket pour cette carte.</p>';
  const main = cardMarketValue(card.id);
  const rows = [
    ["Moyenne 7 jours", price.avg7],
    ["Moyenne 30 jours", price.avg30],
    ["Prix le plus bas", price.low],
    ["Reverse", price.trendHolo],
  ].filter(([, value]) => value);
  const trend =
    price.avg30 && price.avg7
      ? Math.round(((price.avg7 - price.avg30) / price.avg30) * 100)
      : null;
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(price.updated || "");
  return `<div class="detail-price-main"><small>Tendance Cardmarket</small><strong>${main ? copyCurrency.format(main) : "—"}</strong>${
    trend !== null && Math.abs(trend) >= 1
      ? `<span class="price-change ${trend > 0 ? "up" : "down"}">${trend > 0 ? "▲ +" : "▼ −"}${Math.abs(trend)} % sur 7 j</span>`
      : ""
  }</div>${
    rows.length
      ? `<dl class="detail-price-grid">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${copyCurrency.format(value)}</dd></div>`).join("")}</dl>`
      : ""
  }${date ? `<p class="detail-price-date">Mis à jour le ${date[3]}/${date[2]}/${date[1]}</p>` : ""}`;
}

// Liens de vente (nouvel onglet) : page exacte de la version sur Cardmarket,
// recherches Vinted et eBay avec le nom et le numéro de la carte.
function marketLinks(card) {
  // TCGdex écrit certains tirets avec des caractères spéciaux (« Rayquaza‑ex ») :
  // les sites de vente cherchent mieux avec de simples espaces.
  const name = card.name
    .replace(/[\u2010-\u2015\u2212-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const number = card.official
    ? `${card.localId}/${card.official}`
    : card.localId;
  const query = encodeURIComponent(`${name} ${number} pokemon`);
  const cardmarket = card.cm
    ? "https://www.cardmarket.com/fr/Pokemon/Products?idProduct=" + card.cm
    : "https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=" +
      encodeURIComponent(name);
  const links = [
    [
      "cardmarket",
      cardmarket,
      card.cm ? "Voir sur Cardmarket" : "Chercher sur Cardmarket",
      '<span class="brand-name">Cardmarket</span>',
    ],
    [
      "vinted",
      "https://www.vinted.fr/catalog?search_text=" + query,
      "Chercher sur Vinted",
      '<span class="brand-name">Vinted</span>',
    ],
    [
      "ebay",
      "https://www.ebay.fr/sch/i.html?_nkw=" + query,
      "Chercher sur eBay",
      '<span class="brand-name" aria-hidden="true"><b class="e">e</b><b class="b">b</b><b class="a">a</b><b class="y">y</b></span>',
    ],
  ];
  return `<nav class="market-links" aria-label="Acheter ou vendre cette carte"><p class="market-links-title">Acheter ou vendre</p><div class="market-links-row">${links
    .map(
      ([key, url, label, brand]) =>
        `<a class="market-link ${key}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${label} (nouvel onglet)">${brand}<svg class="market-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a>`,
    )
    .join(
      "",
    )}</div>${card.cm ? '<p class="market-links-note">Cardmarket demande d’être connecté à ton compte.</p>' : ""}</nav>`;
}

// Petit rappel dans l'encadré des prix : combien d'exemplaires on possède.
function ownedMini(id) {
  const n = owned(id);
  return n ? `✓ ${n} possédée${n > 1 ? "s" : ""}` : "";
}
