function wished(id) {
  return state.wishes.some((w) =>
    (w.entries || []).some((e) => e.cardId === id),
  );
}
async function putWish(c, listId) {
  let list = state.wishes.find((w) => w.id === listId);
  if (!list) list = state.wishes.find((w) => w.name === "À trouver");
  if (list?.entries?.some((e) => e.cardId === c.id)) {
    toast("Cette carte est déjà dans cette liste");
    return false;
  }
  const saved = await CollectionSync.change(() => {
    if (!list) {
      list = { id: crypto.randomUUID(), name: "À trouver", entries: [] };
      state.wishes.push(list);
    }
    list.entries.push({ cardId: c.id, name: c.name });
  });
  if (saved) toast("Carte ajoutée aux souhaits");
  return saved;
}
function openList(key, id) {
  if (key === "binders") {
    openBinder(id);
    return;
  }
  const list = state[key].find((b) => b.id === id);
  const entries =
    key === "binders"
      ? state.cards.filter((c) => c.binder === id)
      : list.entries || [];
  const ids = [...new Set(entries.map((c) => c.cardId).filter(Boolean))];
  modal(
    `<h2>${esc(list.name)}</h2><p class="note">${entries.length} entrée(s)</p><div class="bindergrid">${ids
      .map((id) => byCard.get(id))
      .filter(Boolean)
      .map(
        (c) =>
          `<button data-card="${esc(c.id)}">${art(c)}<small>${esc(c.name)}</small></button>`,
      )
      .join("")}</div>${entries
      .filter((c) => !c.cardId)
      .map((c) => `<div class="cardrow">${esc(c.name)}</div>`)
      .join(
        "",
      )}${!entries.length ? '<div class="empty">Choisissez vos cartes dans le catalogue.</div>' : ""}<button class="primary" id="addentry">＋ Choisir des cartes</button>`,
  );
  bindCards();
  $("#addentry").onclick = () => {
    closeModal();
    openCatalog("", { key, id, name: list.name });
  };
}
