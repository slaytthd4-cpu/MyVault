function wished(id) {
  return state.wishes.some((w) =>
    (w.entries || []).some((e) => e.cardId === id),
  );
}
function defaultWishList() {
  return state.wishes.find((w) => w.name === "À trouver");
}
function appendWishes(cards, list) {
  if (!list) {
    list = { id: crypto.randomUUID(), name: "À trouver", entries: [] };
    state.wishes.push(list);
  }
  const existing = new Set(list.entries.map((entry) => entry.cardId));
  let added = 0;
  for (const card of cards) {
    if (existing.has(card.id)) continue;
    existing.add(card.id);
    list.entries.push({ cardId: card.id, name: card.name });
    added++;
  }
  return added;
}
async function putWish(c, listId) {
  const list = state.wishes.find((w) => w.id === listId) || defaultWishList();
  if (list?.entries.some((e) => e.cardId === c.id)) {
    toast("Cette carte est déjà dans cette liste");
    return false;
  }
  const saved = await CollectionSync.change(() => appendWishes([c], list));
  if (saved) toast("Carte ajoutée aux souhaits");
  return saved;
}
let wishFilterList, wishFilters;
function openList(key, id) {
  if (key === "binders") {
    openBinder(id);
    return;
  }
  const list = state[key].find((b) => b.id === id);
  if (!list) return;
  if (wishFilterList !== id) {
    wishFilterList = id;
    wishFilters = newCardFilters();
  }
  const entries = list.entries || [];
  modal(`<h2>${esc(list.name)}</h2>${cardFilterPanel(wishFilters, { wishlist: true })}
    <p class="note" data-wish-count aria-live="polite"></p><div class="bindergrid scan-grid" data-wish-list="${esc(id)}"></div>
    <div data-wish-manual></div><button class="primary" id="addentry">＋ Ajouter plusieurs cartes</button>`);
  const root = $("#modalbody");
  const draw = () => {
    const holdings = playerHoldings();
    const { own } = holdings;
    const otherFilters = { ...wishFilters, rarity: "" };
    const candidates = [...new Set(entries.map((e) => e.cardId))]
      .map((cardId) => byCard.get(cardId))
      .filter(
        (c) =>
          c &&
          passesCardFilters(
            c,
            otherFilters,
            own.get(c.id) || 0,
            true,
            holdings,
          ),
      );
    const cards = filterByAvailableRarity(root, candidates, wishFilters);
    const manual = entries.filter(
      (e) =>
        !e.cardId && passesCardFilters({ setId: e.set }, wishFilters, 0, true),
    );
    const count = cards.length + manual.length;
    updateFilterResults(root, count);
    root.querySelector("[data-wish-count]").textContent =
      count + (count > 1 ? " cartes" : " carte");
    root.querySelector("[data-wish-list]").innerHTML = cards
      .map((c) => scanTile(c, own.get(c.id) || 0))
      .join("");
    root.querySelector("[data-wish-manual]").innerHTML = count
      ? manual.map((e) => `<div class="cardrow">${esc(e.name)}</div>`).join("")
      : `<div class="empty">${entries.length ? "Aucune carte ne correspond aux filtres." : "Choisissez vos cartes dans le catalogue."}</div>`;
    root.querySelector("[data-wish-list]").onclick = handleCardGridClick;
  };
  bindCardFilters(root, wishFilters, draw);
  draw();
  $("#addentry").onclick = () => {
    closeModal();
    openCatalog("", { key, id, name: list.name, multiple: true }, "Cartes");
  };
}
