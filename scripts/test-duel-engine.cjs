// Moteur de combat (dist/js/duel/engine.js) avec les 151 Pokémon : statistiques
// de 4e génération, ordre des actions, formule de dégâts, types, statuts (dont
// gel et confusion), capacités spéciales, talents, PP, K.O., abandon et textes.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const E = require("../dist/js/duel/engine.js");
const D = require("../dist/js/duel/data.js");
const AI = require("../dist/js/duel/ai.js");

// Hasard « moyen » : pas de critique, l'attaque touche, aucun effet secondaire,
// variation des dégâts à 93 %.
const calm = () => 0.5;
// Suite de tirages imposés, puis tirage moyen.
const sequence =
  (...values) =>
  () =>
    values.length ? values.shift() : 0.5;
const move = (slot) => ({ type: "move", slot });
const swap = (to) => ({ type: "switch", to });
const types = (events) => events.map((event) => event.type);
const hp = (state, seat) => E.activeOf(state, seat).hp;
// Pokémon avec des capacités choisies pour le test : mon("eevee", "tackle", …).
const mon = (species, ...moves) =>
  moves.length ? { species, moves } : species;
const battle = (a, b) => E.createBattle([[].concat(a), [].concat(b)]);
const turn = (state, a, b, rng = calm) => E.resolveTurn(state, [a, b], rng);
let checks = 0;
const ok = (value, label) => {
  assert(value, label);
  checks++;
};
const eq = (actual, expected, label) => {
  assert.deepEqual(actual, expected, label);
  checks++;
};

// ---------- Données des 151 ----------
{
  const ids = Object.keys(D.species);
  eq(ids.length, 151, "151 Pokémon");
  for (const [id, sp] of Object.entries(D.species)) {
    ok(sp.moves.length >= 1 && sp.moves.length <= 4, id + " : 1 à 4 capacités");
    for (const m of sp.moves) ok(D.moves[m], id + " : capacité " + m);
    for (const file of [
      `sprites/${sp.dex}.gif`,
      `sprites/${sp.dex}-back.gif`,
      `cries/${sp.dex}.mp3`,
    ])
      ok(fs.statSync("dist/assets/duel/" + file).size > 500, id + " : " + file);
  }
  // Valeurs de la 4e génération (avant les changements de la 6e).
  eq(D.species.pikachu.base.def, 30, "Pikachu : Défense 30 en 4e génération");
  eq(
    D.species.clefairy.types,
    ["normal"],
    "Mélofée de type Normal (pas encore Fée)",
  );
  eq(D.species.gengar.ability, "levitate", "Ectoplasma a Lévitation");
  eq(D.moves.tackle.power, 35, "Charge : puissance 35");
  // Moins de 4 capacités seulement quand le jeu n'en propose pas plus.
  eq(
    ids.filter((id) => D.species[id].moves.length < 4).sort(),
    ["caterpie", "ditto", "magikarp", "weedle"],
    "Seuls Chenipan, Aspicot, Magicarpe et Métamorph ont moins de 4 capacités",
  );
  // Un bruitage par type d'attaque, les sons du combat et la musique.
  const effects = [
    "hit",
    "hit-strong",
    "hit-weak",
    "crit",
    "stat-up",
    "stat-down",
    "status",
    "protect",
    "miss",
    "fail",
    "ball",
    "faint",
    "click",
    "win",
    "lose",
  ];
  for (const name of [...Object.keys(D.typeNames), ...effects])
    ok(
      fs.statSync(`dist/assets/duel/sfx/${name}.mp3`).size > 500,
      "bruitage " + name,
    );
  ok(
    fs.statSync("dist/assets/duel/musique/combat.mp3").size > 100000,
    "musique",
  );
}

