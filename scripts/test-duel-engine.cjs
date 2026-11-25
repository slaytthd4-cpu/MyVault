// Moteur de combat (dist/js/duel/engine.js) : statistiques, ordre des actions,
// formule de dégâts, types, statuts, PP, remplacement après K.O., abandon et textes.
const assert = require("node:assert/strict");
const E = require("../dist/js/duel/engine.js");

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
const battle = (a, b) => E.createBattle([a, b]);

// Statistiques au niveau 50 (IV et EV à 0, nature neutre), comme la maquette.
{
  const state = battle(["eevee", "pikachu"], ["squirtle"]);
  assert.equal(state.sides[0].team[0].stats.hp, 115, "Évoli 115 PV");
  assert.equal(state.sides[0].team[1].stats.hp, 95, "Pikachu 95 PV");
  assert.deepEqual(
    state.sides[0].team[0].moves.map((m) => [m.id, m.pp]),
    [
      ["quick-attack", 30],
      ["tackle", 35],
      ["bite", 25],
      ["tail-whip", 30],
    ],
  );
}

// Formule de dégâts : Vive-Attaque d'Évoli sur Carapuce.
// floor(floor(22 × 40 × 60 / 70) / 50) = 15, + 2 = 17, × 93 % = 15, × 1,5 (même type) = 22.
{
  const { state, events } = E.resolveTurn(
    battle(["eevee"], ["squirtle"]),
    [move(0), move(3)],
    calm,
  );
  assert.equal(hp(state, 1), 104 - 22);
  assert.equal(events.find((e) => e.type === "damage").amount, 22);
  assert.equal(
    events.find((e) => e.type === "damage").factor,
    1,
    "efficacité transmise pour le bruitage",
  );
  assert.equal(events.find((e) => e.type === "damage").crit, false);
  assert.equal(state.sides[0].team[0].moves[0].pp, 29, "un PP dépensé");
  assert.equal(state.turn, 2);
}

// Ordre : Vive-Attaque (priorité +1) passe avant Pikachu pourtant plus rapide ;
// sans priorité, le plus rapide agit d'abord.
{
  const first = E.resolveTurn(
    battle(["eevee"], ["pikachu"]),
    [move(0), move(0)],
    calm,
  ).events;
  assert.deepEqual(
    first.filter((e) => e.type === "move").map((e) => e.seat),
    [0, 1],
  );
  const second = E.resolveTurn(
    battle(["eevee"], ["pikachu"]),
    [move(1), move(0)],
    calm,
  ).events;
  assert.deepEqual(
    second.filter((e) => e.type === "move").map((e) => e.seat),
    [1, 0],
  );
}

// Un changement passe avant toutes les attaques, et l'attaque frappe le nouveau venu.
{
  const { state, events } = E.resolveTurn(
    battle(["eevee", "pikachu"], ["gengar"]),
    [swap(1), move(0)],
    calm,
  );
  assert.deepEqual(types(events).slice(0, 3), [
    "withdraw",
    "switch-in",
    "move",
  ]);
  assert.equal(E.activeOf(state, 0).species, "pikachu");
  assert(hp(state, 0) < 95, "Pikachu prend le coup");
  assert.equal(state.sides[0].team[0].hp, 115, "Évoli est à l'abri");
}

// Types : Charge ne touche pas Ectoplasma ; Éclair est super efficace sur Carapuce ;
// Pistolet à O n'est pas très efficace sur Bulbizarre.
{
  let r = E.resolveTurn(
    battle(["eevee"], ["gengar"]),
    [move(1), move(3)],
    () => 0.9,
  );
  assert(types(r.events).includes("immune"));
  assert.equal(hp(r.state, 1), 120);
  assert.equal(
    E.describe(
      r.events.find((e) => e.type === "immune"),
      r.state,
      0,
    ),
    "Ça n’affecte pas Ectoplasma adverse…",
  );

  r = E.resolveTurn(
    battle(["pikachu"], ["squirtle"]),
    [move(0), move(3)],
    calm,
  );
  assert(types(r.events).includes("effective"));
  r = E.resolveTurn(
    battle(["squirtle"], ["bulbasaur"]),
    [move(0), move(3)],
    calm,
  );
  assert(types(r.events).includes("not-effective"));
  assert.equal(
    E.effectiveness(
      "electric",
      E.activeOf(battle(["squirtle"], ["squirtle"]), 0),
    ),
    2,
  );
}

// Mimi-Queue (statut) touche quand même Ectoplasma ; Cage-Éclair respecte les types.
{
  const r = E.resolveTurn(
    battle(["eevee"], ["gengar"]),
    [move(3), move(2)],
    calm,
  );
  assert.equal(r.state.sides[1].team[0].stages.def, -1);
  assert.equal(
    E.describe(
      r.events.find((e) => e.type === "stat"),
      r.state,
      0,
    ),
    "La Défense d’Ectoplasma adverse baisse !",
  );
}

