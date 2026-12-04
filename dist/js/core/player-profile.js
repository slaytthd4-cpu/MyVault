/**
 * Profils publics (docs/COMMUNAUTE.md, « Brique Profils publics ») : page
 * « Profil » d'un joueur (bannière, avatar, abonnés, Suivre / Message / ⋯,
 * tuiles de chiffres, carte Graal, vitrine) et fenêtre « Modifier mon profil
 * public ». Serveur : /api/players (server/players.cjs) ; la base décide qui
 * voit quoi. Réservé pour l'instant aux comptes de test (Account.devAccess).
 */
const PLAYER_BANNERS = [
  "jardin",
  "hall",
  "catalogue",
  "badges",
  "classeurs",
  "souhaits",
  "statistiques",
  "compte-salon",
  "illustrateurs",
  "doubles",
];
const PLAYER_VISIBILITIES = [
  ["friends", "Mes amis", "Seuls tes amis voient ton profil."],
  [
    "players",
    "Tous les joueurs DexVault",
    "Les joueurs connectés peuvent voir ton profil et te suivre.",
  ],
  [
    "public",
    "Tout le monde (lien public)",
    "En plus, ton lien dexvault.fr/@pseudo s’ouvre sans compte.",
  ],
];

const Players = {
  target: "me", // pseudo du profil ouvert, ou « me »
  data: null,
  failed: false,
  loading: null,
  async load(handle = this.target) {
    this.loading = (async () => {
      try {
        const response = await fetch(
          "/api/players/" + encodeURIComponent(handle),
          { credentials: "same-origin", signal: AbortSignal.timeout(15000) },
        );
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw Error(result.error || "");
        this.data = result;
        this.failed = false;
      } catch (e) {
        this.data = null;
        this.failed = e.message || "Ce profil est momentanément indisponible.";
      } finally {
        this.loading = null;
      }
      return this.data;
    })();
    return this.loading;
  },
  async act(action, body) {
    if (!Offline.canWrite()) return null;
    const response = await fetch("/api/players/" + action, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": Account.csrf,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(result.error || "La demande n’a pas abouti.");
    return result;
  },
};

function openPlayer(handle = "me") {
  Players.target = handle || "me";
  Players.data = null;
  Players.failed = false;
  go("Profil");
}

function playerCardButton(id) {
  const card = byCard.get(id);
  const src = card ? avatarSource(card) : null;
  const name = card?.name || id;
  return `<button type="button" class="player-cardimg" data-card="${esc(id)}" aria-label="${esc(name)}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span>${esc(name)}</span>`}</button>`;
}

function playerStats(c) {
  if (!c) return `<p class="player-private">🔒 Collection privée</p>`;
  const n = (v) => Number(v || 0).toLocaleString("fr-FR");
  return `<div class="player-stats">
    ${c.value != null ? `<div class="player-stat value"><small>Valeur</small><b>${esc(c.value.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }))}</b></div>` : ""}
    <div class="player-stat"><small>Cartes</small><b>${n(c.copies)}</b></div>
    <div class="player-stat"><small>Extensions</small><b>${n(c.sets)}</b></div>
    <div class="player-stat"><small>Doublons</small><b>${n(c.doubles)}</b></div>
    <div class="player-stat"><small>Souhaits</small><b>${n(c.wishes)}</b></div>
  </div>`;
}

function playerView() {
  const main = $("#main");
  const p = Players.data;
  if (!p) {
    if (Players.failed) {
      main.innerHTML = `<section class="player-page"><p class="empty">${esc(Players.failed)}</p></section>`;
      return;
    }
    main.innerHTML = `<section class="player-page"><span class="skeleton skeleton-row"></span><span class="skeleton skeleton-row"></span></section>`;
    if (!Players.loading)
      Players.load().then(() => page === "Profil" && render());
    return;
  }
  const since = new Date(p.memberSince).getFullYear();
  const grail = p.grailCardId ? byCard.get(p.grailCardId) : null;
  const actions = p.mine
    ? `<button type="button" class="primary" id="player-edit">Modifier mon profil</button>
       <button type="button" class="secondary" id="player-share">↗ Partager</button>`
    : `<button type="button" class="${p.iFollow ? "secondary" : "primary"}" id="player-follow" aria-pressed="${p.iFollow}">${p.iFollow ? "Abonné ✓" : "+ Suivre"}</button>
       <button type="button" class="secondary" id="player-message">💬 Message</button>
       <button type="button" class="secondary player-more" id="player-more" aria-label="Signaler ou bloquer ${esc(p.displayName)}">⋯</button>`;
  main.innerHTML = `<section class="player-page">
    <div class="player-card">
      <div class="player-banner"><img class="day" src="img/entetes/${esc(p.banner)}.webp" alt=""><img class="night" src="img/entetes/${esc(p.banner)}-nuit.webp" alt=""></div>
      <div class="player-body">
        <div class="player-avatar">${profileAvatar(p.displayName, p.avatarCardId, "big")}</div>
        <div><h2 class="player-name">${esc(p.displayName)}</h2>
        <p class="player-handle">${p.handle ? "@" + esc(p.handle) + " · " : ""}Membre depuis ${since}</p></div>
        <p class="player-counts"><span><b>${p.followers.toLocaleString("fr-FR")}</b> abonné${p.followers > 1 ? "s" : ""}</span><span><b>${p.following.toLocaleString("fr-FR")}</b> abonnement${p.following > 1 ? "s" : ""}</span>${p.friends ? "<span>👥 Ami</span>" : ""}</p>
        <div class="player-actions">${actions}</div>
        ${p.bio ? `<p class="player-bio">${esc(p.bio)}</p>` : ""}
        ${p.favoritePokemon ? `<div class="player-tags"><span class="player-tag">❤️ Pokémon préféré : ${esc(p.favoritePokemon)}</span></div>` : ""}
        ${playerStats(p.collection)}
      </div>
    </div>
    ${
      p.grailCardId
        ? `<section class="player-section"><h3>Carte Graal</h3><div class="player-grail">${playerCardButton(p.grailCardId)}<p><b>${esc(grail?.name || p.grailCardId)}</b><small>${esc(grail?.setName || "")}</small><small>${p.mine ? "La carte dont tu rêves." : `La carte dont ${esc(p.displayName)} rêve.`}</small>${p.mine ? "" : `<button type="button" class="secondary" id="player-grail-have">Je l’ai ! Lui écrire</button>`}</p></div></section>`
        : p.mine
          ? `<p class="note">Ajoute ta carte Graal et ta vitrine avec « Modifier mon profil ».</p>`
          : ""
    }
    ${p.showcaseCards.length ? `<section class="player-section"><h3>Vitrine</h3><div class="player-cards">${p.showcaseCards.map(playerCardButton).join("")}</div></section>` : ""}
    ${p.friends && p.collection ? `<button type="button" class="secondary" id="player-collection">Voir sa collection</button>` : ""}
    ${p.mine ? `<p class="note">${esc(PLAYER_VISIBILITIES.find(([k]) => k === p.visibility)?.[2] || "")} Ta valeur n’apparaît que si tu as coché « Montrer la valeur de ma collection ».</p>` : ""}
  </section>`;
  main
    .querySelectorAll("[data-card]")
    .forEach((b) => (b.onclick = () => cardDetail(b.dataset.card)));
  if (p.mine) {
    $("#player-edit").onclick = () => openPlayerEditor(p);
    $("#player-share").onclick = () => sharePlayer(p);
    return;
  }
  $("#player-follow").onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await Players.act(p.iFollow ? "unfollow" : "follow", {
        id: p.id,
      });
      if (!result) return (button.disabled = false);
      await Players.load();
      if (page === "Profil") render();
      toast(
        result.following
          ? `Tu suis ${p.displayName}.`
          : `Tu ne suis plus ${p.displayName}.`,
      );
    } catch (e) {
      button.disabled = false;
      toast(e.message, "warning");
    }
  };
  const write = async (text = "") => {
    try {
      if (text) Messages.drafts.set(p.id, text);
      await writeTo({ handle: p.handle });
      const id = Messages.current?.id;
      if (text && id && !Messages.drafts.get(id)) {
        Messages.drafts.set(id, text);
        if (page === "Conversation") render();
      }
    } catch (e) {
      toast(e.message, "warning");
    }
  };
  $("#player-message").onclick = () => write();
  if ($("#player-grail-have"))
    $("#player-grail-have").onclick = () =>
      write(
        `Salut ! J’ai ta carte Graal (${grail?.name || "ta carte"}), ça t’intéresse ? 😄`,
      );
  if ($("#player-collection"))
    $("#player-collection").onclick = () => openFriend(p.id);
  $("#player-more").onclick = () => playerMenu(p);
}

function sharePlayer(p) {
  const url = location.origin + "/@" + p.handle;
  if (p.visibility !== "public")
    return toast(
      "Choisis « Tout le monde (lien public) » dans Modifier mon profil pour partager ton lien.",
      "warning",
    );
  if (navigator.share)
    return navigator
      .share({ title: p.displayName + " sur DexVault", url })
      .catch(() => {});
  navigator.clipboard
    ?.writeText(url)
    .then(() => toast("Lien copié : " + url))
    .catch(() => toast(url));
}

// ⋯ d'un profil : Bloquer (plus d'amitié ni d'abonnement entre vous).
function playerMenu(p) {
  const name = esc(p.displayName);
  modal(`<div class="auth-panel community-menu">
    <h2>${name}</h2>
    <div class="community-menu-actions">
      <button type="button" class="secondary community-menu-block" id="player-block">🚫 Bloquer ${name}</button>
    </div>
    <p class="note">${name} ne verra plus ton profil et ne pourra plus te contacter. Il n’est pas prévenu. Pour signaler un contenu, utilise ⋯ sur la nouveauté ou « Signaler » dans la conversation.</p>
    <div class="profile-actions"><button type="button" class="secondary" id="player-menu-close">Fermer</button></div>
  </div>`);
  $("#player-menu-close").onclick = closeModal;
  $("#player-block").onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await Players.act("block", { id: p.id });
      if (!result) return (button.disabled = false);
      closeModal();
      toast(`${p.displayName} est bloqué.`);
      Friends.load();
      go("Compte");
    } catch (e) {
      closeModal();
      toast(e.message, "warning");
    }
  };
}

// Fenêtre « Modifier mon profil public ».
function openPlayerEditor(p) {
  let banner = p.banner;
  let grail = p.grailCardId;
  let showcase = [...p.showcaseCards];
  const owned = [
    ...new Set(state.cards.map((r) => r.cardId).filter((id) => byCard.has(id))),
  ]
    .map((id) => byCard.get(id))
    .filter((c) => avatarSource(c));
  modal(`<form class="auth-panel privacy-form player-form" id="player-form" novalidate>
    <h2>Modifier mon profil public</h2>
    <fieldset class="privacy-options"><legend>Qui peut voir mon profil ?</legend>
      ${PLAYER_VISIBILITIES.map(
        ([key, label, note]) =>
          `<label class="privacy-option"><input type="radio" name="visibility" value="${key}"${p.visibility === key ? " checked" : ""}><span><b>${label}</b><small>${note}</small></span></label>`,
      ).join("")}
    </fieldset>
    <label for="player-bio">Bio <small>(160 caractères, sans lien)</small></label>
    <textarea id="player-bio" maxlength="160" rows="3" placeholder="Ex. : fan d’Évoli, je complète 151 !">${esc(p.bio)}</textarea>
    <label for="player-pokemon">Pokémon préféré</label>
    <input id="player-pokemon" maxlength="30" value="${esc(p.favoritePokemon)}" placeholder="Ex. : Évoli">
    <fieldset><legend>Bannière</legend><div class="player-banners" id="player-banners"></div></fieldset>
    <fieldset><legend>Carte Graal <small>(la carte dont tu rêves)</small></legend>
      <input type="search" id="player-grail-search" placeholder="Chercher une carte du catalogue" aria-label="Chercher ma carte Graal">
      <div class="player-pick" id="player-grail-pick"></div>
    </fieldset>
    <fieldset><legend>Vitrine <small>(4 cartes de ta collection)</small></legend>
      <input type="search" id="player-showcase-search" placeholder="Chercher une de mes cartes" aria-label="Chercher une carte pour la vitrine">
      <div class="player-pick" id="player-showcase-pick"></div>
    </fieldset>
    <p class="auth-error" id="player-error" role="alert"></p>
    <div class="profile-actions"><button type="button" class="secondary" id="player-cancel">Annuler</button><button type="submit" class="primary" id="player-save">Enregistrer</button></div>
  </form>`);
  const thumb = (c, attr, on) =>
    `<button type="button" class="player-cardimg" ${attr}="${esc(c.id)}" aria-pressed="${on}" aria-label="${esc(c.name)}, ${esc(c.setName)}"><img src="${esc(avatarSource(c))}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`;
  const drawBanners = () => {
    $("#player-banners").innerHTML = PLAYER_BANNERS.map(
      (b) =>
        `<button type="button" data-banner="${b}" aria-pressed="${banner === b}" aria-label="Décor ${b}"><img src="img/entetes/${b}.webp" alt="" loading="lazy"></button>`,
    ).join("");
    $("#player-banners")
      .querySelectorAll("[data-banner]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            banner = b.dataset.banner;
            drawBanners();
          }),
      );
  };
  const drawGrail = () => {
    const q = norm($("#player-grail-search").value);
    const chosen = grail ? byCard.get(grail) : null;
    const list = q
      ? [...byCard.values()]
          .filter((c) => avatarSource(c) && norm(c.name).includes(q))
          .slice(0, 30)
      : [];
    const shown = [chosen, ...list.filter((c) => c.id !== grail)].filter(
      Boolean,
    );
    $("#player-grail-pick").innerHTML = shown.length
      ? shown.map((c) => thumb(c, "data-grail", c.id === grail)).join("")
      : `<p class="note">Tape le nom d’une carte.</p>`;
    $("#player-grail-pick")
      .querySelectorAll("[data-grail]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            grail = grail === b.dataset.grail ? null : b.dataset.grail;
            drawGrail();
          }),
      );
  };
  const drawShowcase = () => {
    const q = norm($("#player-showcase-search").value);
    const chosen = showcase.map((id) => byCard.get(id)).filter(Boolean);
    const list = owned
      .filter((c) => !showcase.includes(c.id))
      .filter((c) => !q || norm(c.name).includes(q))
      .slice(0, 40);
    $("#player-showcase-pick").innerHTML =
      [...chosen, ...list]
        .map((c) => thumb(c, "data-showcase", showcase.includes(c.id)))
        .join("") ||
      `<p class="note">Ajoute des cartes à ta collection pour remplir ta vitrine.</p>`;
    $("#player-showcase-pick")
      .querySelectorAll("[data-showcase]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            const id = b.dataset.showcase;
            if (showcase.includes(id))
              showcase = showcase.filter((x) => x !== id);
            else if (showcase.length >= 4)
              return toast("4 cartes au plus dans la vitrine.", "warning");
            else showcase.push(id);
            drawShowcase();
          }),
      );
  };
  drawBanners();
  drawGrail();
  drawShowcase();
  $("#player-grail-search").oninput = drawGrail;
  $("#player-showcase-search").oninput = drawShowcase;
  $("#player-cancel").onclick = closeModal;
  $("#player-form").onsubmit = async (event) => {
    event.preventDefault();
    const button = $("#player-save");
    button.disabled = true;
    try {
      const result = await Players.act("settings", {
        visibility: $("#player-form").visibility.value || "friends",
        bio: $("#player-bio").value,
        favoritePokemon: $("#player-pokemon").value,
        banner,
        grailCardId: grail,
        showcaseCards: showcase,
      });
      if (!result) return (button.disabled = false);
      Players.data = result;
      closeModal();
      if (page === "Profil") render();
      toast("Profil enregistré.");
    } catch (e) {
      $("#player-error").textContent = e.message;
      button.disabled = false;
    }
  };
}
