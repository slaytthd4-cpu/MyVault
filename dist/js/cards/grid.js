function cardTile(c) {
  const n = owned(c.id);
  return `<article class="cardtile ${n ? "owned" : ""}"><button class="cardopen" data-card="${esc(c.id)}">${art(c)}<span class="cardname">${esc(c.name)}</span>${c.editionLabel ? `<small>${esc(c.editionLabel)}</small>` : ""}<small>${esc(c.localId)}/${c.official || "—"} · ${esc(c.setName)}</small></button><div class="cardactions"><span>${n ? "✓ " + n + " possédée" + (n > 1 ? "s" : "") : "Non possédée"}</span><button data-quick="${esc(c.id)}" aria-label="Ajouter ${esc(c.name)} à ${context ? "la sélection" : "ma collection"}">＋</button></div>${wished(c.id) ? '<span class="wishbadge" aria-label="Dans les souhaits">♥</span>' : ""}</article>`;
}

function bindCards() {
  document
    .querySelectorAll("[data-card]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          isBulkSelection()
            ? bulkPreview(byCard.get(b.dataset.card))
            : context?.key === "binder-slot"
              ? binderPlaceDialog(byCard.get(b.dataset.card), context.slot)
              : cardDetail(b.dataset.card)),
    );
  document.querySelectorAll("[data-quick]").forEach(
    (b) =>
      (b.onclick = async () => {
        const c = byCard.get(b.dataset.quick);
        if (isBulkSelection()) {
          bulkToggle(c.id);
          return;
        }
        if (context?.key === "binder-slot") {
          binderPlaceDialog(c, context.slot);
          return;
        }
        if (context?.key === "wishes") {
          if ((await putWish(c, context.id)) && $("#cardgrid")) drawCards();
        } else
          await addOwned(
            c,
            "non précisée",
            context?.key === "binders" ? context.id : "",
          );
      }),
  );
  updateBulkSelection();
}
