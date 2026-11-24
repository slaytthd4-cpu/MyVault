const { duelSeat } = require("./duel-access.cjs");
const { createMatchStore } = require("./duel/match.cjs");
const express = require("express");
const path = require("node:path");
const { AuthService } = require("./auth-service.cjs");
const { HttpError } = require("./security.cjs");
const { createHttpSession } = require("./http/session.cjs");
const { authRoutes } = require("./http/auth-routes.cjs");
const { collectionRoutes } = require("./http/collection-routes.cjs");
const { catalogueRoute } = require("./http/catalogue.cjs");
const { priceRoutes, createPriceService } = require("./http/prices.cjs");
const { createValueHistory } = require("./value-history.cjs");
const { profileRoutes } = require("./http/profile-routes.cjs");
const { listFriends } = require("./friends.cjs");
const { friendsRoutes } = require("./http/friends-routes.cjs");
const { createPushService, pushRoutes } = require("./http/push-routes.cjs");

// Règle de sécurité du navigateur (Content-Security-Policy) : MyVault ne
// charge que ses propres fichiers, les images des cartes (TCGdex, Pokécardex),
// la police Google et les détails de cartes TCGdex. Le reste est bloqué, ce
// qui empêche du code étranger de s'exécuter sur le site.
// - 'wasm-unsafe-eval' et worker-src blob: : lecture du numéro par le scanner
//   (Tesseract, fichiers servis par MyVault).
// - style-src 'unsafe-inline' : les styles écrits dans les pages (pas de code).
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://assets.tcgdex.net https://pokecardex-scans.b-cdn.net",
  "connect-src 'self' https://api.tcgdex.net https://assets.tcgdex.net https://pokecardex-scans.b-cdn.net",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

