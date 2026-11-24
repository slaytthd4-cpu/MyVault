// Motifs originaux : fréquence initiale, fréquence finale, durée (secondes).
const duelSound = (() => {
  const cues = {
    select: [[660, 880, .055]],
    charge: [[170, 48, .12]],
    type: [[400, 680, .07], [820, 140, .16]],
    Feu: [[125, 330, .09], [290, 82, .15]],
    Eau: [[260, 530, .065], [350, 720, .08], [560, 280, .09]],
    Plante: [[780, 510, .06], [580, 920, .09], [670, 460, .08]],
    Électrik: [[1050, 220, .045], [880, 260, .05], [1200, 390, .08]],
    Spectre: [[420, 320, .11], [332, 201, .14]],
    Normal: [[280, 195, .07], [195, 78, .12]],
    guard: [[330, 495, .09], [495, 660, .14]],
    swap: [[620, 330, .08], [330, 660, .10]],
    ko: [[370, 290, .11], [245, 115, .22]],
    win: [[523, 523, .09], [659, 659, .09], [784, 784, .11], [1047, 1047, .24]],
    lose: [[440, 392, .12], [330, 294, .14], [262, 220, .22]],
  };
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
      tone.type = name === "charge" || name === "ko" ? "sawtooth" : "triangle";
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
  function action(move, ko, outcome, type) {
    play(move === "type" && cues[type] ? type : move);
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
