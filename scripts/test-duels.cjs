// Duels entre amis (migration 012, /api/duels) avec une base comme chez
// alwaysdata : le propriétaire applique les migrations, le site n'a que ses
// droits limités. Trois comptes fictifs : Alice et Bob amis, Chloé non.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const { createApp } = require("../server/app.cjs");
const duels = require("../server/duels.cjs");
const E = require("../dist/js/duel/engine.js");

const read = (file) => fs.readFileSync("database/migrations/" + file, "utf8");
(async () => {
  const db = new PGlite();
  let server,
    checks = 0;
  const check = (actual, expected, label) => {
    assert.deepEqual(actual, expected, label);
    checks++;
  };
  try {
    for (const file of ["001_initial.sql", "002_auth.sql"])
      await db.exec(read(file));
    await db.exec(
      "CREATE ROLE myvault_authapp NOLOGIN NOSUPERUSER NOBYPASSRLS",
    );
    await db.exec(
      fs
        .readFileSync("database/auth-grants.sql", "utf8")
        .replace(
          "GRANT CONNECT ON DATABASE myvault_v2 TO myvault_authapp;",
          "",
        ),
    );
    await db.exec(read("003_collection_sync.sql"));
    await db.exec("CREATE ROLE proprio NOSUPERUSER NOBYPASSRLS");
    await db.exec("ALTER SCHEMA myvault OWNER TO proprio");
    for (const t of [
      "users",
      "schema_migrations",
      "owned_copies",
      "binders",
      "binder_slots",
      "wishlists",
      "wishlist_entries",
      "mutation_requests",
      "collection_snapshots",
    ])
      await db.exec(`ALTER TABLE myvault.${t} OWNER TO proprio`);
    await db.exec("ALTER FUNCTION myvault.current_user_id() OWNER TO proprio");
    await db.exec("GRANT myvault_authapp TO proprio");
    await db.exec("SET ROLE proprio");
    for (const file of [
      "004_backup_read.sql",
      "005_account_deletion.sql",
      "006_value_history.sql",
      "007_profiles.sql",
      "008_friends.sql",
      "009_friend_collection.sql",
      "010_push_subscriptions.sql",
      "011_badge_showcase.sql",
      "012_duels.sql",
    ])
      await db.exec(read(file));
    await db.exec("RESET ROLE");
    await db.exec("SET ROLE myvault_authapp");

    const adapter = {
      query: (q, p) => db.query(q, p),
      transaction: (fn) => db.transaction(fn),
    };
    const config = { origin: "http://127.0.0.1", secret: "d".repeat(64) };
    const { app, auth } = createApp(adapter, config);
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    config.origin = "http://127.0.0.1:" + server.address().port;
    auth.origin = config.origin;

    class Player {
      constructor() {
        this.cookies = new Map();
        this.csrf = "";
      }
      async call(path, body) {
        const response = await fetch(config.origin + "/api/" + path, {
          method: body ? "POST" : "GET",
          headers: {
            Cookie: [...this.cookies].map(([k, v]) => k + "=" + v).join("; "),
            Origin: config.origin,
            ...(body
              ? {
                  "Content-Type": "application/json",
                  "X-CSRF-Token": this.csrf,
                }
              : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        for (const value of response.headers.getSetCookie()) {
          const [pair] = value.split(";"),
            at = pair.indexOf("=");
          this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
        }
        const data = await response.json();
        if (data.csrf) this.csrf = data.csrf;
        return { status: response.status, data };
      }
      async join(name) {
        await this.call("auth/session");
        const password = "une phrase de test longue et unique";
        const r = await this.call("auth/register", {
          email: name.toLowerCase() + "@example.test",
          displayName: name,
          password,
          confirmPassword: password,
        });
        assert.equal(r.status, 201, "inscription " + name);
        this.id = r.data.user.id;
        await this.call("auth/session");
        return this;
      }
      duel(id, body) {
        return this.call("duels/" + id, body);
      }
    }
    const alice = await new Player().join("Alice");
    const bob = await new Player().join("Bob");
    const chloe = await new Player().join("Chloe");
    await alice.call("friends/request", { handle: "bob" });
    await bob.call("friends/respond", { id: alice.id, accept: true });

    // ---------- Invitation ----------
    check(
      (await new Player().call("duels")).status,
      401,
      "Liste sans session refusée",
    );
    check(
      (await chloe.call("duels", { friend: alice.id })).status,
      403,
      "On ne peut défier que ses amis",
    );
    check(
      (await alice.call("duels", { friend: "x" })).status,
      400,
      "Ami mal formé",
    );
    const invited = await alice.call("duels", { friend: bob.id });
    check(
      [invited.status, invited.data.created],
      [201, true],
      "Alice défie Bob",
    );
    const id = invited.data.id;
    const again = await alice.call("duels", { friend: bob.id });
    check(
      [again.status, again.data.id],
      [200, id],
      "Un seul duel ouvert par paire",
    );
    const bobList = (await bob.call("duels")).data.duels;
    check(
      [
        bobList.length,
        bobList[0].role,
        bobList[0].friend.displayName,
        bobList[0].status,
      ],
      [1, "opponent", "Alice", "invited"],
      "Bob voit l'invitation d'Alice",
    );
    check((await chloe.duel(id)).status, 404, "Chloé ne voit pas le duel");
    check((await chloe.call("duels")).data.duels, [], "Chloé n'a aucun duel");
    check(
      (await alice.duel(id, { action: "accept" })).status,
      409,
      "Alice ne s'accepte pas elle-même",
    );
    check(
      (await bob.duel(id, { action: "accept" })).data.status,
      "teams",
      "Bob accepte",
    );

    // ---------- Équipes secrètes ----------
    const aliceTeam = ["eevee", "pikachu", "squirtle"];
    const bobTeam = ["gengar", "charmander", "bulbasaur"];
    check(
      (
        await alice.duel(id, {
          action: "team",
          team: ["eevee", "eevee", "pikachu"],
        })
      ).status,
      400,
      "Équipe avec un doublon refusée",
    );
    check(
      (
        await alice.duel(id, {
          action: "team",
          team: ["eevee", "mewthree", "pikachu"],
        })
      ).status,
      400,
      "Pokémon inconnu refusé",
    );
    const afterTeam = (
      await alice.duel(id, { action: "team", team: aliceTeam })
    ).data;
    check(
      [afterTeam.status, afterTeam.waiting],
      ["teams", true],
      "Alice attend Bob",
    );
    const bobSees = (await bob.duel(id)).data;
    check(
      [bobSees.foeTeamReady, bobSees.team],
      [true, null],
      "Bob sait qu'Alice est prête",
    );
    assert(
      !JSON.stringify(bobSees).includes("pikachu"),
      "L'équipe d'Alice reste secrète",
    );
    checks++;
    check(
      (await alice.duel(id, { action: "team", team: aliceTeam })).status,
      409,
      "Pas de second choix d'équipe",
    );
    const started = (await bob.duel(id, { action: "team", team: bobTeam }))
      .data;
    check([started.status, started.round], ["battle", 1], "Le combat commence");

    // ---------- Vues retournées ----------
    let a = (await alice.duel(id)).data;
    let b = (await bob.duel(id)).data;
    check(
      [
        a.battle.sides[0].team.map((m) => m.species),
        a.battle.sides[1].team.length,
        a.battle.sides[1].team[0].species,
      ],
      [aliceTeam, 1, "gengar"],
      "Alice voit son équipe et seulement le Pokémon adverse en jeu",
    );
    check(a.battle.sides[1].team[0].moves, [], "Capacités adverses cachées");
    check(
      [
        b.battle.sides[0].team.map((m) => m.species),
        b.battle.sides[1].team[0].species,
      ],
      [bobTeam, "eevee"],
      "Bob, à sa place 0, voit son équipe et Évoli",
    );
    assert(
      !JSON.stringify(b).includes("squirtle"),
      "Les réserves d'Alice restent secrètes",
    );
    checks++;
    check(
      [
        a.events.map((e) => [e.type, e.seat, e.species]),
        b.events.map((e) => [e.type, e.seat, e.species]),
      ],
      [
        [
          ["switch-in", 1, "gengar"],
          ["switch-in", 0, "eevee"],
        ],
        [
          ["switch-in", 0, "gengar"],
          ["switch-in", 1, "eevee"],
        ],
      ],
      "Entrée en jeu racontée du point de vue de chacun",
    );
    check(
      [
        a.me.displayName,
        a.foe.displayName,
        b.foe.displayName,
        a.mustAct,
        a.remainingMs > 100000,
      ],
      ["Alice", "Bob", "Alice", true, true],
      "Noms et compte à rebours de 2 minutes",
    );

    // ---------- Un tour : choix secrets ----------
    const choose = (view) => {
      const actions = E.availableActions(view.battle, 0);
      if (view.battle.phase === "replace")
        return { type: "switch", to: actions.switches[0] };
      const usable = actions.moves.find((m) => m.usable);
      return { type: "move", slot: usable ? usable.slot : 0 };
    };
    const send = (player, view, choice = choose(view)) =>
      player.duel(id, {
        action: "choice",
        turn: view.battle.turn,
        round: view.round,
        choice,
      });
    check(
      (await send(alice, a, { type: "move", slot: 9 })).status,
      400,
      "Capacité inconnue refusée",
    );
    let r = await send(alice, a);
    check(
      [r.status, r.data.waiting, r.data.round],
      [200, true, 1],
      "Choix d'Alice enregistré, en attente",
    );
    check(
      (await send(alice, a)).status,
      409,
      "Pas de second choix pour le même tour",
    );
    b = (await bob.duel(id)).data;
    check(
      [b.waiting, b.mustAct, b.round],
      [false, true, 1],
      "Bob doit encore choisir",
    );
    assert(
      !JSON.stringify(b).includes('"choices"'),
      "Le choix d'Alice n'est pas envoyé à Bob",
    );
    checks++;
    r = await send(bob, b);
    check(
      [r.data.round, r.data.events.some((e) => e.type === "move")],
      [2, true],
      "Le tour est joué",
    );
    check(
      (await send(bob, b)).status,
      409,
      "Un choix pour un tour déjà joué est refusé",
    );
    a = (await alice.duel(id)).data;
    check(
      [a.round, a.events.length, a.battle.turn],
      [r.data.round, r.data.events.length, 2],
      "Alice reçoit la même séquence",
    );

    // ---------- Jusqu'à la fin ----------
    for (let i = 0; i < 300; i++) {
      a = (await alice.duel(id)).data;
      b = (await bob.duel(id)).data;
      if (a.status === "over") break;
      if (a.mustAct) assert.equal((await send(alice, a)).status, 200);
      if (b.mustAct) assert.equal((await send(bob, b)).status, 200);
    }
    a = (await alice.duel(id)).data;
    b = (await bob.duel(id)).data;
    check(
      [a.status, b.status, a.reason],
      ["over", "over", "ko"],
      "Le combat se termine par K.O.",
    );
    check(
      { me: "foe", foe: "me", draw: "draw" }[a.winner],
      b.winner,
      "Les deux joueurs voient le même vainqueur",
    );
    check((await send(alice, a)).status, 409, "Plus de choix après la fin");

    // ---------- Revanche ----------
    const rematch = (await bob.duel(id, { action: "rematch" })).data;
    assert(rematch.rematchId && rematch.created, "Bob propose une revanche");
    check(
      (await alice.duel(id, { action: "rematch" })).data.rematchId,
      rematch.rematchId,
      "Alice retrouve la revanche de Bob",
    );
    check(
      (await alice.duel(id)).data.rematchId,
      rematch.rematchId,
      "La revanche est liée au duel",
    );
    const id2 = rematch.rematchId;
    check(
      (await alice.call("duels")).data.duels[0].role,
      "opponent",
      "Alice est invitée à la revanche",
    );
    await alice.duel(id2, { action: "accept" });
    await alice.duel(id2, { action: "team", team: aliceTeam });
    await bob.duel(id2, { action: "team", team: bobTeam });
    const gaveUp = (await alice.duel(id2, { action: "forfeit" })).data;
    check(
      [gaveUp.status, gaveUp.winner, gaveUp.reason],
      ["over", "foe", "forfeit"],
      "Fuite : Alice abandonne",
    );
    check(
      [
        (await bob.duel(id2)).data.winner,
        (await bob.duel(id2)).data.events[0]?.type,
      ],
      ["me", "forfeit"],
      "Bob gagne par abandon",
    );

    // ---------- Refus et annulation ----------
    const id3 = (await alice.call("duels", { friend: bob.id })).data.id;
    check(
      (await bob.duel(id3, { action: "decline" })).data.status,
      "declined",
      "Bob refuse",
    );
    const id4 = (await alice.call("duels", { friend: bob.id })).data.id;
    check(
      (await bob.duel(id4, { action: "cancel" })).status,
      409,
      "Seule Alice annule son invitation",
    );
    check(
      (await alice.duel(id4, { action: "cancel" })).data.status,
      "cancelled",
      "Alice annule",
    );
    check(
      (await bob.call("duels")).data.duels,
      [],
      "Plus aucune invitation ouverte",
    );

    // ---------- Temps écoulé (horloge simulée) ----------
    const t0 = 1_000_000;
    const row = (status = "invited") => ({
      id: "x",
      status,
      revision: 1,
      state: duels.freshState(t0),
    });
    let duel = row();
    check(
      duels.applyTimeout(duel, t0 + duels.INVITE_MS - 1),
      false,
      "Invitation valable 5 minutes",
    );
    duels.applyTimeout(duel, t0 + duels.INVITE_MS);
    check(duel.status, "expired", "Invitation expirée après 5 minutes");
    duel = row();
    duels.play(duel, 1, { action: "accept" }, t0);
    duels.play(duel, 0, { action: "team", team: aliceTeam }, t0);
    duels.applyTimeout(duel, t0 + duels.TURN_MS);
    check(
      [duel.status, duel.state.winner, duel.state.reason],
      ["over", 0, "timeout"],
      "Équipe pas choisie à temps : défaite",
    );
    duel = row();
    duels.play(duel, 1, { action: "accept" }, t0);
    duels.applyTimeout(duel, t0 + duels.TURN_MS);
    check(duel.status, "expired", "Personne n'a choisi d'équipe : duel annulé");
    duel = row();
    duels.play(duel, 1, { action: "accept" }, t0);
    duels.play(duel, 0, { action: "team", team: aliceTeam }, t0);
    duels.play(duel, 1, { action: "team", team: bobTeam }, t0);
    duels.play(
      duel,
      1,
      {
        action: "choice",
        turn: 1,
        round: 1,
        choice: { type: "move", slot: 0 },
      },
      t0 + 1000,
    );
    check(
      duels.applyTimeout(duel, t0 + duels.TURN_MS - 1),
      false,
      "2 minutes pour choisir",
    );
    duels.applyTimeout(duel, t0 + duels.TURN_MS);
    check(
      [duel.state.winner, duel.state.reason],
      [1, "timeout"],
      "Alice absente : Bob gagne",
    );
    const late = duels.viewFor(duel, 0, t0, [
      { displayName: "A" },
      { displayName: "B" },
    ]);
    check(
      [late.winner, late.remainingMs],
      ["foe", null],
      "Vue d'Alice après le temps écoulé",
    );

    // Duel commencé avec l'ancien moteur (avant les 151) : clos sans vainqueur.
    duel = row("battle");
    duel.state.battle = { version: 1, turn: 3, phase: "choose", sides: [] };
    check(duels.applyTimeout(duel, t0), true, "Ancien combat détecté");
    check(
      [duel.status, duel.state.winner, duel.state.reason],
      ["over", null, "update"],
      "Ancien combat clos proprement",
    );

    // ---------- Base de données ----------
    const count = async (where = "true") =>
      (
        await db.query(
          `SELECT count(*)::int AS n FROM myvault.duels WHERE ${where}`,
        )
      ).rows[0].n;
    await db.transaction(async (tx) => {
      await tx.query("SELECT set_config('myvault.user_id',$1,true)", [
        chloe.id,
      ]);
      const { rows } = await tx.query(
        "SELECT count(*)::int AS n FROM myvault.duels",
      );
      check(rows[0].n, 0, "Sécurité par ligne : Chloé ne lit aucun duel");
    });
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.query("SELECT set_config('myvault.user_id',$1,true)", [
          chloe.id,
        ]);
        await tx.query(
          "INSERT INTO myvault.duels(challenger_id, opponent_id) VALUES ($1, $2)",
          [chloe.id, alice.id],
        );
      }),
      /row-level security/,
      "Chloé ne peut pas défier une non-amie, même directement en base",
    );
    checks++;
    await db.exec("RESET ROLE; SET ROLE proprio");
    check(await count(), 4, "Le propriétaire lit tous les duels (sauvegarde)");
    await db.exec("RESET ROLE; SET ROLE myvault_authapp");
    const removed = await bob.call("auth/delete-account", {
      password: "une phrase de test longue et unique",
      confirm: true,
    });
    check(removed.status, 200, "Bob supprime son compte");
    await db.exec("RESET ROLE; SET ROLE proprio");
    check(await count(), 0, "Les duels partent avec le compte");
    await db.exec("RESET ROLE");
    console.log(
      `PASS: duels — ${checks} contrôles (invitation entre amis, équipes secrètes, vues retournées, choix secrets, tour, fin, revanche, abandon, refus, annulation, temps écoulé, sécurité par ligne, suppression du compte).`,
    );
  } finally {
    server?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
