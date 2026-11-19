function unfiledRecords() {
  return state.cards.filter((record) => !record.binder && record.qty > 0);
}

function binderInventory(slot = null) {
  const binder = currentBinder();
  if (!binder) return;
  const available = unfiledRecords();
  modal(`<h2>Cartes à ranger</h2>
    <p class="note">${slot === null ? "Choisis un exemplaire à ranger." : "Choisis une carte pour la case " + ((slot % binder.pageSize) + 1) + " de la page " + (Math.floor(slot / binder.pageSize) + 1) + "."}</p>
    ${available.length ? '<label for="inventoryquery">Rechercher parmi les cartes à ranger</label><input id="inventoryquery" type="search" placeholder="Nom, série ou variante">' : ""}
    <div id="inventoryitems"></div>
    <button class="secondary" id="inventorycatalog">Parcourir le catalogue</button>`);
  $("#inventorycatalog").onclick = () => {
    if (slot === null) chooseBinderCards();
    else chooseBinderCard(slot);
  };
  function draw() {
    const search = norm($("#inventoryquery")?.value || "");
    const rows = available.filter((record) => {
      const card = byCard.get(record.cardId);
      return norm(
        [record.name, card?.setName, card?.localId, record.variant].join(" "),
      ).includes(search);
    });
    $("#inventoryitems").innerHTML = rows.length
      ? rows
          .map((record) => {
            const card = byCard.get(record.cardId);
            const description = [
              card?.setName || record.set,
              card?.localId,
              record.variant,
              record.details?.condition,
            ]
              .filter(Boolean)
              .join(" · ");
            return `<button class="collectionitem inventory-item" data-inventory-id="${esc(record.id)}">
        ${card ? art(card) : '<span aria-hidden="true">▱</span>'}<span><strong>${esc(record.name || card?.name || "Carte")}</strong><small>${esc(description)}</small></span><b>×${Number(record.qty)}</b></button>`;
          })
          .join("")
      : `<p class="empty">${search ? "Aucune carte ne correspond à ta recherche." : state.cards.length ? "Toutes tes cartes sont déjà rangées." : "Ton inventaire est vide. Ajoute des cartes à ta collection depuis le catalogue pour les retrouver ici."}</p>`;
    $("#inventoryitems")
      .querySelectorAll("[data-inventory-id]")
      .forEach((button) => {
        button.onclick = () => {
          const record = state.cards.find(
            (r) => r.id === button.dataset.inventoryId,
          );
          if (record) {
            if (slot === null) binderInventoryDestination(binder, record);
            else placeInventoryRecord(binder, record, slot);
          }
        };
      });
  }
  if ($("#inventoryquery")) $("#inventoryquery").oninput = draw;
  draw();
}

function showBinderHelp(event) {
  event.currentTarget.focus({ preventScroll: true });
  modal(`<h2 id="binder-help-title">Utiliser mon classeur</h2>
    <dl class="binder-help">
      <dt>Ranger une carte</dt><dd>Glisse une carte de l’inventaire sur une case libre. Tu peux aussi toucher une case vide et choisir ta carte.</dd>
      <dt>Déplacer ou échanger</dt><dd>Glisse une carte sur une autre case. Si elle est occupée, les deux cartes échangent leur place. Pour changer de page en chemin, maintiens la carte sur une flèche.</dd>
      <dt>Remettre dans l’inventaire</dt><dd>Glisse une carte du classeur vers l’inventaire en bas de l’écran. Elle reste dans ta collection.</dd>
      <dt>Ajouter à ta collection</dt><dd>« Ajouter à ma collection » ouvre le catalogue. Les exemplaires ajoutés apparaissent dans l’inventaire, prêts à être rangés.</dd>
      <dt>Gérer le classeur</dt><dd>Utilise les flèches pour tourner les pages. Le menu ⋮ permet d’ajouter une page, de changer le format, de personnaliser la couverture, ou de supprimer une page ou le classeur (leurs cartes retournent dans « Cartes à ranger »).</dd>
    </dl>`);
  $("#modal").setAttribute("aria-labelledby", "binder-help-title");
}

