let binderBadges = true,
  binderReorder = false;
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
  binderReorder = false;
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
    `<div class="binder-topbar"><button id="bindersback" aria-label="Retour aux classeurs">←</button><h1>${esc(b.name)}</h1><button id="bindersearch" aria-label="Rechercher dans ce classeur">⌕</button><button id="binderbadges" aria-label="${binderBadges ? "Masquer" : "Afficher"} les informations des cartes" aria-pressed="${binderBadges}">◉</button><button id="bindermenu" aria-label="Menu du classeur">⋮</button></div><div class="binder-tools"><button class="primary" id="binderreorder" aria-pressed="${binderReorder}">${binderReorder ? "✓ Terminer" : "⇄ Intervertir les cartes"}</button>${!binderReorder && binderMove === null ? '<button class="primary" id="bindermulti">＋ Ajouter plusieurs cartes</button>' : ""}</div>${binderReorder || binderMove !== null ? `<p class="selectionnotice reorder-notice" role="status">${binderMove === null ? "Touche la première carte à déplacer." : `Carte ${binderMove + 1} sélectionnée : touche une autre carte pour les intervertir, ou une case vide pour la déplacer. Tu peux changer de page.`}${binderMove !== null ? '<button id="cancelmove">Annuler la sélection</button>' : ""}</p>` : ""}<div class="binder-sheet cols-${b.pageSize === 12 ? 4 : 3}">${Array.from(
      { length: b.pageSize },
      (_, j) => {
        const i = binderPage * b.pageSize + j,
          s = b.slots[i],
          c = s && byCard.get(s.cardId),
          r = s?.recordId && state.cards.find((x) => x.id === s.recordId);
        return `<button class="binder-slot ${s?.reserved ? "reserved" : ""} ${binderMove === i ? "moving" : ""}" data-slot="${i}" aria-label="Emplacement ${i + 1}${s ? " : " + esc(c?.name || s.name || "Carte") + (s.reserved ? ", réservée" : "") : ", vide"}">${s ? `${c ? art(c) : '<div class="cardart"><span>◈</span></div>'}${binderBadges ? `<span class="pocket-badges"><span>FR</span><span>${s.reserved ? "À trouver" : esc(s.variant === "non précisée" ? "NV" : s.variant || "NV")}</span>${c ? `<span>${esc(imageMap[c.setId] || c.setId.toUpperCase())}</span>` : ""}${r?.qty > 1 ? `<span>×${r.qty}</span>` : ""}</span>` : ""}` : '<div class="slot-empty"><span>⊕</span></div>'}</button>`;
      },
    ).join(
      "",
    )}</div><div class="binder-pagination"><button id="prevpage" ${binderPage === 0 ? "disabled" : ""} aria-label="Page précédente">←</button><select id="binderpage" aria-label="Page du classeur">${Array.from({ length: b.pageCount }, (_, i) => `<option value="${i}" ${i === binderPage ? "selected" : ""}>${i + 1} / ${b.pageCount}</option>`).join("")}</select><button id="nextpage" ${binderPage === b.pageCount - 1 ? "disabled" : ""} aria-label="Page suivante">→</button><button id="binderedit" aria-label="Réglages du classeur">⚙</button></div>`;
  if ($("#bindermulti")) $("#bindermulti").onclick = chooseBinderCards;
  $("#binderreorder").onclick = () => {
    binderReorder = !binderReorder;
    binderMove = null;
    renderBinder();
  };
  $("#bindersback").onclick = () => go("Classeurs");
  $("#binderedit").onclick = editBinder;
  $("#prevpage").onclick = () => {
    binderPage--;
    renderBinder();
  };
  $("#nextpage").onclick = () => {
    binderPage++;
    renderBinder();
  };
  $("#binderpage").onchange = (e) => {
    binderPage = Number(e.target.value);
    renderBinder();
  };
  $("#bindersearch").onclick = searchBinder;
  $("#binderbadges").onclick = () => {
    binderBadges = !binderBadges;
    renderBinder();
  };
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
          const swapping = !!b.slots[index];
          if (
            await CollectionSync.change(() =>
              BinderModel.swap(b, binderMove, index),
            )
          ) {
            binderMove = null;
            renderBinder();
            toast(swapping ? "Cartes interverties" : "Carte déplacée");
          }
        } else if (binderReorder) {
          if (b.slots[index]) {
            binderMove = index;
            renderBinder();
          } else toast("Choisis d’abord une carte occupée.");
        } else if (b.slots[index]) slotActions(index);
        else chooseBinderCard(index);
      }),
  );
  bindImages();
}
function editBinder() {
  const b = currentBinder();
  modal(
    `<h2>Modifier le classeur</h2><form id="binderform"><label for="bindername">Nom</label><input id="bindername" required maxlength="70" value="${esc(b.name)}"><label for="bindersize">Format des pages</label><select id="bindersize"><option value="9" ${b.pageSize === 9 ? "selected" : ""}>9 cartes · 3 × 3</option><option value="12" ${b.pageSize === 12 ? "selected" : ""}>12 cartes · 4 × 3</option></select><p class="note">Les cartes gardent leur ordre lorsque tu changes de format.</p><button class="primary">Enregistrer</button></form>`,
  );
  $("#binderform").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("#bindername").value.trim(),
      size = Number($("#bindersize").value);
    if (!name) return;
    if (
      await CollectionSync.change(() => {
        b.name = name;
        BinderModel.resize(b, size);
      })
    ) {
      closeModal();
      renderBinder();
    }
  };
}
function chooseBinderCard(index) {
  binderTarget = index;
  closeModal();
  openCatalog("", {
    key: "binder-slot",
    id: binderId,
    name: currentBinder().name,
    slot: index,
  });
}
function slotActions(index) {
  const b = currentBinder(),
    s = b.slots[index],
    c = byCard.get(s.cardId);
  modal(
    `${c ? art(c, true) : ""}<h2>${esc(c?.name || s.name || "Carte")}</h2><p class="note">Emplacement ${index + 1} · ${s.reserved ? "Réservé · " + esc(s.variant || "Non précisée") : esc(s.variant || "Non précisée")}</p><button class="primary" id="slotmove">Déplacer / échanger</button>${c ? `<button class="secondary" id="slotdetail">Voir la fiche</button>${s.reserved ? '<button class="secondary" id="slotacquire">Je possède cette carte</button>' : '<label for="slotvariant">Version de mon exemplaire</label><select id="slotvariant"></select><button class="secondary" id="savevariant">Enregistrer la version</button>'}` : ""}<button class="secondary" id="slotclear">Libérer l’emplacement</button><p class="note">Libérer un emplacement conserve les exemplaires possédés dans « Mes cartes », sans classeur.</p>`,
  );
  $("#slotmove").onclick = () => {
    binderMove = index;
    binderReorder = true;
    closeModal();
    renderBinder();
  };
  if ($("#slotdetail")) $("#slotdetail").onclick = () => cardDetail(c.id);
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
      }
    };
  }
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
      toast(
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
    `<h2>${esc(b.name)}</h2><p class="note">${b.pageCount} page(s) · ${b.pageSize} emplacements par page</p><button class="primary" id="menusettings">Modifier le classeur</button><button class="secondary" id="addpage">Ajouter une page</button><div class="danger-zone" role="group" aria-labelledby="dangertitle"><p class="note" id="dangertitle">Suppression · une confirmation sera demandée</p><button class="secondary danger" id="removepage">Supprimer la page ${binderPage + 1}</button><button class="secondary danger" id="removebinder">Supprimer le classeur</button></div>`,
  );
  $("#menusettings").onclick = editBinder;
  $("#addpage").onclick = async () => {
    if (await CollectionSync.change(() => b.pageCount++)) {
      binderPage = b.pageCount - 1;
      closeModal();
      renderBinder();
    }
  };
  $("#removepage").onclick = confirmRemovePage;
  $("#removebinder").onclick = confirmRemoveBinder;
}
function confirmRemovePage() {
  const b = currentBinder(),
    page = binderPage,
    content = BinderModel.pageContent(b, page),
    title = `<h2>Supprimer la page ${page + 1}</h2>`;
  if (b.pageCount <= 1 || content.cards || content.reserved) {
    const parts = [];
    if (content.cards) parts.push(`${content.cards} carte(s)`);
    if (content.reserved) parts.push(`${content.reserved} réservation(s)`);
    modal(
      `${title}<p class="note" role="alert">${
        b.pageCount <= 1
          ? "Un classeur garde toujours au moins une page."
          : `Cette page contient ${parts.join(" et ")}. Déplace-les ou libère les emplacements avant de supprimer la page : aucune carte n’est retirée sans ton action.`
      }</p><button class="primary" id="removeback">Revenir au classeur</button>`,
    );
    $("#removeback").onclick = closeModal;
    return;
  }
  modal(
    `${title}<p class="note">Cette page est vide. ${page + 1 < b.pageCount ? "Les pages suivantes avanceront d’une page, dans le même ordre." : "Il s’agit de la dernière page."} Le classeur passera à ${b.pageCount - 1} page(s).</p><button class="primary" id="removecancel">Annuler</button><button class="secondary danger" id="removeconfirm">Supprimer la page ${page + 1}</button>`,
  );
  $("#removecancel").onclick = closeModal;
  $("#removeconfirm").onclick = async () => {
    const id = b.id;
    if (
      await CollectionSync.change(() =>
        BinderModel.removePage(
          state.binders.find((entry) => entry.id === id),
          page,
        ),
      )
    ) {
      binderPage = Math.max(0, Math.min(page, currentBinder().pageCount - 1));
      closeModal();
      renderBinder();
      toast(`Page ${page + 1} supprimée`);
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
    `<h2>Supprimer « ${esc(b.name)} » ?</h2><ul class="remove-summary"><li><b>${copies}</b> exemplaire(s) rangé(s) : conservés dans ta collection, ils redeviendront « non rangés » et resteront visibles dans « Mes cartes ».</li><li><b>${reserved}</b> réservation(s) : supprimées (ce ne sont pas des cartes possédées).</li><li><b>${b.pageCount}</b> page(s) : supprimées avec le classeur.</li></ul><p class="note">Cette suppression ne peut pas être annulée ensuite.</p><button class="primary" id="removecancel">Annuler</button><button class="secondary danger" id="removeconfirm">Supprimer le classeur</button>`,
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
      binderReorder = false;
      closeModal();
      go("Classeurs");
      toast(
        `« ${name} » supprimé · ${result.copies} exemplaire(s) conservé(s) dans Mes cartes`,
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