function createApp(db, config) {
  const app = express();
  const auth = new AuthService(db, config);
  const session = createHttpSession(auth, config);
  const priceService = config.priceService || createPriceService();
  const history = createValueHistory(db, priceService, {
    now: config.now || (() => new Date()),
  });

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy || false);
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    });
    if (session.secure)
      res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });

  app.use("/api", session.readAuthCookies);
  app.use("/api/auth", express.json({ limit: "8kb", strict: true }));
  app.use("/api", session.protectWrite);
  const match = createMatchStore(db, path.join(__dirname, ".duel-match.json"));
  app.use("/api/duel", async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    req.user = await session.currentUser(req, res);
    req.duelSeat = duelSeat(req.user);
    if (req.duelSeat < 0) return res.sendStatus(404);
    next();
  });
  app.get("/api/duel/match", async (req, res) => {
    res.json(await match.view(req.duelSeat));
  });
  app.post("/api/duel/match", express.json({ limit: "1kb" }), async (req, res) => {
    let friend;
    if (["invite", "accept"].includes(req.body?.action)) {
      const { friends } = await listFriends(db, req.user.id);
      friend = friends.find(player => duelSeat(player) === 1 - req.duelSeat);
      if (!friend || (req.body.target !== undefined && req.body.target !== friend.id))
        throw new HttpError(403, "Ce duel est réservé à ton ami.");
      if (req.body.action === "invite") await auth.limit("duel-invite", req.user.id, 60, 3600);
    }
    const result = await match.act(req.duelSeat, req.body);
    res.json(result);
    if (friend && result.createdInvitation) {
      push.notify(req.user.id, friend.id, {
        title: "Invitation en duel",
        body: req.user.displayName + " te défie sur MyVault.",
        url: "/?vue=compte",
        tag: "myvault-duel",
      }).catch(() => {});
    }
  });
  const duelFiles = new Map([
    ["/api/duel", "index.html"],
    ["/api/duel/multi.js", "multi.js"],
    ["/api/duel/roster.js", "roster.js"],
    ["/api/duel/battle.js", "battle.js"],
    ["/api/duel/play.js", "play.js"],
    ["/api/duel/controls.css", "controls.css"],
    ["/api/duel/sound.js", "sound.js"],
    ["/api/duel/arena.webp", "arena.webp"],
  ]);
  duelFiles.set("/api/duel/ds", "ds/index.html");
  for (const file of ["style.css", "patch.js", "player.js", "duel.bps", "vendor/emulator.min.js", "vendor/emulator.min.css", "vendor/desmume_libretro.js", "vendor/EmulatorJS-LICENSE.txt", "vendor/DeSmuME-LICENSE.txt"]) {
    duelFiles.set("/api/duel/ds/" + file, "ds/" + file);
  }
  for (const name of ["Vine_Whip","Ember","Water_Gun","Thunder_Shock","Quick_Attack","Lick","Tackle","Protect"]) {
    const file = "audio/" + name + ".mp3";
    duelFiles.set("/api/duel/" + file, file);
  }
  app.get("/api/duel/ds/vendor/desmume.wasm", (req, res) => {
    res.set({ "Content-Encoding": "gzip", "Content-Type": "application/wasm" });
    res.sendFile("ds/vendor/desmume.wasm.gz", { root: path.join(__dirname, "duel"), cacheControl: false });
  });
  for (const [route, file] of duelFiles) {
    app.get(route, async (req, res) => {
      res.sendFile(file, { root: path.join(__dirname, "duel"), cacheControl: false });
    });
  }
  app.use("/api/collection", collectionRoutes(db, session, history));
  app.use("/api/prices", priceRoutes(session, priceService));
  app.use("/api/profile", profileRoutes(db, auth, session));
  const push = createPushService(db, config.push);
  app.use("/api/push", pushRoutes(db, auth, session, push));
  app.use("/api/friends", friendsRoutes(db, auth, session, push));
  app.use("/api/auth", authRoutes(auth, session, config));
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Ressource inconnue." }),
  );
  app.get(["/", "/index.html"], session.readAuthCookies, async (req, res) => {
    const user = await session.currentUser(req, res);
    if (!user) {
      // Lien d'invitation d'un ami : le pseudo suit la personne jusqu'à la
      // connexion (pseudo valide seulement).
      const ami = typeof req.query.ami === "string" ? req.query.ami : "";
      return res.redirect(
        /^@?[A-Za-z0-9_]{3,20}$/.test(ami)
          ? "/connexion?ami=" + encodeURIComponent(ami.replace(/^@/, "").toLowerCase())
          : "/connexion",
      );
    }
    res.sendFile("collection.html", { root: __dirname });
  });
  app.get(["/connexion", "/inscription"], (req, res) => {
    res.sendFile("index.html", { root: path.join(__dirname, "../dist") });
  });
  for (const name of ["catalog.json", "illustrators.json", "card-hashes.json"])
    app.get(
      "/data/" + name,
      catalogueRoute(path.join(__dirname, "../dist/data", name)),
    );
  // Mise en mémoire : un fichier avec son numéro de version (« ?v=12 ») ne
  // change jamais, le téléphone le garde un an ; les autres sont revérifiés à
  // chaque fois (réponse « inchangé » très légère).
  app.use((req, res, next) => {
    res.set(
      "Cache-Control",
      typeof req.query.v === "string" && /^\d+$/.test(req.query.v)
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
    next();
  });
  app.use(
    express.static(path.join(__dirname, "../dist"), {
      dotfiles: "deny",
      cacheControl: false,
      index: "index.html",
    }),
  );
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    // Ne pas journaliser les corps, cookies, adresses ou secrets de connexion.
    if (status >= 500) config.onError?.(err.code || "internal_error");
    if (status === 429 || status === 503)
      res.set("Retry-After", status === 429 ? "900" : "5");
    res.status(status).json({
      error:
        err instanceof HttpError
          ? err.message
          : status === 413
            ? "La requête est trop volumineuse."
            : status === 400
              ? "Requête invalide."
              : "Le service est momentanément indisponible.",
    });
  });
  return { app, auth, history, push };
}
module.exports = { createApp, CONTENT_SECURITY_POLICY };