function renderInventoryTray(binder) {
  const tray = $("#bindertray");
  const records = unfiledRecords();
  tray.innerHTML = `<h2 class="tray-label">Cartes à ranger</h2>
    <div class="tray-rail">${records.length ? "" : '<span class="tray-empty">Aucune carte à ranger</span>'}</div>
    <button type="button" class="tray-add" aria-label="Ajouter à ma collection"><span aria-hidden="true">＋</span>Ajouter à ma collection</button>`;
  const rail = tray.querySelector(".tray-rail");
  let rendered = 0;
  function appendBatch() {
    const batch = records.slice(rendered, rendered + 32);
    rendered += batch.length;
    rail.insertAdjacentHTML(
      "beforeend",
      batch
        .map((record) => {
          const card = byCard.get(record.cardId);
          const name = record.name || card?.name || "Carte";
          return `<button type="button" class="tray-card" data-record="${esc(record.id)}" aria-label="${esc([name, record.variant, record.details?.condition].filter(Boolean).join(" · "))}, ${record.qty} disponible(s)">
      ${card ? art(card) : '<span class="tray-placeholder" aria-hidden="true">▱</span>'}<b>×${record.qty}</b><span class="tray-name">${esc(name)}</span></button>`;
        })
        .join(""),
    );
  }
  function loadNearEnd() {
    if (
      rendered < records.length &&
      rail.scrollWidth - rail.scrollLeft - rail.clientWidth < 400
    )
      appendBatch();
  }
  appendBatch();
  rail.addEventListener("scroll", loadNearEnd, { passive: true });
  rail.addEventListener("focusin", loadNearEnd);
  tray.querySelector(".tray-add").onclick = () =>
    openCatalog(
      "",
      { key: "inventory", id: binder.id, name: "Inventaire", multiple: true },
      "Cartes",
    );
  rail.onclick = (event) => {
    const button = event.target.closest("[data-record]");
    const record =
      button && records.find((r) => r.id === button.dataset.record);
    if (record) binderInventoryDestination(binder, record);
  };
  const sheet = $(".binder-sheet");
  bindPocketDrag(rail, "[data-record]", binder);
  bindPocketDrag(sheet, "[data-slot].filled", binder);
}

