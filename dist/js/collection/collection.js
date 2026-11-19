function owned(id) {
  return state.cards
    .filter((c) => c.cardId === id)
    .reduce((n, c) => n + Number(c.qty || 1), 0);
}
function count(set) {
  return new Set(
    state.cards
      .filter((c) => c.cardId && byCard.get(c.cardId)?.setId === set)
      .map((c) => c.cardId),
  ).size;
}
async function addOwned(c, variant = "non précisée", binder = "") {
  const ok = await CollectionSync.change(() => {
    if (binder) {
      const target = state.binders.find((entry) => entry.id === binder);
      const plan = BinderModel.bulkPlan(target, 1);
      BinderModel.put(
        state,
        target,
        plan.positions[0],
        c,
        variant,
        "new",
        crypto.randomUUID(),
      );
      target.pageCount = plan.pages;
      return;
    }
    const record = state.cards.find(
      (x) => x.cardId === c.id && x.variant === variant && !x.binder,
    );
    if (record) record.qty++;
    else
      state.cards.push({
        id: crypto.randomUUID(),
        cardId: c.id,
        name: c.name,
        set: c.setId,
        variant,
        binder: "",
        qty: 1,
      });
  });
  if (!ok) return false;
  if (["Extension", "Catalogue", "Mes cartes"].includes(page) && $("#cardgrid"))
    drawCards();
  if (!["Extension", "Catalogue", "Mes cartes"].includes(page)) render();
  toast("Carte ajoutée" + (binder ? " au classeur" : " à votre collection"));
  return ok;
}
function drawCopies(c) {
  $("#copies").innerHTML = state.cards
    .filter((x) => x.cardId === c.id)
    .map(
      (x) =>
        `<div class="copyrow"><span>${esc(x.variant || "Non précisée")} · ${esc(state.binders.find((b) => b.id === x.binder)?.name || "Sans classeur")}<br><small>Quantité : ${x.qty}</small></span><button data-minus="${x.id}" aria-label="Retirer un exemplaire">−</button></div>`,
    )
    .join("");
  document.querySelectorAll("[data-minus]").forEach(
    (b) =>
      (b.onclick = async () => {
        const ok = await CollectionSync.change(() => {
          const x = state.cards.find((x) => x.id === b.dataset.minus);
          if (!x) throw Error("Cet exemplaire n’est plus disponible.");
          if (--x.qty > 0) return;
          const binder = state.binders.find((entry) => entry.id === x.binder);
          if (binder) {
            const index = binder.slots.findIndex(
              (slot) => slot?.recordId === x.id,
            );
            if (index >= 0) binder.slots[index] = null;
          }
          state.cards = state.cards.filter((y) => y !== x);
        });
        if (!ok) return;
        if ($("#owncount") && activeCard === c.id) {
          $("#owncount").textContent =
            owned(c.id) + " exemplaire(s) dans votre collection";
          drawCopies(c);
        }
        if ($("#cardgrid")) drawCards();
      }),
  );
}
function stats() {
  const known = new Set(
    state.cards.filter((c) => c.cardId).map((c) => c.cardId),
  );
  const total = state.cards.reduce((n, c) => n + Number(c.qty || 1), 0);
  $("#main").innerHTML = `<div class="statgrid">${[
    [total, "Exemplaires"],
    [known.size, "Cartes du catalogue"],
    [state.binders.length, "Classeurs"],
  ]
    .map(([n, t]) => `<div class="stat"><b>${n}</b><small>${t}</small></div>`)
    .join("")}</div><h2>Vos séries commencées</h2>${
    catalog.sets
      .filter((s) => count(s.id))
      .map(
        (s) =>
          `<button class="collectionitem" data-set="${esc(s.id)}"><div><h3>${esc(s.name)}</h3><small>${count(s.id)} / ${s.available} cartes possédées</small></div><span class="arrow">›</span></button>`,
      )
      .join("") ||
    '<div class="empty">Ajoutez vos premières cartes depuis le catalogue.</div>'
  }<p class="note">L’estimation des prix sera ajoutée plus tard.</p>`;
  document
    .querySelectorAll("[data-set]")
    .forEach((b) => (b.onclick = () => openSet(b.dataset.set)));
}
