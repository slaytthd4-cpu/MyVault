/**
 * Page L'Expédition (server/expedition.html, docs/EXPEDITION.md) : le joueur
 * choisit son jeu DS, qui reste sur l'appareil, et y joue dans DexVault.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const say = (text) => ($("exp-status").textContent = text);
  const KEEP_MS = 10000;

  // Écrit la sauvegarde du jeu dans le navigateur, sans attendre la fermeture.
  function keepSave() {
    try {
      window.EJS_emulator?.gameManager?.saveSaveFiles();
    } catch {}
  }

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
    document.body.classList.add("playing");
    if (navigator.maxTouchPoints > 0) document.body.classList.add("touch");
    // Le moteur dessine à la taille de la page mais multiplie la position du
    // doigt par la finesse de l'écran : sans cette ligne, l'écran tactile est
    // décalé sur tous les téléphones récents.
    Object.defineProperty(window, "devicePixelRatio", { value: 1 });
    Object.assign(window, {
      EJS_player: "#exp-game",
      EJS_core: "desmume2015",
      EJS_gameUrl: file,
      EJS_gameName: "expedition",
      EJS_gameID: 1,
      EJS_pathtodata: "/vendor/emulatorjs/",
      EJS_startOnLoaded: true,
      EJS_language: "en-US",
      EJS_disableAutoLang: false,
      // Boutons de la console sur tout écran tactile, tablettes comprises.
      EJS_defaultOptions: {
        "virtual-gamepad":
          navigator.maxTouchPoints > 0 ? "enabled" : "disabled",
        // Le doigt (ou la souris) touche directement l'écran du bas.
        desmume_pointer_type: "touch",
      },
      EJS_CacheLimit: 1, // ne garde pas de copie du jeu dans le navigateur
      EJS_onGameStart: () => {
        say("Bon jeu ! Sauvegarde dans le jeu avant de quitter.");
        setInterval(keepSave, KEEP_MS);
        document.addEventListener("visibilitychange", keepSave);
      },
    });
    const script = document.createElement("script");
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
})();
