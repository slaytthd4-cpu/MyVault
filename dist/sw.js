/**
 * Service worker de MyVault : ouverture rapide et consultation hors ligne.
 *
 * - Fichiers avec numéro de version (« ?v=12 ») : gardés et servis directement.
 * - Page de l'appli, catalogue, empreintes du scanner, autres fichiers du site :
 *   réseau d'abord, copie gardée pour l'utiliser sans réseau.
 * - Ma collection, ma session, mon profil, mes cotes et mon historique (GET /api/…) : réseau
 *   d'abord ; sans réseau, la dernière copie (en-tête « X-MyVault-Offline »).
 *   Effacées à la déconnexion (message « clear-account » de l'appli).
 * - Images des cartes déjà vues : gardées (les 800 dernières).
 * - Les modifications (POST) passent toujours par le réseau.
 */
const VERSION = "myvault-1";
const APP = VERSION + "-app",
  ACCOUNT = "myvault-account",
  IMAGES = "myvault-images";
const IMAGE_HOSTS = ["assets.tcgdex.net", "pokecardex-scans.b-cdn.net"];
const IMAGE_LIMIT = 800;
const ACCOUNT_API =
  /^\/api\/(auth\/session|collection(\/history)?|prices(\/all)?|profile|friends)$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP)
      .then((cache) =>
        cache
          .addAll(["/manifest.webmanifest", "/assets/myvault.svg"])
          .catch(() => {}),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                k.startsWith("myvault-") && k.endsWith("-app") && k !== APP,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-account") event.waitUntil(caches.delete(ACCOUNT));
});

// Réseau d'abord ; en cas d'échec, la copie gardée (marquée hors ligne).
async function networkFirst(request, cacheName, key = request) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected) cache.put(key, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(key, { ignoreVary: true });
    if (!saved) throw error;
    const headers = new Headers(saved.headers);
    headers.set("X-MyVault-Offline", "1");
    return new Response(saved.body, {
      status: saved.status,
      statusText: saved.statusText,
      headers,
    });
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    // Les anciennes versions du même fichier ne servent plus.
    const path = new URL(request.url).pathname;
    for (const old of await cache.keys()) {
      const u = new URL(old.url);
      if (u.pathname === path && old.url !== request.url)
        await cache.delete(old);
    }
  }
  return response;
}

// Images des cartes : lues en CORS pour pouvoir les garder (sinon, réseau seul).
async function cardImage(request) {
  const cache = await caches.open(IMAGES);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  try {
    const response = await fetch(request.url, {
      mode: "cors",
      credentials: "omit",
    });
    if (response.ok) {
      await cache.put(request.url, response.clone());
      const keys = await cache.keys();
      for (const old of keys.slice(0, Math.max(0, keys.length - IMAGE_LIMIT)))
        await cache.delete(old);
    }
    return response;
  } catch {
    return fetch(request);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (IMAGE_HOSTS.includes(url.hostname) && request.destination === "image")
    return event.respondWith(cardImage(request));
  if (url.origin !== self.location.origin) return;

  // Pages : l'appli (« / ») et la connexion.
  if (request.mode === "navigate") {
    const key =
      url.pathname === "/" || url.pathname === "/index.html"
        ? "/"
        : url.pathname;
    return event.respondWith(networkFirst(request, APP, key));
  }
  if (url.pathname.startsWith("/api/")) {
    if (ACCOUNT_API.test(url.pathname))
      event.respondWith(networkFirst(request, ACCOUNT));
    return;
  }
  if (url.pathname === "/sw.js") return;
  if (/^\d+$/.test(url.searchParams.get("v") || ""))
    return event.respondWith(cacheFirst(request, APP));
  event.respondWith(networkFirst(request, APP));
});
