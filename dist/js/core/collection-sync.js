const CollectionSync = {
  revision: 0,
  busy: false,
  refreshing: false,
  async request(body, knownRevision = null) {
    const path =
      knownRevision === null
        ? "/api/collection"
        : "/api/collection?revision=" + knownRevision;
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body
        ? {
            "Content-Type": "application/json",
            "X-CSRF-Token": Account.csrf,
          }
        : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401) {
      window.location.replace("/connexion");
      throw Error("Reconnectez-vous pour continuer.");
    }
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw Error("La collection en ligne est momentanément indisponible.");
    const result = await response.json();
    if (!body) {
      Offline.fromCache = response.headers.get("X-MyVault-Offline") === "1";
      Offline.show();
    }
    if (!response.ok) {
      const error = Error(result.error || "La sauvegarde a échoué.");
      error.status = response.status;
      throw error;
    }
    if (!body && result.accountId !== Account.user.id) {
      window.location.reload();
      throw Error("Le compte actif a changé.");
    }
    return result;
  },
  apply(remote) {
    this.revision = remote.revision;
    state = remote.state;
  },
  interactionInProgress() {
    return (
      document.hidden ||
      this.busy ||
      !!$("dialog[open], .is-dragging") ||
      isBulkSelection() ||
      binderMove !== null ||
      document.activeElement?.matches("input, textarea, select")
    );
  },
  async refresh() {
    if (!ready || this.refreshing || this.interactionInProgress()) return;
    this.refreshing = true;
    const revision = this.revision;
    try {
      const remote = await this.request(undefined, revision);
      if (
        revision !== this.revision ||
        remote.revision === revision ||
        this.interactionInProgress()
      )
        return;
      this.apply(remote);
      render();
    } catch {
      // La prochaine actualisation ou action réessaye.
    } finally {
      this.refreshing = false;
    }
  },
  async change(mutate) {
    if (!ready || this.busy || !Offline.canWrite()) return false;
    this.busy = true;
    const previous = structuredClone(state);
    const controls = ["#sidebar", ".app", "#bottomnav", "#modal"].map($);
    controls.forEach((element) => (element.inert = true));
    try {
      mutate();
      const session = await authRequest("session");
      if (session.user?.id !== Account.user.id) {
        state = previous;
        window.location.reload();
        return false;
      }
      Account.csrf = session.csrf;
      const result = await this.request({
        accountId: Account.user.id,
        revision: this.revision,
        state,
      });
      this.revision = result.revision;
      if (typeof Badges !== "undefined") Badges.celebrateNew(previous);
      return true;
    } catch (error) {
      state = previous;
      // La réponse d’une écriture peut être perdue même si le serveur l’a reçue.
      try {
        const remote = await this.request();
        if (remote.revision !== this.revision) this.apply(remote);
      } catch {}
      closeModal();
      render();
      toast(
        error.status
          ? error.message
          : "Sauvegarde non confirmée. Vérifie ta collection avant de réessayer.",
        "warning",
      );
      return false;
    } finally {
      controls.forEach((element) => (element.inert = false));
      this.busy = false;
    }
  },
};
