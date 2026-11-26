const { Router, json } = require("express");
const { HttpError } = require("../security.cjs");
const adventure = require("../adventure.cjs");

// L'Aventure DexVault du compte connecté (docs/AVENTURE.md, étape 2).
// - GET  /api/aventure : la partie ({ started: false } si elle n'a pas commencé)
// - POST /api/aventure : { action: "start", starter } choisir son starter
//                        { action: "arrange", team: [id…], box: [id…], revision } ranger
function adventureRoutes(db, auth, session) {
  const router = Router();
  const body = json({ limit: "8kb", strict: true });
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/", session.requireAccount, async (req, res) => {
    await auth.limit("adventure-read", req.user.id, 1200, 3600);
    res.json(await adventure.readAdventure(db, req.user.id));
  });
  router.post("/", session.requireAccount, body, async (req, res) => {
    if (!req.body || Array.isArray(req.body))
      throw new HttpError(400, "Requête invalide.");
    await auth.limit("adventure-act", req.user.id, 1200, 3600);
    res.json(await adventure.actOnAdventure(db, req.user.id, req.body));
  });
  return router;
}

module.exports = { adventureRoutes };
