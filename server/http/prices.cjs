const { Router } = require("express");
const { HttpError } = require("../security.cjs");
const { catalogId } = require("../collection-validation.cjs");

// Cotes Cardmarket (via TCGdex) des cartes demandées, gardées 12 heures en mémoire :
// une seule requête TCGdex par carte et par demi-journée, partagée par tous les comptes.
const TTL = 12 * 60 * 60 * 1000,
  MAX_IDS = 100,
  CONCURRENCY = 6,
  MAX_CACHE = 30000;

const number = (value) =>
  Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;

function pickPrice(card) {
  const market = card?.pricing?.cardmarket;
  if (!market || market.unit !== "EUR") return null;
  const price = {
    trend: number(market.trend),
    low: number(market.low),
    avg1: number(market.avg1),
    avg7: number(market.avg7),
    avg30: number(market.avg30),
    trendHolo: number(market["trend-holo"]),
    avg7Holo: number(market["avg7-holo"]),
    avg30Holo: number(market["avg30-holo"]),
    updated: typeof market.updated === "string" ? market.updated : null,
  };
  return Object.values(price).some((v) => typeof v === "number") ? price : null;
}

function createPriceService({
  fetchCard = defaultFetchCard,
  now = Date.now,
} = {}) {
  const cache = new Map(),
    pending = new Map();
  async function one(id) {
    const hit = cache.get(id);
    if (hit && now() - hit.at < TTL) return hit.price;
    if (pending.has(id)) return pending.get(id);
    const request = fetchCard(id)
      .then((card) => {
        const price = pickPrice(card);
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
        cache.set(id, { at: now(), price });
        return price;
      })
      // Panne de TCGdex : ancienne cote si on l'a ; sinon la carte est absente
      // de la réponse et l'interface interroge TCGdex elle-même.
      .catch(() => (hit ? hit.price : undefined))
      .finally(() => pending.delete(id));
    pending.set(id, request);
    return request;
  }
  async function prices(ids) {
    const result = {},
      queue = [...ids];
    async function worker() {
      while (queue.length) {
        const id = queue.shift();
        const price = await one(id);
        if (price !== undefined) result[id] = price;
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return result;
  }
  return { prices, cacheSize: () => cache.size };
}

async function defaultFetchCard(id) {
  const response = await fetch(
    "https://api.tcgdex.net/v2/fr/cards/" + encodeURIComponent(id),
    { signal: AbortSignal.timeout(8000) },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw Error("TCGdex indisponible");
  return response.json();
}

function priceRoutes(session, service = createPriceService()) {
  const router = Router();
  router.get("/", session.requireAccount, async (req, res) => {
    const raw = typeof req.query.ids === "string" ? req.query.ids : "";
    const ids = [...new Set(raw.split(",").filter(Boolean))];
    if (!ids.length || ids.length > MAX_IDS || !ids.every(catalogId))
      throw new HttpError(400, "Liste de cartes non valide.");
    res.set("Cache-Control", "private, max-age=600");
    res.json({ prices: await service.prices(ids) });
  });
  return router;
}

module.exports = { priceRoutes, createPriceService, pickPrice, MAX_IDS };
