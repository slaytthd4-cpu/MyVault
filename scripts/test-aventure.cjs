// L'Aventure DexVault (migration 013, /api/aventure) avec une base comme chez
// alwaysdata : le propriétaire applique les migrations, le site n'a que ses droits limités.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const { createApp } = require("../server/app.cjs");
const adventure = require("../server/adventure.cjs");
const G = require("../dist/js/duel/progression.js");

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
      "013_adventures.sql",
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
      play(body) {
        return this.call("aventure", body);
      }
    }
    const alice = await new Player().join("Alice");
    const bob = await new Player().join("Bob");
    const count = async () =>
      (await db.query("SELECT count(*)::int AS n FROM myvault.adventures"))
        .rows[0].n;

    // ---------- Avant de commencer ----------
    check(
      (await new Player().call("aventure")).status,
      401,
      "Sans compte : refusé",
    );
    let r = await alice.play();
    check(
      [r.status, r.data.started, r.data.starters, r.data.level],
      [200, false, ["bulbasaur", "charmander", "squirtle"], 5],
      "Partie pas encore commencée",
    );
    check(
      (await alice.play({ action: "arrange", team: [1], box: [] })).status,
      409,
      "Rien à ranger avant le starter",
    );
    check(
      (await alice.play({ action: "start", starter: "mewtwo" })).status,
      400,
      "Pas de Mewtwo comme starter",
    );
    check(
      (await alice.play({ action: "start", starter: "__proto__" })).status,
      400,
      "Starter mal formé",
    );
    check(
      (await alice.play({ action: "start" })).status,
      400,
      "Starter manquant",
    );
    check(
      (await alice.play({ action: "voler" })).status,
      409,
      "Action inconnue avant le début",
    );
    check((await alice.play([1])).status, 400, "Corps de requête invalide");
    check(
      (
        await alice.call("aventure", {
          action: "start",
          starter: "charmander",
          junk: "x".repeat(9000),
        })
      ).status,
      413,
      "Requête trop grosse",
    );

    // ---------- Choix du starter ----------
    r = await alice.play({ action: "start", starter: "charmander" });
    check(r.status, 200, "Salamèche choisi");
    const starter = r.data.team[0];
    check(
      [
        starter.id,
        starter.species,
        starter.level,
        starter.exp,
        starter.moves,
        starter.hp,
        starter.maxHp,
      ],
      [1, "charmander", 5, 135, ["scratch", "growl"], 18, 18],
      "Salamèche niveau 5, en pleine forme",
    );
    check(
      [r.data.box, r.data.bag, r.data.progress, r.data.revision],
      [[], { potion: 3 }, { battle: 1, wins: 0 }, 1],
      "Boîte vide, 3 Potions, premier combat",
    );
    check(
      r.data.dex,
      { seen: ["bulbasaur", "charmander", "squirtle"], caught: ["charmander"] },
      "Pokédex : 3 vus, 1 obtenu",
    );
    check(
      (await alice.play({ action: "start", starter: "squirtle" })).status,
      409,
      "Un seul starter",
    );
    check(
      (await alice.play()).data.team[0].species,
      "charmander",
      "La partie est gardée",
    );
    check(
      (await bob.play()).data.started,
      false,
      "Bob n'a pas la partie d'Alice",
    );
    r = await bob.play({ action: "start", starter: "squirtle" });
    check(r.data.team[0].species, "squirtle", "Bob choisit Carapuce");

    // ---------- Rangement ----------
    // Pour tester l'équipe et la boîte, on ajoute des Pokémon directement en base
    // (à l'étape 3, ce sont les récompenses de victoire qui le feront).
    await db.exec("RESET ROLE");
    const saved = (
      await db.query(
        "SELECT state FROM myvault.adventures WHERE user_id = $1",
        [alice.id],
      )
    ).rows[0].state;
    const extra = [
      "pidgey",
      "rattata",
      "pikachu",
      "oddish",
      "abra",
      "eevee",
      "magikarp",
    ].map((id, i) => ({ id: i + 2, ...G.createPokemon(id, 4 + i) }));
    saved.team.push(...extra.slice(0, 5));
    saved.box.push(...extra.slice(5));
    saved.nextId = 9;
    await db.query(
      "UPDATE myvault.adventures SET state = $2::jsonb WHERE user_id = $1",
      [alice.id, JSON.stringify(saved)],
    );
    await db.exec("SET ROLE myvault_authapp");
    r = await alice.play();
    check(
      [r.data.team.length, r.data.box.length],
      [6, 2],
      "6 dans l'équipe, 2 au PC",
    );
    const revision = r.data.revision;
    r = await alice.play({
      action: "arrange",
      team: [4, 1, 2, 3, 5, 6],
      box: [7, 8],
      revision,
    });
    check(
      [r.status, r.data.team.map((m) => m.species).slice(0, 2)],
      [200, ["pikachu", "charmander"]],
      "Pikachu mis en tête",
    );
    check(r.data.revision, revision + 1, "Nouvelle version de la partie");
    check(
      (
        await alice.play({
          action: "arrange",
          team: [1, 2, 3, 4, 5, 6],
          box: [7, 8],
          revision,
        })
      ).status,
      409,
      "Version dépassée (autre appareil) refusée",
    );
    const now = r.data.revision;
    const refused = [
      [{ team: [1, 2, 3, 4, 5, 6, 7], box: [8] }, "7 Pokémon dans l'équipe"],
      [{ team: [], box: [1, 2, 3, 4, 5, 6, 7, 8] }, "équipe vide"],
      [{ team: [1, 2, 3, 4, 5, 6], box: [7] }, "un Pokémon oublié"],
      [{ team: [1, 2, 3, 4, 5, 6], box: [7, 8, 9] }, "un Pokémon inventé"],
      [{ team: [1, 1, 3, 4, 5, 6], box: [7, 8] }, "un Pokémon en double"],
      [{ team: ["1"], box: [] }, "identifiants en texte"],
      [
        { team: [{ id: 1, species: "mew", level: 100 }], box: [] },
        "Pokémon fabriqué par le téléphone",
      ],
      [{ team: 1, box: [] }, "équipe mal formée"],
    ];
    for (const [arrangement, label] of refused)
      check(
        (await alice.play({ action: "arrange", ...arrangement, revision: now }))
          .status,
        400,
        "Refusé : " + label,
      );
    r = await alice.play({
      action: "arrange",
      team: [1, 7],
      box: [2, 3, 4, 5, 6, 8],
    });
    check(
      [r.status, r.data.team.map((m) => m.species), r.data.box.length],
      [200, ["charmander", "eevee"], 6],
      "Échange entre l'équipe et le PC",
    );
    check(r.data.team[1].level, 9, "Les Pokémon gardent leur niveau");

    // Équipe entièrement K.O. : soignée gratuitement en la rangeant.
    await db.exec("RESET ROLE");
    const tired = (
      await db.query(
        "SELECT state FROM myvault.adventures WHERE user_id = $1",
        [alice.id],
      )
    ).rows[0].state;
    for (const mon of tired.team) Object.assign(mon, { hp: 0, status: null });
    await db.query(
      "UPDATE myvault.adventures SET state = $2::jsonb WHERE user_id = $1",
      [alice.id, JSON.stringify(tired)],
    );
    await db.exec("SET ROLE myvault_authapp");
    r = await alice.play({
      action: "arrange",
      team: [7, 1],
      box: [2, 3, 4, 5, 6, 8],
    });
    check(
      r.data.team.map((m) => m.hp === m.maxHp),
      [true, true],
      "Équipe K.O. soignée gratuitement",
    );

    // ---------- Règles seules ----------
    check(adventure.view(null).started, false, "Vue sans partie");
    assert.throws(
      () =>
        adventure.checkState({
          v: 1,
          team: [{ id: 1, species: "charmander", level: 50, exp: 135 }],
          box: [],
        }),
      /illisible/,
    );
    checks++;
    assert.throws(
      () => adventure.checkState({ v: 1, team: [], box: [] }),
      /illisible/,
    );
    checks++;

    // ---------- Sécurité par ligne et suppression ----------
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.query("SELECT set_config('myvault.user_id',$1,true)", [
          bob.id,
        ]);
        await tx.query(
          "INSERT INTO myvault.adventures(user_id, state) VALUES ($1, '{}'::jsonb)",
          [alice.id],
        );
      }),
      /row-level security|duplicate key/,
      "Bob ne peut pas écrire la partie d'Alice",
    );
    checks++;
    check(
      await db.transaction(async (tx) => {
        await tx.query("SELECT set_config('myvault.user_id',$1,true)", [
          bob.id,
        ]);
        const seen = await tx.query("SELECT user_id FROM myvault.adventures");
        const changed = await tx.query(
          "UPDATE myvault.adventures SET revision = revision + 1 WHERE user_id = $1",
          [alice.id],
        );
        return [seen.rows.map((x) => x.user_id), changed.affectedRows];
      }),
      [[bob.id], 0],
      "Bob ne voit et ne modifie que sa propre partie",
    );
    check(await count(), 0, "Le site sans compte ne voit aucune partie");
    await db.exec("RESET ROLE; SET ROLE proprio");
    check(
      await count(),
      2,
      "Le propriétaire lit toutes les parties (sauvegarde)",
    );
    await db.exec("RESET ROLE; SET ROLE myvault_authapp");
    const removed = await bob.call("auth/delete-account", {
      password: "une phrase de test longue et unique",
      confirm: true,
    });
    check(removed.status, 200, "Bob supprime son compte");
    await db.exec("RESET ROLE; SET ROLE proprio");
    check(await count(), 1, "La partie de Bob part avec son compte");
    await db.exec("RESET ROLE");
    console.log(
      `PASS: aventure — ${checks} contrôles (starter, sauvegarde, équipe et boîte PC, version, soin gratuit, triche refusée, sécurité par ligne, suppression du compte).`,
    );
  } finally {
    server?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
