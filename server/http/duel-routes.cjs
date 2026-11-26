const { Router, json } = require("express");
const { HttpError } = require("../security.cjs");
const duels = require("../duels.cjs");

// Message de la notification envoyée à l'ami défié.
function duelMessage(sender, id) {
  const name = sender.displayName || "Un ami";
  return {
    title: "Défi Pokémon ⚔️",
    body: `${name} te défie en duel sur DexVault !`,
    url: "/combat?duel=" + id,
    tag: "duel-" + id,
  };
}

// Duels du compte connecté (docs/COMBATS.md, étape 4).
// - GET  /api/duels          : duels ouverts (invitations reçues ou envoyées, en cours)
// - POST /api/duels          : { friend } défier un ami
// - GET  /api/duels/:id      : vue du duel (lue toutes les 1 à 2 secondes pendant le combat)
// - POST /api/duels/:id      : { action: accept | decline | cancel | team | choice | forfeit | rematch }
function duelRoutes(db, auth, session, push = null) {
  const router = Router();
  const body = json({ limit: "2kb", strict: true });
  const checkBody = (req) => {
    if (!req.body || Array.isArray(req.body))
      throw new HttpError(400, "Requête invalide.");
  };
  const tell = (req, target, id) => {
    if (target && push)
      push
        .notify(req.user.id, target, duelMessage(req.user, id))
        .catch(() => {});
  };
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/", session.requireAccount, async (req, res) => {
    await auth.limit("duels-list", req.user.id, 600, 3600);
    res.json(await duels.listDuels(db, req.user.id));
  });
  router.post("/", session.requireAccount, body, async (req, res) => {
    checkBody(req);
    await auth.limit("duels-invite", req.user.id, 30, 3600);
    const { notify, ...result } = await duels.createDuel(
      db,
      req.user.id,
      req.body,
    );
    res.status(result.created ? 201 : 200).json(result);
    tell(req, notify, result.id);
  });
  router.get("/:id", session.requireAccount, async (req, res) => {
    // Deux lectures par seconde au plus pendant un combat d'une heure.
    await auth.limit("duels-read", req.user.id, 7200, 3600);
    res.json(await duels.readDuel(db, req.user.id, req.params.id));
  });
  router.post("/:id", session.requireAccount, body, async (req, res) => {
    checkBody(req);
    await auth.limit("duels-act", req.user.id, 1200, 3600);
    const result = await duels.actOnDuel(
      db,
      req.user.id,
      req.params.id,
      req.body,
    );
    const { notify, ...shown } = result;
    res.json(shown);
    if (notify) tell(req, notify, shown.rematchId);
  });
  return router;
}

module.exports = { duelRoutes, duelMessage };
