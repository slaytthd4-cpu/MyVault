// Cotes (serveur) et valeur de la collection (interface), sans appeler TCGdex.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict"),
  express = require("express");
const {
  createPriceService,
  pickPrice,
  priceRoutes,
} = require("../server/http/prices.cjs");

(async () => {
  // --- Lecture d'une cote TCGdex ---------------------------------------
  assert.deepEqual(
    pickPrice({
      pricing: {
        cardmarket: {
          unit: "EUR",
          trend: 7.871,
          avg7: 7.77,
          "trend-holo": 0,
          avg30: null,
          updated: "2026-11-18",
        },
      },
    }),
    {
      trend: 7.87,
      low: null,
      avg1: null,
      avg7: 7.77,
      avg30: null,
      trendHolo: null,
      avg7Holo: null,
      avg30Holo: null,
      updated: "2026-11-18",
    },
  );
  assert.equal(pickPrice({}), null);
  assert.equal(pickPrice({ pricing: { cardmarket: { unit: "USD" } } }), null);

  // --- Cache serveur : une seule requête par carte, panne tolérée -------
  let calls = 0,
    clock = 0,
    broken = false;
  const service = createPriceService({
    now: () => clock,
    fetchCard: async (id) => {
      calls++;
      if (broken) throw Error("panne");
      if (id === "inconnue-1") return null;
      return { pricing: { cardmarket: { unit: "EUR", trend: 2 } } };
    },
  });
  const first = await service.prices(["sv01-001", "exu-!", "inconnue-1"]);
  assert.equal(first["sv01-001"].trend, 2);
  assert.equal(first["exu-!"].trend, 2);
  assert.equal(first["inconnue-1"], null);
  assert.equal(calls, 3);
  await service.prices(["sv01-001", "sv01-001"]);
  assert.equal(calls, 3, "cote gardée en mémoire");
  await Promise.all([service.prices(["a-1"]), service.prices(["a-1"])]);
  assert.equal(calls, 4, "deux demandes simultanées, une seule requête");
  clock += 13 * 60 * 60 * 1000;
  broken = true;
  const stale = await service.prices(["sv01-001"]);
  assert.equal(stale["sv01-001"].trend, 2, "ancienne cote rendue si panne");
  const failed = await service.prices(["jamais-1"]);
  assert(!("jamais-1" in failed), "panne sans ancienne cote : carte absente");

  // --- Route : compte requis, liste validée ----------------------------
  const app = express();
  let logged = true;
  app.use(
    "/api/prices",
    priceRoutes(
      {
        requireAccount: (req, res, next) =>
          logged ? next() : res.status(401).end(),
      },
      createPriceService({
        fetchCard: async () => ({
          pricing: { cardmarket: { unit: "EUR", trend: 5 } },
        }),
      }),
    ),
  );
  app.use((err, req, res, next) => res.status(err.status || 500).end());
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/prices`;
  // Les identifiants sont encodés comme le fait l’interface (exu-%3F → exu-%253F).
  const ok = await fetch(
    base +
      "?ids=" +
      ["sv03.5-001", "exu-%3F"].map(encodeURIComponent).join(","),
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).prices["sv03.5-001"].trend, 5);
  for (const bad of ["", "?ids=", "?ids=../etc", "?ids=a%20b"])
    assert.equal((await fetch(base + bad)).status, 400, bad);
  const many = Array.from({ length: 101 }, (_, i) => "sv01-" + i).join(",");
  assert.equal((await fetch(base + "?ids=" + many)).status, 400);
  logged = false;
  assert.equal((await fetch(base + "?ids=sv01-001")).status, 401);
  server.close();

  // --- Valeur de la collection (interface) ------------------------------
  const ctx = {
    state: { cards: [] },
    byCard: new Map([
      ["c1", { id: "c1", setId: "s1" }],
      ["c2", { id: "c2", setId: "s2" }],
    ]),
    catalogSetId: (id) => id,
    Intl,
    Map,
    Set,
  };
  vm.createContext(ctx);
  vm.runInContext(
    fs.readFileSync("dist/js/collection/value.js", "utf8") +
      ";this.marketPrices = marketPrices;",
    ctx,
  );
  ctx.marketPrices.set("c1", { trend: 10, trendHolo: 25 });
  ctx.marketPrices.set("c2", null);
  const records = [
    { id: "a", cardId: "c1", qty: 2, variant: "Normale" },
    {
      id: "b",
      cardId: "c1",
      qty: 1,
      variant: "Reverse",
      details: { purchasePriceCents: 1500 },
    },
    {
      id: "c",
      cardId: "c2",
      qty: 1,
      details: { estimatedValueCents: 4000, purchasePriceCents: 5000 },
    },
    { id: "d", cardId: "c2", qty: 3 },
    { id: "m", name: "Manuelle", qty: 1 },
  ];
  const v = ctx.collectionValuation(records);
  assert.equal(v.value, 2 * 10 + 25 + 40, "cote, cote reverse, valeur saisie");
  assert.equal(v.valued, 4);
  assert.equal(v.unvalued, 4, "sans cote : 3 × c2 et la fiche manuelle");
  assert.equal(v.spent, 15 + 50);
  assert.equal(v.spentValue, 25 + 40);
  assert.equal(v.withPurchase, 2);
  assert.equal(v.cards.get("c1").value, 45);
  assert.equal(v.cards.get("c1").qty, 3);
  assert.equal(v.sets.get("s1"), 45);
  assert.equal(v.sets.get("s2"), 40);

  console.log(
    "PASS: cotes — lecture Cardmarket, cache 12 h partagé, panne tolérée, route protégée et validée ; valeur de la collection (cote, reverse, valeur saisie prioritaire, dépensé, plus-value, par carte et extension).",
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
