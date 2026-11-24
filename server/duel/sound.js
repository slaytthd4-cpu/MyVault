// Motifs originaux : fréquence initiale, fréquence finale, durée (secondes).
const duelSound = (() => {
  const cues = {
    select: [[660, 880, .055]],
    swap: [[620, 330, .08], [330, 660, .10]],
    ko: [[370, 290, .11], [245, 115, .22]],
    win: [[523, 523, .09], [659, 659, .09], [784, 784, .11], [1047, 1047, .24]],
    lose: [[440, 392, .12], [330, 294, .14], [262, 220, .22]],
  };
  const samples = {
    "Fouet Lianes": "Vine_Whip", "Flammèche": "Ember", "Pistolet à O": "Water_Gun",
    "Éclair": "Thunder_Shock", "Vive-Attaque": "Quick_Attack", "Léchouille": "Lick",
    charge: "Tackle", guard: "Protect",
  };
  const buffers = new Map();
  let actionNumber = 0;
  let enabled = true;
  let context;
  const toggle = document.getElementById("sound-toggle");
  try { enabled = localStorage.getItem("myvault-duel-audio") !== "off"; } catch {}

  function update() {
    toggle.textContent = enabled ? "Son activé" : "Son coupé";
    toggle.setAttribute("aria-pressed", String(enabled));
  }
  function unlock() {
    if (!enabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context ||= new Audio();
      if (context.state === "suspended") context.resume().catch(() => {});
    } catch { /* L'arène reste jouable sans sortie audio. */ }
  }
  function play(name, delay = 0) {
    if (!enabled || !context || document.hidden || !cues[name]) return;
    let start = context.currentTime + delay;
    for (const [from, to, seconds] of cues[name]) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = name === "ko" ? "sawtooth" : "triangle";
      tone.frequency.setValueAtTime(from, start);
      tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
      volume.gain.setValueAtTime(.0001, start);
      volume.gain.exponentialRampToValueAtTime(.065, start + .008);
      volume.gain.exponentialRampToValueAtTime(.0001, start + seconds);
      tone.connect(volume);
      volume.connect(context.destination);
      tone.start(start);
      tone.stop(start + seconds + .01);
      tone.onended = () => { tone.disconnect(); volume.disconnect(); };
      start += seconds + .025;
    }
  }
  async function sample(name, turn) {
    const audio = context;
    if (!enabled || !audio || document.hidden) return;
    try {
      if (!buffers.has(name)) {
        buffers.set(name, fetch("/api/duel/audio/" + name + ".mp3")
          .then(response => {
            if (!response.ok) throw new Error("Son indisponible");
            return response.arrayBuffer();
          }).then(bytes => audio.decodeAudioData(bytes)));
      }
      const buffer = await buffers.get(name);
      if (!enabled || document.hidden || context !== audio || turn !== actionNumber) return;
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      gain.gain.value = 0.55;
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(audio.destination);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start();
    } catch { buffers.delete(name); }
  }
  function action(move, ko, outcome, attack) {
    const name = samples[move === "type" ? attack : move];
    actionNumber++;
    if (name) sample(name, actionNumber);
    else play(move);
    if (ko) play("ko", .29);
    if (outcome) play(outcome, .75);
  }
  document.getElementById("actions").addEventListener("click", () => {
    unlock();
  }, true);
  toggle.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem("myvault-duel-audio", enabled ? "on" : "off"); } catch {}
    if (enabled) { unlock(); play("select"); }
    else if (context) { context.close().catch(() => {}); context = null; }
    update();
  };
  update();
  return { play, action };
})();
