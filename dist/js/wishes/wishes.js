/**
 * Listes de souhaits. Les fonctions de `WishModel` ne modifient que
 * `state.wishes` : jamais `state.cards` (cartes possédées) ni les cases et
 * réservations des classeurs.
 */
const WISH_LIST_GONE =
  "Cette liste n’est plus disponible : elle a peut-être été supprimée sur un autre appareil.";
const WishModel = {
  list(state, listId) {
    const list = state.wishes.find((entry) => entry.id === listId);
    if (!list) throw Error(WISH_LIST_GONE);
    return list;
  },
  listName(value) {
    const name = typeof value === "string" ? value.trim() : "";
    if (!name || name.length > 70 || /[\u0000-\u001f\u007f]/.test(name))
      throw Error("Choisis un nom de 1 à 70 caractères.");
    return name;
  },
  /** Empreinte d'un souhait : sa carte, ou tout son contenu s'il est manuel. */
  entryKey(entry) {
    if (!entry || typeof entry !== "object") return null;
    if (entry.cardId) return "card:" + entry.cardId;
    const fields = Object.keys(entry)
      .filter((key) => key !== "cardId")
      .sort()
      .map((key) => [key, entry[key]]);
    return "manual:" + JSON.stringify(fields);
  },
  /**
   * Retire un seul souhait. `expected` est une copie du souhait affiché lors
   * de la confirmation : il doit toujours correspondre à celui retiré.
   * - Carte du catalogue : tous les doublons d'une même carte sont
   *   équivalents, un seul est retiré.
   * - Fiche manuelle : comparée sur tout son contenu (nom compris). Si la
   *   position a changé et que plusieurs fiches identiques correspondent, la
   *   suppression est refusée plutôt que de deviner.
   */
  removeEntry(state, listId, index, expected) {
    const list = this.list(state, listId);
    list.entries ||= [];
    const key = this.entryKey(expected);
    if (!key) throw Error("Ce souhait n’est plus dans la liste.");
    const matches = list.entries
      .map((entry, at) => (this.entryKey(entry) === key ? at : -1))
      .filter((at) => at >= 0);
    let at = matches.includes(index) ? index : -1;
    if (at < 0) {
      if (!matches.length) throw Error("Ce souhait n’est plus dans la liste.");
      if (key.startsWith("manual:") && matches.length > 1)
        throw Error(
          "La liste a changé : rouvre-la avant de retirer ce souhait.",
        );
      at = matches[0];
    }
    return list.entries.splice(at, 1)[0];
  },
  renameList(state, listId, value) {
    const name = this.listName(value);
    this.list(state, listId).name = name;
    return name;
  },
  removeList(state, listId) {
    const index = state.wishes.findIndex((entry) => entry.id === listId);
    if (index < 0) throw Error(WISH_LIST_GONE);
    const [list] = state.wishes.splice(index, 1);
    return { name: list.name, entries: (list.entries || []).length };
  },
};

