// L'Expédition (docs/EXPEDITION.md) : Flocons, badges et boosters.
// Le téléphone lit les badges dans la sauvegarde du jeu et envoie seulement
// leur numéro (0 à 255, un bit par badge). Le serveur ne paie chaque badge
// qu'une fois et tient les comptes.
const crypto = require("node:crypto");
const { HttpError } = require("./security.cjs");
const { collectionTransaction } = require("./collection.cjs");

const PER_BADGE = 100;
const VIRTUAL_PRICE = 100;
const REAL_PRICE = 1000;
const CARDS_PER_BOOSTER = 5;
const HISTORY_MAX = 60;

const bad = (message) => new HttpError(400, message);
const fresh = () => ({ v: 1, flakes: 0, badges: 0, reserve: 0, history: [] });

let pool;
function drawCards() {
  pool ??= require("../dist/data/catalog.json").cards.map((c) => ({
    id: c.id,
    name: c.name,
    set: c.setName,
  }));
  const picked = new Map();
  while (picked.size < CARDS_PER_BOOSTER) {
    const card = pool[crypto.randomInt(pool.length)];
    picked.set(card.id, card);
  }
  return [...picked.values()];
}

// Applique une action et rend { state, gained, cards }.
function apply(previous, body, now, draw = drawCards) {
  const state = structuredClone(previous);
  const result = { state, gained: [], cards: null };
  const log = (type, amount, extra) => {
    state.history.unshift({ at: now.toISOString(), type, amount, ...extra });
    state.history.length = Math.min(state.history.length, HISTORY_MAX);
  };
  const pay = (price) => {
    if (state.flakes < price)
      throw new HttpError(409, "Il te manque des Flocons.");
    state.flakes -= price;
  };
  if (body.action === "badges") {
    const seen = body.badges;
    if (!Number.isInteger(seen) || seen < 0 || seen > 255)
      throw bad("Badges invalides.");
    for (let i = 0; i < 8; i++) {
      const bit = 1 << i;
      if (!(seen & bit) || state.badges & bit) continue;
      state.badges |= bit;
      state.flakes += PER_BADGE;
      result.gained.push(i + 1);
      log("badge", PER_BADGE, { badge: i + 1 });
    }
  } else if (body.action === "virtual") {
    pay(VIRTUAL_PRICE);
    result.cards = draw();
    log("virtual", -VIRTUAL_PRICE, { cards: result.cards });
  } else if (body.action === "real") {
    if (state.reserve < 1)
      throw new HttpError(409, "Ta réserve de vrais boosters est vide.");
    pay(REAL_PRICE);
    state.reserve--;
    log("real", -REAL_PRICE);
  } else if (body.action === "reserve") {
    if (!Number.isInteger(body.count) || body.count < 0 || body.count > 999)
      throw bad("Indique un nombre de boosters entre 0 et 999.");
    state.reserve = body.count;
  } else throw bad("Action inconnue.");
  return result;
}

const view = (state) => ({
  ...state,
  prices: { badge: PER_BADGE, virtual: VIRTUAL_PRICE, real: REAL_PRICE },
});

async function readExpedition(db, me) {
  return collectionTransaction(db, me, async (tx) => {
    const { rows } = await tx.query(
      "SELECT state FROM myvault.expeditions WHERE user_id=$1",
      [me],
    );
    return view(rows[0]?.state || fresh());
  });
}

async function actOnExpedition(db, me, body, now = new Date()) {
  return collectionTransaction(db, me, async (tx) => {
    // La ligne est créée puis verrouillée : deux demandes en même temps ne
    // peuvent ni payer deux fois un badge, ni dépenser deux fois un Flocon.
    await tx.query(
      "INSERT INTO myvault.expeditions(user_id,state) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING",
      [me, JSON.stringify(fresh())],
    );
    const { rows } = await tx.query(
      "SELECT state FROM myvault.expeditions WHERE user_id=$1 FOR UPDATE",
      [me],
    );
    const { state, gained, cards } = apply(rows[0].state, body, now);
    await tx.query(
      "UPDATE myvault.expeditions SET state=$2::jsonb,updated_at=now() WHERE user_id=$1",
      [me, JSON.stringify(state)],
    );
    return { ...view(state), gained, cards };
  });
}

module.exports = { apply, fresh, readExpedition, actOnExpedition };
