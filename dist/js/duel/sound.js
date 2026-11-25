/**
 * Son des combats (docs/COMBATS.md) : cris, bruitages et musique.
 *
 * - Cris d'origine de PokeAPI (série « legacy »), en MP3 pour l'iPhone :
 *   assets/duel/cries/<numéro du Pokédex>.mp3. Au K.O., cri plus grave et plus lent.
 * - Bruitages : collection rétro de Juhani Junkala (licence CC0, OpenGameArt),
 *   assets/duel/sfx/<nom>.mp3 : un son par type d'attaque et les sons du combat.
 * - Musique : « Rin's Theme » (licence CC0, OpenGameArt), en boucle pendant le
 *   combat, moins forte que les bruitages : assets/duel/musique/combat.mp3,
 *   jouée comme les bruitages (Web Audio), en boucle sans blanc.
 * - Son activé par défaut ; le bouton 🔊 / 🔇 coupe tout, et le choix reste sur
 *   ce téléphone (préférence d'appareil, comme l'affichage des cartes).
 * - L'iPhone ne joue rien avant un premier appui : le premier toucher de la
 *   page « réveille » le son.
 */
(function () {
  const KEY = "myvault-duel-son";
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
    // iPhone (iOS 17 et plus) : sans cela, le bouton silencieux du téléphone
    // coupe les bruitages. Le bouton 🔇 de l'écran reste là pour couper le son.
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {
      // Navigateur sans ce réglage : rien à faire.
    }
    context = new Context();
    master = context.createGain();
    master.gain.value = SFX_VOLUME;
    master.connect(context.destination);
    return context;
  }

  // À appeler lors d'un appui : l'iPhone n'autorise le son qu'à ce moment-là.
  // Après un écran verrouillé, un appel ou une notification, Safari met le son
  // dans l'état « interrupted » (et non « suspended ») : on le réveille aussi.
  function unlock() {
    const ctx = audio();
    if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
  }
  for (const type of [
    "touchstart",
    "touchend",
    "pointerdown",
    "click",
    "keydown",
  ])
    document.addEventListener(type, unlock, { passive: true, capture: true });

  // Essaie de réveiller le son sans appui (retour sur l'appli) ; abandonne vite
  // si l'iPhone refuse, pour ne pas bloquer le combat.
  async function wake() {
    if (!context || context.state === "running") return;
    await Promise.race([
      context.resume().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]);
  }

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

  const cryPath = (dex) => `/assets/duel/cries/${dex}.mp3?v=2`;
  const sfxPath = (name) => `/assets/duel/sfx/${name}.mp3?v=2`;

  // Joue un son déjà chargé ; la promesse se résout à la fin du son.
  async function playFile(path, { rate = 1, volume = 1 } = {}) {
    if (!enabled || !audio()) return;
    const buffer = await load(path);
    if (!buffer || !enabled) return;
    await wake();
    if (context.state !== "running") return;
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

  // Jouée comme les bruitages (Web Audio), en boucle sans blanc. Un lecteur
  // audio classique restait muet sur iPhone : Safari le charge par morceaux,
  // ce que la copie hors ligne du site (service worker) ne savait pas servir.
  // La musique est déjà baissée dans le fichier (environ −6 dB, en mono) et jouée un
  // peu plus bas que les bruitages, pour rester en fond.
  const MUSIC_PATH = "/assets/duel/musique/combat.mp3?v=4";
  const MUSIC_VOLUME = 0.9;
  const music = { wanted: false, source: null };

  function beginMusic(buffer) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = MUSIC_VOLUME;
    source.connect(gain).connect(context.destination);
    // Si le son dort encore (iPhone avant un appui), elle partira au réveil.
    source.start();
    music.source = source;
  }

  // Au lancement du combat. Le fichier (1 Mo) est chargé une seule fois.
  async function startMusic() {
    music.wanted = true;
    if (!enabled || !audio()) return;
    unlock();
    const buffer = await load(MUSIC_PATH);
    if (!buffer || !music.wanted || !enabled || music.source) return;
    beginMusic(buffer);
  }

  function stopMusic() {
    music.wanted = false;
    try {
      music.source?.stop();
    } catch {
      // Déjà arrêtée.
    }
    music.source = null;
  }

  // Retour sur l'application : on réveille le son (la musique reprend avec lui),
  // au plus tard au premier appui si l'iPhone refuse sans appui.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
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
      if (music.wanted) startMusic();
    } else {
      const wanted = music.wanted;
      stopMusic();
      music.wanted = wanted; // reprendra si l'on réactive le son
    }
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
      load(MUSIC_PATH);
    },
    get enabled() {
      return enabled;
    },
    setEnabled,
  };
})();