// ---------- Statistiques et formule de dégâts ----------
{
  const state = battle(["eevee", "pikachu"], "squirtle");
  eq(state.sides[0].team[0].stats.hp, 115, "Évoli 115 PV");
  eq(state.sides[0].team[1].stats.hp, 95, "Pikachu 95 PV");
  // Vive-Attaque d'Évoli sur Carapuce :
  // floor(floor(22 × 40 × 60 / 70) / 50) = 15, + 2 = 17, × 93 % = 15, × 1,5 (même type) = 22.
  const r = turn(
    battle(mon("eevee", "quick-attack"), mon("squirtle", "iron-defense")),
    move(0),
    move(0),
  );
  eq(
    r.events.find((e) => e.type === "damage").amount,
    22,
    "Formule de dégâts exacte",
  );
  eq(r.state.sides[0].team[0].moves[0].pp, 29, "Un PP dépensé");
  eq(
    r.events.find((e) => e.type === "damage").factor,
    1,
    "Efficacité transmise pour le bruitage",
  );
}

// ---------- Ordre des actions ----------
{
  const a = mon("eevee", "quick-attack", "tackle");
  const b = mon("pikachu", "thunderbolt");
  let r = turn(battle(a, b), move(0), move(0));
  eq(
    r.events.filter((e) => e.type === "move").map((e) => e.seat),
    [0, 1],
    "Vive-Attaque passe avant Pikachu",
  );
  r = turn(battle(a, b), move(1), move(0));
  eq(
    r.events.filter((e) => e.type === "move").map((e) => e.seat),
    [1, 0],
    "Sinon le plus rapide d'abord",
  );
  r = turn(
    battle([a, "pikachu"], mon("gengar", "shadow-ball")),
    swap(1),
    move(0),
  );
  eq(
    types(r.events).slice(0, 3),
    ["withdraw", "switch-in", "move"],
    "Le changement passe en premier",
  );
  eq(E.activeOf(r.state, 0).species, "pikachu");
}

// ---------- Types et immunités ----------
{
  let r = turn(
    battle(mon("eevee", "tackle"), mon("gengar", "shadow-ball")),
    move(0),
    move(0),
    () => 0.9,
  );
  ok(types(r.events).includes("immune"), "Charge ne touche pas Ectoplasma");
  eq(
    E.describe(
      r.events.find((e) => e.type === "immune" && e.seat === 1),
      r.state,
      0,
    ),
    "Ça n’affecte pas Ectoplasma adverse…",
  );
  r = turn(
    battle(mon("pikachu", "thunderbolt"), mon("squirtle", "iron-defense")),
    move(0),
    move(0),
  );
  ok(
    types(r.events).includes("effective"),
    "Tonnerre super efficace sur Carapuce",
  );
  r = turn(
    battle(mon("eevee", "growl"), mon("gengar", "shadow-ball")),
    move(0),
    move(0),
  );
  eq(
    r.state.sides[1].team[0].stages.atk,
    -1,
    "Rugissement touche quand même un Spectre",
  );
  // Lévitation : Séisme sans effet sur Ectoplasma.
  r = turn(
    battle(mon("geodude", "earthquake"), mon("gengar", "growl")),
    move(0),
    move(0),
  );
  ok(
    types(r.events).includes("ability-immune"),
    "Lévitation protège de Séisme",
  );
  eq(hp(r.state, 1), r.state.sides[1].team[0].stats.hp, "Ectoplasma intact");
}

