async function cardDetail(
  id,
  sequence,
  initialTab = "Collection",
  onBack = null,
) {
  const c = byCard.get(id);
  if (!c) return;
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
      ${isBulkSelection() ? '<button class="primary" id="pickbulk" type="button"></button>' : ""}
      ${choiceButtons("Gérer cette carte", ["Collection", "Souhaits"], tab, "data-detail-tab")}
      <section id="detail-collection" aria-label="Ma collection">
      ${c.imageUnavailable ? '<p class="note">Le scan de cette version reste à vérifier.</p>' : ""}
      <button class="primary" id="own" type="button" aria-haspopup="dialog">Ajouter à ma collection</button>
      <p id="owncount" aria-live="polite">${collectionCountLabel(id)}</p>
      <div id="copies"></div>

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
  activeCard = id;
  const meta = $("#cardmeta");
  function navigate(next) {
    cardDetail(next.id, sequence, tab, onBack);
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
  try {
    const d = await fetchCardDetails(c, 18000);
    if (activeCard !== id || !$("#modal").open || !meta.isConnected) return;
    meta.innerHTML = detailFacts(c, d);
    const artist = meta.querySelector("[data-open-illustrator]");
    if (artist)
      artist.onclick = () =>
        openIllustratorNamed(artist.dataset.openIllustrator);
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
  const market = details.pricing?.cardmarket;
  if (market?.unit === "EUR") {
    const positive = (value) => Number.isFinite(value) && value > 0;
    const holo = !positive(market.avg7) && positive(market["avg7-holo"]);
    const weekly = holo ? market["avg7-holo"] : market.avg7;
    const price = positive(weekly) ? weekly : marketTrend(details);
    if (price) {
      const label = positive(weekly)
        ? "Prix moyen sur 7 j" + (holo ? " · Holo" : "")
        : "Tendance générale";
      const updated = /^(\d{4})-(\d{2})-(\d{2})/.exec(market.updated);
      const date = updated
        ? ` · ${updated[3]}/${updated[2]}/${updated[1]}`
        : "";
      facts.push(
        `<span class="market-trend">${label} · ${copyCurrency.format(price)}${date}</span>`,
      );
    }
  }
  return facts.join("");
}
