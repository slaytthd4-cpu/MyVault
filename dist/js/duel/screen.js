/**
 * Écran de combat (server/combat.html). Étape 2 : entraînement contre l'ordinateur.
 *
 * 1. Choix de 3 Pokémon (le premier entre en jeu).
 * 2. Menu ATTAQUE · SAC (indisponible) · FUITE · POKÉMON, comme sur les maquettes.
 * 3. Une fois les deux choix faits, le moteur résout le tour et l'écran joue
 *    chaque événement : message, mouvement du sprite, jauge qui descend.
 * 4. Après un K.O., choix du remplaçant ; à la fin, revanche ou retour.
 *
 * Le joueur est toujours la place 0 ; l'ordinateur la place 1.
 */
(function () {
  const D = window.DuelData;
  const E = window.DuelEngine;
  const AI = window.DuelAI;
  const TEAM_SIZE = 3;
  const ME = 0;
  const FOE = 1;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  const $ = (selector) => document.querySelector(selector);
  const panel = $("#duel-panel");
  const esc = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const game = {
    state: null,
    team: [],
    foeTeam: [],
    busy: false,
    // Ce qui est affiché (peut être en retard sur l'état, le temps des animations).
    shown: [null, null],
  };

  // ---------- Images ----------

  // Cri du Pokémon (sound.js) ; sans son, la promesse se résout tout de suite.
  const cry = (species, faint = false) =>
    window.DuelSound
      ? window.DuelSound.cry(D.species[species].dex, { faint })
      : Promise.resolve();

  // Bruitage original (sound.js) ; rien si le son est coupé.
  const sfx = (name, options) => window.DuelSound?.sfx(name, options);

  const spriteUrl = (species, back) =>
    `/assets/duel/sprites/${D.species[species].dex}${back ? "-back" : ""}.gif`;

  function setSprite(seat, species) {
    const img = $("#mon-" + seat);
    img.classList.remove("faint", "leave");
    if (!species) {
      img.removeAttribute("src");
      return;
    }
    img.onload = () => img.style.setProperty("--w", img.naturalWidth);
    img.src = spriteUrl(species, seat === ME);
    img.alt = D.species[species].name;
  }

  function animate(element, name, ms) {
    if (reducedMotion)
      return wait(name === "faint" || name === "leave" ? 0 : 150);
    element.classList.remove(name);
    void element.offsetWidth; // relance l'animation
    element.classList.add(name);
    return wait(ms).then(() => {
      if (name !== "faint" && name !== "leave") element.classList.remove(name);
    });
  }

  // ---------- Jauges ----------

  const STATUS = { paralysis: "PAR", burn: "BRÛ", poison: "PSN", sleep: "SOM" };

  function drawHud(seat, mon) {
    const hud = $("#hud-" + seat);
    hud.hidden = !mon;
    if (!mon) return;
    hud.querySelector(".hud-name").textContent = D.species[mon.species].name;
    hud.querySelector(".hud-level").textContent = "N. " + E.LEVEL;
    const status = hud.querySelector(".hud-status");
    status.textContent = STATUS[mon.status] || "";
    status.className = "hud-status " + (mon.status || "");
    setBar(hud.querySelector(".hud-bar"), mon.hp, mon.maxHp);
    const numbers = hud.querySelector(".hud-hp");
    if (numbers) numbers.textContent = `${mon.hp} / ${mon.maxHp}`;
  }

  function setBar(bar, hp, max) {
    const ratio = Math.max(0, hp) / max;
    bar.querySelector("i > i").style.width = (ratio * 100).toFixed(1) + "%";
    bar.classList.toggle("mid", ratio <= 0.5 && ratio > 0.2);
    bar.classList.toggle("low", ratio <= 0.2);
  }

  // La jauge descend (ou remonte) progressivement, comme sur console.
  async function slideHud(seat, target) {
    const from = game.shown[seat];
    if (!from || from.species !== target.species) {
      game.shown[seat] = { ...target };
      drawHud(seat, target);
      return;
    }
    const start = from.hp;
    const delta = target.hp - start;
    game.shown[seat] = { ...target };
    if (!delta || reducedMotion) return drawHud(seat, target);
    const duration = Math.min(
      1100,
      350 + Math.abs(delta / target.maxHp) * 1400,
    );
    sfx("drain", { duration: duration / 1000, down: delta < 0 });
    const began = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - began) / duration);
        drawHud(seat, { ...target, hp: Math.round(start + delta * t) });
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  // ---------- Messages ----------

  let skip = null;
  $("#duel-message").addEventListener("click", () => skip && skip());
  $("#duel-scene").addEventListener("click", () => skip && skip());

  // Affiche le texte lettre par lettre ; un appui accélère puis passe à la suite.
  async function say(text, { hold = true } = {}) {
    const box = $("#duel-message");
    const p = $("#duel-text");
    box.hidden = false;
    box.classList.remove("more");
    let shown = 0;
    let done = reducedMotion;
    await new Promise((resolve) => {
      skip = () => (done = true);
      const tick = () => {
        shown += 2;
        if (done || shown >= text.length) {
          p.textContent = text;
          return resolve();
        }
        p.textContent = text.slice(0, shown);
        setTimeout(tick, 22);
      };
      tick();
    });
    if (!hold) {
      skip = null;
      return;
    }
    box.classList.add("more");
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 900 + text.length * 18);
      skip = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    skip = null;
    box.classList.remove("more");
  }

  function setPrompt(text) {
    $("#duel-message").hidden = false;
    $("#duel-message").classList.remove("more");
    $("#duel-text").textContent = text;
  }

  // ---------- Lecture des événements ----------

  async function playEvent(event) {
    const text = E.describe(event, game.state, ME);
    const seat = event.seat;
    const sprite = seat === undefined ? null : $("#mon-" + seat);
    switch (event.type) {
      case "switch-in":
        setSprite(seat, event.species);
        await slideHud(seat, event.view[seat]);
        sfx("ball");
        await Promise.all([
          say(text),
          animate(sprite, "enter", 450),
          cry(event.species),
        ]);
        return;
      case "withdraw":
        await say(text, { hold: false });
        await animate(sprite, "leave", 350);
        $("#hud-" + seat).hidden = true;
        game.shown[seat] = null;
        await wait(250);
        return;
      case "move":
        await say(text, { hold: false });
        sfx("move", { type: D.moves[event.move].type });
        await animate(sprite, seat === ME ? "lunge-mine" : "lunge-foe", 320);
        await wait(250);
        return;
      case "damage":
        sfx("hit", { factor: event.factor, crit: event.crit });
        await animate(sprite, "hit", 500);
        await slideHud(seat, event.view[seat]);
        return;
      case "faint":
        // Cri plus grave et bruit de chute pendant que le Pokémon s'effondre.
        sfx("faint");
        await Promise.all([
          animate(sprite, "faint", 550),
          cry(event.view[seat].species, true),
        ]);
        await say(text);
        $("#hud-" + seat).hidden = true;
        game.shown[seat] = null;
        return;
      case "recoil":
      case "residual":
      case "drain":
        await Promise.all([
          slideHud(0, event.view[0]),
          slideHud(1, event.view[1]),
        ]);
        if (text) await say(text);
        return;
      default:
        // Statut, statistique, efficacité, échec… : bruitage, jauge à jour, texte.
        if (event.type === "stat") sfx("stat", { up: event.change > 0 });
        else if (event.type === "status")
          sfx("status", { status: event.status });
        else if (event.type === "protect" || event.type === "protected")
          sfx("protect");
        else if (event.type === "miss" || event.type === "immune") sfx("miss");
        else if (["fail", "stat-limit", "already-status"].includes(event.type))
          sfx("fail");
        for (const s of [0, 1])
          if (game.shown[s]) await slideHud(s, event.view[s]);
        if (text) await say(text);
    }
  }

  async function play(events) {
    game.busy = true;
    panel.innerHTML = "";
    for (const event of events) await playEvent(event);
    game.busy = false;
  }

  // ---------- Tour de jeu ----------

  async function submit(choice) {
    if (game.busy) return;
    const mustAct =
      game.state.phase === "choose" || E.needsReplacement(game.state, ME);
    const problem = mustAct ? E.validateChoice(game.state, ME, choice) : null;
    if (problem) return setPrompt(problem);
    const needsFoe =
      game.state.phase === "choose" || E.needsReplacement(game.state, FOE);
    const foeChoice = needsFoe ? AI.choose(game.state, FOE) : null;
    const { state, events } = E.resolveTurn(game.state, [choice, foeChoice]);
    game.state = state;
    await play(events);
    next();
  }

  // Après un tour : l'ordinateur remplace son Pokémon seul ; le joueur choisit.
  async function next() {
    const state = game.state;
    if (state.phase === "over")
      return showOver(
        state.winner === ME ? "win" : state.winner === null ? "draw" : "lose",
      );
    if (state.phase === "replace") {
      if (E.needsReplacement(state, ME)) return showTeam(true);
      return submit(null);
    }
    showMenu();
  }

  // ---------- Panneaux ----------

  function showMenu() {
    setPrompt(E.prompt(game.state, ME));
    $("#duel-quit").hidden = false;
    panel.innerHTML = `<div class="menu-main">
      <button type="button" class="cmd attack" data-go="moves">ATTAQUE</button>
      <button type="button" class="cmd bag" disabled>SAC<small>Indisponible</small></button>
      <button type="button" class="cmd run" data-go="quit">FUITE</button>
      <button type="button" class="cmd team" data-go="team">POKÉMON</button>
    </div>`;
    panel.querySelector('[data-go="moves"]').onclick = showMoves;
    panel.querySelector('[data-go="team"]').onclick = () => showTeam(false);
    panel.querySelector('[data-go="quit"]').onclick = confirmQuit;
  }

  function showMoves() {
    const actions = E.availableActions(game.state, ME);
    if (actions.struggle) {
      submit({ type: "move", slot: 0 });
      return;
    }
    const mon = E.activeOf(game.state, ME);
    setPrompt("Quelle capacité utiliser ?");
    panel.innerHTML = `<h2>Capacités ${/^[aeiouyéèêh]/i.test(D.species[mon.species].name) ? "d’" : "de "}${esc(D.species[mon.species].name)}</h2>
      <div class="moves">${actions.moves
        .map((m) => {
          const move = D.moves[m.id];
          return `<button type="button" class="move t-${move.type}" data-slot="${m.slot}" ${m.usable ? "" : "disabled"}>
            <b>${esc(move.name)}</b><span class="type">${D.typeNames[move.type]}</span><span class="pp">PP ${m.pp}/${move.pp}</span>
          </button>`;
        })
        .join("")}</div>
      <button type="button" class="wide" data-back>Retour</button>`;
    for (const button of panel.querySelectorAll("[data-slot]"))
      button.onclick = () =>
        submit({ type: "move", slot: Number(button.dataset.slot) });
    panel.querySelector("[data-back]").onclick = showMenu;
  }

  // forced : remplacement après un K.O. (pas de retour possible).
  function showTeam(forced) {
    const side = game.state.sides[ME];
    const actions = E.availableActions(game.state, ME);
    setPrompt("Quel Pokémon envoyer ?");
    panel.innerHTML = `<h2>Ton équipe</h2>
      <ul class="team-list">${side.team
        .map((mon, index) => {
          const active = index === side.active && mon.hp > 0;
          const ready = actions.switches.includes(index);
          const label =
            mon.hp === 0
              ? "K.O."
              : active
                ? "En combat"
                : ready
                  ? "Choisir"
                  : "";
          const ratio = mon.hp / mon.stats.hp;
          return `<li><button type="button" class="team-row ${ready ? "ready" : ""} ${mon.hp === 0 ? "ko" : ""}" data-index="${index}" ${ready ? "" : "disabled"}>
            <span class="pic"><img src="${spriteUrl(mon.species)}" alt=""></span>
            <b>${esc(D.species[mon.species].name)}</b>
            <span class="state">${label}</span>
            <span class="facts">N. ${mon.level} · ${mon.hp}/${mon.stats.hp} PV${mon.status ? " · " + STATUS[mon.status] : ""}</span>
            <span class="hud-bar ${ratio <= 0.2 ? "low" : ratio <= 0.5 ? "mid" : ""}"><i><i style="width:${(ratio * 100).toFixed(1)}%"></i></i></span>
          </button></li>`;
        })
        .join("")}</ul>
      ${forced ? "" : '<button type="button" class="wide" data-back>Retour</button>'}`;
    for (const button of panel.querySelectorAll("[data-index]:not(:disabled)"))
      button.onclick = () =>
        submit({ type: "switch", to: Number(button.dataset.index) });
    if (!forced) panel.querySelector("[data-back]").onclick = showMenu;
  }

  function confirmQuit() {
    if (game.busy) return;
    if (!game.state || game.state.phase === "over") return leave();
    const back =
      game.state.phase === "replace" ? () => showTeam(true) : showMenu;
    setPrompt("Abandonner le combat ?");
    $("#duel-quit").hidden = true;
    panel.innerHTML = `<div class="box">
      <h2>Quitter le duel</h2>
      <p>La victoire reviendra à ton adversaire.</p>
      <button type="button" class="wide go" data-stay>Continuer le duel</button>
      <button type="button" class="wide danger" data-forfeit>Abandonner</button>
    </div>`;
    panel.querySelector("[data-stay]").onclick = () => {
      $("#duel-quit").hidden = false;
      back();
    };
    panel.querySelector("[data-forfeit]").onclick = async () => {
      const { state, events } = E.forfeit(game.state, ME);
      game.state = state;
      await play(events.slice(0, 1));
      showOver("forfeit");
    };
  }

  function showOver(result) {
    window.DuelSound?.stopMusic();
    sfx(result === "win" ? "win" : "lose");
    $("#duel-quit").hidden = false;
    $("#duel-quit").textContent = "Retour";
    const text = {
      win: ["Tu remportes le duel !", "Bravo, l’équipe adverse est K.O."],
      lose: [
        "Ton adversaire remporte le duel.",
        "Ton équipe est K.O. Retente ta chance !",
      ],
      draw: ["Match nul !", "Les deux équipes sont K.O. en même temps."],
      forfeit: [
        "Tu as abandonné le combat.",
        "Ton adversaire remporte le duel.",
      ],
    }[result];
    setPrompt(text[0]);
    panel.innerHTML = `<div class="box">
      <svg class="ball" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#f2f2f2"/><path d="M2 12a10 10 0 0 1 20 0z" fill="#e8343f"/><path d="M2 12h20" stroke="#14202b" stroke-width="2"/><circle cx="12" cy="12" r="3.4" fill="#f2f2f2" stroke="#14202b" stroke-width="2"/></svg>
      <h2>Duel terminé</h2>
      <p>${esc(text[1])}</p>
      <button type="button" class="wide go" data-rematch>Revanche</button>
      <button type="button" class="wide" data-team>Changer d’équipe</button>
      <button type="button" class="wide" data-leave>Retour à MyVault</button>
    </div>`;
    panel.querySelector("[data-rematch]").onclick = () => start(game.team);
    panel.querySelector("[data-team]").onclick = showPicker;
    panel.querySelector("[data-leave]").onclick = leave;
  }

  function leave() {
    window.location.assign("/?vue=compte");
  }

  // ---------- Choix de l'équipe ----------

  function showPicker() {
    window.DuelSound?.stopMusic();
    game.state = null;
    $("#duel-scene").hidden = true;
    $("#duel-message").hidden = true;
    $("#duel-quit").hidden = false;
    $("#duel-quit").textContent = "Quitter";
    const chosen = game.team.slice();
    const draw = () => {
      panel.innerHTML = `<h2>Choisis ton équipe</h2>
        <p class="hint">${TEAM_SIZE} Pokémon · le premier choisi entre en jeu en premier.</p>
        <div class="picker">${Object.entries(D.species)
          .map(([id, sp]) => {
            const order = chosen.indexOf(id);
            const hp = E.computeStats(sp.base, E.LEVEL).hp;
            return `<button type="button" class="pick ${order >= 0 ? "on" : ""}" data-id="${id}" aria-pressed="${order >= 0}">
              ${order >= 0 ? `<span class="order">${order + 1}</span>` : ""}
              <img src="${spriteUrl(id)}" alt="">
              <b>${esc(sp.name)}</b>
              <span class="chips">${sp.types.map((t) => `<span class="chip t-${t}">${D.typeNames[t]}</span>`).join("")}</span>
              <small>N. ${E.LEVEL} · ${hp} PV</small>
            </button>`;
          })
          .join("")}</div>
        <button type="button" class="wide go" data-start ${chosen.length === TEAM_SIZE ? "" : "disabled"}>${
          chosen.length === TEAM_SIZE
            ? "Combattre !"
            : `Encore ${TEAM_SIZE - chosen.length} à choisir`
        }</button>`;
      for (const button of panel.querySelectorAll("[data-id]"))
        button.onclick = () => {
          const id = button.dataset.id;
          const at = chosen.indexOf(id);
          if (at >= 0) chosen.splice(at, 1);
          else if (chosen.length < TEAM_SIZE) {
            chosen.push(id);
            cry(id);
          }
          draw();
        };
      panel.querySelector("[data-start]").onclick = () => start(chosen);
    };
    draw();
  }

  // ---------- Début du combat ----------

  async function start(team) {
    game.team = team.slice();
    game.foeTeam = AI.pickTeam(TEAM_SIZE);
    game.state = E.createBattle([game.team, game.foeTeam]);
    window.DuelSound?.preload(
      [...game.team, ...game.foeTeam].map((id) => D.species[id].dex),
    );
    // Lancée pendant l'appui sur « Combattre ! » ou « Revanche », comme l'exige l'iPhone.
    window.DuelSound?.startMusic();
    game.shown = [null, null];
    $("#duel-quit").textContent = "Quitter";
    $("#duel-scene").hidden = false;
    for (const seat of [ME, FOE]) {
      setSprite(seat, null);
      $("#hud-" + seat).hidden = true;
    }
    panel.innerHTML = "";
    game.busy = true;
    await say("Un dresseur veut se battre !");
    // Entrée en jeu des deux premiers Pokémon (adversaire d'abord, comme sur console).
    const view = [0, 1].map((seat) => {
      const mon = E.activeOf(game.state, seat);
      return {
        species: mon.species,
        hp: mon.hp,
        maxHp: mon.stats.hp,
        status: null,
      };
    });
    for (const seat of [FOE, ME])
      await playEvent({
        type: "switch-in",
        seat,
        species: view[seat].species,
        view,
      });
    game.busy = false;
    showMenu();
  }

  // Petit clic sur les boutons des commandes.
  panel.addEventListener("click", (event) => {
    if (event.target.closest("button:not(:disabled)")) sfx("click");
  });

  // Bouton du son (🔊 / 🔇), retenu sur ce téléphone.
  const soundButton = $("#duel-sound");
  const drawSound = () => {
    const on = window.DuelSound?.enabled;
    soundButton.textContent = on ? "🔊" : "🔇";
    soundButton.setAttribute(
      "aria-label",
      on ? "Couper le son" : "Activer le son",
    );
    soundButton.setAttribute("aria-pressed", String(!on));
  };
  soundButton.hidden = !window.DuelSound;
  if (window.DuelSound) {
    drawSound();
    soundButton.onclick = () => {
      window.DuelSound.setEnabled(!window.DuelSound.enabled);
      drawSound();
    };
  }

  $("#duel-quit").onclick = () => {
    if (game.busy) return;
    if (!game.state) return leave();
    confirmQuit();
  };

  showPicker();
})();
