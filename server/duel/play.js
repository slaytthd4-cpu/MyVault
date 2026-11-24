
const roster=[
 ['Bulbizarre','Plante','Fouet Lianes','bulbasaur'],['Salamèche','Feu','Flammèche','charmander'],['Carapuce','Eau','Pistolet à O','squirtle'],
 ['Pikachu','Électrik','Éclair','pikachu'],['Évoli','Normal','Vive-Attaque','eevee'],['Ectoplasma','Spectre','Léchouille','gengar']
];
const byId=id=>document.getElementById(id);
let mine=[],enemy=[],turn=1;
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
const strong={Plante:'Eau',Eau:'Feu',Feu:'Plante',Électrik:'Eau'};
function menu(msg){
 screen(msg);const [name,type,move]=roster[mine[0].index];
 button(move,type,()=>play('type'));button('Charge','Normal',()=>play('charge'));button('Abri','Défense',()=>play('guard'));
 if(mine.length>1)button('Changer',roster[mine[1].index][0],()=>play('swap'));
}
function hit(source,target,move,guard,notes){
 const [name,type,attack]=roster[source.index],t=roster[target.index][1];
 const effective=move==='type'&&strong[type]===t;
 const resisted=move==='type'&&strong[t]===type;
 const damage=Math.ceil((move==='charge'?14:effective?23:resisted?8:16)*(guard?.3:1));
 target.hp=Math.max(0,target.hp-damage);
 notes.push(name+' utilise '+(move==='charge'?'Charge':attack)+' (−'+damage+' PV).');
}
function play(move){
 const notes=[];const rivalMove=Math.random()<.7?'type':'charge';
 if(move==='swap'){mine.reverse();notes.push('Tu envoies '+roster[mine[0].index][0]+'.')}
 if(move==='guard')notes.push('Ton Pokémon se protège.');
 const playerActs=()=>{if(move==='type'||move==='charge')hit(mine[0],enemy[0],move,false,notes)};
 const foeActs=()=>hit(enemy[0],mine[0],rivalMove,move==='guard',notes);
 if(turn%2){playerActs();if(enemy[0].hp)foeActs()}else{foeActs();if(mine[0].hp)playerActs()}
 for(const side of [mine,enemy])if(!side[0].hp){notes.push(roster[side[0].index][0]+' est K.O.');side.shift()}
 turn++;
 if(mine.length&&enemy.length)return menu(notes.join(' '));
 screen(notes.join(' ')+(mine.length?' Tu remportes le duel !':' Le rival remporte le duel.'));
 button('Revanche','Nouvelle équipe',reset);
}
function reset(){mine=[];enemy=[];turn=1;select()}reset();
