// Même résolution en entraînement et sur le serveur multijoueur.
function resolveDuelAction(teams, seat, move, guardedSeat, species, deferReplacement = false) {
  const team = teams[seat], rivals = teams[1 - seat];
  const attacker = team[0], target = rivals[0];
  const [name, type, attack] = species[attacker.index];
  if (move === "guard") return name + " se protège.";
  if (move === "swap") {
    team.reverse();
    return species[team[0].index][0] + " entre en jeu.";
  }
  const strong = { Plante: "Eau", Eau: "Feu", Feu: "Plante", Électrik: "Eau" };
  const [targetName, targetType] = species[target.index];
  let power = 14;
  if (move === "type") power = strong[type] === targetType ? 23 : strong[targetType] === type ? 8 : 16;
  const damage = Math.min(target.hp, Math.ceil(power * (guardedSeat === 1 - seat ? 0.3 : 1)));
  let message = name + " utilise " + (move === "charge" ? "Charge" : attack) + " (−" + damage + " PV).";
  target.hp -= damage;
  if (!target.hp) {
    message += " " + targetName + " est K.O.";
    if (!deferReplacement) {
      rivals.shift();
      if (rivals.length) message += " " + species[rivals[0].index][0] + " entre en jeu.";
    }
  }
  return message;
}

function duelPriority(move, species) {
  if (move === "swap") return 6;
  if (move === "guard") return 3;
  return move === "type" ? species[5] : 0;
}

// Un tour complet. Les instantanés permettent de lire chaque action au même rythme sur les deux écrans.
function resolveDuelRound(teams, choices, species, random = Math.random) {
  const active = teams.map(team => species[team[0].index]);
  const priority = choices.map((move, seat) => duelPriority(move, active[seat]));
  const difference = priority[0] - priority[1] || active[0][4] - active[1][4];
  const first = difference === 0 ? (random() < 0.5 ? 0 : 1) : (difference > 0 ? 0 : 1);
  const events = [];
  let protectedSeat = null;

  function record(seat, move, attacker, message, ko = false) {
    events.push({ seat, move, attacker, message, ko, teams: teams.map(team => team.map(f => ({ ...f }))) });
  }

  for (const seat of [first, 1 - first]) {
    const other = 1 - seat;
    const user = teams[seat][0];
    if (!user.hp) continue;
    const move = choices[seat];
    const target = teams[other][0];
    let message;
    if (move === "guard") {
      const streak = user.protectStreak || 0;
      const succeeds = seat === first && (!streak || random() < 0.5 ** streak);
      user.protectStreak = succeeds ? Math.min(streak + 1, 3) : 0;
      if (succeeds) protectedSeat = seat;
      message = species[user.index][0] + (succeeds ? " se protège avec Abri !" : " utilise Abri, mais échoue.");
    } else {
      user.protectStreak = 0;
      if (move !== "swap" && protectedSeat === other) {
        const attack = move === "charge" ? "Charge" : species[user.index][2];
        message = species[user.index][0] + " utilise " + attack + ". " + species[target.index][0] + " se protège !";
      } else {
        message = resolveDuelAction(teams, seat, move, null, species, true);
      }
    }
    record(seat, move, user.index, message, !target.hp);
  }

  for (const [seat, team] of teams.entries()) {
    if (team[0].hp) continue;
    team.shift();
    if (team.length) record(seat, "swap", team[0].index, species[team[0].index][0] + " entre en jeu.");
  }
  return events;
}

if (typeof module !== "undefined") module.exports = { resolveDuelAction, resolveDuelRound };
