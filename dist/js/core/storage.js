/** Accès aux anciennes sauvegardes du navigateur pour l’export et l’import. */
const CollectionStorage = {
  key: "myvault-v1",
  accountId: null,
  useAccount(id) {
    if (
      id !== null &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw new Error("Identité de compte invalide");
    this.accountId = id;
  },
  storageKey(key) {
    return this.accountId ? key + ":account:" + this.accountId : key;
  },
  getItem(key) {
    return localStorage.getItem(this.storageKey(key));
  },
  setItem(key, value) {
    localStorage.setItem(this.storageKey(key), value);
  },
  load() {
    let value;
    try {
      value = JSON.parse(this.getItem(this.key));
    } catch {}
    const state =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
    for (const key of ["cards", "binders", "wishes", "lists"]) {
      if (!Array.isArray(state[key])) state[key] = [];
    }
    return state;
  },
  save(state) {
    this.setItem(this.key, JSON.stringify(state));
  },
  /**
   * Consultation seule de la sauvegarde historique du prototype, enregistrée
   * avant les comptes sous la clé exacte `myvault-v1`, sans suffixe de compte.
   * N'écrit, ne déplace et n'efface jamais rien. Le texte brut est conservé
   * tel quel pour que l'export soit fidèle, même si son contenu est illisible.
   */
  inspectLegacy() {
    let raw;
    try {
      raw = localStorage.getItem(this.key);
    } catch {
      return { status: "unavailable" };
    }
    if (raw === null || raw === undefined) return { status: "absent" };
    raw = String(raw);
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      return { status: "corrupt", raw };
    }
    if (!value || typeof value !== "object" || Array.isArray(value))
      return { status: "corrupt", raw };
    const keys = ["cards", "binders", "wishes", "lists"];
    if (keys.some((key) => value[key] != null && !Array.isArray(value[key])))
      return { status: "corrupt", raw };
    const list = (key) => value[key] || [];
    const entries = (key) =>
      list(key).reduce(
        (sum, item) =>
          sum + (Array.isArray(item?.entries) ? item.entries.length : 0),
        0,
      );
    const summary = {
      records: list("cards").length,
      copies: list("cards").reduce((sum, card) => {
        const qty = Number(card?.qty ?? 1);
        return sum + (Number.isSafeInteger(qty) && qty > 0 ? qty : 1);
      }, 0),
      binders: list("binders").length,
      wishLists: list("wishes").length,
      wishEntries: entries("wishes"),
      lists: list("lists").length,
    };
    const empty =
      !summary.records &&
      !summary.binders &&
      !summary.wishLists &&
      !summary.lists;
    return { status: empty ? "empty" : "valid", raw, summary };
  },
};
