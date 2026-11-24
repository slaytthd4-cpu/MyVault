const byId=id=>document.getElementById(id);
let mine=[],enemy=[];
function fighter(index){return {index,hp:60}}
function paint(id, side) {
  const active = side[0];
  const status = byId(id);
  const player = id === "p";
  const image = byId(player ? "hero" : "foe");
  status.hidden = image.hidden = !active;
  if (!active) {
    delete image.dataset.fighter;
    return;
  }
  const [name, , , key] = roster[active.index];
  image.src = "/assets/duel/" + (player ? "back-" : "front-") + key + ".png";
  image.alt = name;
  if (image.dataset.fighter === key && active.hp < Number(image.dataset.hp) &&
      typeof image.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const offset = player ? "-5px" : "5px";
    image.animate([{ transform: "none" }, { transform: "translateX(" + offset + ")" },
      { transform: "none" }], { duration: 180, easing: "ease-out" });
  }
  image.dataset.fighter = key;
  image.dataset.hp = active.hp;
  status.dataset.health = active.hp <= 12 ? "low" : active.hp <= 30 ? "half" : "full";
  status.innerHTML = name + '<label>PV <progress max="60" value="' + active.hp +
    '"></progress></label><span>' + active.hp + ' / 60 PV</span>';
}
let roundTimer;
function stopPlayback() {
  clearTimeout(roundTimer);
  roundTimer = null;
}

function presentRound(events, seat, winner, forfeit, complete, startAt = 0, onEvent = () => {}) {
  stopPlayback();
  function show(index) {
    if (index >= events.length) {
      roundTimer = null;
      complete();
      return;
    }
    const event = events[index];
    mine = event.teams[seat];
    enemy = event.teams[1 - seat];
    screen(event.message);
    if (winner === null) showForfeit(forfeit);
    const outcome = index === events.length - 1 && winner !== null ? (winner === seat ? "win" : "lose") : null;
    duelSound.action(event.move, event.ko, outcome, roster[event.attacker][2]);
    onEvent(index);
    roundTimer = setTimeout(() => show(index + 1), 1400);
  }
  show(startAt);
}
function showForfeit(onConfirm) {
  const control = byId("forfeit");
  control.textContent = "Abandonner le combat";
  control.hidden = false;
  control.onclick = () => {
    if (window.confirm("Abandonner ce combat et donner la victoire à ton adversaire ?")) onConfirm();
  };
}
function forfeitTraining() {
  stopPlayback();
  screen("Tu as abandonné. Le rival remporte le duel.");
  button("Revanche", "Nouvelle équipe", reset);
  button("Modes de jeu", "Retour", lobby);
}
function screen(message) {
  const exit = byId("forfeit");
  exit.hidden = false;
  exit.disabled = false;
  exit.textContent = "Quitter l’arène";
  exit.onclick = () => location.assign("/");
  paint("p", mine);
  paint("e", enemy);
  byId("dialog").textContent = message;
  byId("actions").replaceChildren();
}
function button(label, detail, action) {
  const el = document.createElement("button");
  const pokemon = roster.find(entry => entry[0] === label);
  const symbols = { Plante: "❧", Eau: "≈", Feu: "♨", Électrik: "ϟ", Normal: "✦", Spectre: "☾", Défense: "⬟", Changer: "⇄" };
  el.type = "button";
  el.dataset.tone = label === "Changer" ? label : detail;
  const emblem = document.createElement("span");
  emblem.className = "emblem";
  emblem.setAttribute("aria-hidden", "true");
  if (pokemon) {
    const portrait = document.createElement("img");
    portrait.src = "/assets/binder-anim-" + pokemon[3] + ".gif";
    portrait.alt = "";
    emblem.append(portrait);
  } else emblem.textContent = symbols[el.dataset.tone] || "◈";
  const caption = document.createElement("span");
  caption.textContent = label;
  const tag = document.createElement("b");
  tag.textContent = detail;
  el.append(emblem, caption, tag);
  el.onclick = () => { duelSound.play("select"); action(); };
  byId("actions").append(el);
}
function select(){
 screen(mine.length?'Choisis ton deuxième Pokémon.':'Choisis le Pokémon qui ouvrira le duel.');
 roster.forEach(([name,type],i)=>{if(!mine.some(f=>f.index===i))button(name,type,()=>{
 mine.push(fighter(i));if(mine.length===1)return select();
 const pool=roster.map((_,i)=>i).filter(i=>!mine.some(f=>f.index===i));
 for(let j=0;j<2;j++)enemy.push(fighter(pool.splice(Math.floor(Math.random()*pool.length),1)[0]));
 menu('Le duel commence !');})});
}
function menu(msg){
 screen(msg);showForfeit(forfeitTraining);const [name,type,move]=roster[mine[0].index];
 button(move,type,()=>play('type'));button('Charge','Normal',()=>play('charge'));button('Abri','Défense',()=>play('guard'));
 if(mine.length>1)button('Changer',roster[mine[1].index][0],()=>play('swap'));
}
function finished(message) {
  if (mine.length && enemy.length) return false;
  screen(message + (mine.length ? " Tu remportes le duel !" : " Le rival remporte le duel."));
  button("Revanche", "Nouvelle équipe", reset);
  return true;
}

function play(move) {
  const teams = [mine, enemy];
  const rivalMove = Math.random() < 0.7 ? "type" : "charge";
  const events = resolveDuelRound(teams, [move, rivalMove], roster);
  const defeated = teams.findIndex(team => !team.length);
  const winner = defeated < 0 ? null : 1 - defeated;
  presentRound(events, 0, winner, forfeitTraining, () => {
    [mine, enemy] = teams;
    if (!finished(events.at(-1).message)) menu("Que doit faire " + roster[mine[0].index][0] + " ?");
  });
}
function reset(){stopPlayback();mine=[];enemy=[];select()}
