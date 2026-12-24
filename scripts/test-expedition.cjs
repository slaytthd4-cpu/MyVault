// L'Expédition (page privée /expedition) avec une base comme chez
// alwaysdata : le propriétaire applique les migrations, le site n'a que ses droits limités.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const { createApp } = require("../server/app.cjs");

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
    }
    const alice = await new Player().join("Alice");
    const bob = await new Player().join("Bob");

    // ---------- Page réservée ----------
    const page = await fetch(config.origin + "/expedition", {
      redirect: "manual",
    });
    check(page.headers.get("location"), "/connexion", "Page sans compte");
    const policy = async (path) =>
      (
        await fetch(config.origin + path, {
          headers: {
            Cookie: [...alice.cookies].map(([k, v]) => k + "=" + v).join("; "),
          },
        })
      ).headers
        .get("content-security-policy")
        .includes("'unsafe-eval'");
    check(
      [await policy("/expedition"), await policy("/"), await policy("/combat")],
      [true, false, false],
      "Règle assouplie pour cette page seulement",
    );
    // Réservée au pseudo autorisé : les autres reviennent à l'accueil.
    config.devTesters = ["slaytthd"];
    const closed = createApp(adapter, config);
    const second = closed.app.listen(0, "127.0.0.1");
    await new Promise((r) => second.once("listening", r));
    const refused = await fetch(
      `http://127.0.0.1:${second.address().port}/expedition`,
      {
        redirect: "manual",
        headers: {
          Cookie: [...bob.cookies].map(([k, v]) => k + "=" + v).join("; "),
        },
      },
    );
    second.close();
    check(
      [refused.status, refused.headers.get("location")],
      [302, "/"],
      "Refusée aux autres joueurs",
    );
    // Aucun jeu dans le dépôt.
    const files = fs.readdirSync("dist", { recursive: true });
    check(
      files.filter((f) => /\.(nds|sav|gba|bin)$/i.test(f)),
      [],
      "Aucun jeu dans les fichiers du site",
    );
    console.log(`PASS: expédition — ${checks} contrôles.`);
  } finally {
    server?.close();
    await db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