// Abri bloque Charge ; un second Abri d'affilée réussit une fois sur deux.
{
  let r = E.resolveTurn(
    battle(["eevee"], ["squirtle"]),
    [move(1), move(2)],
    calm,
  );
  assert(types(r.events).includes("protected"));
  assert.equal(hp(r.state, 1), 104);
  r = E.resolveTurn(r.state, [move(1), move(2)], sequence(0.6));
  assert(types(r.events).includes("fail"), "0,6 ≥ 1/2 : le second Abri échoue");
  assert(hp(r.state, 1) < 104);
}

// Précision : Hypnose (60 %) rate avec un tirage de 61, touche avec 60, puis le sommeil dure.
{
  let r = E.resolveTurn(
    battle(["gengar"], ["eevee"]),
    [move(3), move(3)],
    sequence(0.6),
  );
  assert(types(r.events).includes("miss"));
  // Ectoplasma agit d'abord : tirage de précision 0,59 → 60, puis durée du sommeil 1 + floor(0,99 × 4) = 4.
  r = E.resolveTurn(
    battle(["gengar"], ["eevee"]),
    [move(3), move(3)],
    sequence(0.59, 0.99),
  );
  assert.equal(r.state.sides[1].team[0].status, "sleep");
  assert(types(r.events).includes("asleep"), "endormi avant d'agir");
  let state = r.state;
  for (let turn = 0; turn < 3; turn++)
    state = E.resolveTurn(state, [move(2), move(1)], calm).state;
  r = E.resolveTurn(state, [move(2), move(1)], calm);
  assert(types(r.events).includes("wake"), "réveil au bout de 4 tours");
  assert.equal(
    r.events.filter((e) => e.type === "move" && e.seat === 1).length,
    1,
    "agit le tour du réveil",
  );
}

// Coup critique : dégâts doublés, et le message s'affiche.
{
  const normal = E.resolveTurn(
    battle(["eevee"], ["squirtle"]),
    [move(0), move(3)],
    calm,
  ).state;
  const crit = E.resolveTurn(
    battle(["eevee"], ["squirtle"]),
    [move(0), move(3)],
    sequence(0.5, 0.01),
  ).state;
  assert(104 - hp(crit, 1) > 104 - hp(normal, 1));
}

// Dégâts fixes : Draco-Rage 40, Ténèbres = niveau (50), mais pas sur un Normal.
{
  let r = E.resolveTurn(
    battle(["charmander"], ["pikachu"]),
    [move(3), move(3)],
    calm,
  );
  assert.equal(hp(r.state, 1), 95 - 40);
  r = E.resolveTurn(battle(["gengar"], ["squirtle"]), [move(2), move(3)], calm);
  assert.equal(hp(r.state, 1), 104 - 50);
  r = E.resolveTurn(battle(["gengar"], ["eevee"]), [move(2), move(3)], calm);
  assert(types(r.events).includes("immune"));
}

// K.O. : l'attaque du Pokémon K.O. est annulée, puis son dresseur choisit le remplaçant.
{
  let state = battle(["eevee"], ["pikachu", "squirtle"]);
  state.sides[1].team[0].hp = 1;
  let r = E.resolveTurn(state, [move(0), move(0)], calm);
  assert.equal(
    r.events.filter((e) => e.type === "move").length,
    1,
    "Pikachu n'attaque pas",
  );
  assert(types(r.events).includes("faint"));
  assert.equal(r.state.phase, "replace");
  assert.equal(E.prompt(r.state, 1), "Quel Pokémon envoyer ?");
  assert.equal(
    E.validateChoice(r.state, 1, move(0)),
    "Choisis un Pokémon en état de se battre.",
  );
  assert.equal(
    E.validateChoice(r.state, 1, swap(0)),
    "Choisis un Pokémon en état de se battre.",
  );
  r = E.resolveTurn(r.state, [null, swap(1)], calm);
  assert.equal(r.state.phase, "choose");
  assert.equal(E.activeOf(r.state, 1).species, "squirtle");
  assert.equal(
    E.describe(r.events[0], r.state, 0),
    "Le dresseur adverse envoie Carapuce !",
  );
  assert.equal(E.describe(r.events[0], r.state, 1), "En avant, Carapuce !");
}

