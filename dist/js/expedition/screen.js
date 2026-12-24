/**
 * Page L'Expédition (server/expedition.html, docs/EXPEDITION.md).
 * Le jeu choisi reste sur l'appareil : seul le numéro des badges part au serveur.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const number = new Intl.NumberFormat("fr-FR");
  const day = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
  });
  const CHECK_MS = 10000;
  let csrf = "",
    me = null,
    lastSent = -1,
    busy = false;

  async function api(body) {
    if (body && !csrf) {
      const session = await fetch("/api/auth/session", { cache: "no-store" });
      csrf = (await session.json()).csrf;
    }
    const response = await fetch("/api/expedition", {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: body
        ? { "Content-Type": "application/json", "X-CSRF-Token": csrf }
        : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.error || "Le service ne répond pas.");
    return data;
  }

  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const say = (text) => ($("exp-status").textContent = text);

  function draw() {
    $("exp-flakes").textContent = number.format(me.flakes);
    let owned = 0;
    $("exp-badges").replaceChildren(
      ...Array.from({ length: 8 }, (_, i) => {
        const won = !!(me.badges & (1 << i));
        owned += won;
        const item = el("li", i + 1, won ? "won" : "");
        item.setAttribute(
          "aria-label",
          `Badge ${i + 1}, ${won ? "gagné" : "à gagner"}`,
        );
        return item;
      }),
    );
    $("exp-badge-count").textContent = `${owned} sur 8`;
    $("exp-virtual").disabled = busy || me.flakes < me.prices.virtual;
    $("exp-real").disabled =
      busy || me.flakes < me.prices.real || me.reserve < 1;
    if (document.activeElement !== $("exp-reserve"))
      $("exp-reserve").value = me.reserve;
    const names = {
      badge: (h) => `Badge ${h.badge}`,
      virtual: () => "Booster virtuel",
      real: () => "Vrai booster débloqué",
    };
    $("exp-history").replaceChildren(
      ...(me.history.length
        ? me.history.slice(0, 12).map((h) => {
            const item = el("li");
            const text = el("span", names[h.type]?.(h) || h.type);
            text.append(el("small", day.format(new Date(h.at))));
            item.append(
              text,
              el("b", (h.amount > 0 ? "+" : "−") + Math.abs(h.amount)),
            );
            return item;
          })
        : [el("li", "Ton premier badge s'affichera ici.")]),
    );
  }

  function celebrate(title, lines) {
    $("exp-win-title").textContent = title;
    $("exp-win-lines").replaceChildren(...lines.map((l) => el("li", l)));
    $("exp-win").showModal();
  }

  async function act(body) {
    if (busy) return null;
    busy = true;
    if (me) draw();
    try {
      me = await api(body);
      return me;
    } finally {
      busy = false;
      if (me) draw();
    }
  }

  // ---------- Récompenses automatiques ----------
  async function checkSave() {
    const manager = window.EJS_emulator?.gameManager;
    if (!manager || !me || busy) return;
    let badges;
    try {
      manager.saveSaveFiles();
      badges = ExpeditionSave.badges(manager.getSaveFile(false));
    } catch {
      return;
    }
    if (badges === null || badges === lastSent) return;
    if (!(badges & ~me.badges)) {
      lastSent = badges;
      return say("Sauvegarde lue. Le prochain badge sera payé tout seul.");
    }
    try {
      const result = await act({ action: "badges", badges });
      if (!result) return;
      lastSent = badges;
      if (result.gained.length)
        celebrate(
          `+${number.format(result.gained.length * me.prices.badge)} Flocons`,
          result.gained.map((n) => `Badge ${n} gagné`),
        );
    } catch (error) {
      say(error.message + " Nouvel essai dans quelques secondes.");
    }
  }

  // ---------- Jeu ----------
  // Sort le premier fichier .nds d'un .zip, sur l'appareil.
  async function unzipGame(zip) {
    const read = async (from, to) =>
      new DataView(await zip.slice(from, to).arrayBuffer());
    const tailAt = Math.max(0, zip.size - 65557);
    const tail = await read(tailAt, zip.size);
    let end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("zip");
    const listAt = tail.getUint32(end + 16, true);
    const list = await read(listAt, listAt + tail.getUint32(end + 12, true));
    for (let at = 0; at + 46 <= list.byteLength;) {
      const nameSize = list.getUint16(at + 28, true);
      const name = new TextDecoder().decode(
        new Uint8Array(list.buffer, at + 46, nameSize),
      );
      if (/\.nds$/i.test(name)) {
        const method = list.getUint16(at + 10, true);
        const size = list.getUint32(at + 20, true);
        const start = list.getUint32(at + 42, true);
        const head = await read(start, start + 30);
        const from =
          start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const data = zip.slice(from, from + size);
        if (method === 0) return data;
        if (method !== 8) throw new Error("zip");
        return new Response(
          data.stream().pipeThrough(new DecompressionStream("deflate-raw")),
        ).blob();
      }
      at +=
        46 +
        nameSize +
        list.getUint16(at + 30, true) +
        list.getUint16(at + 32, true);
    }
    throw new Error("zip");
  }

  async function start(picked) {
    if (/\.zip$/i.test(picked.name)) {
      say("J'ouvre le fichier .zip…");
      picked = await unzipGame(picked);
    } else if (!/\.nds$/i.test(picked.name))
      return say("Choisis un fichier .nds, ou un .zip qui le contient.");
    // La partie porte le nom du fichier : on le remplace par le code du jeu,
    // pour la retrouver même si le fichier est renommé ou modifié.
    const code = (await picked.slice(12, 16).text()).replace(/[^A-Z0-9]/g, "");
    const file = new File([picked], `expedition-${code || "jeu"}.nds`);
    $("exp-pick").hidden = true;
    $("exp-screen").hidden = false;
    Object.assign(window, {
      EJS_player: "#exp-game",
      EJS_core: "melonds",
      EJS_gameUrl: file,
      EJS_gameName: "expedition",
      EJS_gameID: 1,
      EJS_pathtodata: "/vendor/emulatorjs/",
      EJS_startOnLoaded: true,
      EJS_language: "en-US",
      EJS_disableAutoLang: false,
      EJS_CacheLimit: 1, // ne garde pas de copie du jeu dans le navigateur
      EJS_onGameStart: () => {
        say("Joue, puis sauvegarde dans le jeu pour recevoir tes Flocons.");
        setInterval(checkSave, CHECK_MS);
      },
    });
    const script = el("script");
    script.src = "/vendor/emulatorjs/loader.js";
    script.onerror = () =>
      say("Le jeu n'a pas pu se charger. Recharge la page.");
    document.body.append(script);
    say("Chargement du jeu…");
  }

  $("exp-file").addEventListener("change", (event) => {
    const [file] = event.target.files;
    if (file) start(file).catch(() => say("Ce fichier n'a pas pu être lu."));
  });
  const buy = (id, body, done) =>
    $(id).addEventListener("click", async () => {
      try {
        const result = await act(body);
        if (result) done(result);
      } catch (error) {
        say(error.message);
      }
    });
  buy("exp-virtual", { action: "virtual" }, (r) =>
    celebrate(
      "Ton booster virtuel",
      r.cards.map((c) => `${c.name} · ${c.set}`),
    ),
  );
  // Un vrai booster coûte cher : on demande confirmation.
  $("exp-real").addEventListener("click", () => $("exp-confirm").showModal());
  buy("exp-real-yes", { action: "real" }, () => {
    $("exp-confirm").close();
    celebrate("Ouvre un vrai booster !", [
      "Prends-le dans ta réserve, puis ajoute les cartes à ta collection.",
    ]);
  });
  $("exp-real-no").onclick = () => $("exp-confirm").close();
  $("exp-win-close").onclick = () => $("exp-win").close();
  $("exp-reserve-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await act({ action: "reserve", count: Number($("exp-reserve").value) });
      $("exp-reserve").blur();
      say("Réserve enregistrée.");
    } catch (error) {
      say(error.message);
    }
  });

  api()
    .then((data) => {
      me = data;
      draw();
    })
    .catch((error) => say(error.message));
})();
