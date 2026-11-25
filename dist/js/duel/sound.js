/**
 * Son des combats (docs/COMBATS.md) : cris, bruitages et musique.
 *
 * - Cris d'origine de PokeAPI (série « legacy »), en MP3 pour l'iPhone :
 *   assets/duel/cries/<numéro du Pokédex>.mp3. Au K.O., cri plus grave et plus lent.
 * - Bruitages : collection rétro de Juhani Junkala (licence CC0, OpenGameArt),
 *   assets/duel/sfx/<nom>.mp3 : un son par type d'attaque et les sons du combat.
 * - Musique : « Rin's Theme » (licence CC0, OpenGameArt), en boucle pendant le
 *   combat, moins forte que les bruitages : assets/duel/musique/combat.mp3.
 * - Son activé par défaut ; le bouton 🔊 / 🔇 coupe tout, et le choix reste sur
 *   ce téléphone (préférence d'appareil, comme l'affichage des cartes).
 * - L'iPhone ne joue rien avant un premier appui : le premier toucher de la
 *   page « réveille » le son.
 */
(function () {
  const KEY = "myvault-duel-son";
  const MUSIC_VOLUME = 0.32;
  const SFX_VOLUME = 0.75;
  let context = null;
  let master = null;
  const buffers = new Map();

  function readPreference() {
    try {
      return localStorage.getItem(KEY) !== "off";
    } catch {
      return true;
    }
  }

  let enabled = readPreference();

  function audio() {
    if (context) return context;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    context = new Context();
    master = context.createGain();
    master.gain.value = SFX_VOLUME;
    master.connect(context.destination);
    return context;
  }

  // À appeler lors d'un appui : l'iPhone n'autorise le son qu'à ce moment-là.
  function unlock() {
    const ctx = audio();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    if (music.wanted && enabled && music.element?.paused)
      music.element.play().catch(() => {});
  }
  for (const type of ["pointerdown", "touchend", "keydown"])
    document.addEventListener(type, unlock, { passive: true });

  // Charge et décode un son une seule fois (null si le fichier manque).
  function load(path) {
    if (!buffers.has(path))
      buffers.set(
        path,
        fetch(path)
          .then((response) => {
            if (!response.ok) throw new Error("son absent");
            return response.arrayBuffer();
          })
          .then(
            (data) =>
              new Promise((resolve, reject) =>
                // Ancienne forme (rappels) : acceptée aussi par les vieux Safari.
                audio().decodeAudioData(data, resolve, reject),
              ),
          )
          .catch(() => {
            buffers.delete(path); // réessayer plus tard (réseau revenu)
            return null;
          }),
      );
    return buffers.get(path);
  }

  const cryPath = (dex) => `/assets/duel/cries/${dex}.mp3?v=1`;
  const sfxPath = (name) => `/assets/duel/sfx/${name}.mp3?v=1`;

  // Joue un son déjà chargé ; la promesse se résout à la fin du son.
  async function playFile(path, { rate = 1, volume = 1 } = {}) {
    if (!enabled || !audio()) return;
    const buffer = await load(path);
    if (!buffer || !enabled || context.state !== "running") return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    source.start();
    await new Promise((resolve) => {
      source.onended = resolve;
      setTimeout(resolve, (buffer.duration / rate) * 1000 + 200);
    });
  }

  function cry(dex, { faint = false } = {}) {
    return playFile(cryPath(dex), { rate: faint ? 0.78 : 1, volume: 1 });
  }

  // ---------- Bruitages ----------

  const TYPES = [
    "normal",
    "fire",
    "water",
    "electric",
    "grass",
    "ice",
    "fighting",
    "poison",
    "ground",
    "flying",
    "psychic",
    "bug",
    "rock",
    "ghost",
    "dragon",
    "dark",
    "steel",
  ];
  const EFFECTS = [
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

  // Nom d'un moment du combat → fichier(s) à jouer.
  function files(name, { type, factor = 1, crit = false, up = true } = {}) {
    switch (name) {
      case "move":
        return [TYPES.includes(type) ? type : "normal"]; // Lutte (sans type) : son Normal
      case "hit":
        return [
          factor > 1 ? "hit-strong" : factor < 1 ? "hit-weak" : "hit",
          ...(crit ? ["crit"] : []),
        ];
      case "stat":
        return [up ? "stat-up" : "stat-down"];
      case "drain":
        return []; // La jauge descend en silence, comme sur console.
      default:
        return EFFECTS.includes(name) ? [name] : [];
    }
  }

  // Joue un bruitage tout de suite (rien si le son est coupé ou pas encore réveillé).
  function sfx(name, options) {
    if (!enabled) return;
    for (const file of files(name, options))
      playFile(sfxPath(file), { volume: file === "click" ? 0.5 : 1 });
  }

  // ---------- Musique ----------

  const music = { element: null, wanted: false };

  function musicElement() {
    if (music.element) return music.element;
    const element = new Audio("/assets/duel/musique/combat.mp3?v=1");
    element.loop = true;
    element.preload = "auto";
    element.volume = MUSIC_VOLUME;
    // Sur iPhone, le volume d'un lecteur est ignoré : on passe par Web Audio pour le baisser.
    try {
      const ctx = audio();
      if (ctx) {
        const gain = ctx.createGain();
        gain.gain.value = MUSIC_VOLUME;
        ctx
          .createMediaElementSource(element)
          .connect(gain)
          .connect(ctx.destination);
        element.volume = 1;
      }
    } catch {
      // Sans Web Audio : le volume du lecteur suffit.
    }
    music.element = element;
    return element;
  }

  // À lancer depuis un appui (« Combattre ! », « Revanche ») pour que l'iPhone l'accepte.
  function startMusic() {
    music.wanted = true;
    if (!enabled) return;
    unlock();
    const element = musicElement();
    element.currentTime = 0;
    element.play().catch(() => {});
  }

  function stopMusic() {
    music.wanted = false;
    music.element?.pause();
  }

  // Application en arrière-plan : la musique s'arrête, puis reprend au retour.
  document.addEventListener("visibilitychange", () => {
    if (!music.element) return;
    if (document.hidden) music.element.pause();
    else if (music.wanted && enabled) music.element.play().catch(() => {});
  });

  function setEnabled(value) {
    enabled = value;
    try {
      localStorage.setItem(KEY, value ? "on" : "off");
    } catch {
      // Navigation privée : le choix vaut pour cette visite seulement.
    }
    if (value) {
      unlock();
      if (music.wanted)
        musicElement()
          .play()
          .catch(() => {});
    } else music.element?.pause();
  }

  window.DuelSound = {
    cry,
    sfx,
    startMusic,
    stopMusic,
    effects: EFFECTS,
    moveTypes: TYPES,
    // Charge à l'avance les cris d'un combat et tous les bruitages (environ 250 Ko).
    preload(dexList) {
      if (!audio()) return;
      for (const dex of dexList) load(cryPath(dex));
      for (const name of [...TYPES, ...EFFECTS]) load(sfxPath(name));
    },
    get enabled() {
      return enabled;
    },
    setEnabled,
  };
})();
