/**
 * Cartes à ranger : exemplaires possédés sans classeur, groupés par extension.
 * Lecture seule de `state.cards` ; les réservations (cases de classeur) et les
 * souhaits ne sont jamais comptés. Seul `sortIntoBinder` modifie l'état, en
 * réutilisant `BinderModel.put` pour déplacer un exemplaire existant.
 */
const UNKNOWN_SERIES = "unknown";
const toSortOpenGroups = new Set();

function toSortQuantity(record) {
  const qty = Number(record.qty || 1);
  return Number.isSafeInteger(qty) && qty > 0 ? qty : 1;
}

function unsortedGroups(cards, cardsById, setsById, setOrder = []) {
  const groups = new Map();
  for (const record of cards || []) {
    if (!record || record.binder) continue;
    const card = record.cardId ? cardsById.get(record.cardId) || null : null;
    const set = card ? setsById.get(card.setId) || null : null;
    const key = card ? card.setId : UNKNOWN_SERIES;
    if (!groups.has(key))
      groups.set(key, {
        key,
        set,
        name: card ? set?.name || card.setName || card.setId : "Série inconnue",
        items: [],
        copies: 0,
      });
    const group = groups.get(key);
    const qty = toSortQuantity(record);
    group.items.push({ record, card, qty });
    group.copies += qty;
  }
  const rank = new Map(setOrder.map((id, index) => [id, index]));
  const position = (group) =>
    group.key === UNKNOWN_SERIES
      ? Infinity
      : (rank.get(group.key) ?? Number.MAX_SAFE_INTEGER);
  const label = (item) => item.card?.name || item.record.name || "";
  for (const group of groups.values()) {
    group.references = new Set(
      group.items.map((item) => item.card?.id || "manual:" + item.record.id),
    ).size;
    group.items.sort(
      (a, b) =>
        (a.card && b.card ? compareCardNumbers(a.card, b.card) : 0) ||
        label(a).localeCompare(label(b), "fr") ||
        String(a.record.variant || "").localeCompare(
          String(b.record.variant || ""),
          "fr",
        ) ||
        String(a.record.id).localeCompare(String(b.record.id)),
    );
  }
  return [...groups.values()].sort(
    (a, b) => position(a) - position(b) || a.name.localeCompare(b.name, "fr"),
  );
}

/** Range un exemplaire existant dans la première case libre d'un classeur. */
function sortIntoBinder(state, binderId, recordId, makeId) {
  const binder = state.binders.find((entry) => entry.id === binderId);
  if (!binder) throw Error("Ce classeur n’est plus disponible.");
  const record = state.cards.find((entry) => entry.id === recordId);
  if (!record || record.binder || !record.cardId)
    throw Error("Cet exemplaire n’est plus disponible.");
  const plan = BinderModel.bulkPlan(binder, 1);
  BinderModel.put(
    state,
    binder,
    plan.positions[0],
    { id: record.cardId, name: record.name },
    record.variant,
    "existing:" + record.id,
    makeId(),
  );
  binder.pageCount = plan.pages;
  return {
    index: plan.positions[0],
    page: Math.floor(plan.positions[0] / binder.pageSize),
  };
}

function toSortTile({ record, card, qty }) {
  const variant = esc(record.variant || "Non précisée");
  const quantity = `× ${qty} à ranger`;
  if (!card)
    return `<article class="cardtile owned to-sort-tile"><div class="cardopen"><div class="cardart"><span class="missing-art">◈<small>Saisie manuelle</small></span></div><span class="cardname">${esc(record.name || "Carte")}</span><small>${esc(record.set || "Série inconnue")} · ${variant}</small></div><div class="cardactions"><span>${quantity}</span></div></article>`;
  return `<article class="cardtile owned to-sort-tile"><button class="cardopen" data-card="${esc(card.id)}">${art(card)}<span class="cardname">${esc(card.name)}</span><small>${esc(card.localId)}/${esc(card.official || "—")} · ${variant}</small></button><div class="cardactions"><span>${quantity}</span><button class="sort-button" data-sort-record="${esc(record.id)}" aria-label="Ranger ${esc(card.name)} dans un classeur">Ranger</button></div></article>`;
}

