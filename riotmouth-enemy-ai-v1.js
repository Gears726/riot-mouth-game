/* Riot Mouth V12.6: coordinated enemies and difficulty pacing.
   Enhances movement and attack scheduling. Original combat states, collision,
   damage, sprites, KO, cinematics, controls and campaign remain authoritative. */
(function(){
'use strict';
if(window.RMEnemyAI)return;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),sgn=x=>Math.sign(x)||1;
const meta=new WeakMap();
let serial=0, frame=null, clock=0, roomKey='', lastStart=-100;
// [movement speed, preferred fighting range, tactical style, initiation range]
// Preserve each type's original combat brain and animation. Speed values
// complement the existing roles rather than replacing its actual attacks.
const roles=[
 [[91,70,'brawler',115],[136,80,'flanker',126],[67,82,'heavy',118]],
 [[91,75,'guard',100],[141,78,'flanker',100],[74,98,'charger',250],[105,117,'reach',145],[72,98,'heavy',250]],
 [[110,68,'brawler',85],[83,82,'guard',100],[155,65,'flanker',80],[70,103,'heavy',210],[116,88,'charger',210]],
 [[86,85,'charger',210],[139,73,'flanker',90],[145,67,'skirmisher',85],[87,101,'reach',120],[69,119,'heavy',210]],
 [[88,84,'guard',105],[175,92,'charger',220],[135,73,'skirmisher',95],[77,85,'brawler',100],[69,108,'heavy',125]],
 [[150,62,'flanker',76],[88,74,'guard',88],[140,84,'reach',100],[72,90,'heavy',105],[125,70,'skirmisher',82]],
 [[91,67,'guard',84],[155,60,'flanker',76],[124,70,'skirmisher',87],[75,80,'heavy',96],[143,76,'charger',94]]
];
const style=(e)=>roles[level]?.[e.type]||roles[0][0];
const live=e=>e&&e.hp>0&&!e.enter&&!e.down;
const regular=e=>live(e)&&!e.boss&&!e.mini;
function info(e){
 let m=meta.get(e);
 if(!m){m={id:++serial,last:-100,flank:0,flankLane:0,flankUntil:0,group:'idle',gx:e.x,gy:e.y};meta.set(e,m);}
 return m;
}
function role(e){return style(e)[2];}
function active(e){
 return !!(e.swing>0||e.barWind>0||e.lotWind>0||e.lotDash>0||e.lotFollow>0||
 e.gWind>0||e.gNext>0||e.gRush>0||e.sCombatWind>0||e.sCombatNext>0||e.sCombatRush>0||
 e.fWind>0||e.fDash>0||e.cWind>0||e.wind>0||e.charge>0||e.comboLeft>0||e.chain>0||
 e.showState==='wind'||e.showState==='active'||e.rcState==='wind'||e.rcState==='active'||
 e.wbState==='wind'||e.wbState==='active'||e.exState==='wind'||e.exState==='active');
}
function resting(e){
 return !!(e.hit>0||e.barRecover>0||e.lotGuard>0||e.lotRecover>0||e.gGuard>0||e.gRecover>0||
 e.sCombatGuard>0||e.sCombatRecover>0||e.fGuard>0||e.fRecover>0||e.cRecover>0||e.cEvade>0||
 e.showState==='guard'||e.showState==='recover');
}
function lock(e){return active(e)||resting(e);}
function readyToStart(e){
 if(level===1)return (e.lotSkill??1)<=.035;
 return (e.cd??0)<=.035;
}
function limits(){
 // Early levels give the player room to learn. Hard ramps up only in later
 // chapters; a single committed attack always finishes in the original AI.
 const hard=difficulty===2, easy=difficulty===0;
 return {cap:easy?1:hard&&level>=4&&wave>=3?3:level===0&&!hard?1:2,
  gap:easy?.50:hard?.23:level<=1?.36:.30, speed:(easy?.90:hard?1.055:1)};
}
const roomBounds=()=>[(wave-1)*STEP+55,Math.min(5045,(wave-1)*STEP+905)];
function laneAt(x,y){return safeFeet(x,y);}
function feasibleLane(side,x,amount){
 const yy=laneAt(x,p.y+side*amount);
 return {dir:side,y:yy,depth:Math.abs(yy-p.y)};
}
function betterLane(x,prefer,amount){
 const a=feasibleLane(prefer,x,amount),b=feasibleLane(-prefer,x,amount);
 return a.depth>=Math.min(43,amount*.73)||a.depth>=b.depth?a:b;
}
function sideOf(e){return Math.abs(e.x-p.x)<8?(e.entrySide===-1?-1:1):sgn(e.x-p.x);}
function closeEnough(e){
 const range=style(e)[3],dx=Math.abs(e.x-p.x),dy=Math.abs(e.y-p.y);
 return dx<range+4&&dy<38;
}
function elapsed(e){return Math.min(6,Math.max(0,clock-info(e).last));}
function rank(e){
 const [speed,reach,kind]=style(e);
 const dx=Math.abs(p.x-e.x),dy=Math.abs(p.y-e.y);
 return dx*.74+dy*1.65+Math.max(0,(e.cd||0))*12
   +(level===1?Math.max(0,e.lotSkill||0)*15:0)-elapsed(e)*12
   -(kind==='flanker'?8:0)-(speed-90)*.05;
}
function newPlan(){
 if(!frame||frame.built)return frame;
 frame.built=true;
 if(trainingMode||!p||!playing)return frame;
 const list=enemies.filter(regular);
 frame.list=list;
 // The original solo AI and practice dummy remain as authored.
 if(list.length<2)return frame;
 frame.enabled=true;
 const [lo,hi]=roomBounds(), lim=limits();
 frame.cap=lim.cap;frame.speed=lim.speed;frame.gap=lim.gap;
 const major=enemies.some(e=>live(e)&&(e.boss||e.mini)&&active(e));
 if(major)frame.cap=Math.max(1,frame.cap-1);
 // Stable groups with at most one flanker crossing the player's lane.
 const sides={[-1]:[],[1]:[]};
 for(const e of list){
   const m=info(e),actual=sideOf(e);
   if(m.flank&&(actual===m.flank&&Math.abs(e.x-p.x)>65||clock>m.flankUntil))m.flank=0;
   if(m.flank&&(p.x+m.flank*125<lo||p.x+m.flank*125>hi))m.flank=0;
   sides[actual].push(e);
 }
 if(list.length>=3&&!list.some(e=>info(e).flank)){
   const from=sides[1].length>=sides[-1].length?1:-1,to=-from;
   // Cross only when the destination and an outside lane are reachable.
   if(sides[from].length>=3&&sides[to].length<=1&&p.x+to*140>=lo&&p.x+to*140<=hi){
     const options=sides[from].filter(e=>!lock(e)&&Math.abs(e.x-p.x)<290&&(role(e)==='flanker'||role(e)==='skirmisher'||role(e)==='charger'));
     options.sort((a,b)=>style(b)[0]-style(a)[0]||Math.abs(a.x-p.x)-Math.abs(b.x-p.x));
     const e=options[0];
     if(e){
       const m=info(e),l=betterLane(p.x,((m.id%2)?1:-1),66);
       if(l.depth>=43){m.flank=to;m.flankLane=l.dir;m.flankUntil=clock+3.2;}
     }
   }
 }
 // Select one front position on each side, favoring ready enemies and
 // those that have waited. A recovery animation does not monopolize a slot.
 const lead=new Set();
 for(const s of [-1,1]){
   const group=sides[s].filter(e=>!info(e).flank);
   group.sort((a,b)=>rank(a)-rank(b)||info(a).id-info(b).id);
   const front=group.find(e=>!lock(e)&&readyToStart(e))||
     group.find(e=>!lock(e))||group[0];
   if(front)lead.add(front);
 }
 const committed=list.filter(e=>active(e)&&e.hit<=0);
 frame.committed=committed.length;
 const candidates=list.filter(e=>!lock(e)&&!info(e).flank&&readyToStart(e)&&closeEnough(e));
 candidates.sort((a,b)=>(lead.has(a)?-20:0)-(lead.has(b)?-20:0)+rank(a)-rank(b)||info(a).id-info(b).id);
 // Prevent same-lane simultaneous windups, even when difficulty allows two.
 let occupied=new Set(committed.map(sideOf));
 for(const e of candidates){
   if(frame.allowed.size+frame.committed>=frame.cap)break;
   const s=sideOf(e);
   if(occupied.has(s)&&frame.cap<3)continue;
   frame.allowed.add(e);occupied.add(s);
 }
 for(const s of [-1,1]){
   const group=sides[s].slice().sort((a,b)=>info(a).id-info(b).id);
   let n=0;
   for(const e of group){
     const m=info(e),[speed,reach,kind]=style(e);
     if(m.flank){
       const lane=betterLane(p.x,m.flankLane,66);
       if(lane.depth<38){m.flank=0;}
       else {
         m.group='flank';m.gy=lane.y;
         // Move around, never directly through, the player.
         m.gx=Math.abs(e.y-lane.y)>17&&Math.abs(e.x-p.x)<140?e.x:clamp(p.x+m.flank*(reach+22),lo,hi);
         continue;
       }
     }
     if(lead.has(e)||frame.allowed.has(e)){
       m.group='lead';m.gx=clamp(p.x+s*reach,lo,hi);m.gy=laneAt(m.gx,p.y);
     }else{
       const slot=n++;
       const offset=(slot%2?1:-1)*(52+Math.floor(slot/2)*17);
       // Fixed, staggered support slots: different x positions even when
       // the foreground wall forces both rows onto the same depth lane.
       const sx=clamp(p.x+s*(156+slot*48),lo,hi);
       const l=betterLane(sx,sgn(offset),Math.abs(offset));
       m.group='support';m.gx=sx;m.gy=l.y;
       if(Math.abs(m.gy-p.y)<26)m.gx=clamp(p.x+s*(173+slot*53),lo,hi);
     }
   }
 }
 return frame;
}
function approach(e,d,m){
 const [speed,reach,kind]=style(e), [lo,hi]=roomBounds();
 let sx=m.gx-e.x,sy=m.gy-e.y;
 const pace=speed*frame.speed*(m.group==='support'?.86:m.group==='flank'?1.1:1);
 // Occupied support positions must not pull enemies out of a room. Don't
 // retreat just because a player enters the lead enemy's attack range.
 if(m.group==='lead'&&sideOf(e)*(m.gx-e.x)>0&&Math.abs(e.x-p.x)<reach+5)sx=0;
 let nx=clamp(e.x+sgn(sx)*Math.min(Math.max(0,Math.abs(sx)-4),pace*d),lo,hi);
 let ny=laneAt(e.x,e.y+sgn(sy)*Math.min(Math.max(0,Math.abs(sy)-4),pace*.78*d));
 // Respect back/foreground limits and the game's real prop collision.
 let q;
 if(level===0){
   const needsDepth=barMin(nx)>ny||barMax(nx)<ny;
   if(needsDepth)ny=barFeet(e.x,ny+sgn(barFeet(nx,ny)-ny)*Math.min(Math.abs(barFeet(nx,ny)-ny),pace*d));
   q=barStep(e.x,e.y,nx,ny);
 }else{
   nx=walkX(e.x,nx,e.y);
   q=lotStep(e.x,e.y,nx,ny);
 }
 // Alternate depth when a parking prop blocks horizontal movement.
 if((level===1||level===2||level===5||level===6)&&Math.abs(q[0]-e.x)<.02&&Math.abs(sx)>20){
   const l=betterLane(e.x,sy?sgn(sy):m.id%2?1:-1,56);
   const alt=laneAt(e.x,e.y+sgn(l.y-e.y)*Math.min(Math.abs(l.y-e.y),pace*.7*d));
   const r=lotStep(e.x,e.y,e.x,alt);if(Math.abs(r[1]-e.y)>.01)q=r;
 }
 e.x=q[0];e.y=laneAt(e.x,q[1]);
 if(level===6&&Math.abs(p.x-e.x)>24)e.showFace=sgn(p.x-e.x);
}
function markStart(e){
 const m=info(e);m.last=clock;lastStart=clock;frame.started++;
 // Stagger transitions into a fresh windup. Never rescale an ongoing combo
 // or a telegraph that an incoming attack has already interrupted.
 const factor=difficulty===0?1.12:difficulty===2?.94:level<=1?1.035:1;
 const fields=['barWind','lotWind','gWind','sCombatWind','fWind','cWind'];
 for(const k of fields)if(e[k]>0){e[k]=Math.max(.18,e[k]*factor);if(k==='barWind')e.barWindTotal=e[k];}
 if(e.showState==='wind')e.showDuration=Math.max(.18,e.showDuration*factor);
}
function coordinated(base,e,d,args){
 if(!frame||trainingMode||e.boss||e.mini)return base.apply(null,args);
 const f=newPlan();
 if(!f.enabled)return base.apply(null,args);
 // Run original timers, attacks, guards, recovery, dodge and combo followups.
 if(active(e))return base.apply(null,args);
 if(resting(e)){
   // A recovery timer can expire inside the original routine and fall
   // straight through into a new attack. Gate that one transition too.
   const oldCd=e.cd,oldSkill=e.lotSkill,hold=10000;
   e.cd=hold;if(level===1)e.lotSkill=hold;
   const result=base.apply(null,args);
   if(e.cd>hold-2)e.cd=oldCd;
   if(level===1&&e.lotSkill>hold-2)e.lotSkill=(oldSkill??(1.1+e.type*.23))-d;
   // Prevent the generic fallback strike when a regular's recovery ends.
   return result===false?true:result;
 }
 const m=info(e);
 // Lot AI has an independent skill timer, Chicago has a dodge timer.
 // When not invoking those brains, advance their idle clocks without
 // triggering a new attack.
 if(level===1&&e.lotSkill===undefined)e.lotSkill=1.1+e.type*.23;
 const may=f.allowed.has(e)&&f.committed+f.started<f.cap&&clock-lastStart>=f.gap;
 if(may){
   const before=active(e),turnBefore=(e.barTurn||0)+(e.lotTurn||0)+(e.gTurn||0)+(e.sCombatTurn||0)+(e.fTurn||0)+(e.showTurn||0);
   const result=base.apply(null,args);
   const turnAfter=(e.barTurn||0)+(e.lotTurn||0)+(e.gTurn||0)+(e.sCombatTurn||0)+(e.fTurn||0)+(e.showTurn||0);
   if(!before&&active(e))markStart(e);
   if(result!==false||active(e)||resting(e)||turnBefore!==turnAfter)return result;
   // Lot/gas/shop return false when no unique move was selected; suppress the
   // old untelegraphed fallback hit and instead approach the assigned slot.
 }else{
   if(level===1)e.lotSkill=Math.max(-.02,e.lotSkill-d);
   if(level===5)e.cDodge=Math.max(0,(e.cDodge||0)-d);
 }
 approach(e,d,m);
 return true;
}
const baseBar=barFoeCombat,baseLot=lotCombat,baseGas=gasCombat,baseShop=shopCombat,baseFest=festCombat,baseChicago=chicagoCombat,baseShow=showEnemyCombat;
barFoeCombat=function(e,d,dx,dy){return coordinated(baseBar,e,d,arguments);};
lotCombat=function(e,d,dx,dy){return coordinated(baseLot,e,d,arguments);};
gasCombat=function(e,d,dx,dy){return coordinated(baseGas,e,d,arguments);};
shopCombat=function(e,d,dx,dy){return coordinated(baseShop,e,d,arguments);};
festCombat=function(e,d,dx,dy){return coordinated(baseFest,e,d,arguments);};
chicagoCombat=function(e,d){return coordinated(baseChicago,e,d,arguments);};
showEnemyCombat=function(e,d){return coordinated(baseShow,e,d,arguments);};

// Boss enhancement: preserve phase-specific move sets, wind/active/recovery
// transitions, transformation immunity, and all scripted boss cinematics.
function stateOf(e){
 if(level===6&&e.boss)return {key:'ex',state:e.exState,move:e.exMove,wind:e.exState==='wind',recover:e.exState==='recover'};
 if(level===5&&e.boss)return {key:'rc',state:e.rcState,move:e.rcMove,wind:e.rcState==='wind',recover:e.rcState==='recover'};
 if(level===5&&e.mini)return {key:'wb',state:e.wbState,move:e.wbMove,wind:e.wbState==='wind',recover:e.wbState==='recover'};
 return {key:'numeric',move:e.move,wind:e.wind>0,recover:e.recover>0,guard:e.guard>0,windTime:e.wind||0};
}
function preferCharge(e,prior){
 if(!prior||e.hit>0||e.down>0||e.enter||e.hp<=0)return;
 const dx=Math.abs(p.x-e.x),dy=Math.abs(p.y-e.y);
 if(dx<145||dx>260||dy>35||prior.move==='charge')return;
 // Only select charge from a phase's existing, authored pattern.
 let plan,k;
 if(prior.key==='ex'&&e.exPhase===3&&e.exState==='approach'){plan=EXEC_PATTERNS[2];k='exTurn';}
 if(prior.key==='rc'&&rcPhase(e)>=2&&(e.rcState==='approach'||!e.rcState)){
   plan=rcPhase(e)===2?['charge','bash','baton','guard','charge']:['baton','charge','smash','kick','baton'];k='rcTurn';
 }
 if(prior.key==='wb'&&e.hp/e.max<=.5&&(e.wbState==='approach'||!e.wbState)){
   plan=e.hp/e.max>.25?['charge','sweep','pound','punch','smash']:['charge','pound','punch','smash','sweep'];k='wbTurn';
 }
 if(plan){let n=e[k]||0;for(let j=0;j<plan.length;j++)if(plan[(n+j)%plan.length]==='charge'){e[k]=n+j;break;}}
}
function tuneBoss(e,before){
 const after=stateOf(e),ph=e.phase||e.exPhase||e.rcPhase||e.wbPhase||1;
 const windFactor=difficulty===0?1.20:difficulty===2?.94:level<=1?1.08:1;
 const restFactor=difficulty===0?1.18:difficulty===2?.92:1;
 if(after.key!=='numeric'){
   if(after.wind&&!before.wind)e[after.key+'Duration']=Math.max(.27,e[after.key+'Duration']*windFactor);
   if(after.recover&&!before.recover)e[after.key+'Duration']=Math.max(.35,e[after.key+'Duration']*restFactor);
   return;
 }
 if(after.wind&&!before.wind){
   const dx=Math.abs(p.x-e.x),dy=Math.abs(p.y-e.y);
   // Bar bouncer and Street King used to telegraph punches on the opposite
   // side of the arena. Close distance first; charge only in its real lane.
   if(level<=1&&e.boss&&!before.guard&&(dx>300||dy>73||(ph===1&&dx>150))){
     e.wind=0;e.skill=.54;e.cd=Math.max(e.cd,.15);return;
   }
   if(dy<46&&dx>142&&dx<265&&e.move!=='charge'&&e.move!=='refuel'&&e.move!=='whistle'&&before.move!=='charge'&&(level===2||level>=3||ph>=2)&&!before.guard){
     e.move='charge';e.dir=sgn(p.x-e.x);
     e.wind=level===2&&e.boss?.51:.65;
   }
   e.wind=Math.max(.27,e.wind*windFactor);
 }
 if(after.recover&&!before.recover)e.recover=Math.max(.34,e.recover*restFactor);
}
const oldUpdate=update;
update=function(d){
 if(!playing||!p||!Number.isFinite(d)||d<=0)return oldUpdate.apply(this,arguments);
 const key=level+':'+wave;
 if(key!==roomKey||clock>levelTime+2){clock=Math.max(0,levelTime);lastStart=clock-1;roomKey=key;}
 clock+=d;
 const bosses=enemies.filter(e=>live(e)&&(e.boss||e.mini)).map(e=>[e,stateOf(e)]);
 for(const [e,s] of bosses)preferCharge(e,s);
 frame={built:false,enabled:false,allowed:new Set(),started:0,committed:0,cap:0};
 try{
   const out=oldUpdate.apply(this,arguments);
   if(playing&&key===level+':'+wave)for(const [e,s] of bosses)if(live(e)&&enemies.includes(e))tuneBoss(e,s);
   return out;
 }finally{frame=null;}
};
window.RMEnemyAI=Object.freeze({version:'1.0',role:e=>role(e),limits:()=>({...limits()}),status:e=>{const m=info(e);return {slot:m.group,x:m.gx,y:m.gy,flank:m.flank,lastAttack:m.last};},active});
})();
