const { Router, json } = require("express");
const { HttpError } = require("../security.cjs");
const expedition = require("../expedition.cjs");

// L'Expédition du compte connecté (docs/EXPEDITION.md).
// - GET  /api/expedition : Flocons, badges, réserve, historique
// - POST /api/expedition : { action: "badges", badges } | { action: "virtual" }
//                          { action: "real" } | { action: "reserve", count }
function expeditionRoutes(db, auth, session) {
  const router = Router();
  const body = json({ limit: "2kb", strict: true });
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/", session.requireAccount, async (req, res) => {
    await auth.limit("expedition-read", req.user.id, 600, 3600);
    res.json(await expedition.readExpedition(db, req.user.id));
  });
  router.post("/", session.requireAccount, body, async (req, res) => {
    if (!req.body || Array.isArray(req.body))
      throw new HttpError(400, "Requête invalide.");
    await auth.limit("expedition-act", req.user.id, 600, 3600);
    res.json(await expedition.actOnExpedition(db, req.user.id, req.body));
  });
  return router;
}

module.exports = { expeditionRoutes };
