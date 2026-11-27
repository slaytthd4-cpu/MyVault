const { chromium } = require("playwright");
const path = require("path");
const [, , mode, ...times] = process.argv;
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await pg.goto("file://" + path.resolve(__dirname, "pub.html"));
  await pg.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await pg.evaluate(() => document.fonts.ready);
  if (mode === "stills") {
    for (const t of times) { await pg.evaluate((t) => render(+t), t); await pg.screenshot({ path: path.join(__dirname, `still-${t}.png`) }); }
  } else {
    const fps = 30, dur = 25;
    for (let i = 0; i < fps * dur; i++) {
      await pg.evaluate((t) => render(t), i / fps);
      await pg.screenshot({ path: path.join(__dirname, "frames", `f${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 94 });
    }
  }
  await b.close();
})();
