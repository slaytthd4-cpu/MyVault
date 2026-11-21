const { Router, json } = require("express");
const { HttpError } = require("../security.cjs");
const friends = require("../friends.cjs");

// Amis du compte connecté. Chaque action est limitée par heure et par compte.
function friendsRoutes(db, auth, session) {
  const router = Router();
  router.get("/", session.requireAccount, async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.json(await friends.listFriends(db, req.user.id));
  });
  const actions = {
    request: [friends.requestFriend, 30],
    respond: [friends.respondFriend, 120],
    remove: [friends.removeFriend, 120],
    block: [friends.blockPlayer, 60],
    unblock: [friends.unblockPlayer, 60],
  };
  for (const [name, [action, perHour]] of Object.entries(actions))
    router.post(
      "/" + name,
      session.requireAccount,
      json({ limit: "2kb", strict: true }),
      async (req, res) => {
        if (!req.body || Array.isArray(req.body))
          throw new HttpError(400, "Requête invalide.");
        await auth.limit("friends-" + name, req.user.id, perHour, 3600);
        res.json(await action(db, req.user.id, req.body));
      },
    );
  return router;
}

module.exports = { friendsRoutes };
