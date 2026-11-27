/**
 * Défis entre amis (docs/COMBATS.md, étape 4), dans la rubrique Amis.
 *
 * - Bouton « ⚔️ » à côté de chaque ami : envoie un défi et ouvre /combat?duel=…
 * - En haut de « Mes amis » : défis reçus (Accepter / Refuser), envoyés
 *   (en attente) et duels en cours (Reprendre).
 * - Un nouveau défi reçu s'affiche aussi en fenêtre, n'importe où dans
 *   l'appli (vérifié toutes les 20 secondes quand elle est ouverte) ; la
 *   notification sur le téléphone ouvre directement le duel.
 * Serveur : /api/duels (server/duels.cjs).
 */
const DuelInvites = {
  list: [],
  seen: new Set(),
  async load() {
    // Combats en développement : rien à charger pour les autres comptes.
    if (!Account.devAccess) return (this.list = []);
    try {
      const response = await fetch("/api/duels", {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error();
      this.list = (await response.json()).duels || [];
    } catch {
      /* Duels momentanément indisponibles : la rubrique Amis reste utilisable. */
    }
    return this.list;
  },
  received() {
    return this.list.filter(
      (d) => d.status === "invited" && d.role === "opponent",
    );
  },
  // Bouton d'une fonction en développement (compte non autorisé).
  notYet() {
    toast(
      "Les combats et L'Aventure sont en développement : bientôt disponibles !",
      "warning",
    );
  },
  open(id) {
    window.location.assign("/combat?duel=" + encodeURIComponent(id));
  },
  async send(id, body) {
    const response = await fetch(
      "/api/duels" + (id ? "/" + encodeURIComponent(id) : ""),
      {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": Account.csrf,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      },
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
      throw Error(result.error || "Le défi n’a pas pu être envoyé.");
    return result;
  },
  async challenge(friendId) {
    if (!Offline.canWrite()) return;
    const { id } = await this.send(null, { friend: friendId });
    this.open(id);
  },
  // Partie « Défis » en haut de « Mes amis » (vide s'il n'y a rien en cours).
  section() {
    if (!this.list.length) return "";
    const rows = this.list
      .map((d) => {
        const name = esc(d.friend.displayName);
        const id = `data-duel-id="${esc(d.id)}"`;
        const [text, actions] =
          d.status === "invited" && d.role === "opponent"
            ? [
                "te défie en duel !",
                `<button type="button" class="friend-accept" data-duel-accept ${id}>Accepter</button><button type="button" class="friend-cancel" data-duel-decline ${id}>Refuser</button>`,
              ]
            : d.status === "invited"
              ? [
                  "Défi envoyé, en attente",
                  `<button type="button" class="friend-cancel" data-duel-open ${id}>Voir</button>`,
                ]
              : [
                  "Duel en cours",
                  `<button type="button" class="friend-accept" data-duel-open ${id}>Reprendre</button>`,
                ];
        return `<li class="friend-row duel-row"><span class="duel-icon" aria-hidden="true">⚔️</span><span class="friend-name"><b>${name}</b><small>${text}</small></span><span class="friend-actions">${actions}</span></li>`;
      })
      .join("");
    return `<h2 class="friends-title">Défis <small>${this.list.length}</small></h2><ul class="friends-list duels">${rows}</ul>`;
  },
  // Boutons de la rubrique Amis.
  bind(main) {
    const act = async (button, run) => {
      button.disabled = true;
      try {
        await run();
      } catch (error) {
        toast(error.message, "warning");
        button.disabled = false;
      }
    };
    main
      .querySelectorAll("[data-duel]")
      .forEach(
        (b) =>
          (b.onclick = () =>
            Account.devAccess
              ? act(b, () => this.challenge(b.dataset.id))
              : this.notYet()),
      );
    main
      .querySelectorAll("[data-duel-open]")
      .forEach((b) => (b.onclick = () => this.open(b.dataset.duelId)));
    main.querySelectorAll("[data-duel-accept]").forEach(
      (b) =>
        (b.onclick = () =>
          act(b, async () => {
            await this.send(b.dataset.duelId, { action: "accept" });
            this.open(b.dataset.duelId);
          })),
    );
    main.querySelectorAll("[data-duel-decline]").forEach(
      (b) =>
        (b.onclick = () =>
          act(b, async () => {
            await this.send(b.dataset.duelId, { action: "decline" });
            await this.load();
            toast("Défi refusé.");
            drawFriends();
          })),
    );
  },
  // Fenêtre « X te défie ! » pour un défi reçu pas encore montré.
  announce() {
    const fresh = this.received().find((d) => !this.seen.has(d.id));
    if (!fresh || document.querySelector("dialog[open]")) return;
    this.seen.add(fresh.id);
    modal(`<div class="auth-panel"><h2>⚔️ Défi Pokémon</h2>
      <p><b>${esc(fresh.friend.displayName)}</b> te défie en duel : 3 Pokémon chacun, choisis en secret.</p>
      <button type="button" class="primary" id="duel-invite-accept">Accepter le duel</button>
      <button type="button" class="secondary" id="duel-invite-later">Plus tard</button>
      <p class="auth-error" id="duel-invite-error" role="alert"></p></div>`);
    $("#duel-invite-later").onclick = closeModal;
    const accept = $("#duel-invite-accept");
    accept.onclick = async () => {
      accept.disabled = true;
      try {
        await this.send(fresh.id, { action: "accept" });
        this.open(fresh.id);
      } catch (error) {
        $("#duel-invite-error").textContent = error.message;
        accept.disabled = false;
      }
    };
  },
  watch() {
    if (!Account.devAccess) return;
    let checking = false;
    const check = async () => {
      if (
        checking ||
        document.visibilityState !== "visible" ||
        !navigator.onLine
      )
        return;
      checking = true;
      const before = JSON.stringify(this.list);
      await this.load();
      checking = false;
      if (JSON.stringify(this.list) !== before) {
        Friends.showBadge();
        if (page === "Compte" && $("#friends-host")) drawFriends();
      }
      this.announce();
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.setInterval(check, 20000);
  },
};
