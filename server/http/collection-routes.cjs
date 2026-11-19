const { Router, json } = require("express");
const { HttpError } = require("../security.cjs");
const { readCollection, writeCollection } = require("../collection.cjs");

function collectionRoutes(db, session) {
  const router = Router();
  router.get("/", session.requireAccount, async (req, res) => {
    const revision = req.query.revision;
    const knownRevision =
      typeof revision === "string" &&
      /^\d{1,10}$/.test(revision) &&
      Number(revision) <= 2147483647
        ? Number(revision)
        : null;
    res.json({
      accountId: req.user.id,
      ...(await readCollection(db, req.user.id, knownRevision)),
    });
  });
  router.post(
    "/",
    session.requireAccount,
    json({ limit: "8mb", strict: true }),
    async (req, res) => {
      if (!req.body || Array.isArray(req.body))
        throw new HttpError(400, "Collection non valide.");
      res.json(await writeCollection(db, req.user.id, req.body));
    },
  );
  return router;
}

module.exports = { collectionRoutes };
