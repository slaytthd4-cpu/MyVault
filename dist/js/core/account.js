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
      window.location.replace("/connexion");
      return;
    }
    this.user = session.user;
    this.csrf = session.csrf;
    this.emailAvailable = session.emailAvailable;
    CollectionStorage.useAccount(this.user.id);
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
    $("#main").innerHTML = `<section class="auth-panel account-page" aria-labelledby="profile-name"><div class="profile-identity">
      <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#nav-icon-profile" /></svg>
      <div><h2 id="profile-name">${esc(this.user.displayName)}</h2>
      <p class="auth-email">${esc(this.user.email)}</p><p class="note">${this.user.emailVerified ? "Adresse e-mail confirmée." : "Adresse e-mail non confirmée."}</p></div></div>
      <div class="auth-storage"><strong>Ta collection en ligne</strong><p>Retrouve tes cartes, classeurs et souhaits sur tes appareils avec le même compte.</p></div>
      <details class="account-settings" id="settings"${settingsOpen ? " open" : ""}>
        <summary><span aria-hidden="true">⚙︎</span>Paramètres</summary>
        <div class="settings-content"></div>
      </details>
      <section id="install-section" hidden><button type="button" class="secondary" id="install-app">Installer MyVault</button>
      <p class="note" id="install-help" role="status" hidden></p></section>
      ${this.emailAvailable && !this.user.emailVerified ? '<button class="secondary" id="auth-resend">Confirmer mon adresse e-mail</button>' : ""}
      ${!this.emailAvailable ? '<p class="auth-help">La confirmation et la récupération par e-mail ne sont pas encore disponibles.</p>' : ""}
      <p id="auth-error" class="auth-error" role="alert"></p><button class="primary" id="auth-logout">Se déconnecter</button>
      <button class="auth-link reset-link" id="collection-reset" type="button">Réinitialiser ma collection</button></section>`;
    const errorMessage = $("#auth-error");
    const settings = $("#settings");
    settings.ontoggle = () => {
      if (settings.open) renderAccountSettings(settings.querySelector(".settings-content"));
    };
    VaultInstall.bind($("#install-section"));
    $("#collection-reset").onclick = () => this.confirmCollectionReset();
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
        this.channel?.postMessage("changed");
        window.location.replace("/connexion");
      } catch (e) {
        errorMessage.textContent = e.message;
        event.target.disabled = false;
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
        toast("Le catalogue doit être chargé pour réinitialiser ta collection.");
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
