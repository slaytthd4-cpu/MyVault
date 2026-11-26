// Tests de la progression de L'Aventure DexVault (dist/js/duel/progression.js).
const assert = require("node:assert/strict");
const D = require("../dist/js/duel/data.js");
const E = require("../dist/js/duel/engine.js");
const G = require("../dist/js/duel/progression.js");

let checks = 0;
const eq = (a, b, why) => (assert.deepEqual(a, b, why), checks++);
const ok = (v, why) => (assert.ok(v, why), checks++);
const throws = (fn, why) => (assert.throws(fn, undefined, why), checks++);

// ---------- Données ----------
for (const [id, sp] of Object.entries(D.species)) {
  ok(sp.learnset.length > 0, id + " apprend au moins une capacité");
  for (const [level, move] of sp.learnset)
    ok(level >= 0 && level <= 100 && D.moves[move], `${id} : ${move}`);
  ok(D.growth[sp.growth] && sp.baseExp > 0, id + " courbe et expérience");
  for (const e of sp.evolutions || []) {
    ok(
      D.species[e.to] && D.species[e.to].evolvesFrom === id,
      `${id} → ${e.to}`,
    );
    ok(
      e.level ? !e.item : D.items[e.item]?.kind === "stone",
      `${id} : niveau ou pierre`,
    );
  }
}
for (const [name, curve] of Object.entries(D.growth)) {
  eq(curve[1], 0, name + " commence à 0");
  for (let l = 2; l <= 100; l++)
    ok(curve[l] > curve[l - 1], `${name} croît au niveau ${l}`);
}
eq(D.growth.medium[100], 1000000, "courbe moyenne : 1 000 000 au niveau 100");
eq(D.growth["medium-slow"][100], 1059860, "courbe parabolique : 1 059 860");
eq(D.growth.slow[100], 1250000, "courbe lente : 1 250 000");
eq(D.growth.fast[100], 800000, "courbe rapide : 800 000");
eq(
  D.species.charmander.evolutions,
  [{ to: "charmeleon", level: 16 }],
  "Salamèche au niveau 16",
);
eq(
  D.species.charmeleon.evolutions,
  [{ to: "charizard", level: 36 }],
  "Reptincel au niveau 36",
);
for (const [from, to] of [
  ["kadabra", "alakazam"],
  ["machoke", "machamp"],
  ["graveler", "golem"],
  ["haunter", "gengar"],
])
  eq(
    D.species[from].evolutions,
    [{ to, level: 36, trade: true }],
    `${from} : échange remplacé par le niveau 36`,
  );
eq(
  D.species.eevee.evolutions.map((e) => e.item),
  ["fire-stone", "thunder-stone", "water-stone"],
  "Évoli et ses 3 pierres",
);
eq(
  D.species.pikachu.evolutions,
  [{ to: "raichu", item: "thunder-stone" }],
  "Pikachu et la Pierre Foudre",
);
eq(
  D.species.gloom.evolutions,
  [{ to: "vileplume", item: "leaf-stone" }],
  "Ortide : pas de Joliflor (2e génération)",
);
ok(!D.species.pikachu.evolvesFrom, "Pichu n'existe pas");
ok(
  !D.species.onix.evolutions && !D.species.scyther.evolutions,
  "Steelix et Cizayox n'existent pas",
);
eq(D.items.potion.heal, 20, "Potion : 20 PV");
eq(D.items["super-potion"].heal, 50, "Super Potion : 50 PV");
eq(D.items["hyper-potion"].heal, 200, "Hyper Potion : 200 PV");
eq(D.items["thunder-stone"].name, "Pierre Foudre", "noms français des objets");
for (const item of Object.values(D.items))
  ok(item.name && item.description, item.name + " a une description");

