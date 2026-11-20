// Fabrique dist/data/card-hashes.json : l'empreinte visuelle de chaque carte du
// catalogue, pour le scanner. Le calcul est fait dans un vrai navigateur
// (Playwright) avec dist/js/scanner/card-hash.js, exactement comme sur le
// téléphone. Images : TCGdex (low.webp). À relancer après une mise à jour du
// catalogue ; les empreintes déjà calculées sont réutilisées.
//
//   node catalogue/build-card-hashes.cjs
//
// Nécessite Playwright (navigateur Chromium) et un accès à assets.tcgdex.net
// (derrière un proxy : NODE_USE_ENV_PROXY=1).
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const output = path.join(root, "dist/data/card-hashes.json");
const catalog = JSON.parse(
  fs.readFileSync(path.join(root, "dist/data/catalog.json"), "utf8"),
);
const previous = fs.existsSync(output)
  ? JSON.parse(fs.readFileSync(output, "utf8"))
  : null;
const known = new Map();
if (previous) {
  const bytes = Buffer.from(previous.hashes, "base64");
  previous.ids.forEach((id, i) =>
    known.set(id, bytes.subarray(i * 64, i * 64 + 64)),
  );
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // Certaines images TCGdex envoient deux fois l'en-tête CORS : le navigateur
  // refuse alors de les lire. On le remet une seule fois.
  await page.route("https://assets.tcgdex.net/**", async (route) => {
    try {
      const response = await fetch(route.request().url(), {
        signal: AbortSignal.timeout(30000),
      });
      await route.fulfill({
        status: response.status,
        contentType: response.headers.get("content-type") || "image/webp",
        headers: { "access-control-allow-origin": "*" },
        body: Buffer.from(await response.arrayBuffer()),
      });
    } catch {
      await route.abort();
    }
  });
  await page.setContent("<canvas></canvas>");
  await page.addScriptTag({
    content: fs.readFileSync(
      path.join(root, "dist/js/scanner/card-hash.js"),
      "utf8",
    ),
  });
  const todo = catalog.cards.filter((c) => c.image && !known.has(c.id));
  console.log(
    `${known.size} empreintes réutilisées, ${todo.length} à calculer`,
  );
  const failed = [];
  // Écrit le fichier (ordre du catalogue ; les cartes retirées disparaissent).
  const save = () => {
    const ids = catalog.cards.map((c) => c.id).filter((id) => known.has(id));
    fs.writeFileSync(
      output,
      JSON.stringify({
        version: 1,
        bits: 512,
        ids,
        hashes: Buffer.concat(ids.map((id) => known.get(id))).toString(
          "base64",
        ),
      }),
    );
    return ids.length;
  };
  for (let i = 0; i < todo.length; i += 120) {
    const batch = todo
      .slice(i, i + 120)
      .map((c) => [c.id, c.image + "/low.webp"]);
    const results = await page.evaluate(async (batch) => {
      const canvas = document.querySelector("canvas");
      const one = async ([id, url]) => {
        for (let attempt = 0; attempt < 6; attempt++) {
          try {
            const response = await fetch(url);
            if (!response.ok) throw Error(response.status);
            const bitmap = await createImageBitmap(await response.blob());
            const hash = hashFromSource(
              bitmap,
              { x: 0, y: 0, w: bitmap.width, h: bitmap.height },
              canvas,
            );
            return [id, btoa(String.fromCharCode(...hash))];
          } catch {
            await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
          }
        }
        return [id, null];
      };
      const out = [];
      for (let j = 0; j < batch.length; j += 24)
        out.push(...(await Promise.all(batch.slice(j, j + 24).map(one))));
      return out;
    }, batch);
    for (const [id, hash] of results)
      if (hash) known.set(id, Buffer.from(hash, "base64"));
      else failed.push(id);
    console.log(
      `${Math.min(i + 120, todo.length)} / ${todo.length} (${failed.length} en échec)`,
    );
    if ((i / 120) % 10 === 9) save(); // reprise possible en cas d'arrêt
  }
  await browser.close();
  const count = save();
  console.log(
    `${count} empreintes écrites, ${failed.length} images introuvables`,
  );
  if (failed.length)
    console.log("Sans image :", failed.slice(0, 30).join(", "));
})();
