/* Riot Mouth V12.7 — separate endless Survival mode.
   Reuses the seven original boss arenas, enemies, controls and soundtrack.
   No campaign checkpoint writes, new assets or changes to campaign combat. */
(function(){
'use strict';
if(window.RMSurvival)return;
const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ARENAS=['BEER GARDEN','STREET KING ARENA','TRUCK STOP','VALVE SHOP','FESTIVAL MAIN STAGE','CHICAGO VENUE ENTRANCE','THE DRILL MAIN STAGE'];
const DIFF=['EASY','NORMAL','HARD'], RECORD_KEY='riotmouth-survival-records-v1';
const baseStart=start,baseSpawn=spawn,baseAdd=addEnemy,baseUpdate=update,baseDraw=draw,
  baseBossScene=bossScene,baseEnd=end,baseSave=save,baseReturn=returnMainMenu,
  baseTransition=playTransition,basePause=setPause,baseBossMusic=bossMusicHere,baseHealthToggle=toggleTestHealth;
let run=null,lastResult=null,records=readRecords(),menuMode='closed';
function readRecords(){
 try{
   const raw=JSON.parse(localStorage.getItem(RECORD_KEY)||'{}'),safe={};
   if(!raw||typeof raw!=='object')return safe;
   for(let i=0;i<7;i++)for(let d=0;d<3;d++){
     const k=i+':'+d,v=raw[k];
     if(!v||!Number.isFinite(v.score)||v.score<0||!Number.isFinite(v.waves)||v.waves<0)continue;
     safe[k]={score:Math.floor(v.score),waves:Math.floor(v.waves),combo:Math.max(0,Math.floor(Number(v.combo)||0)),bosses:Math.max(0,Math.floor(Number(v.bosses)||0))};
   }
   return safe;
 }catch{return {};}
}
function recordFor(a,d){return records[a+':'+d]||{score:0,waves:0,combo:0,bosses:0};}
function saveRecord(){
 if(!run||run.practice)return;
 const k=run.arena+':'+run.diff,v=recordFor(run.arena,run.diff);
 records[k]={score:Math.max(v.score,Math.floor(score||0)),waves:Math.max(v.waves,run.cleared),combo:Math.max(v.combo,Math.floor(bestCombo||0)),bosses:Math.max(v.bosses,run.bosses)};
 try{localStorage.setItem(RECORD_KEY,JSON.stringify(records));}catch{}
}
const format=n=>Math.max(0,Math.floor(Number(n)||0)).toLocaleString('en-US');
const time=n=>{n=Math.max(0,Math.floor(n||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
function stats(){
 if(!run)return lastResult;
 return {arena:run.arena,diff:run.diff,fighter:run.fighter,practice:run.practice,round:run.round,cleared:run.cleared,bosses:run.bosses,score:Math.floor(score||0),defeated:Math.floor(defeated||0),combo:Math.floor(bestCombo||0),elapsed:run.elapsed,rest:run.rest,boss:run.boss};
}
function currentOptions(){
 return {arena:clamp(Number($('svArena').value)||0,0,6)|0,
   diff:clamp(Number($('svDifficulty').value)||0,0,2)|0,
   fighter:clamp(sel.selectedIndex||0,0,3)|0,practice:!!$('svPractice').checked};
}
function updatePanelRecord(){
 const o=currentOptions(),v=recordFor(o.arena,o.diff);
 $('svBestScore').textContent=format(v.score);
 $('svBestWave').textContent=format(v.waves);
 $('svStart').textContent=o.practice?'START PRACTICE':'START SURVIVAL';
 $('svRules').textContent=o.practice?'Infinite health · unranked practice.':'One band. Four health bars. Fight until everyone is knocked out.';
}
function showPanel(mode){
 menuMode=mode;
 $('rmSurvival').hidden=false;
 menu.inert=true;$('tools').inert=true;
 $('svSetup').hidden=mode!=='setup';$('svResults').hidden=mode!=='result';
 $('svTitle').textContent=mode==='setup'?'SURVIVAL MODE':'SURVIVAL RESULTS';
 if(mode==='setup'){$('svDifficulty').value=String(clamp($('difficulty').selectedIndex??1,0,2));updatePanelRecord();}
 $('svBack').focus();
}
function closePanel(){
 menuMode='closed';$('rmSurvival').hidden=true;menu.inert=false;$('tools').inert=false;
 $('survivalOpen').focus();
}
function showResult(result){
 $('svResultTitle').textContent=result.practice?'PRACTICE COMPLETE':result.reason==='ko'?'BAND KNOCKED OUT':'RUN ENDED';
 $('svResultDetail').textContent=ARENAS[result.arena]+' · '+DIFF[result.diff]+(result.practice?' · UNRANKED':'');
 $('svResultScore').textContent=format(result.score);
 $('svResultWave').textContent=format(result.cleared);
 $('svResultDefeated').textContent=format(result.defeated);
 $('svResultBosses').textContent=format(result.bosses);
 $('svResultCombo').textContent='x'+format(result.combo);
 $('svResultTime').textContent=time(result.elapsed);
 const v=recordFor(result.arena,result.diff);
 $('svRecordResult').textContent=result.practice?'Practice runs do not change records.':result.newBest?'NEW PERSONAL BEST!':'PERSONAL BEST: '+format(v.score)+' POINTS · '+format(v.waves)+' WAVES';
 showPanel('result');
}
function addPickup(kind){
 const b=(wave-1)*STEP,existing=pickups.filter(a=>!a.used);
 if(existing.some(a=>kind===RIOT_RESET_KIND?a.kind===kind:a.kind<2))return;
 const item=chooseHealthPickup(b+95,b+785,[...existing,{x:p.x}])||chooseHealthPickup(b+85,b+790,existing);
 if(item){item.kind=kind;pickups.push(item);}
}
function roundSettings(first=false){
 if(!run)return;
 // Arena coordinates always remain the original final room. Bosses therefore
 // use their exact original collision limits, sprites and phase logic.
 wave=6;travel=false;enemies=[];spawned=0;props=[];fx=[];spawnDelay=.45;
 run.rest=0;run.boss=run.round%5===0;
 run.spawnTotal=run.boss?1:Math.min(18,3+Math.floor((run.round-1)*.82)+(run.diff===2?1:0));
 pending=run.spawnTotal;
 if(first){
   cam=4140;p.x=4620;p.y=safeFeet(p.x,414);
   if(level===1&&lotBlocked(p.x,p.y)){for(const yy of [425,445,390,365])if(!lotBlocked(p.x,safeFeet(p.x,yy))){p.y=safeFeet(p.x,yy);break;}}
   pickups=[];
 }else pickups=pickups.filter(a=>!a.used);
 // Limited replenishment. No automatic health, full-team or Riot reset.
 if(first||run.boss||run.round%2===0)addPickup(0);
 if(first||run.round%3===0)addPickup(RIOT_RESET_KIND);
 if(level===0)barDoorOpen={front:0,exit:1,service:0};
 // Clear old boss-phase story flags before a fresh boss. The Survival
 // transition shim keeps phase changes but skips campaign cutscenes.
 if(run.boss){
   if(level===0||level===6)warmChapterArt(level);
   if(level===6)execWarmArt();
   if(level===5){rcBreakSeen=false;rcWarmSprites();}
   if(level===4){festSeen.delete('shield');festSeen.delete('rage');}
   if(level===3)shopSeen.delete('rage');
   if(level===2)gasMeltdownSeen=false;
 }
 run.banner=2;
 tagNotice(run.boss?'BOSS ROUND '+run.round:'SURVIVAL • WAVE '+run.round,2);
 syncMusic();
}
function startRun(opts){
 if(run||playing)return false;
 const o={arena:clamp(Math.floor(Number(opts.arena)||0),0,6),diff:clamp(Math.floor(Number(opts.diff)||0),0,2),
  fighter:clamp(Math.floor(Number(opts.fighter)||0),0,3),practice:!!opts.practice};
 const old=TEST_INFINITE_HEALTH;
 run={...o,previousHealth:old,round:1,cleared:0,bosses:0,rest:0,banner:2,elapsed:0,boss:false,spawnTotal:0,
   startingBest:{...recordFor(o.arena,o.diff)}};
 TEST_INFINITE_HEALTH=o.practice;
 fighter=o.fighter;difficulty=o.diff;sel.selectedIndex=fighter;
 closePanel();setPause(false);
 try{
   baseStart(o.arena,0,6,true,false);
   // baseStart may open campaign introductions. The transition shim skips them.
   cam=4140;travel=false;
   syncMenuHealth();refreshTeamStrip();syncMusic(true);
   return true;
 }catch(err){
   TEST_INFINITE_HEALTH=old;run=null;baseReturn();syncMenuHealth();throw err;
 }
}
function finishRun(reason,results=true){
 if(!run)return;
 const old=run,summary=stats();
 saveRecord();
 const v=recordFor(old.arena,old.diff);
 summary.reason=reason;summary.newBest=!old.practice&&(v.score>old.startingBest.score||v.waves>old.startingBest.waves);
 lastResult=summary;run=null;
 TEST_INFINITE_HEALTH=old.previousHealth;
 // Exactly the existing menu/campaign return path; never save a Survival checkpoint.
 baseReturn();syncMenuHealth();refreshTeamStrip();
 if(results)showResult(summary);
 return summary;
}
function startNextRound(){
 if(!run)return;
 run.round++;roundSettings(false);
}
function waveCleared(){
 if(!run||run.rest>0)return;
 run.cleared=run.round;
 if(run.boss)run.bosses++;
 const bonus=run.boss?run.round*100:run.round*50;
 score+=bonus;run.rest=2.7;run.banner=2.7;
 saveRecord();
 tagNotice(run.boss?'BOSS DEFEATED • +'+bonus:'WAVE CLEARED • +'+bonus,2.4);
}
function barArrival(e,index){
 const side=e.boss?-1:index%2===0?1:-1,room=5*STEP;
 const x0=side>0?cam+1120:cam-165;
 const x1=side>0?room+(e.boss?675:690):room+(e.boss?365:145);
 const y=safeFeet(x1,445+(index%2)*12);
 e.x=x0;e.y=y;e.entrySide=side;e.targetY=y;
 e.barEntry={route:side>0?'right':'left',door:null,points:[[x0,y],[x1,y]],next:1,time:0,face:-side,hold:0,speed:e.boss?170:245};
 e.visualX=e.x;e.visualY=e.y;e.visualFacing=-side;
}
function survivalEnemy(){
 if(!run)return baseAdd();
 const index=spawned,arena=level;
 // Generate the existing regular enemy type with the original wave-five
 // roster; restore arena wave immediately so AI/collision sees final room.
 const previous=wave;
 try{
   if(!run.boss)wave=5;
   if(arena===6&&!run.boss&&spawned>=SHOW_WAVES[4].length)spawned%=SHOW_WAVES[4].length;
   baseAdd();
 }finally{wave=previous;}
 spawned=index+1;
 const e=enemies.at(-1);
 if(!e||e.hp<=0)return;
 if(arena===0)barArrival(e,index);
 const factor=run.boss?Math.min(2.7,1+Math.max(0,run.round-5)*.043):Math.min(2.6,1+(run.round-1)*.056);
 e.hp=e.max=Math.max(1,Math.round(e.max*factor));
 e.cd=Math.max(.35,(e.cd||.6)*Math.max(.75,1-.009*run.round));
 e.survivalRound=run.round;
}
spawn=function(){if(!run)return baseSpawn.apply(this,arguments);roundSettings(true);};
addEnemy=function(){if(!run)return baseAdd.apply(this,arguments);return survivalEnemy();};
save=function(){if(run)return;return baseSave.apply(this,arguments);};
bossScene=function(){if(!run)return baseBossScene.apply(this,arguments);return waveCleared();};
end=function(win){if(!run)return baseEnd.apply(this,arguments);return finishRun('ko',true);};
returnMainMenu=function(){if(!run)return baseReturn.apply(this,arguments);return finishRun('quit',true);};
start=function(){if(run)finishRun('quit',false);return baseStart.apply(this,arguments);};
playTransition=function(panels,done,chapter){
 if(!run)return baseTransition.apply(this,arguments);
 // Preserve the original boss phase callbacks and transformations, but keep
 // the endless fight in the arena instead of playing narrative transitions.
 if(typeof done==='function')done();
};
bossMusicHere=function(){return run?run.boss&&run.rest<=0:baseBossMusic();};
toggleTestHealth=function(){if(!run)return baseHealthToggle.apply(this,arguments);};
$('testHealthToggle').onclick=$('menuHealth').onclick=toggleTestHealth;
setPause=function(v){
 const out=basePause.apply(this,arguments);
 $('testHealthToggle').style.display=run?'none':'';
 if(run){
   $('restartGame').textContent='RESTART RUN';
   $('leaveShowBtn').textContent='END RUN';
   $('execPhase3Btn').style.display='none';$('showGuideBtn').style.display='none';
 }else $('leaveShowBtn').textContent='MAIN MENU';
 return out;
};
const baseRestartClick=$('restartGame').onclick,baseLeaveClick=$('leaveShowBtn').onclick;
$('restartGame').onclick=function(){
 if(!run)return baseRestartClick.apply(this,arguments);
 askConfirm('RESTART SURVIVAL?','This run ends and a new run starts at wave 1.',()=>{
   const o={arena:run.arena,diff:run.diff,fighter:run.fighter,practice:run.practice};finishRun('restart',false);startRun(o);
 },'RESTART');
};
$('leaveShowBtn').onclick=function(){
 if(!run)return baseLeaveClick.apply(this,arguments);
 askConfirm('END SURVIVAL RUN?','Your achieved score and cleared waves will be recorded.',()=>finishRun('quit',true),'END RUN');
};
update=function(d){
 if(!run||!playing||!Number.isFinite(d)||d<=0)return baseUpdate.apply(this,arguments);
 const s=run;
 s.elapsed+=d;s.banner=Math.max(0,s.banner-d);
 if(s.rest>0){s.rest=Math.max(0,s.rest-d);if(s.rest<=0)startNextRound();}
 const before=spawned;
 const out=baseUpdate.apply(this,arguments);
 if(run===s){
   if(spawned>before&&s.rest<=0)spawnDelay=Math.min(spawnDelay,Math.max(.32,(level===0?.9:.65)-s.round*.012));
   // Prevent fallback chapter traversal even if an empty wave is seen twice.
   travel=false;
 }
 return out;
};
draw=function(){
 const out=baseDraw.apply(this,arguments);
 if(!run||!p)return out;
 g.save();
 // Retain the original health / RIOT area, replace the campaign-specific
 // center and score HUD with Survival information in matching colors.
 let grad=g.createLinearGradient(0,0,0,76);grad.addColorStop(0,'#272124');grad.addColorStop(1,'#100b10');
 g.fillStyle=grad;g.fillRect(342,0,618,76);g.fillStyle='#9b8264';g.fillRect(342,74,618,2);
 g.fillStyle='#f7d5b0';g.font='bold 21px Arial';g.fillText('SURVIVAL · WAVE '+run.round,352,28);
 g.font='bold 18px Arial';g.textAlign='right';g.fillText('SCORE '+format(score),944,28);
 g.font='bold 15px Arial';g.fillStyle=run.boss?'#ff8264':'#e8c472';g.textAlign='left';
 const remaining=enemies.filter(e=>e.hp>0).length+pending;
 g.fillText(run.rest>0?'NEXT WAVE IN '+Math.ceil(run.rest)+'s':run.boss?'BOSS ROUND · '+stages[level][1]:'ENEMIES LEFT '+remaining,353,54);
 g.textAlign='right';g.fillStyle='#dfccaa';g.font='bold 13px Arial';
 g.fillText(run.practice?'UNRANKED PRACTICE':'BEST '+format(recordFor(run.arena,run.diff).score),944,50);
 if(combo>1){g.fillStyle='#ffd447';g.fillText('COMBO x'+combo,944,68);}
 if(run.banner>0){
   const waiting=run.rest>0,alpha=clamp(Math.min(1,run.banner*2),0,1);
   g.globalAlpha=alpha;g.textAlign='center';
   const title=waiting?(run.boss?'BOSS DEFEATED':'WAVE CLEARED'):run.boss?'BOSS ROUND '+run.round:'WAVE '+run.round;
   const sub=waiting?'NEXT WAVE IN '+Math.ceil(run.rest)+'s':run.boss?stages[level][1]:ARENAS[run.arena];
   g.fillStyle='#190f15ed';g.fillRect(260,185,440,72);g.strokeStyle='#c19662';g.lineWidth=2;g.strokeRect(260,185,440,72);
   g.fillStyle=run.boss?'#ff9c65':'#f9d39a';g.font='bold italic 29px Impact,Arial';g.fillText(title,480,218);
   g.fillStyle='#e8c79b';g.font='bold 15px Arial';g.fillText(sub,480,241);
 }
 g.restore();return out;
};

// Main-menu styling uses the existing angular red/metal/gold theme.
const css=document.createElement('style');
css.textContent=`
#menu .rmCampaign #survivalOpen{grid-column:1/-1;background:linear-gradient(#5f3928,#29191c);border-color:#c09b69;min-height:44px!important;color:#ffdc9d}
#rmSurvival[hidden],#rmSurvival [hidden]{display:none!important}
#rmSurvival{position:fixed;inset:0;z-index:31;display:flex;align-items:safe center;justify-content:center;padding:12px;background:#110d10f5;overflow:auto;touch-action:pan-y;color:#f9dfbe;font:13px Arial}
#rmSurvival .rmPauseCard{box-sizing:border-box;width:min(100%,520px);margin:auto;padding:16px;display:grid;gap:12px;background:var(--rmPrint),linear-gradient(145deg,#3c292b,#191116 70%);border:2px solid #9a7c5f;box-shadow:4px 5px #070506}
#rmSurvival h2{font:900 italic clamp(22px,5vw,32px) Impact,Arial;color:#ffdb9d;letter-spacing:.04em;margin:0;text-shadow:2px 2px #17090d}
#rmSurvival button{width:100%;min-height:44px;padding:8px;border:1px solid #a78a71;background:linear-gradient(#4e3a39,#271c20);box-shadow:0 3px #080608;font:bold 13px Arial;color:#fbe1c3;touch-action:manipulation;clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);cursor:pointer}
#rmSurvival .rmHeader button{width:auto;min-width:82px;min-height:35px}
#rmSurvival #svStart,#rmSurvival #svRetry{background:linear-gradient(#9c262c,#5f151b);border:2px solid #d4b293;color:#fff0d4;font:900 italic 20px Impact,Arial;margin-top:3px}
#rmSurvival .svBody{display:grid;gap:12px}
#rmSurvival label{display:grid;gap:6px;color:#e8ba77;font-size:11px;font-weight:bold;letter-spacing:.05em}
#rmSurvival select{box-sizing:border-box;background:#20161a;color:#ffdfbb;border:1px solid #a78a71;padding:10px;font:bold 14px Arial;width:100%;min-height:44px}
#rmSurvival .svCheck{display:flex;align-items:center;gap:9px;color:#f5dec0;font-size:12px;letter-spacing:0;min-height:34px}
#rmSurvival .svCheck input{width:19px;height:19px;accent-color:#c2463c}
#rmSurvival .svNote{font:13px/1.4 Arial;color:#ddc6ad;margin:0}
#rmSurvival .svStats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#rmSurvival .svStat{border:1px solid #775648;border-left:3px solid #ac433d;background:linear-gradient(130deg,#4a2427,#21151a);padding:10px;display:grid;gap:4px}
#rmSurvival .svStat small{color:#d6b58c;font:bold 10px Arial;letter-spacing:.07em}
#rmSurvival .svStat strong{font:900 23px Impact,Arial;color:#ffdfab;letter-spacing:.035em}
#rmSurvival .svResultHero{padding:12px;background:linear-gradient(130deg,#64252b,#25161b);border:1px solid #bc9162;text-align:center;display:grid;gap:6px}
#rmSurvival .svResultHero strong{font:900 italic 30px Impact,Arial;color:#ffdc91}
#rmSurvival .svResultHero b{font:900 44px Impact,Arial;color:#fff0ca;line-height:1}
#rmSurvival .svButtons{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-height:475px) and (orientation:landscape){#rmSurvival .rmPauseCard{padding:10px;gap:7px}#rmSurvival .svBody{gap:7px}#rmSurvival .svStat{padding:6px}#rmSurvival .svCheck{min-height:24px}}
`;
(document.head||document.body).appendChild(css);
const open=document.createElement('button');open.id='survivalOpen';open.type='button';open.textContent='SURVIVAL';document.querySelector('#menu .rmCampaign').append(open);
const panel=document.createElement('section');panel.id='rmSurvival';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','svTitle');
panel.innerHTML=`<div class="rmPauseCard">
<header class="rmHeader"><h2 id="svTitle">SURVIVAL MODE</h2><button id="svBack" type="button">BACK</button></header>
<div id="svSetup" class="svBody">
<p class="svNote">Endless waves. A boss every fifth wave. Collect health and Riot resets to keep the band alive.</p>
<label>ARENA<select id="svArena">${ARENAS.map((a,i)=>'<option value="'+i+'">'+a+'</option>').join('')}</select></label>
<label>DIFFICULTY<select id="svDifficulty"><option value="0">EASY</option><option value="1" selected>NORMAL</option><option value="2">HARD</option></select></label>
<div class="svStats"><div class="svStat"><small>PERSONAL BEST</small><strong id="svBestScore">0</strong></div><div class="svStat"><small>WAVES CLEARED</small><strong id="svBestWave">0</strong></div></div>
<label class="svCheck"><input id="svPractice" type="checkbox">INFINITE HEALTH PRACTICE (UNRANKED)</label><p class="svNote" id="svRules">One band. Four health bars.</p>
<button id="svStart" type="button">START SURVIVAL</button>
</div>
<div class="svBody" id="svResults" hidden>
<div class="svResultHero"><strong id="svResultTitle">RUN ENDED</strong><span id="svResultDetail"></span><small>FINAL SCORE</small><b id="svResultScore">0</b></div>
<div class="svStats">
<div class="svStat"><small>WAVES CLEARED</small><strong id="svResultWave"></strong></div><div class="svStat"><small>ENEMIES DEFEATED</small><strong id="svResultDefeated"></strong></div>
<div class="svStat"><small>BOSSES DEFEATED</small><strong id="svResultBosses"></strong></div><div class="svStat"><small>BEST COMBO</small><strong id="svResultCombo"></strong></div>
<div class="svStat"><small>SURVIVAL TIME</small><strong id="svResultTime"></strong></div>
</div><p class="svNote" id="svRecordResult"></p>
<div class="svButtons"><button id="svRetry" type="button">RETRY</button><button id="svMain" type="button">MAIN MENU</button></div>
</div></div>`;
document.body.appendChild(panel);
// Access by registered IDs to match the rest of Riot Mouth's menus.
$('survivalOpen').onclick=()=>showPanel('setup');
$('svBack').onclick=closePanel;$('svMain').onclick=closePanel;
$('svArena').onchange=$('svDifficulty').onchange=$('svPractice').onchange=updatePanelRecord;
$('svStart').onclick=()=>startRun(currentOptions());
$('svRetry').onclick=()=>{if(lastResult)startRun(lastResult);};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuMode!=='closed'&&!run){closePanel();}});
window.RMSurvival=Object.freeze({version:'1.0',start:startRun,active:()=>!!run,status:()=>stats(),record:(a,d)=>({...recordFor(a,d)})});
})();
