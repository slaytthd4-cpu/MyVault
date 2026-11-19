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
};
