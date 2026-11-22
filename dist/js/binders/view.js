let binderBadges = true;
let binderId = null,
  binderPage = 0,
  binderMove = null,
  binderTarget = null;
function currentBinder() {
  return state.binders.find((b) => b.id === binderId);
}
function openBinder(id) {
  binderId = id;
  binderMove = null;
  binderPage = 0;
  context = null;
  page = "Classeur";
  closeModal();
  const b = currentBinder();
  if (!b) return go("Classeurs");
  render();
  window.scrollTo(0, 0);
}
function renderBinder() {
  document.body.classList.add("binder-view");
  const b = currentBinder();
  if (!b) return go("Classeurs");
  binderPage = Math.min(binderPage, b.pageCount - 1);
  $("#title").textContent = b.name;
  $("#main").innerHTML =
    `<div class="binder-topbar"><button id="bindersback" class="binder-pill" aria-label="Retour aux classeurs"><span aria-hidden="true">‹</span> Classeurs</button><button id="bindermenu" class="binder-pill" aria-label="Options du classeur" aria-haspopup="dialog"><span aria-hidden="true">···</span> Options</button><div class="binder-heading"><h1>${esc(b.name)}</h1><span id="binder-feedback" role="status"></span></div></div>${binderMove !== null ? `<p class="selectionnotice reorder-notice" role="status">Carte ${binderMove + 1} sélectionnée : touche une autre carte pour les intervertir, ou une case vide pour la déplacer. Tu peux changer de page.<button id="cancelmove">Annuler la sélection</button></p>` : ""}<div class="binder-canvas" data-color="${esc(b.cover?.color || "classic")}"><div class="binder-sheet cols-${b.pageSize === 12 ? 4 : 3}">${'<button type="button" class="binder-slot"></button>'.repeat(b.pageSize)}</div></div><div class="binder-pagination" data-color="${esc(b.cover?.color || "classic")}"><button id="prevpage" ${binderPage === 0 ? "disabled" : ""} aria-label="Page précédente">←</button><select id="binderpage" aria-label="Page du classeur">${Array.from({ length: b.pageCount }, (_, i) => `<option value="${i}" ${i === binderPage ? "selected" : ""}>Page ${i + 1} sur ${b.pageCount}</option>`).join("")}</select><button id="nextpage" ${binderPage === b.pageCount - 1 ? "disabled" : ""} aria-label="Page suivante">→</button></div><section id="bindertray" aria-label="Cartes à ranger"></section>`;
  $(".binder-sheet").addEventListener(
    "load",
    (event) => {
      const img = event.target;
      if (img instanceof HTMLImageElement && img.naturalHeight)
        img.parentElement.style.setProperty(
          "--scan-ratio",
          img.naturalWidth / img.naturalHeight,
        );
    },
    true,
  );
  showBinderPage(b, binderPage);
  renderInventoryTray(b);
  $("#bindersback").onclick = () => go("Classeurs");
  $("#prevpage").onclick = () => showBinderPage(b, binderPage - 1);
  $("#nextpage").onclick = () => showBinderPage(b, binderPage + 1);
  $("#binderpage").onchange = (e) => showBinderPage(b, Number(e.target.value));
  $("#bindermenu").onclick = binderMenu;
  if ($("#cancelmove"))
    $("#cancelmove").onclick = () => {
      binderMove = null;
      renderBinder();
    };
  document.querySelectorAll("[data-slot]").forEach(
    (el) =>
      (el.onclick = async () => {
        const index = Number(el.dataset.slot);
        if (binderMove !== null) {
          if (index === binderMove) {
            binderMove = null;
            renderBinder();
            return;
          }
          await moveBinderSlot(b, binderMove, index);
        } else if (b.slots[index]) slotActions(index);
        else binderFeedback("Glisse une carte depuis « Cartes à ranger »");
      }),
  );
}
function showBinderPage(b, requestedPage) {
  binderPage = Math.max(0, Math.min(b.pageCount - 1, requestedPage));
  const offset = binderPage * b.pageSize;
  const wanted = new Set(
    b.slots
      .slice(offset, offset + b.pageSize)
      .map((slot) => slot?.recordId)
      .filter(Boolean),
  );
  const records = new Map();
  if (wanted.size) {
    for (const copy of state.cards) {
      if (wanted.has(copy.id)) records.set(copy.id, copy);
      if (records.size === wanted.size) break;
    }
  }
  $(".binder-sheet")
    .querySelectorAll(".binder-slot")
    .forEach((el, j) => {
      const i = binderPage * b.pageSize + j,
        s = b.slots[i],
        c = s && byCard.get(s.cardId),
        r = records.get(s?.recordId);
      el.className = [
        "binder-slot",
        s && "filled",
        s?.reserved && "reserved",
        binderMove === i && "moving",
      ]
        .filter(Boolean)
        .join(" ");
      el.dataset.slot = String(i);
      el.setAttribute(
        "aria-label",
        "Emplacement " +
          (i + 1) +
          (s
            ? " : " +
              (c?.name || s.name || "Carte") +
              (s.reserved ? ", réservée" : "")
            : ", vide"),
      );
      el.innerHTML = s
        ? `${c ? art(c) : '<div class="cardart"><span>◈</span></div>'}${binderBadges ? `<span class="pocket-badges"><span>FR</span><span>${s.reserved ? "À trouver" : esc(s.variant === "non précisée" ? "NV" : s.variant || "NV")}</span>${c ? `<span>${esc(imageMap[c.setId] || c.setId.toUpperCase())}</span>` : ""}${r?.qty > 1 ? `<span>×${r.qty}</span>` : ""}</span>` : ""}`
        : '<div class="slot-empty" aria-hidden="true"></div>';
    });
  $("#binderpage").value = String(binderPage);
  $("#prevpage").disabled = binderPage === 0;
  $("#nextpage").disabled = binderPage === b.pageCount - 1;
}

