// L'Aventure DexVault : sauvegarde en ligne (migration 013, /api/aventure,
// docs/AVENTURE.md étape 2).
//
// Le serveur garde la partie complète et applique les règles de
// dist/js/duel/progression.js. Le téléphone ne fait qu'envoyer des demandes
// (choisir le starter, ranger l'équipe) : il ne peut ni créer un Pokémon,
// ni changer un niveau, ni ajouter un objet.
const { HttpError } = require("./security.cjs");
const { collectionTransaction } = require("./collection.cjs");
const D = require("../dist/js/duel/data.js");
const G = require("../dist/js/duel/progression.js");

const STARTERS = ["bulbasaur", "charmander", "squirtle"];
const STARTER_LEVEL = 5;
const TEAM_MAX = 6;
const BOX_MAX = 300;
// Cadeau du Professeur Kerlann avec le starter.
const WELCOME_BAG = { potion: 3 };

const bad = (message) => new HttpError(400, message);

// ---------- Règles (sans base de données, testables seules) ----------

function newAdventure(starter) {
  if (!STARTERS.includes(starter))
    throw bad("Choisis Bulbizarre, Salamèche ou Carapuce.");
  return {
    v: 1,
    nextId: 2,
    team: [{ id: 1, ...G.createPokemon(starter, STARTER_LEVEL) }],
    box: [],
    bag: { ...WELCOME_BAG },
    dex: { seen: STARTERS.slice(), caught: [starter] },
    progress: { battle: 1, wins: 0 },
  };
}

// Ranger : l'ordre de l'équipe (le premier entre en combat) et la boîte PC.
// Il faut redonner exactement les mêmes Pokémon, chacun une fois.
function arrange(state, body) {
  const { team, box } = body;
  const ids = (list) =>
    Array.isArray(list) && list.every((id) => Number.isInteger(id));
  if (!ids(team) || !ids(box)) throw bad("Rangement invalide.");
  if (team.length < 1 || team.length > TEAM_MAX)
    throw bad("L'équipe compte de 1 à 6 Pokémon.");
  if (box.length > BOX_MAX) throw bad("La boîte PC est pleine.");
  const all = new Map(
    [...state.team, ...state.box].map((mon) => [mon.id, mon]),
  );
  const asked = [...team, ...box];
  if (
    asked.length !== all.size ||
    new Set(asked).size !== asked.length ||
    !asked.every((id) => all.has(id))
  )
    throw bad("Rangement invalide.");
  state.team = team.map((id) => all.get(id));
  state.box = box.map((id) => all.get(id));
  if (!state.team.some(G.isAble)) {
    // Toujours au moins un Pokémon apte dans l'équipe : sinon soin gratuit.
    state.team = state.team.map((mon) => ({ id: mon.id, ...G.heal(mon) }));
  }
  return state;
}

// Ce que voit le téléphone : la partie, avec quelques valeurs calculées
// pour l'affichage (PV max, barre d'expérience).
function view(row) {
  if (!row) return { started: false, starters: STARTERS, level: STARTER_LEVEL };
  const s = row.state;
  const show = (mon) => ({
    ...mon,
    maxHp: G.maxHp(mon),
    expProgress: Math.round(G.expProgress(mon) * 1000) / 1000,
    nextExp:
      mon.level < G.MAX_LEVEL
        ? G.expForLevel(mon.species, mon.level + 1)
        : null,
  });
  return {
    started: true,
    revision: row.revision,
    team: s.team.map(show),
    box: s.box.map(show),
    bag: s.bag,
    dex: s.dex,
    progress: s.progress,
  };
}

// Vérifie une partie relue (ou écrite) : protège contre une ligne abîmée.
function checkState(state) {
  const fail = () => {
    throw new HttpError(500, "Sauvegarde de l'aventure illisible.");
  };
  if (
    !state ||
    state.v !== 1 ||
    !Array.isArray(state.team) ||
    !Array.isArray(state.box)
  )
    fail();
  if (state.team.length < 1 || state.team.length > TEAM_MAX) fail();
  for (const mon of [...state.team, ...state.box]) {
    if (!Number.isInteger(mon.id) || !D.species[mon.species]) fail();
    if (G.levelForExp(mon.species, mon.exp) !== mon.level) fail();
  }
  return state;
}

// ---------- Base de données ----------

async function lock(tx, me) {
  const { rows } = await tx.query(
    "SELECT revision, state FROM myvault.adventures WHERE user_id = $1 FOR UPDATE",
    [me],
  );
  if (rows[0]) checkState(rows[0].state);
  return rows[0] || null;
}

async function readAdventure(db, me) {
  return collectionTransaction(db, me, async (tx) => view(await lock(tx, me)));
}

async function actOnAdventure(db, me, body) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw bad("Requête invalide.");
  return collectionTransaction(db, me, async (tx) => {
    const row = await lock(tx, me);
    if (body.action === "start") {
      if (row) throw new HttpError(409, "Ton aventure a déjà commencé.");
      const state = newAdventure(body.starter);
      const { rows } = await tx.query(
        "INSERT INTO myvault.adventures(user_id, state) VALUES ($1, $2::jsonb) RETURNING revision, state",
        [me, JSON.stringify(state)],
      );
      return view(rows[0]);
    }
    if (!row) throw new HttpError(409, "Ton aventure n'a pas encore commencé.");
    if (body.revision !== undefined && body.revision !== row.revision)
      throw new HttpError(
        409,
        "Ta partie a changé sur un autre appareil. Recharge la page.",
      );
    let state;
    if (body.action === "arrange") state = arrange(row.state, body);
    else throw bad("Action inconnue.");
    const { rows } = await tx.query(
      "UPDATE myvault.adventures SET state = $2::jsonb, revision = revision + 1, updated_at = now() WHERE user_id = $1 RETURNING revision, state",
      [me, JSON.stringify(checkState(state))],
    );
    return view(rows[0]);
  });
}

module.exports = {
  STARTERS,
  STARTER_LEVEL,
  WELCOME_BAG,
  newAdventure,
  arrange,
  view,
  checkState,
  readAdventure,
  actOnAdventure,
};