// ---------- Expérience et niveaux ----------
eq(G.expForLevel("charmander", 5), 135, "Salamèche niveau 5 : 135 points");
eq(G.levelForExp("charmander", 134), 4, "134 points : niveau 4");
eq(G.levelForExp("charmander", 135), 5, "135 points : niveau 5");
eq(G.levelForExp("charmander", 5e6), 100, "plafond au niveau 100");
// Rattata (51) niveau 3 contre un dresseur : 1,5 × 51 × 3 ÷ 7 = 32, × 2 = 64.
eq(
  G.expGain({ species: "rattata", level: 3 }),
  64,
  "formule de la 4e génération × 2",
);
eq(
  G.expGain({ species: "rattata", level: 3 }, { wild: true }),
  42,
  "sauvage : sans le bonus dresseur",
);
eq(
  G.expGain({ species: "rattata", level: 3 }, { participants: 2 }),
  32,
  "partagée entre 2 participants",
);

// ---------- Création ----------
const starter = G.createPokemon("charmander", 5);
eq(
  starter.moves,
  ["scratch", "growl"],
  "Salamèche niveau 5 : Griffe et Rugissement",
);
eq(starter.exp, 135, "expérience du niveau 5");
eq(starter.hp, 18, "PV max au niveau 5 (sans IV ni EV)");
eq(G.defaultMoves("charmander", 30).length, 4, "au plus 4 capacités");
eq(G.defaultMoves("magikarp", 5), ["splash"], "Magicarpe : Trempette");
eq(G.defaultMoves("ditto", 50), ["transform"], "Métamorph : Morphing");
for (const id of Object.keys(D.species))
  for (const level of [1, 5, 25, 50, 100]) {
    const mon = G.createPokemon(id, level);
    ok(
      mon.moves.length >= 1 &&
        mon.moves.length <= 4 &&
        new Set(mon.moves).size === mon.moves.length,
      `${id} ${level}`,
    );
  }
throws(() => G.createPokemon("pichu", 5), "Pokémon inconnu");
throws(() => G.createPokemon("pikachu", 0), "niveau 0 refusé");
throws(() => G.createPokemon("pikachu", 101), "niveau 101 refusé");

// ---------- Gain d'expérience, capacités, évolution ----------
{
  const before = JSON.stringify(starter);
  const { mon, events } = G.gainExp(
    starter,
    G.expForLevel("charmander", 7) - 135,
  );
  eq(JSON.stringify(starter), before, "le Pokémon reçu n'est pas modifié");
  eq(mon.level, 7, "niveau 7");
  eq(
    events.map((e) => e.type),
    ["level", "level", "learn"],
    "deux niveaux puis Flammèche",
  );
  eq(events[2].move, "ember", "Flammèche apprise au niveau 7");
  eq(mon.moves, ["scratch", "growl", "ember"], "Flammèche ajoutée");
  eq(mon.pp, [35, 40, 25], "PP de la nouvelle capacité");
  eq(mon.hp, G.maxHp(mon), "les PV suivent les PV max");
  ok(events[0].stats.hp > 0, "gain de statistiques affiché");
}
{
  const full = {
    ...G.createPokemon("charmander", 15),
    moves: ["scratch", "growl", "ember", "smokescreen"],
  };
  const { mon, events } = G.gainExp(
    full,
    G.expForLevel("charmander", 16) - full.exp,
  );
  eq(
    events.map((e) => e.type),
    ["level", "choose", "evolve"],
    "niveau 16 : Draco-Rage à choisir, puis évolution proposée",
  );
  eq(events[2].to, "charmeleon", "en Reptincel");
  eq(
    mon.species,
    "charmander",
    "l'évolution n'est pas faite d'office (annulable)",
  );
  const evo = G.evolve(mon, "charmeleon");
  eq(evo.mon.species, "charmeleon", "évolution faite");
  eq(evo.mon.level, 16, "même niveau");
  ok(evo.mon.hp === G.maxHp(evo.mon), "en pleine forme après évolution");
  throws(() => G.evolve(mon, "charizard"), "pas de saut d'évolution");
}
{
  const full = {
    ...G.createPokemon("charmander", 9),
    moves: ["scratch", "growl", "ember", "leer"],
    pp: [35, 40, 25, 30],
  };
  const { mon, events } = G.gainExp(
    full,
    G.expForLevel("charmander", 10) - full.exp,
  );
  eq(
    events.at(-1),
    { type: "choose", move: "smokescreen" },
    "4 capacités : il faut choisir",
  );
  eq(mon.moves.length, 4, "rien n'est oublié d'office");
  eq(
    G.learnMove(mon, "smokescreen", 3).moves,
    ["scratch", "growl", "ember", "smokescreen"],
    "Groz'Yeux oubliée",
  );
  eq(
    G.learnMove(mon, "smokescreen", null).moves,
    mon.moves,
    "on peut renoncer",
  );
  throws(() => G.learnMove(mon, "smokescreen", 4), "emplacement invalide");
}
{
  const ko = { ...G.createPokemon("pikachu", 10), hp: 0 };
  eq(
    G.gainExp(ko, 5000).mon.hp,
    0,
    "un Pokémon K.O. reste K.O. en montant de niveau",
  );
  const top = G.createPokemon("mew", 100);
  eq(G.gainExp(top, 999).events, [], "rien au-delà du niveau 100");
  throws(() => G.gainExp(top, -1), "expérience négative refusée");
  eq(
    G.gainExp(
      G.createPokemon("kadabra", 35),
      G.expForLevel("kadabra", 36) - G.expForLevel("kadabra", 35),
    ).events.at(-1),
    { type: "evolve", to: "alakazam" },
    "Kadabra évolue au niveau 36",
  );
}

