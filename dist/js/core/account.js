const Account = {
  user: null,
  csrf: "",
  emailAvailable: false,
  channel: null,
  async init() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (
      ["verify", "reset"].includes(params.get("account")) &&
      params.has("token")
    ) {
      window.location.replace("/connexion" + window.location.hash);
      return;
    }
    const session = await authRequest("session");
    if (!session.user) {
      await Offline.forget();
      window.location.replace("/connexion");
      return;
    }
    this.user = session.user;
    this.csrf = session.csrf;
    this.emailAvailable = session.emailAvailable;
    CollectionSync.apply(await CollectionSync.request());
    $("#account").title = "Mon compte · " + this.user.displayName;
    $("#desktop-account-name").textContent = this.user.displayName;
    $("#desktop-account").title = $("#account").title;
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel("myvault-account");
      this.channel.onmessage = () => window.location.reload();
    }
    const refresh = () => {
      if (document.visibilityState === "visible") CollectionSync.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.setInterval(refresh, 20000);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) refresh();
    });
    return this.user;
  },
  profile() {
    const settingsOpen = $("#settings")?.open;
    const initial = (this.user.displayName || "?")
      .trim()
      .charAt(0)
      .toUpperCase();
    const copies = state.cards.reduce((n, r) => n + Number(r.qty || 1), 0);
    $("#main").innerHTML =
      `<section class="account-page account-v2" aria-labelledby="profile-name">
      <header class="account-hero">
        <span class="account-avatar" aria-hidden="true">${esc(initial)}</span>
        <div class="account-who"><h2 id="profile-name">${esc(this.user.displayName)}</h2>
        <p class="auth-email">${esc(this.user.email)}</p>
        <span class="account-badge ${this.user.emailVerified ? "ok" : "todo"}">${this.user.emailVerified ? "✓ Adresse confirmée" : "Adresse à confirmer"}</span></div>
      </header>
      <div class="account-stats">
        <div><b>${copies.toLocaleString("fr-FR")}</b><small>carte${copies > 1 ? "s" : ""}</small></div>
        <div><b>${state.binders.length}</b><small>classeur${state.binders.length > 1 ? "s" : ""}</small></div>
        <div><b id="account-value">…</b><small>valeur estimée</small></div>
      </div>
      <p class="account-sync"><span aria-hidden="true">☁</span> Collection sauvegardée en ligne et synchronisée sur tous tes appareils.</p>
      <div class="account-group">
        ${this.emailAvailable && !this.user.emailVerified ? '<button class="account-row" id="auth-resend" type="button"><span aria-hidden="true">✉</span>Confirmer mon adresse e-mail<i aria-hidden="true">›</i></button>' : ""}
        <details class="account-settings account-row-details" id="settings"${settingsOpen ? " open" : ""}>
          <summary class="account-row"><span aria-hidden="true">⚙︎</span>Paramètres et export<i aria-hidden="true">›</i></summary>
          <div class="settings-content"></div>
        </details>
        <section id="install-section" class="account-install" hidden><button type="button" class="account-row" id="install-app"><span aria-hidden="true">⬇</span>Installer MyVault sur cet appareil<i aria-hidden="true">›</i></button>
        <p class="note" id="install-help" role="status" hidden></p></section>
      </div>
      ${!this.emailAvailable ? '<p class="auth-help">La confirmation et la récupération par e-mail ne sont pas encore disponibles.</p>' : ""}
      <p id="auth-error" class="auth-error" role="alert"></p>
      <button class="secondary account-logout" id="auth-logout" type="button">Se déconnecter</button>
      <div class="account-danger"><button class="auth-link reset-link" id="collection-reset" type="button">Réinitialiser ma collection</button><button class="auth-link reset-link" id="account-delete" type="button">Supprimer mon compte</button></div>
      </section>`;
    loadMarketPrices(
      state.cards.filter((r) => r.cardId).map((r) => r.cardId),
    ).then((ok) => {
      const el = $("#account-value");
      if (el)
        el.textContent = ok ? euros.format(collectionValuation().value) : "—";
    });
    const errorMessage = $("#auth-error");
    const settings = $("#settings");
    settings.ontoggle = () => {
      if (settings.open)
        renderAccountSettings(settings.querySelector(".settings-content"));
    };
    VaultInstall.bind($("#install-section"));
    $("#collection-reset").onclick = () => this.confirmCollectionReset();
    $("#account-delete").onclick = () => this.confirmAccountDeletion();
    if ($("#auth-resend"))
      $("#auth-resend").onclick = async (event) => {
        event.currentTarget.disabled = true;
        try {
          const result = await authRequest("resend", {}, this.csrf);
          toast(result.message);
        } catch (e) {
          errorMessage.textContent = e.message;
          event.target.disabled = false;
        }
      };
    $("#auth-logout").onclick = async (event) => {
      event.currentTarget.disabled = true;
      try {
        await authRequest("logout", {}, this.csrf);
        await Offline.forget();
        this.channel?.postMessage("changed");
        window.location.replace("/connexion");
      } catch (e) {
        errorMessage.textContent = e.message;
        event.target.disabled = false;
      }
    };
  },
  // Droit à l'effacement : compte, collection, classeurs, souhaits et sessions
  // sont supprimés définitivement, après le mot de passe et une case cochée.
  confirmAccountDeletion() {
    modal(`<form class="auth-panel" id="delete-form">
      <h2>Supprimer mon compte ?</h2>
      <p>Le compte de <strong>${esc(this.user.displayName)}</strong> (${esc(this.user.email)}) et toutes ses données seront <strong>définitivement effacés</strong> : cartes, classeurs, listes de souhaits et connexions sur tous tes appareils.</p>
      <p class="note">Pense à exporter ta collection avant si tu veux la garder (Paramètres et export).</p>
      <label for="delete-password">Mot de passe</label>
      <input id="delete-password" type="password" autocomplete="current-password" required>
      <label class="delete-check"><input type="checkbox" id="delete-confirm" required> Je comprends que la suppression est définitive.</label>
      <p class="auth-error" id="delete-error" role="alert"></p>
      <button class="secondary" id="delete-cancel" type="button">Annuler</button>
      <button class="secondary reset-link" id="delete-submit" type="submit" disabled>Supprimer définitivement</button>
    </form>`);
    const form = $("#delete-form"),
      password = $("#delete-password"),
      confirm = $("#delete-confirm"),
      submit = $("#delete-submit"),
      error = $("#delete-error");
    const sync = () => (submit.disabled = !(password.value && confirm.checked));
    password.oninput = confirm.onchange = sync;
    password.focus();
    $("#delete-cancel").onclick = () => {
      closeModal();
      $("#account-delete").focus();
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      submit.disabled = true;
      error.textContent = "";
      try {
        await authRequest(
          "delete-account",
          { password: password.value, confirm: confirm.checked },
          this.csrf,
        );
        await Offline.forget();
        this.channel?.postMessage("changed");
        window.location.replace("/connexion?compte=supprime");
      } catch (e) {
        error.textContent = e.message;
        password.select();
        sync();
      }
    };
  },
  confirmCollectionReset() {
    const copies = state.cards.reduce((total, card) => total + card.qty, 0);
    const lists = state.wishes.length + state.lists.length;
    modal(`<div class="auth-panel">
      <h2>Réinitialiser ma collection ?</h2>
      <p>Les cartes et leurs détails, les classeurs et les listes de souhaits de <strong>${esc(this.user.displayName)}</strong> seront définitivement effacés sur tous tes appareils.</p>
      <p class="note">${copies} exemplaire${copies > 1 ? "s" : ""} · ${state.binders.length} classeur${state.binders.length > 1 ? "s" : ""} · ${lists} liste${lists > 1 ? "s" : ""}</p>
      <p>Tu garderas ton compte et tes identifiants de connexion.</p>
      <button class="secondary" id="reset-cancel" type="button">Annuler</button>
      <button class="secondary reset-link" id="reset-confirm" type="button">Effacer définitivement ma collection</button>
    </div>`);
    $("#reset-cancel").focus();
    $("#reset-cancel").onclick = () => {
      closeModal();
      $("#collection-reset").focus();
    };
    $("#reset-confirm").onclick = async () => {
      if (!ready) {
        toast(
          "Le catalogue doit être chargé pour réinitialiser ta collection.",
        );
        return;
      }
      const saved = await CollectionSync.change(() => {
        state = { cards: [], binders: [], wishes: [], lists: [] };
      });
      if (!saved) return;
      setBulkTarget(null);
      binderMove = null;
      closeModal();
      go("Accueil");
      this.channel?.postMessage("collection-reset");
      toast("Ta collection a été réinitialisée.");
    };
  },
};
