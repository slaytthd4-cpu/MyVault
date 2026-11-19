function galleryCards(card, button) {
  if (
    button?.closest("#cardgrid") &&
    displayedCards.some((c) => c.id === card.id)
  )
    return displayedCards;
  const container = button?.closest(".bindergrid");
  if (container)
    return [...container.querySelectorAll("[data-card]")]
      .map((b) => byCard.get(b.dataset.card))
      .filter(Boolean);
  if (page === "Classeur") {
    const ids = new Set(currentBinder()?.slots.map((slot) => slot?.cardId));
    if (ids.has(card.id))
      return [...ids].map((id) => byCard.get(id)).filter(Boolean);
  }
  return catalog.cards.filter(
    (c) => catalogSetId(c.setId) === catalogSetId(card.setId),
  );
}
function galleryStage(card, sequence) {
  const index = sequence.findIndex((c) => c.id === card.id);
  const neighbor = (step, label) => {
    const next = sequence[index + step];
    if (!next) return "";
    return `<button type="button" class="gallery-step ${step < 0 ? "previous" : "next"}" data-step="${step}" aria-label="${label} · ${esc(next.name)}">
      <span class="neighbor-art" aria-hidden="true">${art(next)}</span><span class="step-arrow" aria-hidden="true">${step < 0 ? "‹" : "›"}</span></button>`;
  };
  return `<div class="card-stage">
    <div class="gallery-track">${neighbor(-1, "Carte précédente")}
    <div class="gallery-current">${art(card, true)}</div>${neighbor(1, "Carte suivante")}</div>
    <p class="gallery-index">${index + 1} <span>/ ${sequence.length}</span></p></div>`;
}
function bindGallery(card, sequence, navigate) {
  const stage = $(".card-stage");
  const image = stage.querySelector(".gallery-current img");
  const colorFromScan = () => {
    if (image.naturalWidth)
      stage.style.setProperty(
        "--scan",
        "url(" + JSON.stringify(image.currentSrc || image.src) + ")",
      );
  };
  if (image) {
    image.addEventListener("load", colorFromScan);
    colorFromScan();
  }
  const index = sequence.findIndex((c) => c.id === card.id);
  const advance = (step) => {
    const next = sequence[index + step];
    if (!next || activeCard !== card.id || CollectionSync.busy) return;
    navigate(next);
  };
  stage
    .querySelectorAll("[data-step]")
    .forEach((b) => (b.onclick = () => advance(Number(b.dataset.step))));
  $("#modal").onkeydown = (event) => {
    if (
      activeCard !== card.id ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target.closest("input,textarea,select,form")
    )
      return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      advance(event.key === "ArrowRight" ? 1 : -1);
    }
  };
  const surface = stage.querySelector(".gallery-current");
  let start;
  surface.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    start = [event.clientX, event.clientY];
    surface.setPointerCapture(event.pointerId);
  };
  surface.onpointercancel = () => {
    start = null;
  };
  surface.onpointerup = (event) => {
    if (!start) return;
    const dx = event.clientX - start[0],
      dy = event.clientY - start[1];
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.4 * Math.abs(dy))
      advance(dx < 0 ? 1 : -1);
  };
  surface.ondragstart = (event) => event.preventDefault();
}
function marketTrend(details) {
  const market = details?.pricing?.cardmarket;
  return market?.unit === "EUR" &&
    Number.isFinite(market.trend) &&
    market.trend > 0
    ? market.trend
    : null;
}

// Le catalogue complet reste local. Seules les vignettes visibles demandent leur cote.
const priceQueue = new Set();
const triedPrices = new Set();
let priceObserver,
  priceRequests = 0;
function observeTilePrices() {
  priceObserver?.disconnect();
  priceQueue.clear();
  if (!("IntersectionObserver" in window)) return;
  priceObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) priceQueue.add(target);
      else priceQueue.delete(target);
    }
    loadVisiblePrices();
  });
  document
    .querySelectorAll("[data-tile-price]")
    .forEach((node) => priceObserver.observe(node.closest(".cardtile")));
}
function loadVisiblePrices() {
  while (priceRequests < 3 && priceQueue.size) {
    const tile = priceQueue.values().next().value;
    priceQueue.delete(tile);
    if (!tile.isConnected) continue;
    const badge = tile.querySelector("[data-tile-price]");
    const card = byCard.get(badge.dataset.tilePrice);
    if (!card || triedPrices.has(card.id)) continue;
    triedPrices.add(card.id);
    priceRequests++;
    fetchCardDetails(card, 7000)
      .then((details) => {
        const price = marketTrend(details);
        const current = document.querySelector(
          '[data-tile-price="' + CSS.escape(card.id) + '"]',
        );
        if (price && current) {
          current.textContent = copyCurrency.format(price);
          current.hidden = false;
        }
      })
      .catch(() => {})
      .finally(() => {
        priceRequests--;
        loadVisiblePrices();
      });
  }
}
