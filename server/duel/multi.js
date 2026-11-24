// Le mode solo utilise les mêmes portraits et le même terrain que le duel privé.
let online = false;
let busy = false;
let snapshot = null;
let selected = [];
let pollTimer = 0;
let csrf = "";
let pending = null;
let playbackKey = "";
let playbackPosition = 0;

// Une actualisation sur le même téléphone reprend la lecture du dernier tour.
function renderOnlineTurn(next) {
  const round = next.lastRound;
  if (!round) {
    stopPlayback();
    drawMatch();
    return;
  }
  const key = JSON.stringify([next.id, next.seat, round.turn]);
  if (key !== playbackKey) {
    stopPlayback();
    playbackKey = key;
    playbackPosition = 0;
    try {
      const saved = JSON.parse(sessionStorage.getItem("myvault-duel-playback"));
      if (saved?.key === key && Number.isInteger(saved.position)) playbackPosition = saved.position;
    } catch { /* Stockage facultatif. */ }
  }
  if (roundTimer != null) return;
  if (playbackPosition >= round.events.length) {
    drawMatch();
    return;
  }
  presentRound(round.events, next.seat, next.winner,
    () => syncDuel({ action: "forfeit", id: next.id }), drawMatch, playbackPosition, index => {
      playbackPosition = index + 1;
      try {
        sessionStorage.setItem("myvault-duel-playback", JSON.stringify({ key, position: playbackPosition }));
      } catch { /* La position reste disponible en mémoire. */ }
    });
}

function lobby() {
  online = false;
  stopPlayback();
  clearTimeout(pollTimer);
  mine = [];
  enemy = [];
  screen("Choisis ton mode de jeu.");
  byId("forfeit").hidden = true;
  button("Duel à deux", "Partie privée", () => {
    online = true;
    selected = [];
    snapshot = null;
    screen("Connexion au duel…");
    syncDuel();
  });
  button("Entraînement", "Adversaire simulé", reset);
  button("SoulSilver sur DS", "Combat original · solo", () => location.assign("/api/duel/ds"));
}

function showInvitation(s) {
  if (s.winner !== null || (s.mine && s.enemy)) return;
  if (!s.invitation) {
    button("Inviter mon ami", "Dans MyVault", () => syncDuel({ action: "invite" }));
  } else if (!s.invitation.accepted && (s.invitation.sender ?? 0) === s.seat) {
    byId("dialog").textContent += " Invitation envoyée dans MyVault.";
  }
}

function drawMatch() {
  const s = snapshot;
  mine = s.mine || selected.map(fighter);
  enemy = s.enemy || [];
  const linkCode = new URLSearchParams(location.hash.slice(1)).get("invitation");
  if (linkCode && s.invitation?.code !== linkCode) {
    screen("Cette invitation a expiré.");
    button("Ouvrir l’arène", "Retour", () => {
      history.replaceState(null, "", location.pathname);
      drawMatch();
    });
    return;
  }
  if (s.invitation && s.seat !== (s.invitation.sender ?? 0) && !s.invitation.accepted && s.winner === null) {
    screen("Tu as reçu une invitation pour un duel Pokémon.");
    button("Accepter l’invitation", "Rejoindre le duel", () =>
      syncDuel({ action: "accept", code: s.invitation.code }));
    return;
  }
  if (s.winner !== null) {
    screen(s.log + (s.winner === s.seat ? " Tu remportes le duel !" : " Ton adversaire remporte le duel."));
    button("Revanche", "Nouvelle équipe", () => syncDuel({ action: "rematch" }));
    button("Modes de jeu", "Retour", lobby);
  } else if (!s.mine) {
    screen(selected.length ? "Choisis ton deuxième Pokémon." : "Choisis le Pokémon qui ouvrira le duel à deux.");
    roster.forEach(([name, type], index) => {
      if (!selected.includes(index)) button(name, type, () => {
        if (!selected.length) {
          selected.push(index);
          drawMatch();
        } else syncDuel({ action: "join", team: [selected[0], index] });
      });
    });
  } else if (!s.enemy || s.waiting) {
    screen(!s.enemy ? "Ton équipe est prête. Ton adversaire peut rejoindre le duel depuis son compte." :
      s.rules === "ds" ? "Tour " + s.turn + " · Choix enregistré. En attente de ton adversaire…" :
      (s.log ? s.log + " " : "") + "Tour " + s.turn + " · À ton adversaire de jouer.");
  } else {
    screen((s.log && s.rules !== "ds" ? s.log + " " : "") + "Tour " + s.turn + " · À toi de choisir.");
    const [, type, attack] = roster[mine[0].index];
    const move = choice => {
      screen("Envoi de ton choix…");
      showForfeit(() => syncDuel({ action: "forfeit", id: s.id }));
      syncDuel({ action: "move", id: s.id, move: choice, turn: s.turn });
    };
    button(attack, type, () => move("type"));
    button("Charge", "Normal", () => move("charge"));
    button("Abri", "Défense", () => move("guard"));
    if (mine.length > 1) button("Changer", roster[mine[1].index][0], () => move("swap"));
  }
  if (s.winner === null && s.mine && s.enemy) {
    showForfeit(() => syncDuel({ action: "forfeit", id: s.id }));
  }
  showInvitation(s);
}

