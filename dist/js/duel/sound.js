/**
 * Cris des Pokémon en combat (étape 3, docs/COMBATS.md).
 *
 * - Cris d'origine de PokeAPI (série « legacy »), convertis en MP3 pour
 *   l'iPhone : assets/duel/cries/<numéro du Pokédex>.mp3.
 * - Entrée en jeu : cri normal. K.O. : cri plus grave et plus lent, comme sur console.
 * - Son activé par défaut ; le choix du joueur reste sur ce téléphone
 *   (préférence d'appareil, comme l'affichage des cartes).
 * - Web Audio : l'iPhone ne joue rien avant un premier appui ; le premier
 *   toucher de la page « réveille » le son.
 */
(function () {
  const KEY = "myvault-duel-son";
  let context = null;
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
    return context;
  }

  // À appeler lors d'un appui : l'iPhone n'autorise le son qu'à ce moment-là.
  function unlock() {
    const ctx = audio();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  for (const type of ["pointerdown", "touchend", "keydown"])
    document.addEventListener(type, unlock, { passive: true });

  function load(dex) {
    if (!buffers.has(dex))
      buffers.set(
        dex,
        fetch(`/assets/duel/cries/${dex}.mp3?v=1`)
          .then((response) => {
            if (!response.ok) throw new Error("cri absent");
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
            buffers.delete(dex); // réessayer plus tard (réseau revenu)
            return null;
          }),
      );
    return buffers.get(dex);
  }

  // Joue le cri ; renvoie une promesse résolue à la fin du son (ou tout de suite sans son).
  async function cry(dex, { faint = false } = {}) {
    if (!enabled || !audio()) return;
    const buffer = await load(dex);
    if (!buffer || !enabled) return;
    const ctx = audio();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = faint ? 0.78 : 1;
    gain.gain.value = 0.8;
    source.connect(gain).connect(ctx.destination);
    source.start();
    await new Promise((resolve) => {
      source.onended = resolve;
      setTimeout(
        resolve,
        (buffer.duration / source.playbackRate.value) * 1000 + 200,
      );
    });
  }

  function setEnabled(value) {
    enabled = value;
    try {
      localStorage.setItem(KEY, value ? "on" : "off");
    } catch {
      // Navigation privée : le choix vaut pour cette visite seulement.
    }
    if (value) unlock();
  }

  window.DuelSound = {
    cry,
    preload: (list) => list.forEach((dex) => audio() && load(dex)),
    get enabled() {
      return enabled;
    },
    setEnabled,
  };
})();
