// L'Expédition (migration 020, /api/expedition) avec une base comme chez
// alwaysdata : le propriétaire applique les migrations, le site n'a que ses droits limités.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const { createApp } = require("../server/app.cjs");
const Save = require("../dist/js/expedition/save.js");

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
      "020_expedition.sql",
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
        return this.call("expedition", body);
      }
    }
    // ---------- Lecture de la sauvegarde ----------
    // Sauvegarde fabriquée pour le test : deux copies, avec leur contrôle.
    const save = new Uint8Array(0x80000);
    const write = (start, count, badges) => {
      const view = new DataView(save.buffer);
      const foot = start + Save.SIZE - Save.FOOTER;
      save[start + Save.BADGES] = badges;
      view.setUint32(foot + 4, count, true);
      view.setUint32(foot + 8, Save.SIZE, true);
      view.setUint16(foot + 0x12, Save.crc(save.subarray(start, foot)), true);
    };
    check(Save.crc(new TextEncoder().encode("123456789")), 0x29b1, "CRC-16");
    check(Save.badges(null), null, "Pas de sauvegarde");
    check(Save.badges(save), null, "Sauvegarde vide");
    write(0, 5, 1);
    check(Save.badges(save), 1, "Une seule copie");
    write(0x40000, 6, 3);
    check(Save.badges(save), 3, "La copie la plus récente");
    save[0x40000 + 500] = 9;
    check(Save.badges(save), 1, "Copie abîmée ignorée");

    // ---------- Récompenses ----------
    const alice = await new Player().join("Alice");
    const bob = await new Player().join("Bob");
    check((await new Player().call("expedition")).status, 401, "Sans compte");
    let r = await alice.play();
    check([r.data.flakes, r.data.badges], [0, 0], "Départ à zéro");
    r = await alice.play({ action: "badges", badges: 3 });
    check([r.data.flakes, r.data.gained], [200, [1, 2]], "Deux badges payés");
    r = await alice.play({ action: "badges", badges: 3 });
    check([r.data.flakes, r.data.gained], [200, []], "Jamais payés deux fois");
    r = await alice.play({ action: "badges", badges: 0 });
    check([r.data.flakes, r.data.badges], [200, 3], "Vieille partie : rien");
    for (const badges of [-1, 256, 1.5, "3", null])
      check(
        (await alice.play({ action: "badges", badges })).status,
        400,
        "Badges refusés : " + badges,
      );
    r = await alice.play({ action: "virtual" });
    check(
      [r.data.flakes, new Set(r.data.cards.map((c) => c.id)).size],
      [100, 5],
      "Booster virtuel : 5 cartes différentes",
    );
    check((await alice.play({ action: "real" })).status, 409, "Réserve vide");
    r = await alice.play({ action: "reserve", count: 2 });
    check(r.data.reserve, 2, "Réserve enregistrée");
    check((await alice.play({ action: "real" })).status, 409, "Trop cher");
    check(
      (await alice.play({ action: "reserve", count: -1 })).status,
      400,
      "Réserve négative refusée",
    );
    check(
      (await alice.play({ action: "voler" })).status,
      400,
      "Action inconnue",
    );
    await db.query("RESET ROLE");
    await db.query(
      "UPDATE myvault.expeditions SET state=jsonb_set(state,'{flakes}','1000') WHERE user_id=$1",
      [alice.id],
    );
    await db.query("SET ROLE myvault_authapp");
    r = await alice.play({ action: "real" });
    check([r.data.flakes, r.data.reserve], [0, 1], "Vrai booster débloqué");
    r = await Promise.all(
      [1, 2, 3].map(() => bob.play({ action: "badges", badges: 1 })),
    );
    check(
      (await bob.play()).data.flakes,
      100,
      "Demandes simultanées : une paie",
    );
    check((await alice.play()).data.flakes, 0, "Chacun ses Flocons");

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
    console.log(`PASS: expédition — ${checks} contrôles.`);
  } finally {
    server?.close();
    await db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
