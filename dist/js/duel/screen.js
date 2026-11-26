/**
 * Écran de combat (server/combat.html). Étape 2 : entraînement contre l'ordinateur.
 *
 * 1. Choix de 3 Pokémon (le premier entre en jeu).
 * 2. Menu ATTAQUE · SAC (indisponible) · FUITE · POKÉMON, comme sur les maquettes.
 * 3. Une fois les deux choix faits, le moteur résout le tour et l'écran joue
 *    chaque événement : message, mouvement du sprite, jauge qui descend.
 * 4. Après un K.O., choix du remplaçant ; à la fin, revanche ou retour.
 *
 * Le joueur est toujours la place 0 ; l'adversaire la place 1.
 *
 * Deux modes :
 * - entraînement (/combat) : l'ordinateur (ai.js) joue l'adversaire, tout se
 *   calcule sur le téléphone ;
 * - duel entre amis (/combat?duel=<id>, étape 4) : le serveur est l'arbitre
 *   (server/duels.cjs). Le téléphone envoie ses choix, lit l'état toutes les
 *   1,5 seconde et joue les événements du tour que le serveur renvoie. La vue
 *   reçue est déjà « retournée » : le joueur y est toujours à la place 0.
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

  // Duel entre amis : identifiant dans l'adresse (/combat?duel=…).
  const online = {
    id: new URLSearchParams(window.location.search).get("duel"),
    view: null,
    round: 0,
    key: "",
    csrf: "",
    receivedAt: 0,
    playing: false,
    sending: false,
    overPlayed: false,
  };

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

  const STATUS = {
    paralysis: "PAR",
    burn: "BRÛ",
    poison: "PSN",
    sleep: "SOM",
    freeze: "GEL",
  };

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
      case "transform":
        // Morphing : Métamorph prend l'apparence de son adversaire.
        await animate(sprite, "leave", 300);
        setSprite(seat, event.into);
        sfx("protect");
        await Promise.all([say(text), animate(sprite, "enter", 450)]);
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
    if (online.id) return onlineChoice(choice);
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
    if (online.id && online.view?.status === "teams") {
      // Abandon pendant le choix des équipes.
    } else if (!game.state || game.state.phase === "over") return leave();
    const back = online.id
      ? () => {
          online.key = "";
          onlineRender(online.view);
        }
      : game.state.phase === "replace"
        ? () => showTeam(true)
        : showMenu;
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
      if (online.id) return onlineAction({ action: "forfeit" });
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
      <button type="button" class="wide" data-leave>Retour à DexVault</button>
    </div>`;
    panel.querySelector("[data-rematch]").onclick = () => start(game.team);
    panel.querySelector("[data-team]").onclick = () => showPicker();
    panel.querySelector("[data-leave]").onclick = leave;
  }

  function leave() {
    window.location.assign("/?vue=compte");
  }

  // ---------- Choix de l'équipe ----------

  // onStart : ce qui se passe avec l'équipe choisie (entraînement par défaut).
  function showPicker(onStart = start, hint) {
    if (!online.id) window.DuelSound?.stopMusic();
    game.state = null;
    $("#duel-scene").hidden = true;
    $("#duel-message").hidden = true;
    $("#duel-quit").hidden = false;
    $("#duel-quit").textContent = "Quitter";
    const chosen = game.team.slice();
    const types = Object.keys(D.typeNames);
    const filter = { text: "", type: "" };
    const ids = Object.keys(D.species).sort(
      (a, b) => D.species[a].dex - D.species[b].dex,
    );
    panel.innerHTML = `<h2>Choisis ton équipe</h2>
      <p class="hint">${TEAM_SIZE} Pokémon parmi les 151 · le premier choisi entre en jeu en premier.${hint ? " " + esc(hint) : ""}</p>
      <div class="team-strip" aria-live="polite"></div>
      <button type="button" class="wide go" data-start></button>
      <input type="search" class="pick-search" placeholder="Chercher un Pokémon ou un numéro" aria-label="Chercher un Pokémon">
      <div class="type-filter" role="group" aria-label="Filtrer par type">
        <button type="button" class="chip on" data-type="">Tous</button>
        ${types.map((t) => `<button type="button" class="chip t-${t}" data-type="${t}">${D.typeNames[t]}</button>`).join("")}
      </div>
      <div class="picker">${ids
        .map((id) => {
          const sp = D.species[id];
          return `<button type="button" class="pick" data-id="${id}" aria-pressed="false">
            <span class="num">${String(sp.dex).padStart(3, "0")}</span>
            <img src="${spriteUrl(id)}" alt="" loading="lazy" decoding="async">
            <b>${esc(sp.name)}</b>
            <span class="chips">${sp.types.map((t) => `<span class="chip t-${t}">${D.typeNames[t]}</span>`).join("")}</span>
          </button>`;
        })
        .join("")}</div>
      <p class="hint pick-empty" hidden>Aucun Pokémon ne correspond.</p>`;
    const strip = panel.querySelector(".team-strip");
    const startButton = panel.querySelector("[data-start]");
    const buttons = [...panel.querySelectorAll(".pick")];
    // Sélection : le numéro d'ordre sur chaque carte, et l'équipe en haut.
    const update = () => {
      for (const button of buttons) {
        const order = chosen.indexOf(button.dataset.id);
        button.classList.toggle("on", order >= 0);
        button.setAttribute("aria-pressed", String(order >= 0));
        button.querySelector(".order")?.remove();
        if (order >= 0)
          button.insertAdjacentHTML(
            "afterbegin",
            `<span class="order">${order + 1}</span>`,
          );
      }
      strip.innerHTML = Array.from({ length: TEAM_SIZE }, (_, n) => {
        const id = chosen[n];
        if (!id) return `<span class="slot empty">${n + 1}</span>`;
        const sp = D.species[id];
        const hp = E.computeStats(sp.base, E.LEVEL).hp;
        return `<button type="button" class="slot" data-remove="${id}" aria-label="Retirer ${esc(sp.name)}">
          <img src="${spriteUrl(id)}" alt=""><b>${esc(sp.name)}</b><small>${hp} PV · ✕</small></button>`;
      }).join("");
      for (const slot of strip.querySelectorAll("[data-remove]"))
        slot.onclick = () => toggle(slot.dataset.remove);
      startButton.disabled = chosen.length !== TEAM_SIZE;
      startButton.textContent =
        chosen.length === TEAM_SIZE
          ? "Combattre !"
          : `Encore ${TEAM_SIZE - chosen.length} à choisir`;
    };
    const toggle = (id) => {
      const at = chosen.indexOf(id);
      if (at >= 0) chosen.splice(at, 1);
      else if (chosen.length < TEAM_SIZE) {
        chosen.push(id);
        cry(id);
      }
      update();
    };
    // Recherche (nom ou numéro, sans tenir compte des accents) et filtre par type.
    const plain = (text) =>
      text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const applyFilter = () => {
      let shown = 0;
      for (const button of buttons) {
        const sp = D.species[button.dataset.id];
        const text = filter.text;
        const match =
          (!filter.type || sp.types.includes(filter.type)) &&
          (!text ||
            plain(sp.name).includes(text) ||
            String(sp.dex) === text.replace(/^0+/, ""));
        button.hidden = !match;
        if (match) shown++;
      }
      panel.querySelector(".pick-empty").hidden = shown > 0;
    };
    for (const button of buttons)
      button.onclick = () => toggle(button.dataset.id);
    panel.querySelector(".pick-search").oninput = (event) => {
      filter.text = plain(event.target.value.trim());
      applyFilter();
    };
    for (const chip of panel.querySelectorAll("[data-type]"))
      chip.onclick = () => {
        filter.type = chip.dataset.type;
        for (const other of panel.querySelectorAll("[data-type]"))
          other.classList.toggle("on", other === chip);
        applyFilter();
      };
    startButton.onclick = () => onStart(chosen.slice());
    update();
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
    // Entrée en jeu des deux premiers Pokémon (adversaire d'abord, comme sur
    // console) et talents d'entrée comme Intimidation.
    const started = E.start(game.state);
    game.state = started.state;
    await play(started.events);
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
    if (online.id) {
      const status = online.view?.status;
      return status === "teams" || status === "battle"
        ? confirmQuit()
        : leave();
    }
    if (!game.state) return leave();
    confirmQuit();
  };

  // ---------- Duel entre amis (étape 4) ----------

  // Appel au serveur ; le jeton anti-CSRF est demandé une fois au départ.
  async function duelApi(body) {
    if (body && !online.csrf) {
      const session = await fetch("/api/auth/session", {
        credentials: "same-origin",
      });
      online.csrf = (await session.json()).csrf;
    }
    const response = await fetch(
      "/api/duels/" + encodeURIComponent(online.id),
      {
        method: body ? "POST" : "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: body
          ? { "Content-Type": "application/json", "X-CSRF-Token": online.csrf }
          : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12000),
      },
    );
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) window.location.assign("/connexion");
    if (!response.ok)
      throw Object.assign(
        new Error(data.error || "Le serveur ne répond pas."),
        { status: response.status },
      );
    return data;
  }

  // Compte à rebours dans l'en-tête (2 minutes par tour).
  function drawTimer() {
    const timer = $("#duel-timer");
    const view = online.view;
    const live =
      view &&
      (view.status === "teams" ||
        view.status === "battle" ||
        view.status === "invited");
    if (!live || view.remainingMs === null) {
      timer.hidden = true;
      return;
    }
    const left = Math.max(
      0,
      view.remainingMs - (Date.now() - online.receivedAt),
    );
    const seconds = Math.ceil(left / 1000);
    timer.hidden = false;
    timer.textContent = `⏱ ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    timer.classList.toggle("urgent", seconds <= 20 && view.mustAct);
  }

  function box(title, text, buttons = "") {
    panel.innerHTML = `<div class="box"><h2>${esc(title)}</h2><p>${esc(text)}</p>${buttons}</div>`;
  }

  function showWaiting(text) {
    panel.innerHTML = `<div class="box waiting">
      <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <h2>En attente…</h2>
      <p>${esc(text)}</p>
    </div>`;
  }

  // Une action (accepter, équipe, abandon…) ; affiche l'erreur dans le message.
  async function onlineAction(body) {
    if (online.sending) return;
    online.sending = true;
    try {
      await onlineReceive(await duelApi(body));
    } catch (error) {
      setPrompt(error.message);
      online.key = "";
    } finally {
      online.sending = false;
    }
  }

  async function onlineChoice(choice) {
    const problem = E.validateChoice(game.state, ME, choice);
    if (problem) return setPrompt(problem);
    setPrompt("Ton choix est enregistré.");
    showWaiting("L’autre dresseur choisit son action.");
    await onlineAction({
      action: "choice",
      turn: game.state.turn,
      round: online.view.round,
      choice,
    });
  }

  // Nouvelle vue du serveur : on joue les événements du tour s'il y en a, puis
  // on affiche le bon panneau.
  async function onlineReceive(view) {
    online.view = view;
    online.receivedAt = Date.now();
    drawTimer();
    if (view.battle && view.round > online.round) {
      const first = !game.state;
      online.round = view.round;
      online.playing = true;
      game.busy = true;
      try {
        if (first) {
          showScene();
          window.DuelSound?.preload(
            [...(view.team || []), view.battle.sides[1].team[0].species].map(
              (id) => D.species[id].dex,
            ),
          );
          window.DuelSound?.startMusic();
          await say(`${view.foe.displayName} veut se battre !`);
        }
        game.state = view.battle;
        await play(view.events);
      } finally {
        online.playing = false;
        game.busy = false;
      }
      online.key = "";
    }
    game.state = view.battle;
    onlineRender(online.view);
  }

  function showScene() {
    game.shown = [null, null];
    $("#duel-scene").hidden = false;
    for (const seat of [ME, FOE]) {
      setSprite(seat, null);
      $("#hud-" + seat).hidden = true;
    }
  }

  // Reprise d'un combat en cours (rechargement, téléphone déverrouillé) :
  // on remet la scène dans son état actuel, sans rejouer les tours passés.
  function restoreScene(view) {
    showScene();
    for (const seat of [ME, FOE]) {
      const mon = E.activeOf(view.battle, seat);
      if (!mon || mon.hp === 0) continue;
      setSprite(seat, mon.volatile?.transformed || mon.species);
      const shown = {
        species: mon.species,
        hp: mon.hp,
        maxHp: mon.stats.hp,
        status: mon.status,
      };
      game.shown[seat] = shown;
      drawHud(seat, shown);
    }
  }

  // Panneau selon l'état du duel ; redessiné seulement quand il change.
  function onlineRender(view) {
    if (online.playing) return;
    const key = [
      view.status,
      view.round,
      view.mustAct,
      view.waiting,
      Boolean(view.team),
      view.rematchId,
    ].join("|");
    if (key === online.key) return;
    online.key = key;
    const foe = view.foe.displayName;
    $("#duel-title").textContent = "Duel · " + foe;
    $("#duel-quit").textContent =
      view.status === "teams" || view.status === "battle"
        ? "Quitter"
        : "Retour";
    $("#duel-quit").hidden = false;
    if (view.status === "invited") {
      $("#duel-scene").hidden = true;
      if (view.role === "opponent") {
        setPrompt(`${foe} te défie en duel !`);
        box(
          "Défi reçu",
          `${foe} veut se battre. Chacun choisit 3 Pokémon en secret.`,
          `<button type="button" class="wide go" data-accept>Accepter le duel</button>
           <button type="button" class="wide" data-decline>Refuser</button>`,
        );
        // L'appui sur « Accepter » permet aussi de lancer la musique sur iPhone.
        panel.querySelector("[data-accept]").onclick = () => {
          window.DuelSound?.startMusic();
          onlineAction({ action: "accept" });
        };
        panel.querySelector("[data-decline]").onclick = () =>
          onlineAction({ action: "decline" });
      } else {
        setPrompt(`Défi envoyé à ${foe}.`);
        showWaiting(
          `${foe} doit accepter ton défi. L’invitation expire au bout de 5 minutes.`,
        );
        panel
          .querySelector(".box")
          .insertAdjacentHTML(
            "beforeend",
            '<button type="button" class="wide" data-cancel>Annuler le défi</button>',
          );
        panel.querySelector("[data-cancel]").onclick = () =>
          onlineAction({ action: "cancel" });
      }
      return;
    }
    if (view.status === "teams") {
      if (!view.team)
        return showPicker((team) => {
          window.DuelSound?.startMusic();
          onlineAction({ action: "team", team });
        }, `${foe} ne la découvrira qu’en combat.`);
      $("#duel-scene").hidden = true;
      setPrompt("Ton équipe est prête.");
      showWaiting(
        view.foeTeamReady
          ? "Le combat commence…"
          : `${foe} choisit son équipe.`,
      );
      return;
    }
    if (view.status === "battle") {
      if ($("#duel-scene").hidden || !game.shown.some(Boolean))
        restoreScene(view);
      if (view.mustAct) {
        if (view.battle.phase === "replace") return showTeam(true);
        return showMenu();
      }
      setPrompt("Ton choix est enregistré.");
      return showWaiting("L’autre dresseur choisit son action.");
    }
    if (view.status === "over") return showOnlineOver(view);
    // Refusé, annulé ou expiré.
    $("#duel-scene").hidden = true;
    const text = {
      declined:
        view.role === "challenger"
          ? `${foe} a refusé le duel.`
          : "Tu as refusé le duel.",
      cancelled:
        view.role === "challenger"
          ? "Tu as annulé le défi."
          : `${foe} a annulé son défi.`,
      expired: "Ce duel a expiré : personne n’a joué à temps.",
    }[view.status];
    setPrompt(text);
    box(
      "Duel terminé",
      text,
      '<button type="button" class="wide" data-leave>Retour à DexVault</button>',
    );
    panel.querySelector("[data-leave]").onclick = leave;
  }

  function showOnlineOver(view) {
    window.DuelSound?.stopMusic();
    if (!online.overPlayed) {
      online.overPlayed = true;
      sfx(view.winner === "me" ? "win" : "lose");
    }
    const foe = view.foe.displayName;
    const title = {
      me: "Tu remportes le duel !",
      foe: `${foe} remporte le duel.`,
      draw: "Match nul !",
    }[view.winner];
    const why =
      {
        ko:
          view.winner === "me"
            ? `L’équipe de ${foe} est K.O.`
            : "Ton équipe est K.O.",
        forfeit:
          view.winner === "me"
            ? `${foe} a abandonné.`
            : "Tu as abandonné le combat.",
        timeout:
          view.winner === "me"
            ? `${foe} n’a pas joué à temps.`
            : view.winner === "draw"
              ? "Personne n’a joué à temps."
              : "Tu n’as pas joué à temps.",
        draw: "Les deux équipes sont K.O. en même temps.",
        update:
          "Le duel a été interrompu par une mise à jour de DexVault. Lance une revanche !",
      }[view.reason] || "";
    setPrompt(title);
    panel.innerHTML = `<div class="box">
      <svg class="ball" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#f2f2f2"/><path d="M2 12a10 10 0 0 1 20 0z" fill="#e8343f"/><path d="M2 12h20" stroke="#14202b" stroke-width="2"/><circle cx="12" cy="12" r="3.4" fill="#f2f2f2" stroke="#14202b" stroke-width="2"/></svg>
      <h2>Duel terminé</h2>
      <p>${esc(why)}</p>
      <button type="button" class="wide go" data-rematch>Revanche</button>
      <button type="button" class="wide" data-leave>Retour à DexVault</button>
    </div>`;
    panel.querySelector("[data-rematch]").onclick = async () => {
      try {
        const { rematchId } = await duelApi({ action: "rematch" });
        window.location.assign("/combat?duel=" + encodeURIComponent(rematchId));
      } catch (error) {
        setPrompt(error.message);
      }
    };
    panel.querySelector("[data-leave]").onclick = leave;
    // L'autre a déjà proposé une revanche : on le dit.
    if (view.rematchId) {
      panel.querySelector("[data-rematch]").textContent =
        "Revanche proposée : y aller";
    }
  }

  async function onlineStart() {
    $("#duel-title").textContent = "Duel";
    $("#duel-scene").hidden = true;
    setPrompt("Connexion au duel…");
    panel.innerHTML = "";
    try {
      const view = await duelApi();
      // Reprise d'un combat déjà commencé : pas de rediffusion des tours passés.
      if (view.battle) {
        online.round = view.round;
        game.state = view.battle;
        online.view = view;
        online.receivedAt = Date.now();
        restoreScene(view);
        if (view.status === "battle") {
          // Musique et sons du combat repris (au premier appui si l'iPhone refuse).
          window.DuelSound?.preload(
            [...(view.team || []), view.battle.sides[1].team[0].species].map(
              (id) => D.species[id].dex,
            ),
          );
          window.DuelSound?.startMusic();
        }
      }
      await onlineReceive(view);
    } catch (error) {
      setPrompt(
        error.status === 404
          ? "Ce duel n’existe pas ou ne te concerne pas."
          : error.message,
      );
      box(
        "Duel indisponible",
        "Retourne dans Mes amis pour lancer un nouveau défi.",
        '<button type="button" class="wide" data-leave>Retour à DexVault</button>',
      );
      panel.querySelector("[data-leave]").onclick = leave;
      return;
    }
    // Lecture régulière de l'état, tant que la page est visible.
    const tick = async () => {
      const view = online.view;
      // Après la fin, on continue (plus lentement) pour voir une revanche proposée.
      const done =
        view && ["declined", "cancelled", "expired"].includes(view.status);
      if (!document.hidden && !online.playing && !online.sending && !done) {
        try {
          const fresh = await duelApi();
          if (!online.sending) await onlineReceive(fresh);
        } catch {
          // Réseau coupé : on réessaie au prochain passage.
        }
      }
      setTimeout(
        tick,
        view?.status === "battle" || view?.status === "teams" ? 1500 : 3000,
      );
    };
    setTimeout(tick, 1500);
    setInterval(drawTimer, 500);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) online.key = "";
    });
  }

  // Notification touchée pendant qu'on est sur cette page (autre défi, revanche…).
  navigator.serviceWorker?.addEventListener("message", (event) => {
    if (event.data?.type !== "open") return;
    const target = new URL(event.data.url);
    if (
      target.origin === window.location.origin &&
      target.pathname === "/combat"
    )
      window.location.assign(target.pathname + target.search);
  });

  if (online.id) onlineStart();
  else showPicker();
})();