function bindPocketDrag(surface, selector, binder) {
  let drag = null;
  let suppressClick = false;
  function dropTarget(hit) {
    if (
      drag.source !== null &&
      binder.slots[drag.source]?.recordId &&
      hit?.closest("#bindertray")
    )
      return $("#bindertray");
    const pocket = hit?.closest(".binder-sheet [data-slot]");
    if (!pocket) return null;
    const index = Number(pocket.dataset.slot);
    if (index === drag.source || (drag.source === null && binder.slots[index]))
      return null;
    return pocket;
  }
  function highlight(target) {
    if (drag.highlight === target) return;
    drag.highlight?.classList.remove("drop-target");
    target?.classList.add("drop-target");
    drag.highlight = target;
  }
  function pageHover(arrow) {
    if (drag.arrow === arrow) return;
    clearTimeout(drag.timer);
    drag.arrow?.classList.remove("turn-target");
    drag.arrow = arrow;
    if (!arrow) return;
    arrow.classList.add("turn-target");
    drag.timer = setTimeout(() => {
      if (!surface.isConnected || currentBinder() !== binder || arrow.disabled)
        return;
      showBinderPage(binder, binderPage + (arrow.id === "nextpage" ? 1 : -1));
      arrow.classList.remove("turn-target");
    }, 650);
  }
  function finish(event, drop) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const pocket =
      drop &&
      drag.ghost &&
      dropTarget(document.elementFromPoint(event.clientX, event.clientY));
    pageHover(null);
    highlight(null);
    const { button, ghost, source } = drag;
    drag = null;
    if (button.hasPointerCapture(event.pointerId))
      button.releasePointerCapture(event.pointerId);
    if (!ghost) return;
    suppressClick = true;
    ghost.remove();
    $("#bindertray")?.classList.remove("accepts-return");
    button.classList.remove("is-dragging");
    if (!pocket || currentBinder() !== binder) return;
    if (pocket.id === "bindertray") {
      returnBinderCard(binder, source);
      return;
    }
    const index = Number(pocket.dataset.slot);
    if (source !== null) {
      moveBinderSlot(binder, source, index);
    } else {
      const record = state.cards.find(
        (r) => r.id === button.dataset.record && !r.binder,
      );
      if (record) placeInventoryRecord(binder, record, index);
    }
  }
  surface.onpointerdown = (event) => {
    suppressClick = false;
    const button = event.target.closest(selector);
    if (!button || !event.isPrimary || event.button !== 0 || drag) return;
    button.setPointerCapture(event.pointerId);
    drag = {
      pointer: event.pointerId,
      source: button.hasAttribute("data-slot")
        ? Number(button.dataset.slot)
        : null,
      arrow: null,
      timer: null,
      button,
      x: event.clientX,
      y: event.clientY,
      ghost: null,
    };
  };
  surface.onpointermove = (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8)
        return;
      const dx = Math.abs(event.clientX - drag.x);
      const dy = Math.abs(event.clientY - drag.y);
      // Leave horizontal touch gestures on the inventory rail to native scrolling.
      if (drag.source === null && event.pointerType === "touch" && dx > dy)
        return;
      drag.ghost = drag.button.cloneNode(true);
      drag.ghost.classList.add("tray-ghost");
      drag.ghost.setAttribute("aria-hidden", "true");
      if (event.pointerType === "touch")
        drag.ghost.style.setProperty("--ghost-lift", "calc(-100% - 12px)");
      if (drag.source !== null && binder.slots[drag.source]?.recordId)
        $("#bindertray").classList.add("accepts-return");
      drag.ghost.tabIndex = -1;
      $("#bindertray").append(drag.ghost);
      drag.button.classList.add("is-dragging");
    }
    drag.ghost.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0) translate(-50%,var(--ghost-lift, -85%)) rotate(-5deg)`;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    pageHover(hit?.closest("#prevpage:enabled, #nextpage:enabled") || null);
    const pocket = dropTarget(hit);
    highlight(pocket);
    if (event.clientY < 60) window.scrollBy(0, -24);
  };
  surface.onpointerup = (event) => finish(event, true);
  surface.onpointercancel = surface.onlostpointercapture = (event) =>
    finish(event, false);
  surface.ondragstart = (event) => event.preventDefault();
  surface.addEventListener(
    "click",
    (event) => {
      if (suppressClick && event.detail) {
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}

function binderInventoryDestination(binder, record, backToBinders = null) {
  const firstPage = backToBinders
    ? Math.min(
        4999,
        Math.floor(
          BinderModel.bulkPlan(binder, 1).positions[0] / binder.pageSize,
        ),
      )
    : binderPage;
  modal(`<h2>Placer ${esc(record.name || "la carte")}</h2>
    <label for="inventorypage">Page de ${esc(binder.name)}</label>
    <select id="inventorypage">${Array.from({ length: binder.pageCount }, (_, p) => `<option value="${p}">Page ${p + 1}</option>`).join("")}${binder.pageCount < 5000 ? `<option value="${binder.pageCount}">Nouvelle page</option>` : ""}</select>
    <p class="note">Choisis une case libre.</p><div id="inventoryslots" class="inventory-slots"></div>
    <button class="secondary" id="backinventory">${backToBinders ? "Choisir un autre classeur" : "Retour aux cartes à ranger"}</button>`);
  const select = $("#inventorypage");
  select.value = String(firstPage);
  function draw() {
    const first = Number(select.value) * binder.pageSize;
    const slots = $("#inventoryslots");
    slots.style.gridTemplateColumns =
      "repeat(" + (binder.pageSize === 12 ? 4 : 3) + ", 1fr)";
    slots.innerHTML = Array.from({ length: binder.pageSize }, (_, offset) => {
      const index = first + offset,
        occupied = !!binder.slots[index];
      return `<button type="button" data-pocket="${index}" aria-label="Case ${offset + 1}, ${occupied ? "occupée" : "libre"}" ${occupied ? "disabled" : ""}>${offset + 1}</button>`;
    }).join("");
    slots.querySelectorAll("button:enabled").forEach((button) => {
      button.onclick = () =>
        placeInventoryRecord(binder, record, Number(button.dataset.pocket));
    });
  }
  select.onchange = draw;
  $("#backinventory").onclick = backToBinders || (() => binderInventory());
  draw();
}

async function placeInventoryRecord(binder, record, slot) {
  const placed = await CollectionSync.change(() => {
    BinderModel.put(
      state,
      binder,
      slot,
      { id: record.cardId, name: record.name },
      record.variant,
      "existing:" + record.id,
      crypto.randomUUID(),
    );
    binder.pageCount = Math.max(
      binder.pageCount,
      Math.floor(slot / binder.pageSize) + 1,
    );
  });
  if (placed) {
    if (page === "Classeur") binderPage = Math.floor(slot / binder.pageSize);
    closeModal();
    render();
    binderFeedback("Carte rangée dans " + binder.name);
  }
}