async function syncDuel(command) {
  if (!online) return;
  if (busy) {
    if (command && snapshot && (!pending || command.action === "forfeit")) pending = { id: snapshot.id, ...command };
    return;
  }
  busy = true;
  if (command?.action === "forfeit") byId("forfeit").disabled = true;
  clearTimeout(pollTimer);
  try {
    if (command && !csrf) {
      const session = await fetch("/api/auth/session", { cache: "no-store" });
      if (!session.ok) throw new Error();
      csrf = (await session.json()).csrf;
    }
    const options = { cache: "no-store" };
    if (command) {
      options.method = "POST";
      options.headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
      options.body = JSON.stringify({ id: snapshot.id, ...command });
    }
    const response = await fetch("/api/duel/match", options);
    if (response.status === 404 || response.status === 401) {
      online = false;
      stopPlayback();
      screen("Reconnecte-toi à MyVault pour retrouver ton duel.");
      return;
    }
    if (response.status === 403) csrf = "";
    if (!response.ok) throw new Error();
    const next = await response.json();
    if (command?.action === "accept") history.replaceState(null, "", location.pathname + "#partie");
    if (snapshot?.id !== next.id) selected = [];
    if (online && (command || JSON.stringify(next) !== JSON.stringify(snapshot))) {
      if (snapshot?.id === next.id && next.turn > snapshot.turn && next.lastMove) {
        const count = s => (s.mine?.length || 0) + (s.enemy?.length || 0);
        const outcome = next.winner === null ? null : next.winner === next.seat ? "win" : "lose";
        const attacker = snapshot.waiting ? snapshot.enemy : snapshot.mine;
        const attack = roster[attacker?.[0]?.index]?.[2];
        duelSound.action(next.lastMove, count(next) < count(snapshot), outcome, attack);
      }
      snapshot = next;
      if (next.rules === "ds") renderOnlineTurn(next);
      else drawMatch();
    }
  } catch {
    stopPlayback();
    snapshot = null;
    screen("Synchronisation en cours… Ta partie reprendra avec les choix enregistrés.");
  } finally {
    busy = false;
    const queued = pending;
    pending = null;
    if (online && queued && snapshot && (!command || queued.action === "forfeit") && queued.id === snapshot.id && snapshot.winner === null) syncDuel(queued);
    else if (online) pollTimer = setTimeout(syncDuel, document.hidden ? 8000 : 1500);
  }
}
if (location.hash === "#partie" || new URLSearchParams(location.hash.slice(1)).has("invitation")) {
  online = true;
  screen("Connexion au duel…");
  syncDuel();
} else lobby();
