function loading() {
  return loadError
    ? '<div class="empty"><strong>Le catalogue n’a pas pu être chargé.</strong><button class="primary" id="retry">Réessayer</button></div>'
    : '<div class="empty" role="status">Chargement du catalogue français…</div>';
}
function catalogView() {
  const s = bySet.get(currentSet);
  $("#main").innerHTML =
    `<button class="back" id="back">← ${context ? "Retour" : "Toutes les extensions"}</button>${s ? `<div class="setintro"><div><span class="tag">${esc(s.serie?.name || "Collection")}</span><p id="setprogress">${count(s.id)} / ${s.available} cartes possédées</p></div>${s.logo ? `<img src="${esc(s.logo)}.webp" alt="${esc(s.name)}" onerror="this.hidden=true">` : ""}</div>` : ""}${context ? '<p class="selectionnotice">' + (isBulkSelection() ? "Coche les cartes avec ＋. Ta sélection reste conservée entre les extensions et les recherches. Destination : " : "Sélectionnez une carte avec ＋ pour l’ajouter à ") + esc(context.name) + ".</p>" : ""}<div class="catalogtools"><div class="search"><input id="catalogquery" aria-label="Rechercher par nom ou numéro" placeholder="Nom, numéro ou extension…" value="${esc(query)}"></div><select id="ownership" aria-label="Filtrer les cartes"><option value="all">Toutes les cartes</option><option value="owned">Possédées</option><option value="missing">Manquantes</option><option value="wish">Souhaitées</option></select></div><p class="note" id="resultcount"></p><div id="cardgrid" class="cardgrid">${ready ? "" : loading()}</div><div id="more"></div>${isBulkSelection() ? '<div class="bulk-bar"><span id="bulkcount" role="status"></span><button id="bulkclear">Tout désélectionner</button><button class="primary" id="bulkconfirm">Ajouter au classeur</button></div>' : ""}${page === "Mes cartes" ? '<div id="legacy"></div>' : ""}`;
  $("#back").onclick = () => {
    if (context) {
      const ctx = context;
      if (ctx.key === "binder-slot") {
        context = null;
        page = "Classeur";
        render();
        return;
      }
      context = null;
      page = ctx.key === "binders" ? "Classeurs" : "Souhaits";
      render();
      openList(ctx.key, ctx.id);
    } else go("Accueil");
  };
  $("#catalogquery").oninput = (e) => {
    query = e.target.value;
    limit = 60;
    drawCards();
  };
  $("#ownership").value = filter;
  $("#ownership").onchange = (e) => {
    filter = e.target.value;
    limit = 60;
    drawCards();
  };
  if (isBulkSelection()) {
    $("#bulkclear").onclick = () => {
      binderSelection.clear();
      updateBulkSelection();
    };
    $("#bulkconfirm").onclick = confirmBinderSelection;
    updateBulkSelection();
  }
  if (ready) drawCards();
  if ($("#retry")) $("#retry").onclick = loadCatalog;
}
function matches(c) {
  const q = norm(query).trim();
  return (
    !q ||
    norm(c.name + " " + c.localId + " " + c.id + " " + c.setName).includes(q)
  );
}
function drawCards() {
  if (!ready) return;
  if ($("#setprogress")) {
    const s = bySet.get(currentSet);
    $("#setprogress").textContent =
      count(s.id) + " / " + s.available + " cartes possédées";
  }
  const own = new Set(state.cards.filter((c) => c.cardId).map((c) => c.cardId));
  const wishes = new Set(
    state.wishes.flatMap((w) => (w.entries || []).map((e) => e.cardId)),
  );
  const results = catalog.cards.filter(
    (c) =>
      (page !== "Extension" || c.setId === currentSet) &&
      (page !== "Mes cartes" || own.has(c.id)) &&
      matches(c) &&
      (filter === "all" ||
        (filter === "owned" && own.has(c.id)) ||
        (filter === "missing" && !own.has(c.id)) ||
        (filter === "wish" && wishes.has(c.id))),
  );
  $("#resultcount").textContent =
    results.length.toLocaleString("fr-FR") +
    " carte" +
    (results.length > 1 ? "s" : "") +
    " · Tri par numéro croissant";
  if (page === "Catalogue") {
    drawCatalogueGroups(results);
    return;
  }
  $("#cardgrid").innerHTML =
    results.slice(0, limit).map(cardTile).join("") ||
    '<div class="empty"><strong>Aucune carte trouvée.</strong>Essayez un autre nom ou modifiez les filtres.</div>';
  $("#more").innerHTML =
    results.length > limit
      ? '<button class="primary" id="loadmore">Afficher les cartes suivantes</button>'
      : "";
  if ($("#loadmore"))
    $("#loadmore").onclick = () => {
      limit += 60;
      drawCards();
    };
  bindCards();
  bindImages();
  if ($("#legacy")) {
    const entries = state.cards.filter((c) => !c.cardId);
    $("#legacy").innerHTML = entries.length
      ? '<h2>Anciennes saisies manuelles</h2><p class="note">Conservées séparément pour éviter d’associer une saisie à la mauvaise carte.</p>' +
        entries
          .map(
            (c) =>
              `<div class="cardrow"><div>${esc(c.name)}<br><small>${esc(c.set)} · × ${c.qty}</small></div></div>`,
          )
          .join("")
      : "";
  }
}
const catalogueOpenSets = new Set(),
  catalogueSetLimits = new Map();