// ---------- Abri, précision, sommeil, critique ----------
{
  let r = turn(
    battle(mon("eevee", "tackle"), mon("squirtle", "protect")),
    move(0),
    move(0),
  );
  ok(types(r.events).includes("protected"), "Abri bloque Charge");
  r = turn(r.state, move(0), move(0), sequence(0.6));
  ok(
    types(r.events).includes("fail"),
    "Second Abri d'affilée : une chance sur deux",
  );
  r = turn(
    battle(mon("gengar", "hypnosis"), mon("eevee", "tackle")),
    move(0),
    move(0),
    sequence(0.6),
  );
  ok(types(r.events).includes("miss"), "Hypnose (60 %) rate avec 61");
  r = turn(
    battle(mon("gengar", "hypnosis"), mon("eevee", "tackle")),
    move(0),
    move(0),
    sequence(0.59, 0.99),
  );
  eq(r.state.sides[1].team[0].status, "sleep", "Hypnose endort avec 60");
  ok(types(r.events).includes("asleep"), "Endormi avant d'agir");
  const normal = turn(
    battle(mon("eevee", "quick-attack"), mon("squirtle", "iron-defense")),
    move(0),
    move(0),
  ).state;
  const crit = turn(
    battle(mon("eevee", "quick-attack"), mon("squirtle", "iron-defense")),
    move(0),
    move(0),
    sequence(0.5, 0.01),
  ).state;
  ok(hp(crit, 1) < hp(normal, 1), "Coup critique plus fort");
}

// ---------- Nouveaux statuts : gel, confusion, piège ----------
{
  // Laser Glace : 10 % de gel. Tirages de Lokhlass : précision, critique, dégâts, gel.
  // Ronflex, résistant et lent, utilise Hâte (sans tirage) ; ensuite Lokhlass
  // utilise Buée Noire (sans tirage non plus).
  const frozenBattle = battle(
    mon("lapras", "ice-beam", "haze"),
    mon("snorlax", "agility"),
  );
  let r = turn(frozenBattle, move(0), move(0), sequence(0.5, 0.5, 0.5, 0.05));
  eq(r.state.sides[1].team[0].status, "freeze", "Laser Glace gèle");
  r = turn(r.state, move(1), move(0), sequence(0.9));
  ok(types(r.events).includes("frozen"), "Gelé : ne peut pas agir");
  r = turn(r.state, move(1), move(0), sequence(0.1));
  ok(
    types(r.events).includes("thaw"),
    "Une chance sur 5 de dégeler à chaque tour",
  );
  // Onde Folie : confusion de 1 à 4 tours ; une fois sur deux, il se blesse.
  r = turn(
    battle(mon("gengar", "confuse-ray"), mon("eevee", "tackle")),
    move(0),
    move(0),
    sequence(0.5, 0.99, 0.1),
  );
  ok(r.state.sides[1].team[0].volatile.confusion > 0, "Onde Folie rend confus");
  ok(
    types(r.events).includes("confused") &&
      types(r.events).includes("hurt-itself"),
    "Confus, il se blesse",
  );
  ok(hp(r.state, 1) < 115, "Dégâts de confusion");
  // Danse Flammes : pris au piège, dégâts de fin de tour, pas de changement.
  r = turn(
    battle(mon("charmander", "fire-spin"), [
      mon("bulbasaur", "growth"),
      "eevee",
    ]),
    move(0),
    move(0),
  );
  ok(r.state.sides[1].team[0].volatile.trap > 0, "Pris au piège");
  ok(
    types(r.events).includes("trap-damage"),
    "Blessé par le piège en fin de tour",
  );
  eq(
    E.validateChoice(r.state, 1, swap(1)),
    "Ton Pokémon est pris au piège !",
    "Impossible de changer",
  );
}