// ---------- Objets ----------
{
  const hurt = { ...G.createPokemon("pikachu", 30), hp: 10 };
  eq(G.useItem(hurt, "potion").mon.hp, 30, "Potion : +20 PV");
  eq(
    G.useItem({ ...hurt, hp: 60 }, "potion").mon.hp,
    G.maxHp(hurt),
    "sans dépasser le maximum",
  );
  throws(
    () => G.useItem(G.createPokemon("pikachu", 30), "potion"),
    "aucun effet en pleine forme",
  );
  throws(
    () => G.useItem({ ...hurt, hp: 0 }, "potion"),
    "pas sur un Pokémon K.O.",
  );
  eq(
    G.useItem({ ...hurt, status: "burn" }, "full-heal").mon.status,
    null,
    "Total Soin",
  );
  throws(
    () => G.useItem(hurt, "full-heal"),
    "Total Soin sans statut : aucun effet",
  );
  eq(
    G.useItem({ ...hurt, hp: 0 }, "revive").mon.hp,
    Math.floor(G.maxHp(hurt) / 2),
    "Rappel : moitié des PV",
  );
  const raichu = G.useItem(hurt, "thunder-stone").mon;
  eq(raichu.species, "raichu", "Pierre Foudre : Raichu");
  eq(
    G.maxHp(raichu) - raichu.hp,
    G.maxHp(hurt) - hurt.hp,
    "les PV perdus restent perdus",
  );
  eq(
    G.useItem(G.createPokemon("eevee", 20), "water-stone").mon.species,
    "vaporeon",
    "Évoli + Pierre Eau",
  );
  throws(
    () => G.useItem(hurt, "fire-stone"),
    "pierre sans effet : pas consommée",
  );
  throws(() => G.useItem(hurt, "master-ball"), "objet inconnu");
}