function wished(id) {
  return state.wishes.some((w) =>
    (w.entries || []).some((e) => e.cardId === id),
  );
}
async function putWish(c, listId) {
  // Liste précise demandée (depuis une liste) : jamais de repli silencieux
  // vers « À trouver » si elle a disparu sur un autre appareil.
  if (listId && !state.wishes.some((w) => w.id === listId)) {
    toast(WISH_LIST_GONE);
    return false;
  }
  const target = listId
    ? state.wishes.find((w) => w.id === listId)
    : state.wishes.find((w) => w.name === "À trouver");
  if (target?.entries?.some((e) => e.cardId === c.id)) {
    toast("Cette carte est déjà dans cette liste");
    return false;
  }
  const saved = await CollectionSync.change(() => {
    let list = listId
      ? WishModel.list(state, listId)
      : state.wishes.find((w) => w.name === "À trouver");
    if (!list) {
      list = { id: crypto.randomUUID(), name: "À trouver", entries: [] };
      state.wishes.push(list);
    }
    list.entries ||= [];
    list.entries.push({ cardId: c.id, name: c.name });
  });
  if (saved) toast("Carte ajoutée aux souhaits");
  return saved;
}
function wishListGone() {
  closeModal();
  context = null;
  if (page !== "Souhaits") page = "Souhaits";
  render();
  toast(WISH_LIST_GONE);
}
function openList(key, id) {
  if (key === "binders") {
    openBinder(id);
    return;
  }
  const list = state.wishes.find((b) => b.id === id);
  if (!list) return wishListGone();
  const entries = list.entries || [];
  const tiles = entries
    .map((entry, index) => {
      const c = entry.cardId && byCard.get(entry.cardId);
      const label = c?.name || entry.name || "Carte";
      return `<div class="wish-entry">${c ? `<button data-card="${esc(c.id)}">${art(c)}<small>${esc(c.name)}</small></button>` : `<div class="wish-manual"><span>◈</span><small>${esc(label)}</small></div>`}<button class="wish-remove" data-wish-index="${index}" aria-label="Retirer ${esc(label)} de la liste">Retirer</button></div>`;
    })
    .join("");
  modal(
    `<h2>${esc(list.name)}</h2><p class="note">${entries.length} souhait(s) · Tes cartes possédées et tes classeurs ne sont pas modifiés par cette liste.</p>${entries.length ? `<div class="bindergrid wish-grid">${tiles}</div>` : '<div class="empty">Choisissez vos cartes dans le catalogue.</div>'}<button class="primary" id="addentry">＋ Choisir des cartes</button><button class="secondary" id="renamelist">Renommer la liste</button><div class="danger-zone" role="group" aria-labelledby="wishdanger"><p class="note" id="wishdanger">Suppression · une confirmation sera demandée</p><button class="secondary danger" id="removelist">Supprimer la liste</button></div>`,
  );
  bindCards();
  $("#addentry").onclick = () => {
    closeModal();
    openCatalog("", { key, id, name: list.name });
  };
  $("#renamelist").onclick = () => renameWishList(id);
  $("#removelist").onclick = () => confirmRemoveWishList(id);
  document.querySelectorAll("[data-wish-index]").forEach((button) => {
    button.onclick = () =>
      confirmRemoveWish(id, Number(button.dataset.wishIndex));
  });
}
function confirmRemoveWish(listId, index) {
  const list = state.wishes.find((w) => w.id === listId);
  const entry = list?.entries?.[index];
  if (!entry) return wishListGone();
  const label = byCard.get(entry.cardId)?.name || entry.name || "Carte";
  modal(
    `<h2>Retirer ce souhait ?</h2><p class="note">« ${esc(label)} » sera retiré de « ${esc(list.name)} ». Tes cartes possédées et les réservations de tes classeurs ne changent pas.</p><button class="primary" id="wishcancel">Annuler</button><button class="secondary danger" id="wishconfirm">Retirer de la liste</button>`,
  );
  $("#wishcancel").onclick = () => openList("wishes", listId);
  $("#wishconfirm").onclick = async () => {
    // Copie du souhait affiché : la suppression doit viser exactement celui-ci.
    const expected = JSON.parse(JSON.stringify(entry));
    // Vérification préalable sur une copie : un refus (souhait déjà retiré,
    // fiches identiques réordonnées) affiche sa vraie raison, sans envoi.
    try {
      WishModel.removeEntry(structuredClone(state), listId, index, expected);
    } catch (error) {
      toast(error.message);
      if (state.wishes.some((w) => w.id === listId)) openList("wishes", listId);
      else wishListGone();
      return;
    }
    if (
      await CollectionSync.change(() =>
        WishModel.removeEntry(state, listId, index, expected),
      )
    ) {
      toast("Souhait retiré");
      render();
      if (state.wishes.some((w) => w.id === listId)) openList("wishes", listId);
      else closeModal();
    }
  };
}
function renameWishList(listId) {
  const list = state.wishes.find((w) => w.id === listId);
  if (!list) return wishListGone();
  modal(
    `<h2>Renommer la liste</h2><form id="renameform"><label for="wishlistname">Nom</label><input id="wishlistname" required maxlength="70" value="${esc(list.name)}"><p class="auth-error" id="renameerror" role="alert"></p><button class="primary">Enregistrer</button><button class="secondary" type="button" id="renamecancel">Annuler</button></form>`,
  );
  $("#renamecancel").onclick = () => openList("wishes", listId);
  $("#renameform").onsubmit = async (event) => {
    event.preventDefault();
    let name;
    try {
      name = WishModel.listName($("#wishlistname").value);
    } catch (error) {
      $("#renameerror").textContent = error.message;
      return;
    }
    if (name === list.name) return openList("wishes", listId);
    if (
      await CollectionSync.change(() =>
        WishModel.renameList(state, listId, name),
      )
    ) {
      toast("Liste renommée");
      render();
      openList("wishes", listId);
    }
  };
}
function confirmRemoveWishList(listId) {
  const list = state.wishes.find((w) => w.id === listId);
  if (!list) return wishListGone();
  const count = (list.entries || []).length;
  modal(
    `<h2>Supprimer « ${esc(list.name)} » ?</h2><ul class="remove-summary"><li><b>${count}</b> souhait(s) : retirés avec la liste.</li><li>Tes cartes possédées, tes classeurs et leurs réservations ne changent pas.</li><li>Une même carte reste présente dans tes autres listes.</li></ul><p class="note">Cette suppression ne peut pas être annulée ensuite.</p><button class="primary" id="listcancel">Annuler</button><button class="secondary danger" id="listconfirm">Supprimer la liste</button>`,
  );
  $("#listcancel").onclick = () => openList("wishes", listId);
  $("#listconfirm").onclick = async () => {
    const name = list.name;
    if (
      await CollectionSync.change(() => WishModel.removeList(state, listId))
    ) {
      closeModal();
      context = null;
      page = "Souhaits";
      render();
      toast(`Liste « ${name} » supprimée`);
    }
  };
}
