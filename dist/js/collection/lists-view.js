function collections() {
  const key = page === "Classeurs" ? "binders" : "wishes";
  $("#main").innerHTML =
    `<div class="sectionhead"><p class="note">${state[key].length} ${page.toLowerCase()} · Collection en ligne</p><button class="primary" id="new">＋ Créer</button></div>${state[key].length ? state[key].map((b) => `<button class="collectionitem" data-list="${esc(b.id)}"><span class="symbol">${key === "wishes" ? "♡" : "▱"}</span><div><h3>${esc(b.name)}</h3><small>${key === "binders" ? new Set(state.cards.filter((c) => c.binder === b.id).map((c) => c.cardId || c.id)).size : (b.entries || []).length} cartes</small></div><span class="arrow">›</span></button>`).join("") : `<div class="empty"><strong>${key === "binders" ? "Votre premier classeur vous attend." : "Quelles cartes vous font rêver ?"}</strong>Créez ${key === "binders" ? "un classeur" : "une liste de souhaits"} pour commencer.</div>`}${key === "binders" ? toSortSection() : ""}`;
  $("#new").onclick = () => {
    modal(
      `<h2>${key === "binders" ? "Nouveau classeur" : "Nouvelle liste de souhaits"}</h2><form id="newform"><label for="listname">Nom</label><input id="listname" name="name" required maxlength="70" placeholder="${key === "binders" ? "Full Banger" : "À trouver"}">${key === "binders" ? '<label for="newpagesize">Format des pages</label><select id="newpagesize"><option value="9">9 cartes · 3 × 3</option><option value="12">12 cartes · 4 × 3</option></select>' : ""}<button class="primary">Créer</button></form>`,
    );
    $("#newform").onsubmit = async (e) => {
      e.preventDefault();
      const name = new FormData(e.target).get("name").trim();
      if (!name) return;
      const id = crypto.randomUUID();
      if (
        !(await CollectionSync.change(() => {
          state[key].push({
            id,
            name,
            entries: [],
            ...(key === "binders"
              ? {
                  pageSize: Number($("#newpagesize").value),
                  pageCount: 1,
                  slots: [],
                }
              : {}),
          });
        }))
      )
        return;
      closeModal();
      if (key === "binders") openBinder(id);
      else render();
    };
  };
  document
    .querySelectorAll("[data-list]")
    .forEach((b) => (b.onclick = () => openList(key, b.dataset.list)));
  if (key === "binders") {
    bindCards();
    bindToSortSection();
  }
}
