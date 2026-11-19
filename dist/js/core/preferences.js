/**
 * Préférences d'affichage propres à cet appareil (jamais la collection, qui reste en ligne).
 * Le navigateur peut refuser le stockage (navigation privée) : on garde alors le choix par défaut.
 */
const DisplayPreferences = {
  key: "myvault-affichage",
  read() {
    try {
      const value = JSON.parse(localStorage.getItem(this.key));
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  },
  get(name, allowed, fallback) {
    const value = this.read()[name];
    return allowed.includes(value) ? value : fallback;
  },
  set(name, value) {
    try {
      localStorage.setItem(
        this.key,
        JSON.stringify({ ...this.read(), [name]: value }),
      );
    } catch {}
  },
};