// Fin du combat : dernier Pokémon K.O. → victoire.
{
  const state = battle(["eevee"], ["pikachu"]);
  state.sides[1].team[0].hp = 1;
  const r = E.resolveTurn(state, [move(0), move(0)], calm);
  assert.equal(r.state.phase, "over");
  assert.equal(r.state.winner, 0);
  assert.equal(
    E.describe(r.events.at(-1), r.state, 0),
    "Tu remportes le duel !",
  );
  assert.equal(
    E.describe(r.events.at(-1), r.state, 1),
    "Ton adversaire remporte le duel.",
  );
  assert.equal(E.validateChoice(r.state, 0, move(0)), "Le combat est terminé.");
}

// Abandon (bouton Fuite) : victoire immédiate de l'autre, à n'importe quel moment.
{
  const r = E.forfeit(battle(["eevee"], ["pikachu"]), 0);
  assert.equal(r.state.winner, 1);
  assert.equal(
    E.describe(r.events[0], r.state, 0),
    "Tu as abandonné le combat.",
  );
  assert.equal(
    E.describe(r.events[1], r.state, 0),
    "Ton adversaire remporte le duel.",
  );
}

// PP : capacité vide refusée ; sans aucun PP, Lutte (touche même un Spectre) avec contrecoup.
{
  const state = battle(["eevee"], ["gengar"]);
  state.sides[0].team[0].moves[0].pp = 0;
  assert.equal(
    E.validateChoice(state, 0, move(0)),
    "Plus de PP pour cette capacité.",
  );
  for (const m of state.sides[0].team[0].moves) m.pp = 0;
  assert.equal(E.availableActions(state, 0).struggle, true);
  // Ectoplasma (plus rapide) utilise Ténèbres, sans effet sur un Normal.
  const r = E.resolveTurn(state, [move(0), move(2)], calm);
  const mine = r.events.filter(
    (e) => e.seat === 0 && ["no-pp", "move"].includes(e.type),
  );
  assert.deepEqual(types(mine), ["no-pp", "move"]);
  assert.equal(mine[1].move, "struggle");
  assert(hp(r.state, 1) < 120, "Lutte touche Ectoplasma");
  assert(types(r.events).includes("recoil"));
}

// Paralysie : Vitesse divisée par 4, et une fois sur 4 le Pokémon ne peut pas agir.
{
  const state = battle(["pikachu"], ["squirtle"]);
  let r = E.resolveTurn(state, [move(3), move(1)], calm);
  assert.equal(r.state.sides[1].team[0].status, "paralysis");
  r.state.sides[0].team[0].status = "paralysis"; // Pikachu 95 → 23 de Vitesse, plus lent que Carapuce (48)
  r = E.resolveTurn(r.state, [move(0), move(0)], sequence(0.2));
  assert.equal(
    r.events[0].type,
    "fully-paralyzed",
    "Carapuce bloqué par la paralysie",
  );
  assert.equal(
    E.validateChoice(r.state, 0, swap(0)),
    "Ce Pokémon ne peut pas entrer en jeu.",
  );
}

// Brûlure : dégâts physiques divisés par 2 et 1/8 des PV en fin de tour.
{
  const clean = E.resolveTurn(
    battle(["eevee"], ["squirtle"]),
    [move(1), move(3)],
    calm,
  ).state;
  const state = battle(["eevee"], ["squirtle"]);
  state.sides[0].team[0].status = "burn";
  const r = E.resolveTurn(state, [move(1), move(3)], calm);
  assert(104 - hp(r.state, 1) < 104 - hp(clean, 1));
  assert.equal(hp(r.state, 0), 115 - 14);
  assert.equal(
    E.describe(
      r.events.find((e) => e.type === "residual"),
      r.state,
      0,
    ),
    "Évoli souffre de sa brûlure !",
  );
}

// Poison et Vampigraine : Bulbizarre ne peut pas être empoisonné ni infecté par lui-même.
{
  let r = E.resolveTurn(
    battle(["bulbasaur"], ["eevee"]),
    [move(3), move(3)],
    calm,
  );
  assert.equal(r.state.sides[1].team[0].status, "poison");
  r = E.resolveTurn(
    battle(["bulbasaur"], ["bulbasaur"]),
    [move(3), move(3)],
    calm,
  );
  assert(types(r.events).includes("fail"));
  r = E.resolveTurn(
    battle(["bulbasaur"], ["squirtle"]),
    [move(2), move(3)],
    calm,
  );
  const drain = r.events.find((e) => e.type === "drain");
  assert.equal(drain.amount, 13, "1/8 des 104 PV de Carapuce");
  assert.equal(
    E.describe(drain, r.state, 0),
    "Vampigraine draine l’énergie de Carapuce adverse !",
  );
}

// Morsure fait peur seulement si elle passe en premier.
{
  const r = E.resolveTurn(
    battle(["eevee"], ["squirtle"]),
    [move(2), move(3)],
    sequence(0.5, 0.5, 0.5, 0.1),
  );
  assert(types(r.events).includes("flinch"));
}

