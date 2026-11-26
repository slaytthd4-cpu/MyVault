/**
 * L'Aventure DexVault (docs/AVENTURE.md, étape 2) : accueil du Professeur
 * Kerlann, choix du starter, équipe et boîte PC.
 *
 * La partie est gardée par le serveur (/api/aventure). Cet écran ne fait
 * qu'afficher et envoyer des demandes ; il ne calcule rien qui compte.
 */
(function () {
  const D = window.DuelData;
  const $ = (selector) => document.querySelector(selector);
  const stage = $("#adv-stage");
  const panel = $("#adv-panel");
  const message = $("#adv-message");
  const text = $("#adv-text");
  const esc = (value) =>
    String(value).replace(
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
  // La police pixel n'a pas de « î » ni de « ï » : on les écrit dans la
  // police normale, comme l'écran de combat.
  const pixel = (value) =>
    esc(value).replace(/[îï]/g, '<span class="glyph">$&</span>');
  const sprite = (species) =>
    `/assets/duel/sprites/${D.species[species].dex}.gif`;
  const portrait = (mood) => `/assets/aventure/kerlann/${mood}.png?v=1`;
  const name = (species) => D.species[species].name;
  const cry = (species) => window.DuelSound?.cry(D.species[species].dex);
  const STATUS = {
    paralysis: "PAR",
    burn: "BRÛ",
    poison: "PSN",
    sleep: "SOM",
    freeze: "GEL",
  };
  const STARTER_INFO = {
    bulbasaur: "le Pokémon Graine, de type Plante",
    charmander: "le Pokémon Lézard, de type Feu",
    squirtle: "le Pokémon Minitortue, de type Eau",
  };

  let game = null; // vue renvoyée par le serveur
  let csrf = "";
  let tab = "team";

  // ---------- Serveur ----------

  async function api(body) {
    if (body && !csrf) {
      const session = await fetch("/api/auth/session", {
        credentials: "same-origin",
      });
      csrf = (await session.json()).csrf;
    }
    const response = await fetch("/api/aventure", {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: body
        ? { "Content-Type": "application/json", "X-CSRF-Token": csrf }
        : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) window.location.assign("/connexion");
    if (!response.ok)
      throw new Error(data.error || "Le serveur ne répond pas.");
    return data;
  }

  // ---------- Dialogues avec le Professeur ----------

  function showProfessor(mood) {
    stage.classList.remove("short");
    let img = stage.querySelector(".adv-prof");
    if (!img) {
      stage.innerHTML = '<img class="adv-prof" alt="Professeur Kerlann">';
      img = stage.querySelector(".adv-prof");
    }
    img.src = portrait(mood);
    img.classList.remove("talk");
    void img.offsetWidth;
    img.classList.add("talk");
  }

  // lines : [[humeur, texte], …]. Chaque appui sur la boîte fait avancer.
  function talk(lines, { keepStage = false } = {}) {
    return new Promise((resolve) => {
      let index = 0;
      panel.innerHTML =
        '<p class="hint">Touche la boîte de texte pour continuer.</p>';
      message.hidden = false;
      const next = () => {
        if (index >= lines.length) {
          text.onclick = null;
          message.classList.remove("more");
          return resolve();
        }
        const [mood, line] = lines[index++];
        if (!keepStage && mood) showProfessor(mood);
        text.innerHTML = `<span><span class="adv-speaker">Prof. Kerlann</span><br>${pixel(line)}</span>`;
        message.classList.add("more");
      };
      text.onclick = next;
      next();
    });
  }

  function say(line) {
    message.hidden = false;
    message.classList.remove("more");
    text.onclick = null;
    text.innerHTML = pixel(line);
  }

  // ---------- Début de l'aventure ----------

  async function intro() {
    await talk([
      ["content", "Ah ! Te voilà enfin ! Bienvenue dans l'Aventure DexVault !"],
      [
        "neutre",
        "Je suis le Professeur Kerlann. J'ai parcouru les mers et les routes à la rencontre des Pokémon.",
      ],
      [
        "reflechi",
        "Des dresseurs de plus en plus forts t'attendent. Et tous les 5 combats, un dresseur redoutable te barrera la route…",
      ],
      [
        "fier",
        "Pour les affronter, il te faut un compagnon. J'en ai justement trois avec moi. Choisis bien !",
      ],
    ]);
    chooseStarter();
  }

  function chooseStarter(picked = null) {
    stage.innerHTML = `<div class="adv-starters">${game.starters
      .map(
        (
          id,
        ) => `<button type="button" class="adv-starter ${id === picked ? "picked" : ""}" data-id="${id}">
          <img src="${sprite(id)}" alt=""><span>${esc(name(id))}</span></button>`,
      )
      .join("")}</div>`;
    for (const button of stage.querySelectorAll(".adv-starter"))
      button.onclick = () => {
        cry(button.dataset.id);
        chooseStarter(button.dataset.id);
      };
    if (!picked) {
      say("Quel Pokémon choisis-tu ? Touche-le pour le voir de plus près.");
      panel.innerHTML =
        '<p class="hint">Bulbizarre, Salamèche ou Carapuce : ils commencent tous au niveau 5.</p>';
      return;
    }
    const sp = D.species[picked];
    say(`${sp.name}, ${STARTER_INFO[picked]} ! Tu le choisis ?`);
    panel.innerHTML = `<h2>${esc(sp.name)} <small class="hint">N. ${game.level}</small></h2>
      <p class="hint">${sp.types.map((t) => D.typeNames[t]).join(" · ")}</p>
      <div class="adv-yesno">
        <button type="button" class="wide go" data-yes>Oui !</button>
        <button type="button" class="wide" data-no>Non</button>
      </div>`;
    panel.querySelector("[data-no]").onclick = () => chooseStarter();
    panel.querySelector("[data-yes]").onclick = async (event) => {
      event.target.disabled = true;
      try {
        game = await api({ action: "start", starter: picked });
      } catch (error) {
        return showError(error);
      }
      await talk([
        [
          "content",
          `Excellent choix ! ${sp.name} et toi allez faire une sacrée équipe !`,
        ],
        [
          "fier",
          "Tiens, prends aussi ces 3 Potions. Chacune soigne 20 PV à un Pokémon.",
        ],
        [
          "neutre",
          "Ton équipe peut compter jusqu'à 6 Pokémon. Les autres iront dans ta boîte PC.",
        ],
        [
          "reflechi",
          "Les premiers dresseurs ne vont pas tarder… Je te préviens dès qu'ils arrivent !",
        ],
      ]);
      home();
    };
  }

  // ---------- Accueil : équipe et boîte PC ----------

  function home() {
    const lead = game.team[0];
    stage.classList.add("short");
    stage.innerHTML = `<img class="adv-lead" src="${sprite(lead.species)}" alt="${esc(name(lead.species))}">
      <img class="adv-mini" src="${portrait("neutre")}" alt="">
      <span class="adv-counter">Combat n° ${game.progress.battle}</span>`;
    say(
      `${name(lead.species)} est prêt. Les premiers dresseurs arrivent bientôt !`,
    );
    drawPanel();
  }

  function row(mon, index, where) {
    const ratio = mon.hp / mon.maxHp;
    const lead = where === "team" && index === 0;
    return `<li><button type="button" class="team-row ${lead ? "lead" : ""} ${mon.hp === 0 ? "ko" : ""}" data-where="${where}" data-id="${mon.id}">
      <span class="pic"><img src="${sprite(mon.species)}" alt="" loading="lazy"></span>
      <b>${esc(name(mon.species))}</b>
      <span class="state">N. ${mon.level}</span>
      <span class="facts">${mon.hp}/${mon.maxHp} PV${mon.status ? " · " + STATUS[mon.status] : ""}${lead ? " · en tête" : ""}</span>
      <span class="hud-bar ${ratio <= 0.2 ? "low" : ratio <= 0.5 ? "mid" : ""}"><i><i style="width:${(ratio * 100).toFixed(1)}%"></i></i></span>
      <span class="hud-bar exp"><span>EXP</span><i><i style="width:${(mon.expProgress * 100).toFixed(1)}%"></i></i></span>
    </button></li>`;
  }

  function drawPanel() {
    const list = tab === "team" ? game.team : game.box;
    const potions = game.bag.potion || 0;
    panel.innerHTML = `
      <button type="button" class="wide go" disabled>Combattre · bientôt</button>
      <div class="adv-tabs">
        <button type="button" data-tab="team" aria-pressed="${tab === "team"}">Équipe ${game.team.length}/6</button>
        <button type="button" data-tab="box" aria-pressed="${tab === "box"}">Mon PC · ${game.box.length}</button>
      </div>
      ${list.length ? `<ul class="team-list">${list.map((mon, i) => row(mon, i, tab)).join("")}</ul>` : '<p class="adv-empty">Ton PC est vide. Les Pokémon gagnés en combat arriveront ici quand ton équipe sera complète.</p>'}
      <p class="hint">Sac : ${potions} Potion${potions > 1 ? "s" : ""} · Pokédex : ${game.dex.caught.length} / 151</p>`;
    for (const button of panel.querySelectorAll("[data-tab]"))
      button.onclick = () => {
        tab = button.dataset.tab;
        drawPanel();
      };
    for (const button of panel.querySelectorAll(".team-row"))
      button.onclick = () =>
        details(button.dataset.where, Number(button.dataset.id));
  }

  // Fiche d'un Pokémon : capacités, et les rangements possibles.
  function details(where, id) {
    const mon = [...game.team, ...game.box].find((m) => m.id === id);
    const index = game[where].findIndex((m) => m.id === id);
    const sp = D.species[mon.species];
    cry(mon.species);
    stage.querySelector(".adv-lead").src = sprite(mon.species);
    say(
      `${sp.name} · N. ${mon.level} · ${mon.exp} points d'expérience${mon.nextExp ? ` (niveau suivant à ${mon.nextExp})` : ""}.`,
    );
    const actions = [];
    if (where === "team" && index > 0) actions.push(["lead", "Mettre en tête"]);
    if (where === "team" && game.team.length > 1)
      actions.push(["to-box", "Envoyer au PC"]);
    if (where === "box" && game.team.length < 6)
      actions.push(["to-team", "Mettre dans l'équipe"]);
    panel.innerHTML = `<h2>${esc(sp.name)} <small class="hint">${sp.types.map((t) => D.typeNames[t]).join(" · ")}</small></h2>
      <ul class="adv-moves">${mon.moves
        .map((m, i) => {
          const move = D.moves[m];
          return `<li class="t-${move.type}">${esc(move.name)}<small>PP ${mon.pp[i]}/${move.pp}</small></li>`;
        })
        .join("")}</ul>
      ${actions.map(([action, label]) => `<button type="button" class="wide" data-action="${action}">${label}</button>`).join("")}
      <button type="button" class="wide" data-back>Retour</button>`;
    panel.querySelector("[data-back]").onclick = home;
    for (const button of panel.querySelectorAll("[data-action]"))
      button.onclick = () => move(button.dataset.action, id);
  }

  async function move(action, id) {
    let team = game.team.map((m) => m.id);
    let box = game.box.map((m) => m.id);
    if (action === "lead") team = [id, ...team.filter((x) => x !== id)];
    if (action === "to-box") {
      team = team.filter((x) => x !== id);
      box = [...box, id];
    }
    if (action === "to-team") {
      box = box.filter((x) => x !== id);
      team = [...team, id];
    }
    for (const button of panel.querySelectorAll("button"))
      button.disabled = true;
    try {
      game = await api({
        action: "arrange",
        team,
        box,
        revision: game.revision,
      });
    } catch (error) {
      return showError(error);
    }
    tab = action === "to-box" ? "box" : "team";
    home();
  }

  function showError(error) {
    say("Oups… " + error.message);
    panel.innerHTML = `<p class="adv-error">${esc(error.message)}</p>
      <button type="button" class="wide" data-retry>Réessayer</button>`;
    panel.querySelector("[data-retry]").onclick = start;
  }

  // ---------- Son et sortie ----------

  const soundButton = $("#adv-sound");
  const drawSound = () => {
    const on = window.DuelSound?.enabled;
    soundButton.textContent = on ? "🔊" : "🔇";
    soundButton.setAttribute(
      "aria-label",
      on ? "Couper le son" : "Activer le son",
    );
  };
  soundButton.hidden = !window.DuelSound;
  if (window.DuelSound) {
    drawSound();
    soundButton.onclick = () => {
      window.DuelSound.setEnabled(!window.DuelSound.enabled);
      drawSound();
    };
  }
  $("#adv-quit").onclick = () => window.location.assign("/?vue=compte");

  async function start() {
    try {
      game = await api();
    } catch (error) {
      return showError(error);
    }
    if (game.started) home();
    else intro();
  }
  start();
})();