// ---------- Capacités spéciales ----------
{
  // Plusieurs coups : Double Pied frappe 2 fois.
  let r = turn(
    battle(mon("nidoking", "double-kick"), mon("eevee", "growl")),
    move(0),
    move(0),
  );
  eq(
    r.events.filter((e) => e.type === "damage").length,
    2,
    "Double Pied : 2 coups",
  );
  ok(types(r.events).includes("hits"), "« Touché 2 fois ! »");
  // Méga-Sangsue : récupère la moitié des dégâts.
  let state = battle(
    mon("bulbasaur", "mega-drain"),
    mon("squirtle", "iron-defense"),
  );
  state.sides[0].team[0].hp = 50;
  r = turn(state, move(0), move(0));
  ok(
    hp(r.state, 0) > 50 && types(r.events).includes("drain-hp"),
    "Méga-Sangsue vole des PV",
  );
  // Bélier : contrecoup d'1/4 des dégâts.
  r = turn(
    battle(mon("eevee", "take-down"), mon("squirtle", "iron-defense")),
    move(0),
    move(0),
  );
  const dealt = r.events.find((e) => e.type === "damage").amount;
  eq(
    115 - hp(r.state, 0),
    Math.floor(dealt / 4),
    "Bélier : contrecoup d'un quart",
  );
  // Tête de Roc : pas de contrecoup.
  r = turn(
    battle(mon("geodude", "double-edge"), mon("squirtle", "iron-defense")),
    move(0),
    move(0),
  );
  ok(!types(r.events).includes("recoil"), "Tête de Roc évite le contrecoup");
  // Ultralaser : le tour suivant, il doit se reposer.
  r = turn(
    battle(mon("gyarados", "hyper-beam"), mon("snorlax", "rest")),
    move(0),
    move(0),
  );
  r = turn(r.state, move(0), move(0));
  ok(types(r.events).includes("recharge"), "Ultralaser : recharge");
  // Croc Fatal : la moitié des PV.
  r = turn(
    battle(mon("raticate", "super-fang"), mon("eevee", "growl")),
    move(0),
    move(0),
  );
  eq(hp(r.state, 1), 115 - 57, "Croc Fatal : moitié des PV");
  // Explosion : le lanceur tombe K.O.
  r = turn(
    battle(
      [mon("geodude", "explosion"), "eevee"],
      [mon("snorlax", "rest"), "eevee"],
    ),
    move(0),
    move(0),
  );
  eq(r.state.sides[0].team[0].hp, 0, "Explosion : le lanceur est K.O.");
  // Guillotine : K.O. en un coup (précision 30 au même niveau).
  r = turn(
    battle(mon("kingler", "guillotine"), mon("snorlax", "rest")),
    move(0),
    move(0),
    sequence(0.2),
  );
  ok(
    types(r.events).includes("ohko") && hp(r.state, 1) === 0,
    "Guillotine : K.O. en un coup",
  );
  // Repos : tous les PV, endormi 2 tours.
  state = battle(mon("snorlax", "rest"), mon("eevee", "growl"));
  state.sides[0].team[0].hp = 40;
  r = turn(state, move(0), move(0));
  eq(
    [
      hp(r.state, 0),
      r.state.sides[0].team[0].status,
      r.state.sides[0].team[0].sleepTurns,
    ],
    [r.state.sides[0].team[0].stats.hp, "sleep", 2],
    "Repos",
  );
  // Morphing : Métamorph copie types, stats et capacités (5 PP).
  r = turn(
    battle("ditto", mon("charizard", "flamethrower", "slash")),
    move(0),
    move(1),
  );
  const ditto = r.state.sides[0].team[0];
  eq(
    [
      ditto.types,
      ditto.moves.map((m) => [m.id, m.pp]),
      ditto.volatile.transformed,
    ],
    [
      ["fire", "flying"],
      [
        ["flamethrower", 5],
        ["slash", 5],
      ],
      "charizard",
    ],
    "Morphing",
  );
  eq(
    E.describe(
      r.events.find((e) => e.type === "transform"),
      r.state,
      0,
    ),
    "Métamorph se transforme en Dracaufeu !",
  );
  // Faux-Chage laisse 1 PV.
  state = battle(mon("farfetchd", "false-swipe"), mon("eevee", "growl"));
  state.sides[1].team[0].hp = 3;
  r = turn(state, move(0), move(0));
  eq(hp(r.state, 1), 1, "Faux-Chage laisse 1 PV");
  // Trempette : rien ne se passe.
  r = turn(battle("magikarp", mon("eevee", "growl")), move(0), move(0));
  eq(
    E.describe(
      r.events.find((e) => e.type === "nothing"),
      r.state,
      0,
    ),
    "Mais rien ne se passe !",
  );
  // Dévorêve échoue si l'adversaire est éveillé.
  r = turn(
    battle(mon("gengar", "dream-eater"), mon("eevee", "growl")),
    move(0),
    move(0),
  );
  ok(
    types(r.events).includes("fail"),
    "Dévorêve sur un Pokémon éveillé : échec",
  );
  // Cognobidon : moitié des PV pour l'Attaque au maximum.
  r = turn(
    battle(mon("snorlax", "belly-drum"), mon("eevee", "growl")),
    move(0),
    move(0),
  );
  eq(
    r.state.sides[0].team[0].stages.atk,
    6,
    "Cognobidon : Attaque au maximum (après le Rugissement d’Évoli, plus rapide)",
  );
}

