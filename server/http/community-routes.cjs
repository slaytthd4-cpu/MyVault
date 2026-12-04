const { Router, json } = require("express");
const { HttpError } = require("../security.cjs");
const community = require("../community.cjs");

// Communauté (docs/COMMUNAUTE.md) : fil d'actu, réactions, « Coucou ! ».
// Chaque action est limitée par heure et par compte.
function communityRoutes(db, auth, session, push = null) {
  const router = Router();
  router.get("/feed", session.requireAccount, async (req, res) => {
    await auth.limit("community-feed", req.user.id, 600, 3600);
    res.set("Cache-Control", "private, no-store");
    const before =
      typeof req.query.before === "string" ? req.query.before : undefined;
    res.json(await community.readFeed(db, req.user.id, before));
  });
  const actions = {
    news: [community.shareNews, 240],
    react: [community.react, 300],
    forget: [community.forget, 60],
    poke: [community.poke, 60],
  };
  for (const [name, [action, perHour]] of Object.entries(actions))
    router.post(
      "/" + name,
      session.requireAccount,
      json({ limit: "4kb", strict: true }),
      async (req, res) => {
        if (!req.body || Array.isArray(req.body))
          throw new HttpError(400, "Requête invalide.");
        await auth.limit("community-" + name, req.user.id, perHour, 3600);
        const { notify, ...result } = await action(db, req.user.id, req.body);
        res.json(result);
        // Coucou : prévient l'ami sur son téléphone, sans faire attendre.
        if (notify && push)
          push
            .notify(req.user.id, notify.to, community.pokeMessage(req.user))
            .catch(() => {});
      },
    );
  return router;
}

module.exports = { communityRoutes };
