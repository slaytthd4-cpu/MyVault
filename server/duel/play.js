const byId=id=>document.getElementById(id);
let mine=[],enemy=[];
function fighter(index){return {index,hp:60}}
function paint(id,side){
 const f=side[0];const status=byId(id),img=byId(id==='p'?'hero':'foe');
 status.hidden=img.hidden=!f;
 if(!f)return;
 const [name,,,key]=roster[f.index];img.src="/assets/binder-anim-"+key+".gif";img.alt=name;
 status.innerHTML=name+'<progress max="60" value="'+f.hp+'"></progress><span>'+f.hp+' / 60 PV</span>';
}
function screen(message){paint('p',mine);paint('e',enemy);byId('dialog').textContent=message;byId('actions').replaceChildren()}
function button(label,detail,action){const el=document.createElement('button');el.textContent=label;const tag=document.createElement('b');tag.textContent=detail;el.append(tag);el.onclick=action;byId('actions').append(el)}
function select(){
 screen(mine.length?'Choisis ton deuxième Pokémon.':'Choisis le Pokémon qui ouvrira le duel.');
 roster.forEach(([name,type],i)=>{if(!mine.some(f=>f.index===i))button(name,type,()=>{
 mine.push(fighter(i));if(mine.length===1)return select();
 const pool=roster.map((_,i)=>i).filter(i=>!mine.some(f=>f.index===i));
 for(let j=0;j<2;j++)enemy.push(fighter(pool.splice(Math.floor(Math.random()*pool.length),1)[0]));
 menu('Le duel commence !');})});
}
function menu(msg){
 screen(msg);const [name,type,move]=roster[mine[0].index];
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
  const result = resolveDuelAction(teams, 0, move, null, roster);
  if (finished(result)) return;
  screen(result + " Au tour du rival…");
  setTimeout(() => {
    const reply = Math.random() < 0.7 ? "type" : "charge";
    const message = resolveDuelAction(teams, 1, reply, move === "guard" ? 0 : null, roster);
    if (!finished(message)) menu(message + " À toi de jouer.");
  }, 1400);
}
function reset(){mine=[];enemy=[];select()}