// ---------- Soin gratuit et passage par le moteur ----------
{
  const tired = {
    ...G.createPokemon("squirtle", 12),
    hp: 0,
    status: "poison",
    pp: [0, 0, 0, 0].slice(0, G.defaultMoves("squirtle", 12).length),
  };
  const healed = G.heal(tired);
  eq(healed.hp, G.maxHp(tired), "soin : PV au maximum");
  eq(healed.status, null, "soin : statut retiré");
  eq(
    healed.pp,
    healed.moves.map((m) => D.moves[m].pp),
    "soin : PP au maximum",
  );
  ok(!G.isAble(tired) && G.isAble(healed), "apte à combattre");

  const mine = {
    ...G.createPokemon("bulbasaur", 12),
    hp: 5,
    status: "paralysis",
  };
  const battle = E.createBattle([
    [{ ...G.createPokemon("pidgey", 8), hp: 0 }, G.toBattleEntry(mine)],
    [G.toBattleEntry(G.createPokemon("rattata", 10))],
  ]);
  eq(battle.sides[0].active, 1, "le premier Pokémon debout entre en jeu");
  const mon = battle.sides[0].team[1];
  eq(
    [mon.level, mon.hp, mon.status],
    [12, 5, "paralysis"],
    "niveau, PV et statut repris par le moteur",
  );
  eq(battle.sides[1].team[0].level, 10, "niveau de l'adversaire");
  mon.hp = 3;
  mon.moves[0].pp -= 1;
  const after = G.fromBattle(mine, mon);
  eq(
    [after.hp, after.status, after.pp[0]],
    [3, "paralysis", mine.pp[0] - 1],
    "PV, statut et PP récupérés après le combat",
  );
  throws(
    () =>
      E.createBattle([
        [{ ...G.createPokemon("pidgey", 8), hp: 0 }],
        ["rattata"],
      ]),
    "aucun Pokémon apte",
  );
  throws(
    () =>
      E.createBattle([[{ species: "pidgey", level: 8, hp: 999 }], ["rattata"]]),
    "PV au-delà du maximum refusés",
  );
  throws(
    () =>
      E.createBattle([
        [{ species: "pidgey", level: 8, status: "rage" }],
        ["rattata"],
      ]),
    "statut inconnu refusé",
  );
  throws(
    () =>
      E.createBattle([
        [{ species: "pidgey", level: 8, moves: ["tackle"], pp: [99] }],
        ["rattata"],
      ]),
    "PP au-delà du maximum refusés",
  );
  throws(
    () =>
      E.createBattle([
        [{ species: "pidgey", level: 8, moves: ["struggle"] }],
        ["rattata"],
      ]),
    "Lutte n'est pas une vraie capacité",
  );
}

// ---------- Une petite aventure jouée par l'ordinateur ----------
{
  const AI = require("../dist/js/duel/ai.js");
  let seed = 11;
  const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const ids = Object.keys(D.species);
  let team = [G.createPokemon("charmander", 5)];
  for (let round = 0; round < 60; round++) {
    const level = Math.max(
      2,
      Math.min(100, team[0].level + Math.floor(rng() * 3) - 1),
    );
    const foes = Array.from({ length: Math.min(6, 1 + (round % 6)) }, () =>
      G.createPokemon(ids[Math.floor(rng() * ids.length)], level),
    );
    let state = E.start(
      E.createBattle([team.map(G.toBattleEntry), foes.map(G.toBattleEntry)]),
    ).state;
    for (let turn = 0; turn < 500 && state.phase !== "over"; turn++)
      state = E.resolveTurn(
        state,
        [0, 1].map((seat) => AI.choose(state, seat, rng)),
        rng,
      ).state;
    assert.equal(state.phase, "over", "combat terminé");
    team = team.map((mon, i) => G.fromBattle(mon, state.sides[0].team[i]));
    if (state.winner === 0) {
      const gain = foes.reduce((sum, foe) => sum + G.expGain(foe), 0);
      team = team.map((mon) => {
        if (!G.isAble(mon)) return mon;
        let { mon: next, events } = G.gainExp(mon, gain);
        for (const e of events) {
          if (e.type === "choose")
            next = G.learnMove(next, e.move, Math.floor(rng() * 4));
          if (e.type === "evolve") next = G.evolve(next, e.to).mon;
        }
        return next;
      });
      if (team.length < 6)
        team.push(G.createPokemon(foes[0].species, Math.max(2, level - 2)));
    }
    if (!team.some(G.isAble)) team = team.map(G.heal);
    for (const mon of team) {
      E.createBattle([
        [G.toBattleEntry(G.isAble(mon) ? mon : G.heal(mon))],
        ["rattata"],
      ]);
      assert.equal(
        G.levelForExp(mon.species, mon.exp),
        mon.level,
        "niveau cohérent avec l'expérience",
      );
    }
  }
  ok(
    team[0].level > 5 && team.length > 1,
    `le starter a progressé (${team[0].species} N.${team[0].level})`,
  );
}

console.log(
  `PASS: progression de L'Aventure — ${checks} contrôles (données, expérience, niveaux, capacités, évolutions, objets, soin, moteur, 60 combats).`,
);