function toSortSection() {
  const groups = unsortedGroups(
    state.cards,
    byCard,
    bySet,
    catalog.sets.map((set) => set.id),
  );
  const copies = groups.reduce((sum, group) => sum + group.copies, 0);
  const body = groups.length
    ? groups
        .map(
          (group) =>
            `<details class="group catalog-extension to-sort-group" data-to-sort="${esc(group.key)}" ${toSortOpenGroups.has(group.key) || groups.length === 1 ? "open" : ""}><summary>${group.set ? setLogo(group.set) : ""}<span class="extension-title">${esc(group.name)}</span><small>${group.copies} exemplaire${group.copies > 1 ? "s" : ""}</small></summary><div class="extension-cards"><div class="cardgrid">${group.items.map(toSortTile).join("")}</div></div></details>`,
        )
        .join("")
    : '<div class="empty"><strong>Toutes tes cartes sont rangées.</strong>Les cartes possédées sans classeur apparaîtront ici, classées par série.</div>';
  return `<section class="to-sort" aria-labelledby="to-sort-title"><div class="sectionhead"><h2 id="to-sort-title">Cartes à ranger</h2>${copies ? `<span class="tag">${copies} exemplaire${copies > 1 ? "s" : ""}</span>` : ""}</div><p class="note">Cartes possédées qui ne sont dans aucun classeur. Les réservations et les souhaits ne sont pas comptés.</p>${body}</section>`;
}

function bindToSortSection() {
  document.querySelectorAll("[data-to-sort]").forEach((group) => {
    group.ontoggle = () => {
      if (group.open) toSortOpenGroups.add(group.dataset.toSort);
      else toSortOpenGroups.delete(group.dataset.toSort);
    };
  });
  document
    .querySelectorAll("[data-sort-record]")
    .forEach(
      (button) =>
        (button.onclick = () => sortDialog(button.dataset.sortRecord)),
    );
}

function sortDialog(recordId) {
  const record = state.cards.find((entry) => entry.id === recordId);
  const card = record && byCard.get(record.cardId);
  if (!record || record.binder || !card) {
    toast("Cet exemplaire n’est plus disponible.");
    render();
    return;
  }
  const qty = toSortQuantity(record);
  const intro = `${art(card, true)}<span class="tag">${esc(card.setName)} · ${esc(card.localId)}/${esc(card.official || "—")}</span><h2>${esc(card.name)}</h2><p class="note">${esc(record.variant || "Non précisée")} · ${qty} exemplaire${qty > 1 ? "s" : ""} à ranger</p>`;
  if (!state.binders.length) {
    modal(
      `${intro}<p class="note">Crée d’abord un classeur pour y ranger cette carte.</p><button class="secondary" id="sortcancel">Fermer</button>`,
    );
    $("#sortcancel").onclick = closeModal;
    return;
  }
  modal(
    `${intro}<label for="sortbinder">Classeur</label><select id="sortbinder">${state.binders.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select><p class="note" id="sortplace"></p><p class="note">Un seul exemplaire est rangé. Ta collection garde le même nombre de cartes${qty > 1 ? " ; les autres restent à ranger" : ""}.</p><button class="primary" id="sortconfirm">Ranger 1 exemplaire</button><button class="secondary" id="sortcancel">Annuler</button>`,
  );
  const describe = () => {
    const binder = state.binders.find((b) => b.id === $("#sortbinder").value);
    const plan = BinderModel.bulkPlan(binder, 1);
    $("#sortplace").textContent =
      `Premier emplacement libre : emplacement ${plan.positions[0] + 1}, page ${Math.floor(plan.positions[0] / binder.pageSize) + 1}` +
      (plan.extraPages ? " (une page sera ajoutée)." : ".");
  };
  $("#sortbinder").onchange = describe;
  describe();
  $("#sortcancel").onclick = closeModal;
  $("#sortconfirm").onclick = async () => {
    const binderId = $("#sortbinder").value;
    let placed;
    const ok = await CollectionSync.change(() => {
      placed = sortIntoBinder(state, binderId, recordId, () =>
        crypto.randomUUID(),
      );
    });
    if (!ok) return;
    const binder = state.binders.find((b) => b.id === binderId);
    closeModal();
    render();
    toast(
      `Carte rangée dans ${binder?.name || "le classeur"} · page ${placed.page + 1}`,
    );
  };
}
