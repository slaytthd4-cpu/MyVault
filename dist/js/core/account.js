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
    $("#account").textContent = this.user.displayName;
    $("#account").title = "Mon compte · " + this.user.displayName;
    $(".aside-note small").textContent =
      "Espace personnel · Collection en ligne";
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
    modal(`<div class="auth-panel"><p class="auth-eyebrow">MYVAULT · MON COMPTE</p><h2>${esc(this.user.displayName)}</h2>
      <p class="auth-email">${esc(this.user.email)}</p><p class="note">${this.user.emailVerified ? "Adresse e-mail confirmée." : "Adresse e-mail non confirmée."}</p>
      <div class="auth-storage"><strong>Votre collection en ligne</strong><p>Retrouvez vos cartes, classeurs et souhaits sur vos appareils avec le même compte.</p></div>
      ${this.emailAvailable && !this.user.emailVerified ? '<button class="secondary" id="auth-resend">Confirmer mon adresse e-mail</button>' : ""}
      ${!this.emailAvailable ? '<p class="auth-help">La confirmation et la récupération par e-mail ne sont pas encore disponibles.</p>' : ""}
      <p id="auth-error" class="auth-error" role="alert"></p><button class="primary" id="auth-logout">Se déconnecter</button></div>`);
    if ($("#auth-resend"))
      $("#auth-resend").onclick = async (event) => {
        event.currentTarget.disabled = true;
        try {
          const result = await authRequest("resend", {}, this.csrf);
          toast(result.message);
        } catch (e) {
          $("#auth-error").textContent = e.message;
        }
      };
    $("#auth-logout").onclick = async (event) => {
      event.currentTarget.disabled = true;
      try {
        await authRequest("logout", {}, this.csrf);
        this.channel?.postMessage("changed");
        window.location.replace("/connexion");
      } catch (e) {
        $("#auth-error").textContent = e.message;
        event.target.disabled = false;
      }
    };
  },
};
$("#account").onclick = () => {
  if (Account.user) Account.profile();
};
