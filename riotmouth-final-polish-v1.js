/* Riot Mouth: Barroom Brawl — V13.0 final gameplay polish.
 * Additive patch for V12.9 + festival sky. No asset, save or soundtrack edits.
 */
(function(){
'use strict';
if(window.RMFinalPolish)return;
const KEY='riotmouth-display-v1', MODES=['auto','smooth','battery'];
const campaign=()=>!showPreviewSession&&!SHOW_LAYOUT_TEST&&!trainingMode&&!window.RMSurvival?.active()&&!window.RMBossRush?.active();
const regular=[[.86,.88,.90,.92,.93,.94,.94],[.94,.96,.98,1,1,1,.98],[1,1,1,1,1,1,1]];
const bosses=[[.90,.90,.90,.92,.92,.92,.88],[.95,.96,.97,1,1,1,.93],[1,1,1,1,1,1,.97]];
const damage=[[.86,.88,.90,.92,.92,.94,.94],[.92,.95,.98,1,1,1,.96],[1,1,1,1,1,1,1]];
const healthScale=(l,d,b)=>((b?bosses:regular)[d]||regular[1])[l]??1;
const damageScale=(l,d)=>(damage[d]||damage[1])[l]??1;
const baseAdd=addEnemy,baseHit=takeBarHit,basePickups=makeRoomPickups;
addEnemy=function(){
 const count=enemies.length, result=baseAdd.apply(this,arguments);
 if(campaign())for(let i=count;i<enemies.length;i++){
  const e=enemies[i];if(e.max>0&&e.hp===e.max){
   e.hp=e.max=Math.max(1,e.max*healthScale(level,difficulty,e.boss||e.mini));
  }
 }
 return result;
};
takeBarHit=function(e,amount,kind){
 return baseHit.call(this,e,campaign()&&Number.isFinite(amount)?amount*damageScale(level,difficulty):amount,kind);
};
makeRoomPickups=function(){
 const items=basePickups.apply(this,arguments);
 // Extra recovery is earned by collecting a real pickup, never free healing.
 if(campaign()&&difficulty===0&&!TEST_INFINITE_HEALTH&&teamHP.reduce((a,b)=>a+b,0)<260&&items.filter(a=>a.kind<2).length<2){
  const x=(wave-1)*STEP, extra=chooseHealthPickup(x+200,x+785,items);
  if(extra)items.push(extra);
 }
 return items;
};
// Short input grace near the end of an attack/cooldown, without changing
// dodge invulnerability, recovery, attack timings, or movement speed.
const GRACE=.13;
let jumpUntil=-1,dodgeUntil=-1,owner=null,member=-1;
const dropQueue=()=>{jumpUntil=dodgeUntil=-1;owner=null;member=-1;};
const baseClear=clearCombatInput, baseDefense=stepCombatDefense;
clearCombatInput=function(){dropQueue();return baseClear.apply(this,arguments);};
stepCombatDefense=function(d,dx,dy){
 if(!playing||!p||!combatMode())return baseDefense.apply(this,arguments);
 if(owner!==p||member!==fighter){dropQueue();owner=p;member=fighter;}
 if(p.knockTime>0||p.j>0||p.dodgeTimer>0){jumpUntil=dodgeUntil=-1;return baseDefense.apply(this,arguments);}
 if(dodgeUntil<t)dodgeUntil=-1;
 if(jumpUntil<t)jumpUntil=-1;
 if(combatDodge){
  jumpUntil=-1;dodgeUntil=-1;
  if(p.at<=.18+GRACE&&p.dodgeCooldown<=GRACE&&(p.at>.18||p.dodgeCooldown>d)){
   dodgeUntil=t+GRACE;combatDodge=false;
  }
 }
 if(combatJump){
  jumpUntil=-1;
  if(dodgeUntil>=t||combatDodge){combatJump=false;}
  else if(!keys.block&&p.at>0&&p.at<=GRACE){jumpUntil=t+GRACE;combatJump=false;}
 }
 if(dodgeUntil>=t&&p.at<=.18&&p.dodgeCooldown<=d){
  combatDodge=true;dodgeUntil=jumpUntil=-1;
 }
 if(keys.block)jumpUntil=-1;
 if(jumpUntil>=t&&p.at<=0&&!combatDodge){combatJump=true;jumpUntil=-1;}
 return baseDefense.apply(this,arguments);
};
// Render cadence is independent of the original fixed/variable simulation
// steps. Menu, pause and explicit redraws always remain immediate.
let mode='auto';
try{const saved=localStorage.getItem(KEY);if(MODES.includes(saved))mode=saved;}catch(_){}
let autoHz=60,slowMs=0,fastMs=0,average=0,lastFrame=null,deadline=null,
    inFrame=false,renderAllowed=true,frameDrawn=false,nowFrame=0,rendered=0,skipped=0;
const targetHz=()=>mode==='battery'?30:mode==='smooth'?60:autoHz;
function resetCadence(){autoHz=60;slowMs=fastMs=average=0;lastFrame=deadline=null;}
function advance(now){
 if(lastFrame===null||now<=lastFrame||now-lastFrame>350){
  resetCadence();lastFrame=now;return;
 }
 const dt=now-lastFrame;lastFrame=now;
 if(mode!=='auto')return;
 average=average?average+(dt-average)*.08:dt;
 if(autoHz===60){
  slowMs=average>27?slowMs+dt:0;
  if(slowMs>=1500){autoHz=30;deadline=null;slowMs=fastMs=0;}
 }else{
  fastMs=average<20?fastMs+dt:0;
  if(fastMs>=4000){autoHz=60;deadline=null;slowMs=fastMs=0;}
 }
}
function allowFrame(now){
 const interval=1000/targetHz();
 if(deadline===null){deadline=now+interval;return true;}
 if(now<deadline-.8)return false;
 deadline+=interval;
 if(deadline<=now)deadline=now+interval;
 return true;
}
const baseLoop=loop,baseDraw=draw,baseForeground=nearForeground;
loop=function(now){
 inFrame=true;nowFrame=now;frameDrawn=false;
 const active=playing&&!paused&&!helpOpen&&!cinemaDone;
 if(active){advance(now);renderAllowed=allowFrame(now);}
 else{resetCadence();renderAllowed=true;}
 try{return baseLoop.apply(this,arguments);}
 finally{inFrame=false;}
};
// The low-health label uses the existing finite-mode HUD gap. Incoming
// markers only appear when a live, entering enemy is genuinely offscreen.
function feedback(){
 if(!playing||!p||SHOW_LAYOUT_TEST)return;
 g.save();
 if(!TEST_INFINITE_HEALTH&&p.hp>0&&p.hp<=25&&teamHP.some((hp,i)=>i!==fighter&&hp>0)){
  g.lineWidth=2;g.strokeStyle='#ff945e';g.strokeRect(18,38,204,16);
  g.fillStyle='#ffae76';g.textAlign='left';g.font='bold 13px Arial';g.fillText('TAG OUT',230,50,100);
 }
 if(!trainingMode){
  let left=0,right=0;
  for(const e of enemies){if(e.hp>0&&e.enter){
   if(e.x<cam-12)left++;else if(e.x>cam+972)right++;
  }}
  for(const [count,side] of [[left,-1],[right,1]]){
   if(!count)continue;
   const x=side<0?12:948,y=258;
   g.fillStyle='#21141be8';g.fillRect(side<0?x:x-31,y-16,31,34);
   g.strokeStyle='#bf8e54';g.lineWidth=1.5;g.strokeRect(side<0?x:x-31,y-16,31,34);
   g.fillStyle='#ffd18a';g.font='bold 17px Arial';g.textAlign='center';
   g.fillText(side<0?'‹':'›',x-side*15.5,y-1);
   g.font='bold 10px Arial';g.fillText(String(count),x-side*15.5,y+12);
  }
 }
 g.restore();
}
draw=function(){
 if(inFrame&&playing&&!renderAllowed){skipped++;return;}
 const result=baseDraw.apply(this,arguments);
 if(inFrame){rendered++;frameDrawn=true;}
 feedback();return result;
};
nearForeground=function(){
 // Level 1 foreground paints directly over the canvas. Never paint it onto
 // a skipped frame, which would accumulate transparent foreground lights.
 if(inFrame&&!frameDrawn)return;
 return baseForeground.apply(this,arguments);
};
let button=null,note=null;
function updateDisplay(){
 if(button)button.textContent='DISPLAY: '+mode.toUpperCase();
 if(note)note.textContent=mode==='auto'?'Adapts between 60 and 30 FPS.':mode==='smooth'?'Targets 60 FPS.':'Targets 30 FPS to reduce rendering load.';
}
function setQuality(value){
 if(!MODES.includes(value))return false;
 mode=value;resetCadence();try{localStorage.setItem(KEY,value);}catch(_){}
 updateDisplay();return true;
}
const card=document.querySelector('#pausePanel .rmPauseCard');
if(card){
 const section=document.createElement('div');section.id='rmDisplaySettings';
 const heading=document.createElement('h3');heading.textContent='DISPLAY';
 const row=document.createElement('div');row.className='rmPauseActions';
 button=document.createElement('button');button.id='rmDisplayMode';button.type='button';
 button.onclick=()=>setQuality(MODES[(MODES.indexOf(mode)+1)%MODES.length]);
 note=document.createElement('p');note.className='rmNote';note.style.marginBottom='8px';
 row.appendChild(button);section.append(heading,row,note);card.appendChild(section);updateDisplay();
}
function recoverInput(){if(playing)clearKeys();else dropQueue();resetCadence();}
window.addEventListener('pagehide',recoverInput);
window.addEventListener('orientationchange',recoverInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)recoverInput();else resetCadence();});
window.RMFinalPolish=Object.freeze({version:'1.0',setQuality,quality:()=>mode,
 stats:()=>({mode,target:targetHz(),rendered,skipped}),healthScale,damageScale});
})();