// Statik : toucher Pikachu avec une capacité de contact peut paralyser.
{
  const r = E.resolveTurn(
    battle(["eevee"], ["pikachu"]),
    [move(0), move(3)],
    sequence(0.5, 0.5, 0.5, 0.1),
  );
  assert(types(r.events).includes("ability"));
  assert.equal(r.state.sides[0].team[0].status, "paralysis");
}

// Torrent : Pistolet à O plus fort quand Carapuce a un tiers de ses PV ou moins.
{
  const full = E.resolveTurn(
    battle(["squirtle"], ["pikachu"]),
    [move(0), move(3)],
    calm,
  ).state;
  const state = battle(["squirtle"], ["pikachu"]);
  state.sides[0].team[0].hp = 30;
  const low = E.resolveTurn(state, [move(0), move(3)], calm).state;
  assert(95 - hp(low, 1) > 95 - hp(full, 1));
}

// Le moteur ne modifie pas l'état reçu et refuse un choix invalide.
{
  const state = battle(["eevee"], ["squirtle"]);
  const before = JSON.stringify(state);
  E.resolveTurn(state, [move(0), move(0)], calm);
  assert.equal(JSON.stringify(state), before);
  assert.throws(
    () => E.resolveTurn(state, [move(9), move(0)], calm),
    /Capacité inconnue/,
  );
  assert.throws(
    () => E.createBattle([["eevee"], ["mewtwo"]]),
    /Pokémon inconnu/,
  );
}

// Chaque Pokémon a son sprite de face, de dos et son cri (MP3, lu par l'iPhone).
{
  const fs = require("node:fs");
  const D = require("../dist/js/duel/data.js");
  for (const [id, sp] of Object.entries(D.species))
    for (const file of [
      `sprites/${sp.dex}.gif`,
      `sprites/${sp.dex}-back.gif`,
      `cries/${sp.dex}.mp3`,
    ])
      assert(
        fs.statSync("dist/assets/duel/" + file).size > 1000,
        id + " : " + file,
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
    assert(
      fs.statSync(`dist/assets/duel/sfx/${name}.mp3`).size > 500,
      "bruitage " + name,
    );
  assert(
    fs.statSync("dist/assets/duel/musique/combat.mp3").size > 100000,
    "musique",
  );
  const sound = fs.readFileSync("dist/js/duel/sound.js", "utf8");
  for (const name of effects)
    assert(sound.includes(`"${name}"`), "bruitage connu de sound.js : " + name);
}

// Un Pokémon K.O. perd son statut.
{
  const state = battle(["eevee"], ["pikachu", "squirtle"]);
  state.sides[1].team[0].hp = 1;
  state.sides[1].team[0].status = "sleep";
  state.sides[1].team[0].sleepTurns = 3;
  const r = E.resolveTurn(state, [move(0), move(0)], calm);
  assert.equal(r.state.sides[1].team[0].status, null);
}

// Ordinateur : il choisit l'attaque la plus utile et remplace intelligemment.
{
  const AI = require("../dist/js/duel/ai.js");
  const best = () => 0.1; // pas de choix surprise
  // Pikachu face à Carapuce : Tonnerre (super efficace et puissant).
  assert.deepEqual(
    AI.choose(battle(["squirtle"], ["pikachu"]), 1, best),
    move(1),
  );
  // Évoli face à Ectoplasma : jamais Charge ni Vive-Attaque (sans effet), Morsure est la meilleure.
  assert.deepEqual(AI.choose(battle(["gengar"], ["eevee"]), 1, best), move(2));
  // Remplaçant : face à Carapuce, Bulbizarre plutôt que Salamèche.
  const state = battle(["squirtle"], ["eevee", "charmander", "bulbasaur"]);
  state.sides[1].team[0].hp = 0;
  state.phase = "replace";
  assert.deepEqual(AI.choose(state, 1, best), swap(2));
  assert.equal(new Set(AI.pickTeam(3, Math.random)).size, 3);
}

// Un combat complet au hasard (contre l'ordinateur) se termine toujours, sans erreur.
{
  const AI = require("../dist/js/duel/ai.js");
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let game = 0; game < 200; game++) {
    let state = E.createBattle([
      ["eevee", "pikachu", "bulbasaur"],
      ["squirtle", "gengar", "charmander"],
    ]);
    for (let round = 0; round < 500 && state.phase !== "over"; round++) {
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
            (typeof text === "string" && !text.includes("undefined")),
          event.type,
        );
      }
      state = r.state;
    }
    assert.equal(state.phase, "over", "combat terminé");
  }
}

console.log(
  "PASS: moteur de combat (statistiques, ordre, dégâts, types, statuts, PP, K.O., abandon, textes).",
);
