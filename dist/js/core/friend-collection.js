/**
 * Collection d'un ami, en lecture seule (page « Ami », depuis Amis).
 * Serveur : GET /api/friends/:id/collection — seulement si l'ami a ouvert sa
 * collection à ses amis ; jamais ses prix d'achat, notes ou provenance.
 *
 * Onglets : Échanges (ses doubles que tu souhaites, tes doubles qu'il
 * souhaite), Extensions, Classeurs, Souhaits. Sa valeur en € n'apparaît que
 * s'il l'a choisi.
 */
let currentFriend = null; // { id, data, tab, open }
const friendTabs = ["Échanges", "Extensions", "Classeurs", "Souhaits"];

function openFriend(id) {
  currentFriend = { id, data: null, tab: "Échanges", open: null };
  go("Ami");
}

async function friendCollectionView() {
  if (!currentFriend) return go("Compte");
  const main = $("#main");
  const friend = currentFriend;
  if (!friend.data) {
    main.innerHTML =
      '<section class="friend-page"><span class="skeleton skeleton-row"></span><span class="skeleton skeleton-row"></span></section>';
    try {
      const response = await fetch(
        `/api/friends/${encodeURIComponent(friend.id)}/collection`,
        { credentials: "same-origin", signal: AbortSignal.timeout(20000) },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw Error(
          result.error || "La collection de ton ami est indisponible.",
        );
      friend.data = result;
    } catch (e) {
      if (page !== "Ami" || currentFriend !== friend) return;
      main.innerHTML = `<section class="friend-page">${friendBack()}<p class="empty">${esc(e.message)}</p></section>`;
      $("#back").onclick = () => go("Compte");
      return;
    }
    if (page !== "Ami" || currentFriend !== friend) return;
    // Les cotes servent au tri des échanges et à la valeur (si autorisée).
    loadAllTrends().then(() => page === "Ami" && drawFriendCollection());
  }
  drawFriendCollection();
}

const friendBack = () =>
  '<div class="catalog-selection-tools"><button class="back" id="back" type="button">← Mon compte</button></div>';

// Regroupe des exemplaires { cardId, variant, qty } par carte et version.
function friendDoubles(cards) {
  return cards
    .filter((x) => x.qty > 1 && byCard.has(x.cardId))
    .map((x) => ({ ...x, extra: x.qty - 1 }));
}

function drawFriendCollection() {
  const friend = currentFriend;
  const d = friend?.data;
  if (!d || page !== "Ami") return;
  const p = d.player;
  const known = d.cards.filter((x) => byCard.has(x.cardId));
  const copies = known.reduce((n, x) => n + x.qty, 0);
  const distinct = new Set(known.map((x) => x.cardId));
  const sets = new Map();
  for (const id of distinct) {
    const setId = catalogSetId(byCard.get(id).setId);
    sets.set(setId, (sets.get(setId) || 0) + 1);
  }
  // Valeur indicative : cote Cardmarket de chaque carte × quantité.
  const value = d.showValue
    ? known.reduce((n, x) => n + (cardTrend(x.cardId) ?? 0) * x.qty, 0)
    : null;
  $("#main").innerHTML = `<section class="friend-page">
    ${friendBack()}
    <header class="friend-hero">
      ${profileAvatar(p.displayName, p.avatarCardId, "big")}
      <div><h2>${esc(p.displayName)}</h2>${p.handle ? `<p class="account-handle">@${esc(p.handle)}</p>` : ""}</div>
    </header>
    <div class="friend-stats">
      <div><b>${copies.toLocaleString("fr-FR")}</b><small>carte${copies > 1 ? "s" : ""}</small></div>
      <div><b>${sets.size}</b><small>extension${sets.size > 1 ? "s" : ""}</small></div>
      <div><b>${value === null ? "🔒" : euros.format(value)}</b><small>${value === null ? "valeur privée" : "valeur estimée"}</small></div>
    </div>
    <div class="friend-tabs" role="tablist">${friendTabs
      .map(
        (t) =>
          `<button type="button" role="tab" data-friend-tab="${t}" aria-selected="${t === friend.tab}">${t}</button>`,
      )
      .join("")}</div>
    <div id="friend-tab" role="tabpanel"></div>
    <p class="note friend-readonly">Collection de ${esc(p.displayName)} en lecture seule. Tu ne vois ni ses prix d’achat, ni ses notes.</p>
  </section>`;
  $("#back").onclick = () => go("Compte");
  $("#main")
    .querySelectorAll("[data-friend-tab]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          friend.tab = b.dataset.friendTab;
          friend.open = null;
          drawFriendCollection();
        }),
    );
  const host = $("#friend-tab");
  if (friend.tab === "Échanges") drawFriendTrades(host, d, known);
  else if (friend.tab === "Extensions") drawFriendSets(host, known, sets);
  else if (friend.tab === "Classeurs") drawFriendBinders(host, d);
  else drawFriendWishes(host, d);
  host.querySelectorAll("[data-friend-card]").forEach(
    (b) =>
      (b.onclick = () => {
        const list = [
          ...b.closest(".friend-grid").querySelectorAll("[data-friend-card]"),
        ]
          .map((x) => byCard.get(x.dataset.friendCard))
          .filter(Boolean);
        cardDetail(b.dataset.friendCard, list);
      }),
  );
}

