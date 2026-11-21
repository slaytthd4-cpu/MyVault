/**
 * Collection d'un ami, en lecture seule (page « Ami », depuis Amis).
 * Serveur : GET /api/friends/:id/collection — seulement si l'ami a ouvert sa
 * collection à ses amis ; jamais ses prix d'achat, notes ou provenance.
 *
 * Onglets : Extensions, Classeurs, Souhaits (avec « ✓ Possédée » sur les
 * cartes que tu possèdes aussi). Sa valeur en € n'apparaît que
 * s'il l'a choisi.
 */
let currentFriend = null; // { id, data, tab, open }
const friendTabs = ["Extensions", "Classeurs", "Souhaits"];

function openFriend(id) {
  currentFriend = { id, data: null, tab: "Extensions", open: null };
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
        throw Object.assign(
          Error(result.error || "La collection de ton ami est indisponible."),
          { status: response.status },
        );
      friend.data = result;
    } catch (e) {
      if (page !== "Ami" || currentFriend !== friend) return;
      drawFriendUnavailable(friend.id, e);
      return;
    }
    if (page !== "Ami" || currentFriend !== friend) return;
    // Les cotes servent à la valeur (si autorisée).
    loadAllTrends().then(() => page === "Ami" && drawFriendCollection());
  }
  drawFriendCollection();
}

// Collection privée (ou plus amis) : on montre quand même l'ami, et ce
// qu'il doit faire pour l'ouvrir.
function drawFriendUnavailable(id, error) {
  const p = Friends.data?.friends.find((f) => f.id === id);
  const locked = error.status === 403 && p;
  // La liste des amis est rafraîchie : le bouton devient « Privée ».
  if (error.status === 403 || error.status === 404) Friends.load();
  $("#main").innerHTML = `<section class="friend-page">
    ${friendBack()}
    ${
      p
        ? `<header class="friend-hero">${profileAvatar(p.displayName, p.avatarCardId, "big")}<div><h2>${esc(p.displayName)}</h2>${p.handle ? `<p class="account-handle">@${esc(p.handle)}</p>` : ""}</div></header>`
        : ""
    }
    <div class="friend-locked">
      <div class="friend-lock-art" aria-hidden="true"><i></i><i></i><i></i><span>${locked ? "🔒" : "⚠︎"}</span></div>
      <h2>${locked ? "Collection privée" : "Collection indisponible"}</h2>
      <p>${
        locked
          ? `${esc(p.displayName)} n’a pas encore ouvert sa collection à ses amis.`
          : esc(error.message)
      }</p>
      ${
        locked
          ? `<ol class="friend-lock-steps">
        <li>Ouvrir MyVault, onglet <b>Compte</b></li>
        <li>Toucher l’engrenage <b>⚙</b></li>
        <li><b>Qui peut voir ma collection ?</b> → <b>Mes amis</b></li>
      </ol>
      <button type="button" class="primary" id="friend-nudge">Lui demander d’ouvrir sa collection</button>
      <p class="note">Il ne voit pas que tu as essayé : le message part seulement si tu l’envoies.</p>`
          : ""
      }
    </div>
  </section>`;
  $("#back").onclick = () => go("Compte");
  if ($("#friend-nudge"))
    $("#friend-nudge").onclick = () => {
      const text = `Salut ${p.displayName} ! Ouvre ta collection MyVault à tes amis pour que je puisse la voir : Compte → ⚙ → « Qui peut voir ma collection ? » → « Mes amis ».`;
      shareText(text, "Message copié : envoie-le à ton ami.");
    };
}

// Partage d'un texte (partage du téléphone, sinon copie, sinon fenêtre).
async function shareText(text, copied) {
  if (navigator.share)
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  try {
    await navigator.clipboard.writeText(text);
    toast(copied);
  } catch {
    modal(`<div class="auth-panel"><h2>Message</h2><p>Copie ce message et envoie-le :</p><textarea class="doubles-text" rows="4" readonly>${esc(text)}</textarea></div>`);
  }
}

const friendBack = () =>
  '<div class="catalog-selection-tools"><button class="back" id="back" type="button">← Mon compte</button></div>';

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
  if (friend.tab === "Extensions") drawFriendSets(host, known, sets);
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

// Ce que MOI j'ai : pour marquer les cartes (« ✓ Possédée »).
function myCopies() {
  const owned = new Map();
  for (const r of state.cards)
    if (r.cardId)
      owned.set(r.cardId, (owned.get(r.cardId) || 0) + Number(r.qty || 1));
  return owned;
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
                    badge: owned.has(c.id) ? "✓ Possédée" : "",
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
                  badge: owned.has(id) ? "✓ Possédée" : "",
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
            badge: owned.has(id) ? "✓ Possédée" : "",
            tone: owned.has(id) ? "mine" : "",
          }),
        ),
        "",
      )}`,
    )
    .join("");
}