function drawCatalogueGroups(results) {
  const groups = new Map();
  for (const c of results) {
    if (!groups.has(c.setId)) groups.set(c.setId, []);
    groups.get(c.setId).push(c);
  }
  const grid = $("#cardgrid");
  grid.className = "catalogue-groups";
  $("#more").innerHTML = "";
  $("#resultcount").textContent =
    groups.size +
    " extension" +
    (groups.size > 1 ? "s" : "") +
    " · " +
    results.length.toLocaleString("fr-FR") +
    " carte" +
    (results.length > 1 ? "s" : "") +
    " · Tri par numéro croissant";
  grid.innerHTML =
    [...groups]
      .map(([id, cards]) => {
        const set = bySet.get(id);
        return `<details class="group catalog-extension" data-catalog-set="${esc(id)}" ${catalogueOpenSets.has(id) || (query.trim() && groups.size <= 3) ? "open" : ""}><summary>${setLogo(set)}<span class="extension-title">${esc(set?.name || cards[0].setName)}</span><small>${cards.length} carte${cards.length > 1 ? "s" : ""}</small></summary><div class="extension-cards"></div></details>`;
      })
      .join("") ||
    '<div class="empty"><strong>Aucune carte trouvée.</strong>Essaie un autre nom ou une autre extension.</div>';
  grid.querySelectorAll("[data-catalog-set]").forEach((group) => {
    const id = group.dataset.catalogSet,
      cards = groups.get(id),
      body = group.querySelector(".extension-cards");
    const fill = () => {
      const shown = catalogueSetLimits.get(id) || 60;
      body.innerHTML =
        '<div class="cardgrid">' +
        cards.slice(0, shown).map(cardTile).join("") +
        "</div>" +
        (cards.length > shown
          ? '<button class="primary extension-more">Afficher les cartes suivantes</button>'
          : "");
      const more = body.querySelector(".extension-more");
      if (more)
        more.onclick = () => {
          catalogueSetLimits.set(id, shown + 60);
          fill();
        };
      bindCards();
      bindImages();
    };
    group.ontoggle = () => {
      if (group.open) {
        catalogueOpenSets.add(id);
        if (!body.hasChildNodes()) fill();
      } else catalogueOpenSets.delete(id);
    };
    if (group.open) fill();
  });
}