// Ce que MOI j'ai : pour marquer les cartes (« Tu l'as », « En double chez toi »).
function myCopies() {
  const owned = new Map();
  for (const r of state.cards)
    if (r.cardId)
      owned.set(r.cardId, (owned.get(r.cardId) || 0) + Number(r.qty || 1));
  return owned;
}
function myWished() {
  return new Set(
    state.wishes.flatMap((l) => (l.entries || []).map((e) => e.cardId)),
  );
}

function friendCardTile(cardId, { variant = "", badge = "", tone = "" } = {}) {
  const c = byCard.get(cardId);
  if (!c) return "";
  const version = plainVersion(variant);
  return `<button type="button" class="friend-card ${tone}" data-friend-card="${esc(c.id)}" aria-label="${esc(c.name)}, ${esc(c.setName)}">
    ${art(c)}
    ${badge ? `<span class="friend-badge">${badge}</span>` : ""}
    <b>${esc(c.name)}</b>
    <small>${esc(c.setName)} · ${cardNumber(c)}${version ? ` · ${esc(version)}` : ""}</small>
  </button>`;
}
const friendGrid = (tiles, empty) =>
  tiles.length
    ? `<div class="friend-grid">${tiles.join("")}</div>`
    : `<p class="empty friend-empty">${empty}</p>`;
const byTrendDesc = (a, b) =>
  (cardTrend(b.cardId) ?? -1) - (cardTrend(a.cardId) ?? -1);

function drawFriendTrades(host, d, known) {
  const name = esc(d.player.displayName);
  const wished = myWished();
  const owned = myCopies();
  const fromFriend = friendDoubles(known)
    .filter((x) => wished.has(x.cardId))
    .sort(byTrendDesc);
  const friendWished = new Set(d.wishes.flatMap((l) => l.cards));
  const toFriend = doubleGroups()
    .filter((g) => friendWished.has(g.cardId))
    .map((g) => ({ cardId: g.cardId, variant: g.variant, extra: g.extra }))
    .sort(byTrendDesc);
  // Il l'a (sans double) et tu la souhaites : à lui demander quand même.
  const alsoHas = known
    .filter(
      (x) =>
        x.qty === 1 && wished.has(x.cardId) && !owned.has(x.cardId),
    )
    .sort(byTrendDesc);
  host.innerHTML = `
    <h3 class="friend-section">${name} peut t’échanger <small>${fromFriend.length}</small></h3>
    <p class="note">Ses doubles qui sont dans tes souhaits.</p>
    ${friendGrid(
      fromFriend.map((x) =>
        friendCardTile(x.cardId, {
          variant: x.variant,
          badge: `×${x.extra} en trop`,
          tone: "give",
        }),
      ),
      `Aucun de ses doubles n’est dans tes souhaits pour l’instant.`,
    )}
    <h3 class="friend-section">Tu peux lui échanger <small>${toFriend.length}</small></h3>
    <p class="note">Tes doubles qui sont dans ses souhaits.</p>
    ${friendGrid(
      toFriend.map((x) =>
        friendCardTile(x.cardId, {
          variant: x.variant,
          badge: `×${x.extra} en trop`,
          tone: "take",
        }),
      ),
      `Aucun de tes doubles n’est dans ses souhaits pour l’instant.`,
    )}
    ${
      alsoHas.length
        ? `<h3 class="friend-section">Il les a aussi <small>${alsoHas.length}</small></h3>
    <p class="note">Dans tes souhaits, mais il n’en a qu’un exemplaire.</p>
    ${friendGrid(alsoHas.map((x) => friendCardTile(x.cardId, { variant: x.variant })), "")}`
        : ""
    }`;
}

