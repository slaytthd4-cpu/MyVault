function isBulkSelection() {
  return context?.key === "binder-slot" && context.multiple === true;
}
let binderSelection = new Set();
function chooseBinderCards() {
  const b = currentBinder();
  binderSelection.clear();
  binderTarget = binderPage * b.pageSize;
  closeModal();
  openCatalog("", {
    key: "binder-slot",
    id: binderId,
    name: b.name,
    slot: binderTarget,
    multiple: true,
  });
}
function bulkToggle(id) {
  if (binderSelection.has(id)) binderSelection.delete(id);
  else binderSelection.add(id);
  updateBulkSelection();
}
function updateBulkSelection() {
  if (!isBulkSelection()) return;
  document.querySelectorAll("[data-quick]").forEach((el) => {
    const selected = binderSelection.has(el.dataset.quick);
    el.textContent = selected ? "✓" : "＋";
    el.setAttribute("aria-pressed", String(selected));
    el.setAttribute(
      "aria-label",
      (selected ? "Désélectionner " : "Sélectionner ") +
        (byCard.get(el.dataset.quick)?.name || "la carte"),
    );
    el.closest(".cardtile").classList.toggle("selected-card", selected);
  });
  const count = $("#bulkcount");
  if (count)
    count.textContent =
      binderSelection.size +
      " carte" +
      (binderSelection.size > 1 ? "s" : "") +
      " sélectionnée" +
      (binderSelection.size > 1 ? "s" : "");
  if ($("#bulkconfirm")) $("#bulkconfirm").disabled = !binderSelection.size;
}
function bulkPreview(c) {
  modal(
    `${art(c, true)}<h2>${esc(c.name)}</h2><p class="note">${esc(c.setName)} · ${esc(c.localId)}/${c.official || "—"}</p><button class="primary" id="pickbulk">${binderSelection.has(c.id) ? "Retirer de la sélection" : "Sélectionner cette carte"}</button>`,
  );
  $("#pickbulk").onclick = () => {
    bulkToggle(c.id);
    closeModal();
  };
}
function confirmBinderSelection() {
  const cards = [...binderSelection]
    .map((id) => byCard.get(id))
    .filter(Boolean);
  if (!cards.length) return;
  const b = currentBinder();
  const plan = BinderModel.bulkPlan(b, cards.length, context.slot);
  modal(
    `<h2>Ajouter ${cards.length} cartes</h2><p class="note">${esc(b.name)} · Dans l’ordre de sélection, à partir de la page ${Math.floor(context.slot / b.pageSize) + 1}. Les emplacements occupés sont conservés.${plan.extraPages ? " " + plan.extraPages + " nouvelle(s) page(s) seront ajoutées." : ""}</p><label for="bulkkind">Ajouter comme</label><select id="bulkkind"><option value="new">Exemplaires possédés (+1 par carte)</option><option value="reserve">Cartes manquantes · réserver les places</option></select><label for="bulkvariant">Version pour cette sélection</label><select id="bulkvariant"><option value="non précisée">Non précisée</option><option>Normale</option><option>Holographique</option><option>Reverse</option></select><p class="note">La version s’applique à toutes les cartes sélectionnées. Tu pourras la modifier ensuite carte par carte.</p><button class="primary" id="bulkplace">Placer ${cards.length} cartes dans le classeur</button><button class="secondary" id="bulkcancel">Revenir à la sélection</button>`,
  );
  $("#bulkcancel").onclick = closeModal;
  $("#bulkplace").onclick = async () => {
    const kind = $("#bulkkind").value,
      variant = $("#bulkvariant").value,
      start = context.slot;
    let positions;
    if (
      await CollectionSync.change(() => {
        positions = BinderModel.putMany(
          state,
          b,
          cards,
          start,
          variant,
          kind,
          () => crypto.randomUUID(),
        );
      })
    ) {
      binderSelection.clear();
      context = null;
      page = "Classeur";
      binderPage = Math.floor(positions[0] / b.pageSize);
      closeModal();
      render();
      toast(
        cards.length +
          " cartes " +
          (kind === "reserve" ? "réservées" : "ajoutées"),
      );
    }
  };
}
