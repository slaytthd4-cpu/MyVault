// Le mode solo utilise les mêmes portraits et le même terrain que le duel privé.
let online = false;
let busy = false;
let snapshot = null;
let selected = [];
let pollTimer = 0;
let csrf = "";
let pending = null;

function lobby() {
  online = false;
  clearTimeout(pollTimer);
  mine = [];
  enemy = [];
  screen("Choisis ton mode de jeu.");
  button("Duel à deux", "Partie privée", () => {
    online = true;
    selected = [];
    snapshot = null;
    syncDuel();
  });
  button("Entraînement", "Adversaire simulé", reset);
}

function invitationLink(code) {
  return new URL("/connexion#duel=" + code, location.origin).href;
}

function showInvitation(s) {
  if (s.seat !== 0 || s.opponentReady || s.winner !== null) return;
  if (!s.invitation) {
    button("Inviter mon adversaire", "Duel privé", () => syncDuel({ action: "invite" }));
    return;
  }
  if (s.invitation.accepted) return;
  const link = invitationLink(s.invitation.code);
  button("Partager l’invitation", "Envoyer le lien", async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Duel MyVault", url: link });
      else {
        await navigator.clipboard.writeText(link);
        byId("dialog").textContent = "Lien d’invitation copié.";
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = link;
      input.setAttribute("aria-label", "Lien d’invitation à copier");
      byId("actions").append(input);
      input.select();
    }
  });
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
  if (s.seat === 1 && s.invitation && !s.invitation.accepted && s.winner === null) {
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
      (s.log ? s.log + " " : "") + "Tour " + s.turn + " · À ton adversaire de jouer.");
  } else {
    screen((s.log ? s.log + " " : "") + "Tour " + s.turn + " · À toi de choisir.");
    const [, type, attack] = roster[mine[0].index];
    const move = choice => syncDuel({ action: "move", move: choice, turn: s.turn });
    button(attack, type, () => move("type"));
    button("Charge", "Normal", () => move("charge"));
    button("Abri", "Défense", () => move("guard"));
    if (mine.length > 1) button("Changer", roster[mine[1].index][0], () => move("swap"));
  }
  showInvitation(s);
}

async function syncDuel(command) {
  if (!online) return;
  if (busy) {
    if (command && snapshot && !pending) pending = { id: snapshot.id, ...command };
    return;
  }
  busy = true;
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
      screen("Reconnecte-toi à MyVault pour retrouver ton duel.");
      return;
    }
    if (response.status === 403) csrf = "";
    if (!response.ok) throw new Error();
    const next = await response.json();
    if (command?.action === "accept") history.replaceState(null, "", location.pathname + "#partie");
    if (snapshot?.id !== next.id) selected = [];
    if (online && (command || JSON.stringify(next) !== JSON.stringify(snapshot))) {
      snapshot = next;
      drawMatch();
    }
  } catch {
    snapshot = null;
    screen("Synchronisation en cours… Ta partie reprendra avec les choix enregistrés.");
  } finally {
    busy = false;
    const queued = pending;
    pending = null;
    if (online && queued && snapshot && !command) syncDuel(queued);
    else if (online) pollTimer = setTimeout(syncDuel, document.hidden ? 8000 : 1500);
  }
}
if (location.hash === "#partie" || new URLSearchParams(location.hash.slice(1)).has("invitation")) {
  online = true;
  syncDuel();
} else lobby();