function drawFriendSets(host, known, sets) {
  const friend = currentFriend;
  const owned = myCopies();
  const rows = [...sets]
    .map(([id, have]) => ({ set: bySet.get(id), have }))
    .filter((x) => x.set)
    .sort(
      (a, b) =>
        b.have / (b.set.available || 1) - a.have / (a.set.available || 1),
    );
  if (!rows.length) {
    host.innerHTML = '<p class="empty friend-empty">Pas encore de cartes.</p>';
    return;
  }
  host.innerHTML = `<div class="stats-sets">${rows
    .map(({ set, have }) => {
      const pct = set.available
        ? Math.min(100, (have / set.available) * 100)
        : 0;
      const open = friend.open === set.id;
      const cards = open
        ? known
            .filter((x) => catalogSetId(byCard.get(x.cardId).setId) === set.id)
            .map((x) => x.cardId)
            .filter((id, i, all) => all.indexOf(id) === i)
            .map((id) => byCard.get(id))
            .sort((a, b) =>
              cardNumber(a).localeCompare(cardNumber(b), "fr", {
                numeric: true,
              }),
            )
        : [];
      return `<button type="button" class="stats-set${have >= set.available ? " complete" : ""}" data-friend-set="${esc(set.id)}" aria-expanded="${open}">
          ${setLogo(set)}
          <span class="stats-set-name"><b>${esc(set.name)}</b><small>${have} / ${set.available} · ${Math.floor(pct)} %</small></span>
          <span class="stats-set-value">${open ? "▴" : "▾"}</span>
          <span class="bar"><i style="width:${pct}%"></i></span>
        </button>${
          open
            ? friendGrid(
                cards.map((c) =>
                  friendCardTile(c.id, {
                    badge: owned.has(c.id) ? "✓ Tu l’as" : "",
                    tone: owned.has(c.id) ? "mine" : "",
                  }),
                ),
                "",
              )
            : ""
        }`;
    })
    .join("")}</div>`;
  host.querySelectorAll("[data-friend-set]").forEach(
    (b) =>
      (b.onclick = () => {
        friend.open = friend.open === b.dataset.friendSet ? null : b.dataset.friendSet;
        drawFriendCollection();
      }),
  );
}

function drawFriendBinders(host, d) {
  const friend = currentFriend;
  const owned = myCopies();
  if (!d.binders.length) {
    host.innerHTML =
      '<p class="empty friend-empty">Pas encore de classeur.</p>';
    return;
  }
  host.innerHTML = `<div class="friend-binders">${d.binders
    .map((b, i) => {
      const open = friend.open === "binder-" + i;
      return `<button type="button" class="friend-binder" data-friend-binder="${i}" aria-expanded="${open}">
        <span class="friend-binder-icon" aria-hidden="true">📒</span>
        <span class="stats-set-name"><b>${esc(b.name)}</b><small>${b.cards.length} carte${b.cards.length > 1 ? "s" : ""} rangée${b.cards.length > 1 ? "s" : ""}</small></span>
        <span aria-hidden="true">${open ? "▴" : "▾"}</span>
      </button>${
        open
          ? friendGrid(
              b.cards.map((id) =>
                friendCardTile(id, {
                  badge: owned.has(id) ? "✓ Tu l’as" : "",
                  tone: owned.has(id) ? "mine" : "",
                }),
              ),
              "Ce classeur est vide.",
            )
          : ""
      }`;
    })
    .join("")}</div>`;
  host.querySelectorAll("[data-friend-binder]").forEach(
    (b) =>
      (b.onclick = () => {
        const key = "binder-" + b.dataset.friendBinder;
        friend.open = friend.open === key ? null : key;
        drawFriendCollection();
      }),
  );
}

function drawFriendWishes(host, d) {
  const owned = myCopies();
  const doubles = new Set(doubleGroups().map((g) => g.cardId));
  const lists = d.wishes.filter((l) => l.cards.length);
  if (!lists.length) {
    host.innerHTML =
      '<p class="empty friend-empty">Pas encore de souhaits.</p>';
    return;
  }
  host.innerHTML = lists
    .map(
      (l) => `<h3 class="friend-section">${esc(l.name)} <small>${l.cards.length}</small></h3>
      ${friendGrid(
        l.cards.map((id) =>
          friendCardTile(id, {
            badge: doubles.has(id)
              ? "⇄ Ton double"
              : owned.has(id)
                ? "✓ Tu l’as"
                : "",
            tone: doubles.has(id) ? "take" : owned.has(id) ? "mine" : "",
          }),
        ),
        "",
      )}`,
    )
    .join("");
}