// ---------- Talents ----------
{
  // Intimidation à l'entrée en jeu.
  const started = E.start(battle("arcanine", "eevee"));
  eq(
    started.state.sides[1].team[0].stages.atk,
    -1,
    "Intimidation baisse l'Attaque",
  );
  eq(
    types(started.events),
    ["switch-in", "switch-in", "ability", "stat"],
    "Entrée en jeu puis Intimidation",
  );
  eq(
    E.describe(started.events[2], started.state, 1),
    "Intimidation d’Arcanin adverse agit !",
  );
  // Absorb Eau : Pistolet à O soigne Aquali.
  const state = battle(mon("squirtle", "water-gun"), mon("vaporeon", "growl"));
  state.sides[1].team[0].hp = 100;
  const r = turn(state, move(0), move(0));
  ok(
    hp(r.state, 1) > 100 && types(r.events).includes("ability-heal"),
    "Absorb Eau soigne",
  );
  // Statik : 30 % de paralyser au contact.
  const s = turn(
    battle(mon("eevee", "quick-attack"), mon("pikachu", "agility")),
    move(0),
    move(0),
    sequence(0.5, 0.5, 0.5, 0.1),
  );
  eq(s.state.sides[0].team[0].status, "paralysis", "Statik paralyse");
}

// ---------- K.O., remplacement, fin, abandon ----------
{
  let state = battle(mon("eevee", "quick-attack"), [
    mon("pikachu", "thunderbolt"),
    "squirtle",
  ]);
  state.sides[1].team[0].hp = 1;
  let r = turn(state, move(0), move(0));
  eq(
    r.events.filter((e) => e.type === "move").length,
    1,
    "Pikachu K.O. n'attaque pas",
  );
  eq(r.state.phase, "replace");
  eq(E.prompt(r.state, 1), "Quel Pokémon envoyer ?");
  eq(r.state.sides[1].team[0].status, null, "Un Pokémon K.O. perd son statut");
  r = E.resolveTurn(r.state, [null, swap(1)], calm);
  eq(
    [r.state.phase, E.activeOf(r.state, 1).species],
    ["choose", "squirtle"],
    "Remplaçant en jeu",
  );
  eq(
    E.describe(r.events[0], r.state, 0),
    "Le dresseur adverse envoie Carapuce !",
  );
  state = battle(mon("eevee", "quick-attack"), mon("pikachu", "thunderbolt"));
  state.sides[1].team[0].hp = 1;
  r = turn(state, move(0), move(0));
  eq([r.state.phase, r.state.winner], ["over", 0], "Victoire");
  eq(E.describe(r.events.at(-1), r.state, 0), "Tu remportes le duel !");
  r = E.forfeit(battle("eevee", "pikachu"), 0);
  eq(
    [r.state.winner, E.describe(r.events[0], r.state, 0)],
    [1, "Tu as abandonné le combat."],
    "Abandon",
  );
}

