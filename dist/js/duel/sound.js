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

  // ---------- Bruitages originaux ----------
  // Créés par le navigateur (aucun fichier, aucun son repris d'un jeu) à partir
  // de deux briques : une note (oscillateur qui glisse d'une fréquence à une
  // autre) et un souffle (bruit blanc passé dans un filtre).

  let master = null;
  let noiseBuffer = null;
  const rand = (min, max) => min + Math.random() * (max - min);

  function out() {
    if (!master) {
      master = context.createGain();
      master.gain.value = 0.55;
      master.connect(context.destination);
    }
    return master;
  }

  function envelope(param, t0, dur, vol, attack) {
    param.setValueAtTime(0.0001, t0);
    param.exponentialRampToValueAtTime(vol, t0 + attack);
    param.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  function tone(
    t0,
    {
      type = "square",
      from,
      to = from,
      dur,
      vol = 0.2,
      attack = 0.005,
      vibrato,
      linear,
    },
  ) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from)
      linear
        ? osc.frequency.linearRampToValueAtTime(to, t0 + dur)
        : osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    if (vibrato) {
      const lfo = context.createOscillator();
      const depth = context.createGain();
      lfo.frequency.value = vibrato[0];
      depth.gain.value = vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + dur + 0.05);
    }
    envelope(gain.gain, t0, dur, vol, attack);
    osc.connect(gain).connect(out());
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // crackle : part du temps où le souffle est coupé (grésillement du feu, de l'électricité).
  function hiss(
    t0,
    {
      dur,
      vol = 0.3,
      filter = "bandpass",
      from = 1000,
      to = from,
      q = 1,
      attack = 0.005,
      crackle = 0,
    },
  ) {
    if (!noiseBuffer) {
      noiseBuffer = context.createBuffer(
        1,
        context.sampleRate,
        context.sampleRate,
      );
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const shape = context.createBiquadFilter();
    shape.type = filter;
    shape.Q.value = q;
    shape.frequency.setValueAtTime(from, t0);
    if (to !== from) shape.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const gain = context.createGain();
    envelope(gain.gain, t0, dur, vol, attack);
    source.connect(shape).connect(gain);
    let last = gain;
    if (crackle) {
      const chop = context.createGain();
      for (let t = t0; t < t0 + dur; t += rand(0.015, 0.045))
        chop.gain.setValueAtTime(Math.random() < crackle ? 1 : 0.12, t);
      gain.connect(chop);
      last = chop;
    }
    last.connect(out());
    source.start(t0, Math.random() * 0.5);
    source.stop(t0 + dur + 0.05);
  }

  const arpeggio = (t, notes, step, opts) =>
    notes.forEach((f, i) =>
      tone(t + i * step, {
        type: "triangle",
        from: f,
        dur: step * 1.6,
        vol: 0.14,
        ...opts,
      }),
    );

  // Un son par type de capacité.
  const moveSounds = {
    normal(t) {
      hiss(t, { dur: 0.16, from: 600, to: 3000, q: 0.8, vol: 0.35 });
      tone(t + 0.02, { from: 520, to: 260, dur: 0.08, vol: 0.08 });
    },
    fire(t) {
      hiss(t, {
        dur: 0.5,
        filter: "lowpass",
        from: 2600,
        to: 500,
        vol: 0.45,
        crackle: 0.5,
      });
      tone(t, { type: "sawtooth", from: 95, to: 55, dur: 0.45, vol: 0.12 });
    },
    water(t) {
      hiss(t, { dur: 0.35, filter: "lowpass", from: 3200, to: 400, vol: 0.35 });
      for (let i = 0; i < 5; i++)
        tone(t + 0.05 + i * 0.05, {
          type: "sine",
          from: rand(450, 850),
          to: rand(1200, 1800),
          dur: 0.06,
          vol: 0.16,
        });
    },
    electric(t) {
      for (let i = 0; i < 10; i++)
        tone(t + i * 0.035, {
          type: "sawtooth",
          from: rand(300, 1800),
          to: rand(200, 1800),
          dur: 0.04,
          vol: 0.11,
        });
      hiss(t, {
        dur: 0.38,
        filter: "highpass",
        from: 3000,
        vol: 0.15,
        crackle: 0.6,
      });
    },
    grass(t) {
      hiss(t, { dur: 0.15, from: 5000, to: 1500, q: 2, vol: 0.35 });
      hiss(t + 0.13, { dur: 0.15, from: 5000, to: 1500, q: 2, vol: 0.3 });
    },
    ice(t) {
      arpeggio(t, [1568, 2093, 2637, 3136], 0.05, { vol: 0.12 });
      hiss(t, { dur: 0.3, filter: "highpass", from: 6000, vol: 0.08 });
    },
    fighting(t) {
      tone(t, { type: "sine", from: 180, to: 50, dur: 0.18, vol: 0.5 });
      hiss(t, { dur: 0.08, filter: "lowpass", from: 1500, vol: 0.35 });
    },
    poison(t) {
      for (let i = 0; i < 6; i++)
        tone(t + i * 0.06, {
          type: "sine",
          from: rand(180, 320),
          to: rand(380, 560),
          dur: 0.07,
          vol: 0.18,
        });
    },
    ground(t) {
      hiss(t, {
        dur: 0.6,
        filter: "lowpass",
        from: 320,
        to: 120,
        vol: 0.6,
        crackle: 0.4,
      });
      tone(t, { type: "sine", from: 70, to: 40, dur: 0.5, vol: 0.3 });
    },
    flying(t) {
      hiss(t, { dur: 0.45, from: 400, to: 2500, q: 3, vol: 0.3, attack: 0.1 });
    },
    psychic(t) {
      tone(t, {
        type: "sine",
        from: 300,
        to: 900,
        dur: 0.5,
        vol: 0.18,
        vibrato: [12, 40],
        linear: true,
      });
      tone(t, {
        type: "sine",
        from: 450,
        to: 1350,
        dur: 0.5,
        vol: 0.1,
        vibrato: [9, 30],
        linear: true,
      });
    },
    bug(t) {
      tone(t, {
        type: "sawtooth",
        from: 170,
        to: 220,
        dur: 0.4,
        vol: 0.12,
        vibrato: [30, 25],
      });
    },
    rock(t) {
      for (let i = 0; i < 3; i++)
        hiss(t + i * 0.08, {
          dur: 0.12,
          filter: "lowpass",
          from: 900,
          to: 200,
          vol: 0.5,
        });
    },
    ghost(t) {
      tone(t, {
        type: "sine",
        from: 700,
        to: 200,
        dur: 0.6,
        vol: 0.18,
        vibrato: [6, 30],
      });
      tone(t, { type: "triangle", from: 707, to: 203, dur: 0.6, vol: 0.08 });
    },
    dragon(t) {
      tone(t, {
        type: "sawtooth",
        from: 110,
        to: 70,
        dur: 0.5,
        vol: 0.2,
        vibrato: [18, 10],
      });
      hiss(t, { dur: 0.5, filter: "lowpass", from: 900, to: 300, vol: 0.3 });
    },
    dark(t) {
      hiss(t, { dur: 0.2, from: 300, to: 1200, q: 1.5, vol: 0.3 });
      tone(t + 0.16, { from: 900, to: 300, dur: 0.06, vol: 0.12 });
    },
    steel(t) {
      for (const f of [523, 1397, 2213])
        tone(t, { type: "sine", from: f, dur: 0.45, vol: 0.12 });
      hiss(t, { dur: 0.05, filter: "highpass", from: 4000, vol: 0.2 });
    },
  };

  const effects = {
    // { type } : type de la capacité (Lutte, sans type : son Normal).
    move(t, { type }) {
      (moveSounds[type] || moveSounds.normal)(t);
    },
    // { factor, crit } : plus fort si super efficace, étouffé si pas très efficace.
    hit(t, { factor = 1, crit = false }) {
      if (factor < 1) {
        hiss(t, { dur: 0.1, filter: "lowpass", from: 700, to: 200, vol: 0.3 });
      } else {
        hiss(t, {
          dur: 0.12,
          filter: "lowpass",
          from: 2200,
          to: 300,
          vol: 0.5,
        });
        tone(t, { from: 220, to: 80, dur: 0.12, vol: 0.15 });
      }
      if (factor > 1) {
        hiss(t + 0.09, {
          dur: 0.14,
          filter: "lowpass",
          from: 3000,
          to: 300,
          vol: 0.55,
        });
        tone(t + 0.09, { from: 330, to: 90, dur: 0.14, vol: 0.18 });
      }
      if (crit) tone(t, { from: 1800, to: 900, dur: 0.06, vol: 0.12 });
    },
    // { duration, down } : bip régulier pendant que la jauge bouge.
    drain(t, { duration = 0.6, down = true }) {
      const count = Math.max(2, Math.floor(duration / 0.07));
      for (let i = 0; i < count; i++) {
        const k = i / count;
        tone(t + i * 0.07, {
          from: down ? 900 - k * 300 : 600 + k * 300,
          dur: 0.03,
          vol: 0.05,
        });
      }
    },
    // { up } : arpège qui monte ou qui descend.
    stat(t, { up = true }) {
      const notes = [523, 659, 784, 1047];
      arpeggio(t, up ? notes : notes.reverse(), 0.06);
    },
    // { status } : paralysie, brûlure, poison, sommeil.
    status(t, { status }) {
      if (status === "paralysis") moveSounds.electric(t);
      else if (status === "burn") moveSounds.fire(t);
      else if (status === "poison") moveSounds.poison(t);
      else if (status === "sleep")
        arpeggio(t, [784, 659, 523], 0.18, { type: "sine", vol: 0.12 });
    },
    protect(t) {
      for (const f of [1047, 1319, 1568])
        tone(t, {
          type: "triangle",
          from: f,
          dur: 0.4,
          vol: 0.09,
          vibrato: [8, 12],
        });
    },
    miss(t) {
      hiss(t, { dur: 0.22, from: 2500, to: 600, q: 2, vol: 0.18 });
    },
    fail(t) {
      tone(t, { from: 200, dur: 0.08, vol: 0.12 });
      tone(t + 0.11, { from: 150, dur: 0.12, vol: 0.12 });
    },
    // Poké Ball qui s'ouvre, avant le cri.
    ball(t) {
      tone(t, { type: "sine", from: 300, to: 1200, dur: 0.09, vol: 0.18 });
      hiss(t + 0.06, { dur: 0.15, filter: "highpass", from: 3000, vol: 0.12 });
    },
    click(t) {
      tone(t, { from: 880, dur: 0.03, vol: 0.05 });
    },
    win(t) {
      arpeggio(t, [523, 659, 784, 1047], 0.1, { type: "square", vol: 0.07 });
      tone(t + 0.42, { from: 784, dur: 0.12, vol: 0.07 });
      tone(t + 0.56, { from: 1047, dur: 0.5, vol: 0.08 });
    },
    lose(t) {
      arpeggio(t, [392, 330, 262], 0.22, { vol: 0.12 });
      tone(t + 0.66, { type: "triangle", from: 196, dur: 0.7, vol: 0.12 });
    },
  };

  // Joue un bruitage tout de suite (rien si le son est coupé ou pas encore réveillé).
  function sfx(name, options = {}) {
    if (!enabled || !audio() || context.state !== "running" || !effects[name])
      return;
    try {
      effects[name](context.currentTime + 0.01, options);
    } catch {
      // Un navigateur ancien sans une des fonctions audio : on continue sans ce son.
    }
  }

  window.DuelSound = {
    cry,
    sfx,
    sounds: Object.keys(effects),
    moveTypes: Object.keys(moveSounds),
    preload: (list) => list.forEach((dex) => audio() && load(dex)),
    get enabled() {
      return enabled;
    },
    setEnabled,
  };
})();