function binderFeedback(message) {
  const feedback = $("#binder-feedback");
  if (!feedback || !window.matchMedia("(max-width: 650px)").matches) {
    toast(message);
    return;
  }
  feedback.textContent = message;
  setTimeout(() => {
    if (feedback.textContent === message) feedback.textContent = "";
  }, 2600);
}

async function returnBinderCard(b, index) {
  if (!b.slots[index]?.recordId) return;
  if (await CollectionSync.change(() => BinderModel.clear(state, b, index))) {
    binderMove = null;
    renderBinder();
    binderFeedback("Carte remise dans l’inventaire");
  }
}

async function moveBinderSlot(binder, from, to) {
  const swapping = !!binder.slots[to];
  if (await CollectionSync.change(() => BinderModel.swap(binder, from, to))) {
    binderMove = null;
    renderBinder();
    binderFeedback(swapping ? "Cartes interverties" : "Carte déplacée");
  }
}
function editBinder() {
  const b = currentBinder();
  modal(
    `<h2>Modifier le classeur</h2><form id="binderform"><label for="bindername">Nom</label><input id="bindername" required maxlength="70" value="${esc(b.name)}"><label for="bindersize">Format des pages</label><select id="bindersize"><option value="9" ${b.pageSize === 9 ? "selected" : ""}>9 cartes · 3 × 3</option><option value="12" ${b.pageSize === 12 ? "selected" : ""}>12 cartes · 4 × 3</option></select><p class="note">Les cartes gardent leur ordre lorsque tu changes de format.</p>${binderIconPicker(b.icon)}<button class="primary">Enregistrer</button></form>`,
  );
  $("#binderform").onsubmit = async (e) => {
    e.preventDefault();
    const icon = new FormData(e.target).get("binderIcon");
    const name = $("#bindername").value.trim(),
      size = Number($("#bindersize").value);
    if (!name) return;
    if (
      await CollectionSync.change(() => {
        b.name = name;
        b.icon = icon;
        BinderModel.resize(b, size);
      })
    ) {
      closeModal();
      renderBinder();
    }
  };
}
function slotActions(index) {
  const b = currentBinder(),
    s = b.slots[index],
    c = byCard.get(s.cardId);
  if (!c) return manualSlotActions(index);
  const where = `Page ${Math.floor(index / b.pageSize) + 1}, case ${(index % b.pageSize) + 1}`;
  cardDetail(c.id, [c], "Collection", null, {
    html: `<h3 class="detail-place-title">Dans « ${esc(b.name)} »</h3><p class="detail-place-where">${where}${s.reserved ? " · Réservée (pas encore possédée)" : ""}</p>
      <button class="primary" id="slotmove" type="button">Déplacer / échanger</button>
      ${
        s.reserved
          ? '<button class="secondary" id="slotacquire" type="button">Je possède cette carte</button>'
          : '<div class="detail-place-variant"><label for="slotvariant">Version de mon exemplaire</label><div><select id="slotvariant"></select><button class="secondary" id="savevariant" type="button">Enregistrer</button></div></div>'
      }
      <button class="secondary" id="slotclear" type="button">${s.reserved ? "Retirer la réservation" : "Libérer l’emplacement"}</button>
      ${s.reserved ? "" : '<p class="note">Libérer l’emplacement remet la carte dans « Cartes à ranger » : elle reste dans ta collection.</p>'}`,
    bind: () => bindSlotActions(b, index, s, c),
  });
}
function bindSlotActions(b, index, s, c) {
  $("#slotmove").onclick = () => {
    binderMove = index;
    closeModal();
    renderBinder();
  };
  $("#slotclear").onclick = async () => {
    if (await CollectionSync.change(() => BinderModel.clear(state, b, index))) {
      closeModal();
      renderBinder();
    }
  };
  if (s.reserved && c)
    $("#slotacquire").onclick = () => binderPlaceDialog(c, index, true);
  if (!s.reserved && c) {
    variantOptions($("#slotvariant"), c, s.variant);
    $("#savevariant").onclick = async () => {
      const value = $("#slotvariant").value;
      if (
        await CollectionSync.change(() => {
          s.variant = value;
          const r = state.cards.find((r) => r.id === s.recordId);
          if (r) r.variant = value;
        })
      ) {
        closeModal();
        renderBinder();
        binderFeedback("Version enregistrée");
      }
    };
  }
}
// Fiche manuelle (hors catalogue) : pas de fiche complète, actions de base.
function manualSlotActions(index) {
  const b = currentBinder(),
    s = b.slots[index];
  modal(
    `<h2>${esc(s.name || "Carte")}</h2><p class="note">Page ${Math.floor(index / b.pageSize) + 1}, case ${(index % b.pageSize) + 1}</p><button class="primary" id="slotmove">Déplacer / échanger</button><button class="secondary" id="slotclear">Libérer l’emplacement</button>`,
  );
  bindSlotActions(b, index, s, null);
}
function binderPlaceDialog(c, index = binderTarget, acquire = false) {
  const b = currentBinder(),
    reservation = acquire ? b.slots[index] : null;
  modal(
    `${art(c, true)}<span class="tag">${esc(c.setName)} · ${esc(c.localId)}/${c.official || "—"}</span><h2>${esc(c.name)}</h2><p class="note">${esc(b.name)} · Emplacement ${index + 1}</p><label for="placementkind">Ajouter comme</label><select id="placementkind"><option value="new">Nouvel exemplaire possédé (+1)</option>${state.cards
      .filter((r) => r.cardId === c.id && !r.binder)
      .map(
        (r) =>
          `<option value="existing:${esc(r.id)}">Déplacer un exemplaire existant · ${esc(r.variant || "Non précisée")} · ${r.qty} disponible(s)</option>`,
      )
      .join(
        "",
      )}${!acquire ? '<option value="reserve">Carte manquante · réserver la place</option>' : ""}</select><label for="placementvariant">Version de la carte</label><select id="placementvariant"></select><p class="note">Choisis la version indiquée sur ta carte ; toutes les finitions ne sont pas disponibles pour chaque carte. La version d’un exemplaire existant est conservée. Une place réservée n’augmente pas ta collection.</p><button class="primary" id="placeconfirm">${acquire ? "Marquer comme possédée" : "Placer dans le classeur"}</button><button class="secondary" id="placecancel">Annuler</button>`,
  );
  variantOptions($("#placementvariant"), c, reservation?.variant);
  $("#placementkind").onchange = (e) => {
    $("#placementvariant").disabled = e.target.value.startsWith("existing:");
  };
  $("#placecancel").onclick = () => {
    closeModal();
    if (acquire) renderBinder();
  };
  $("#placeconfirm").onclick = async () => {
    const kind = $("#placementkind").value,
      variant = $("#placementvariant").value;
    const before = celebrationSnapshot([c]);
    if (
      await CollectionSync.change(() => {
        if (acquire) b.slots[index] = null;
        BinderModel.put(state, b, index, c, variant, kind, crypto.randomUUID());
      })
    ) {
      context = null;
      page = "Classeur";
      binderPage = Math.floor(index / b.pageSize);
      closeModal();
      render();
      if (kind === "new")
        celebrateAdd([c], 1, before, {
          place: "Rangée dans « " + b.name + " »",
        });
      else
        binderFeedback(
          kind === "reserve"
            ? "Emplacement réservé"
            : "Carte placée dans le classeur",
        );
    }
  };
}