// ---------- PP et Lutte, validation, état intact ----------
{
  const state = battle(
    mon("eevee", "quick-attack", "tackle"),
    mon("gengar", "shadow-ball"),
  );
  state.sides[0].team[0].moves[0].pp = 0;
  eq(E.validateChoice(state, 0, move(0)), "Plus de PP pour cette capacité.");
  for (const m of state.sides[0].team[0].moves) m.pp = 0;
  ok(E.availableActions(state, 0).struggle, "Plus de PP : Lutte");
  const r = turn(state, move(0), move(0));
  const mine = r.events.filter(
    (e) => e.seat === 0 && ["no-pp", "move"].includes(e.type),
  );
  eq(
    mine.map((e) => e.move || e.type),
    ["no-pp", "struggle"],
    "Lutte utilisée",
  );
  ok(types(r.events).includes("recoil"), "Lutte : contrecoup");
  const before = JSON.stringify(state);
  turn(state, move(0), move(0));
  eq(JSON.stringify(state), before, "L'état reçu n'est jamais modifié");
  assert.throws(
    () => turn(battle("eevee", "pikachu"), move(9), move(0)),
    /Capacité inconnue/,
  );
  assert.throws(
    () => E.createBattle([["eevee"], ["mewthree"]]),
    /Pokémon inconnu/,
  );
  checks += 2;
}

// ---------- Ordinateur ----------
{
  const best = () => 0.1;
  eq(
    AI.choose(
      battle(
        mon("squirtle", "iron-defense"),
        mon("pikachu", "agility", "thunderbolt"),
      ),
      1,
      best,
    ),
    move(1),
    "Tonnerre contre Carapuce",
  );
  eq(
    AI.choose(
      battle(mon("gengar", "shadow-ball"), mon("eevee", "tackle", "bite")),
      1,
      best,
    ),
    move(1),
    "Morsure plutôt que Charge contre Ectoplasma",
  );
  eq(
    AI.choose(
      battle(
        mon("gengar", "shadow-ball"),
        mon("geodude", "earthquake", "stone-edge"),
      ),
      1,
      best,
    ).slot,
    1,
    "Pas de Séisme contre Lévitation",
  );
  const state = battle("squirtle", ["eevee", "charmander", "bulbasaur"]);
  state.sides[1].team[0].hp = 0;
  state.phase = "replace";
  eq(AI.choose(state, 1, best), swap(2), "Bulbizarre envoyé face à Carapuce");
}

// ---------- 2 000 combats au hasard (ordinateur contre joueur au hasard) ----------
{
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const ids = Object.keys(D.species);
  const pick = () => ids[Math.floor(rng() * ids.length)];
  for (let game = 0; game < 2000; game++) {
    let state = E.start(
      E.createBattle([
        [pick(), pick(), pick()],
        [pick(), pick(), pick()],
      ]),
    ).state;
    for (let round = 0; round < 400 && state.phase !== "over"; round++) {
      const choices = [0, 1].map((seat) => {
        if (seat === 1) {
          const choice = AI.choose(state, 1, rng);
          if (choice) assert.equal(E.validateChoice(state, 1, choice), null);
          return choice;
        }
        const actions = E.availableActions(state, seat);
        if (state.phase === "replace")
          return actions.mustReplace ? swap(actions.switches[0]) : null;
        const usable = actions.moves.filter((m) => m.usable);
        if (actions.switches.length && rng() < 0.1)
          return swap(actions.switches[0]);
        return move(
          usable.length ? usable[Math.floor(rng() * usable.length)].slot : 0,
        );
      });
      const r = E.resolveTurn(state, choices, rng);
      for (const event of r.events) {
        const text = E.describe(event, r.state, 0);
        assert(
          text === null ||
            (typeof text === "string" && !/undefined|NaN/.test(text)),
          event.type,
        );
        for (const v of event.view)
          assert(v.hp >= 0 && v.hp <= v.maxHp, "PV valables");
      }
      state = r.state;
    }
    assert.equal(state.phase, "over", "combat terminé");
  }
  checks++;
}

console.log(
  `PASS: moteur de combat — ${checks} contrôles (151 Pokémon, 4e génération, ordre, dégâts, types, statuts, gel, confusion, piège, capacités spéciales, talents, K.O., ordinateur, 2 000 combats).`,
);
