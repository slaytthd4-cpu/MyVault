// Même résolution en entraînement et sur le serveur multijoueur.
function resolveDuelAction(teams, seat, move, guardedSeat, species) {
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
    rivals.shift();
    message += " " + targetName + " est K.O.";
    if (rivals.length) message += " " + species[rivals[0].index][0] + " entre en jeu.";
  }
  return message;
}
if (typeof module !== "undefined") module.exports = resolveDuelAction;