function binderMenu() {
  const b = currentBinder();
  modal(
    `<h2>${esc(b.name)}</h2><p class="note">${b.pageCount} page(s) · ${b.pageSize} emplacements par page<span id="binder-menu-value"></span></p><div class="binder-tools"><button class="secondary" id="menusearch" type="button"><span aria-hidden="true">⌕</span> Rechercher dans ce classeur</button><button class="secondary" id="menubadges" type="button" aria-pressed="${binderBadges}"><span aria-hidden="true">◉</span> ${binderBadges ? "Masquer" : "Afficher"} les étiquettes (FR, version, extension)</button><button class="secondary" id="menuhelp" type="button"><span aria-hidden="true">?</span> Aide du classeur</button></div><button class="primary" id="menusettings">Modifier le classeur</button><button class="secondary" id="menucustomize">Personnaliser la couverture</button><button class="secondary" id="menucatalog">Ajouter plusieurs cartes</button><button class="secondary" id="addpage">Ajouter une page</button><div class="danger-zone" role="group" aria-labelledby="dangertitle"><p class="note" id="dangertitle">Suppression · une confirmation sera demandée</p>${b.pageCount > 1 ? `<button class="secondary danger" id="removepage">Supprimer la page ${binderPage + 1}</button>` : ""}<button class="secondary danger" id="removebinder">Supprimer le classeur</button></div>`,
  );
  if ($("#removepage")) $("#removepage").onclick = confirmRemovePage;
  loadMarketPrices(
    state.cards
      .filter((r) => r.binder === b.id && r.cardId)
      .map((r) => r.cardId),
  ).then(() => {
    const value = binderValue(b.id);
    if (value && $("#binder-menu-value"))
      $("#binder-menu-value").innerHTML =
        ` · Valeur estimée <b>${euros.format(value)}</b>`;
  });
  $("#menusearch").onclick = searchBinder;
  $("#menubadges").onclick = () => {
    binderBadges = !binderBadges;
    closeModal();
    renderBinder();
  };
  $("#menuhelp").onclick = showBinderHelp;
  $("#removebinder").onclick = confirmRemoveBinder;
  $("#menucatalog").onclick = chooseBinderCards;
  $("#menusettings").onclick = editBinder;
  $("#menucustomize").onclick = customizeBinderCover;
  $("#addpage").onclick = async () => {
    if (await CollectionSync.change(() => b.pageCount++)) {
      binderPage = b.pageCount - 1;
      closeModal();
      renderBinder();
    }
  };
}
function confirmRemovePage() {
  const b = currentBinder(),
    page = binderPage,
    content = BinderModel.pageContent(b, page),
    after =
      page + 1 < b.pageCount
        ? "Les pages suivantes avanceront d’une page, dans le même ordre."
        : "C’est la dernière page du classeur.";
  modal(
    `<h2>Supprimer la page ${page + 1} ?</h2>${
      content.cards || content.reserved
        ? `<ul class="remove-summary">${content.cards ? `<li><b>${content.cards}</b> carte(s) : conservées dans ta collection, elles retournent dans « Cartes à ranger ».</li>` : ""}${content.reserved ? `<li><b>${content.reserved}</b> réservation(s) : supprimées (ce ne sont pas des cartes possédées).</li>` : ""}</ul>`
        : '<p class="note">Cette page est vide.</p>'
    }<p class="note">${after} Le classeur passera à ${b.pageCount - 1} page(s).</p><button class="primary" id="removecancel">Annuler</button><button class="secondary danger" id="removeconfirm">Supprimer la page ${page + 1}</button>`,
  );
  $("#removecancel").onclick = closeModal;
  $("#removeconfirm").onclick = async () => {
    const id = b.id;
    let result;
    if (
      await CollectionSync.change(() => {
        result = BinderModel.removePage(
          state,
          state.binders.find((entry) => entry.id === id),
          page,
        );
      })
    ) {
      binderMove = null;
      binderPage = Math.max(0, Math.min(page, currentBinder().pageCount - 1));
      closeModal();
      renderBinder();
      toast(
        `Page ${page + 1} supprimée` +
          (result.copies
            ? ` · ${result.copies} carte(s) remise(s) dans « Cartes à ranger »`
            : ""),
      );
    }
  };
}
function confirmRemoveBinder() {
  const b = currentBinder(),
    copies = state.cards
      .filter((record) => record.binder === b.id)
      .reduce((n, record) => n + Number(record.qty || 1), 0),
    reserved = b.slots.filter((slot) => slot?.reserved).length;
  modal(
    `<h2>Supprimer « ${esc(b.name)} » ?</h2><ul class="remove-summary"><li><b>${copies}</b> carte(s) rangée(s) : conservées dans ta collection, elles retournent dans « Cartes à ranger ».</li><li><b>${reserved}</b> réservation(s) : supprimées (ce ne sont pas des cartes possédées).</li><li><b>${b.pageCount}</b> page(s) : supprimées avec le classeur.</li></ul><p class="note">Cette suppression ne peut pas être annulée ensuite.</p><button class="primary" id="removecancel">Annuler</button><button class="secondary danger" id="removeconfirm">Supprimer le classeur</button>`,
  );
  $("#removecancel").onclick = closeModal;
  $("#removeconfirm").onclick = async () => {
    const id = b.id,
      name = b.name;
    let result;
    if (
      await CollectionSync.change(() => {
        result = BinderModel.removeBinder(state, id);
      })
    ) {
      binderId = null;
      binderMove = null;
      closeModal();
      go("Classeurs");
      toast(
        `« ${name} » supprimé · ${result.copies} carte(s) remise(s) dans « Cartes à ranger »`,
      );
    }
  };
}
function searchBinder() {
  modal(
    '<h2>Rechercher dans le classeur</h2><label for="binderquery">Nom ou numéro</label><input id="binderquery" placeholder="Rechercher une carte"><div id="binderresults"></div>',
  );
  const draw = () => {
    const b = currentBinder(),
      q = norm($("#binderquery").value);
    const found = b.slots
      .map((slot, index) => ({
        slot,
        index,
        c: slot && byCard.get(slot.cardId),
      }))
      .filter(
        (x) =>
          x.slot &&
          norm(
            (x.c?.name || x.slot.name || "") + " " + (x.c?.localId || ""),
          ).includes(q),
      );
    $("#binderresults").innerHTML = found.length
      ? found
          .map(
            (x) =>
              `<button class="collectionitem" data-found-slot="${x.index}">${esc(x.c?.name || x.slot.name || "Carte")} · Page ${Math.floor(x.index / b.pageSize) + 1}</button>`,
          )
          .join("")
      : '<p class="note">Aucune carte trouvée dans ce classeur.</p>';
    document.querySelectorAll("[data-found-slot]").forEach(
      (el) =>
        (el.onclick = () => {
          binderPage = Math.floor(Number(el.dataset.foundSlot) / b.pageSize);
          closeModal();
          renderBinder();
        }),
    );
  };
  $("#binderquery").oninput = draw;
  draw();
  $("#binderquery").focus();
}
