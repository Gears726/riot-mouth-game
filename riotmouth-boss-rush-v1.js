/* Riot Mouth V12.8 — Boss Rush. Independent of campaign and Survival saves.
   Reuses the authored arenas, bosses, mini-bosses, combat and audio. */
(function(){
'use strict';
if(window.RMBossRush)return;
const $=id=>document.getElementById(id), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const DIFF=['EASY','NORMAL','HARD'], HEAL=[18,12,8];
const mains=stages.map((s,l)=>({l,w:6,name:s[1]}));
const minis=[{l:2,w:4,name:'DIESEL BUTCHER'},{l:3,w:3,name:'TORQUE TITAN'},{l:4,w:4,name:'SOUNDCHECK PSYCHO'},{l:5,w:4,name:'WRECKING BALL'}];
const paths=[mains,minis,mains.flatMap(b=>[...minis.filter(m=>m.l===b.l),b])];
const modes=['MAIN BOSSES','MINI-BOSSES','FULL GAUNTLET'];
const KEY='riotmouth-boss-rush-records-v1';
const baseStart=start,baseUpdate=update,baseDraw=draw,baseBossScene=bossScene,
 baseEnd=end,baseSave=save,baseReturn=returnMainMenu,baseTransition=playTransition,
 basePause=setPause,baseMusic=bossMusicHere,baseHealthToggle=toggleTestHealth,
 basePhaseHealth=rollBossHealthPickups;
let rush=null,lastResult=null,panelMode='closed',records=readRecords();
function readRecords(){
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||'{}'),out={};
  for(let m=0;m<3;m++)for(let d=0;d<3;d++){
   const k=m+':'+d,v=raw?.[k];
   if(!v||!Number.isFinite(v.score)||v.score<0||!Number.isFinite(v.cleared)||v.cleared<0)continue;
   out[k]={score:Math.floor(v.score),cleared:clamp(Math.floor(v.cleared),0,paths[m].length),
    fastest:Number.isFinite(v.fastest)&&v.fastest>0&&v.cleared===paths[m].length?v.fastest:null,
    combo:Math.max(0,Math.floor(Number(v.combo)||0))};
  }
  return out;
 }catch{return {};}
}
function recordFor(m,d){return records[m+':'+d]||{score:0,cleared:0,fastest:null,combo:0};}
const num=n=>Math.max(0,Math.floor(Number(n)||0)).toLocaleString('en-US');
const clock=n=>{if(n==null)return '—';const ms=Math.max(0,Math.floor(n*100));return Math.floor(ms/6000)+':'+String(Math.floor(ms/100)%60).padStart(2,'0')+'.'+String(ms%100).padStart(2,'0');};
function stats(){
 if(!rush)return lastResult;
 return {mode:rush.mode,diff:rush.diff,fighter:rush.fighter,practice:rush.practice,
  index:rush.index,cleared:rush.cleared,total:paths[rush.mode].length,boss:paths[rush.mode][rush.index].name,
  score:Math.floor(score||0),combo:Math.max(rush.combo,bestCombo||0),elapsed:rush.elapsed,rest:rush.rest};
}
function saveRecord(complete=false){
 if(!rush||rush.practice)return;
 const k=rush.mode+':'+rush.diff,v=recordFor(rush.mode,rush.diff);
 const elapsed=complete?Math.max(.01,rush.elapsed):null;
 records[k]={score:Math.max(v.score,Math.floor(score||0)),cleared:Math.max(v.cleared,rush.cleared),
  fastest:elapsed===null?v.fastest:v.fastest===null?elapsed:Math.min(v.fastest,elapsed),
  combo:Math.max(v.combo,rush.combo,bestCombo||0)};
 try{localStorage.setItem(KEY,JSON.stringify(records));}catch{}
}
function options(){
 return {mode:clamp(Number($('brMode').value)||0,0,2)|0,diff:clamp(Number($('brDifficulty').value)||0,0,2)|0,
  fighter:clamp(sel.selectedIndex||0,0,3)|0,practice:!!$('brPractice').checked};
}
function updatePanel(){
 const o=options(),v=recordFor(o.mode,o.diff);
 $('brBestScore').textContent=num(v.score);$('brBestCleared').textContent=v.cleared+'/'+paths[o.mode].length;
 $('brBestTime').textContent=clock(v.fastest);
 $('brStart').textContent=o.practice?'START PRACTICE':'START BOSS RUSH';
 $('brRules').textContent=o.practice?'Infinite health · unranked practice.':'Carry health and Riot cooldowns forward. +'+HEAL[o.diff]+' HP to living band members between fights. One health pickup per arena.';
 $('brRoster').textContent=paths[o.mode].map(b=>b.name).join('  •  ');
}
function showPanel(mode){
 panelMode=mode;$('rmBossRush').hidden=false;menu.inert=true;$('tools').inert=true;
 $('brSetup').hidden=mode!=='setup';$('brResults').hidden=mode!=='result';
 $('brTitle').textContent=mode==='setup'?'BOSS RUSH':'BOSS RUSH RESULTS';
 if(mode==='setup'){$('brDifficulty').value=String(clamp($('difficulty').selectedIndex??1,0,2));updatePanel();}
 $('brBack').focus();
}
function closePanel(){
 panelMode='closed';$('rmBossRush').hidden=true;menu.inert=false;$('tools').inert=false;$('bossRushOpen').focus();
}
function showResults(v){
 $('brOutcome').textContent=v.reason==='complete'?'GAUNTLET CONQUERED':v.reason==='ko'?'BAND KNOCKED OUT':'RUN ENDED';
 $('brDetail').textContent=modes[v.mode]+' · '+DIFF[v.diff]+(v.practice?' · UNRANKED':'');
 $('brScore').textContent=num(v.score);$('brCleared').textContent=v.cleared+'/'+v.total;
 $('brTime').textContent=clock(v.elapsed);$('brCombo').textContent='x'+num(v.combo);
 const rec=recordFor(v.mode,v.diff);
 $('brRecord').textContent=v.practice?'Practice does not change ranked records.':v.newBest?'NEW PERSONAL BEST!':'BEST: '+num(rec.score)+' POINTS · '+clock(rec.fastest);
 showPanel('result');
}
function startFight(hp=null,cooldowns=null){
 const b=paths[rush.mode][rush.index],carryScore=rush.index===0?0:score;
 rush.rest=0;rush.banner=2.25;
 baseStart(b.l,carryScore,b.w,true,false,hp,cooldowns);
 // Use the standard boss room, but no room has more than one health pickup.
 let health=0,reset=0;
 pickups=pickups.filter(a=>a.kind<2?health++===0:a.kind===RIOT_RESET_KIND?reset++===0:true);
 // One reset in every third room (including the opening fight).
 if(rush.index%3!==0)pickups=pickups.filter(a=>a.kind!==RIOT_RESET_KIND);
 travel=false;tagNotice('FIGHT '+(rush.index+1)+' / '+paths[rush.mode].length,2.2);
 syncMenuHealth();refreshTeamStrip();syncMusic(true);
}
function begin(opts={}){
 if(rush||playing||window.RMSurvival?.active()||cinemaDone)return false;
 const o={mode:clamp(Math.floor(Number(opts.mode)||0),0,2),diff:clamp(Math.floor(Number(opts.diff)||0),0,2),
  fighter:clamp(Math.floor(Number(opts.fighter)||0),0,3),practice:!!opts.practice};
 const prior=TEST_INFINITE_HEALTH;
 rush={...o,prior,index:0,cleared:0,elapsed:0,rest:0,banner:2.25,combo:0,initial:{...recordFor(o.mode,o.diff)}};
 TEST_INFINITE_HEALTH=o.practice;fighter=o.fighter;difficulty=o.diff;sel.selectedIndex=fighter;
 closePanel();setPause(false);
 try{startFight();return true;}
 catch(err){rush=null;TEST_INFINITE_HEALTH=prior;baseReturn();syncMenuHealth();throw err;}
}
function finish(reason,show=true){
 if(!rush)return;
 const r=rush,v=stats();saveRecord(reason==='complete');
 const best=recordFor(r.mode,r.diff);
 v.reason=reason;v.newBest=!r.practice&&(best.score>r.initial.score||best.cleared>r.initial.cleared||
  (best.fastest!==null&&(r.initial.fastest===null||best.fastest<r.initial.fastest)));
 lastResult=v;rush=null;TEST_INFINITE_HEALTH=r.prior;
 baseReturn();syncMenuHealth();refreshTeamStrip();if(show)showResults(v);
 return v;
}
function cleared(){
 if(!rush||rush.rest>0)return;
 rush.cleared=rush.index+1;rush.combo=Math.max(rush.combo,bestCombo||0);
 score+=250*(rush.index+1);travel=false;clearKeys();
 if(rush.cleared===paths[rush.mode].length){finish('complete');return;}
 rush.rest=3;rush.banner=3;
 // Restore a small amount only to living fighters. Carry all cooldowns
 // unchanged through the loading transition; no instant Riot reset.
 teamHP=teamHP.map(h=>h>0?Math.min(100,h+HEAL[rush.diff]):0);
 refreshTeamStrip();saveRecord();tagNotice('BOSS DEFEATED',2.5);
}
function nextFight(){
 if(!rush)return;
 const hp=teamHP.slice(),cd=teamRiot.slice();
 rush.index++;startFight(hp,cd);
}
save=function(){if(rush)return;return baseSave.apply(this,arguments);};
start=function(){if(rush)finish('quit',false);return baseStart.apply(this,arguments);};
bossScene=function(){if(!rush)return baseBossScene.apply(this,arguments);return cleared();};
end=function(){if(!rush)return baseEnd.apply(this,arguments);return finish('ko');};
returnMainMenu=function(){if(!rush)return baseReturn.apply(this,arguments);return finish('quit');};
playTransition=function(panels,done,chapter){if(!rush)return baseTransition.apply(this,arguments);if(typeof done==='function')done();};
rollBossHealthPickups=function(){if(!rush)return basePhaseHealth.apply(this,arguments);};
bossMusicHere=function(){return rush?true:baseMusic.apply(this,arguments);};
toggleTestHealth=function(){if(!rush)return baseHealthToggle.apply(this,arguments);};
$('testHealthToggle').onclick=$('menuHealth').onclick=toggleTestHealth;
setPause=function(v){
 const result=basePause.apply(this,arguments);
 if(rush){
  $('testHealthToggle').style.display='none';$('restartGame').textContent='RESTART RUSH';
  $('leaveShowBtn').textContent='END RUN';$('execPhase3Btn').style.display='none';$('showGuideBtn').style.display='none';
 }
 return result;
};
const restartClick=$('restartGame').onclick,leaveClick=$('leaveShowBtn').onclick;
$('restartGame').onclick=function(){
 if(!rush)return restartClick.apply(this,arguments);
 askConfirm('RESTART BOSS RUSH?','Start the gauntlet again from the first boss.',()=>{
  const o={mode:rush.mode,diff:rush.diff,fighter:rush.fighter,practice:rush.practice};
  finish('restart',false);begin(o);
 },'RESTART');
};
$('leaveShowBtn').onclick=function(){
 if(!rush)return leaveClick.apply(this,arguments);
 askConfirm('END BOSS RUSH?','Your score and cleared bosses will be recorded.',()=>finish('quit'),'END RUN');
};
update=function(d){
 if(!rush||!playing||!Number.isFinite(d)||d<=0)return baseUpdate.apply(this,arguments);
 if(paused||helpOpen)return;
 const r=rush;r.banner=Math.max(0,r.banner-d);
 if(r.rest>0){
  clearKeys();r.rest=Math.max(0,r.rest-d);
  if(r.rest<=0)nextFight();
  return;
 }
 r.elapsed+=d;
 const out=baseUpdate.apply(this,arguments);
 if(rush===r&&r.rest<=0){
  // Mini-bosses normally advance a campaign section. Intercept the
  // completed KO before the next frame can traverse into regular enemies.
  if(paths[r.mode][r.index].w!==6&&pending===0&&enemies.length>0&&enemies.every(e=>e.hp<=0&&!(e.ko>0)))cleared();
  if(rush===r)travel=false;
 }
 return out;
};
draw=function(){
 const out=baseDraw.apply(this,arguments);
 if(!rush||!p)return out;
 g.save();
 let grad=g.createLinearGradient(0,0,0,76);grad.addColorStop(0,'#272124');grad.addColorStop(1,'#100b10');
 g.fillStyle=grad;g.fillRect(342,0,618,76);g.fillStyle='#9b8264';g.fillRect(342,74,618,2);
 const b=paths[rush.mode][rush.index];
 g.textAlign='left';g.font='bold 21px Arial';g.fillStyle='#f7d5b0';g.fillText('BOSS RUSH · '+(rush.index+1)+'/'+paths[rush.mode].length,352,28);
 g.font='bold 16px Arial';g.fillStyle='#ff986a';g.fillText(b.name,353,54,384);
 g.font='bold 18px Arial';g.textAlign='right';g.fillStyle='#f7d5b0';g.fillText('SCORE '+num(score),944,28);
 g.font='bold 14px Arial';g.fillStyle='#dfccaa';g.fillText(clock(rush.elapsed)+(rush.practice?' · PRACTICE':''),944,50);
 if(combo>1){g.font='bold 13px Arial';g.fillStyle='#ffd447';g.fillText('COMBO x'+combo,944,68);}
 if(rush.banner>0){
  const waiting=rush.rest>0,next=paths[rush.mode][rush.index+1];
  g.globalAlpha=Math.min(1,rush.banner*2);g.textAlign='center';
  g.fillStyle='#190f15f0';g.fillRect(230,180,500,86);g.strokeStyle='#c19662';g.lineWidth=2;g.strokeRect(230,180,500,86);
  g.fillStyle='#ff9c65';g.font='bold italic 29px Impact,Arial';g.fillText(waiting?'BOSS DEFEATED':'FIGHT '+(rush.index+1)+' / '+paths[rush.mode].length,480,214);
  g.fillStyle='#f7d39e';g.font='bold 16px Arial';g.fillText(waiting?'NEXT: '+next.name+' · '+Math.ceil(rush.rest)+'s':b.name,480,237,480);
  if(waiting){g.font='bold 13px Arial';g.fillStyle='#aedc89';g.fillText('+'+HEAL[rush.diff]+' HP TO SURVIVING MEMBERS',480,255);}
 }
 g.restore();return out;
};
const css=document.createElement('style');
css.textContent=`
#menu .rmCampaign #bossRushOpen{grid-column:1/-1;background:linear-gradient(#692d2b,#30181c);border-color:#c09b69;min-height:44px!important;color:#ffdc9d}
#rmBossRush[hidden],#rmBossRush [hidden]{display:none!important}
#rmBossRush{position:fixed;inset:0;z-index:31;display:flex;align-items:safe center;justify-content:center;padding:12px;background:#110d10f5;overflow:auto;touch-action:pan-y;color:#f9dfbe;font:13px Arial}
#rmBossRush .rmPauseCard{box-sizing:border-box;width:min(100%,520px);margin:auto;padding:16px;display:grid;gap:11px;background:var(--rmPrint),linear-gradient(145deg,#3c292b,#191116 70%);border:2px solid #9a7c5f;box-shadow:4px 5px #070506}
#rmBossRush h2{font:900 italic clamp(22px,5vw,32px) Impact,Arial;color:#ffdb9d;letter-spacing:.04em;margin:0;text-shadow:2px 2px #17090d}
#rmBossRush button{width:100%;min-height:44px;padding:8px;border:1px solid #a78a71;background:linear-gradient(#4e3a39,#271c20);box-shadow:0 3px #080608;font:bold 13px Arial;color:#fbe1c3;touch-action:manipulation;clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);cursor:pointer}
#rmBossRush .rmHeader button{width:auto;min-width:82px;min-height:35px}
#rmBossRush #brStart,#rmBossRush #brRetry{background:linear-gradient(#9c262c,#5f151b);border:2px solid #d4b293;color:#fff0d4;font:900 italic 20px Impact,Arial;margin-top:3px}
#rmBossRush .brBody{display:grid;gap:10px}
#rmBossRush label{display:grid;gap:6px;color:#e8ba77;font-size:11px;font-weight:bold;letter-spacing:.05em}
#rmBossRush select{box-sizing:border-box;background:#20161a;color:#ffdfbb;border:1px solid #a78a71;padding:10px;font:bold 14px Arial;width:100%;min-height:44px}
#rmBossRush .brCheck{display:flex;align-items:center;gap:9px;color:#f5dec0;font-size:12px;letter-spacing:0;min-height:34px}
#rmBossRush .brCheck input{width:19px;height:19px;accent-color:#c2463c}
#rmBossRush .brNote{font:13px/1.4 Arial;color:#ddc6ad;margin:0}
#rmBossRush #brRoster{color:#e2bb90;font-size:11px;line-height:1.5;margin:0;max-height:72px;overflow:auto}
#rmBossRush .brStats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#rmBossRush .brStat{border:1px solid #775648;border-left:3px solid #ac433d;background:linear-gradient(130deg,#4a2427,#21151a);padding:9px;display:grid;gap:4px}
#rmBossRush .brStat small{color:#d6b58c;font:bold 10px Arial;letter-spacing:.07em}
#rmBossRush .brStat strong{font:900 23px Impact,Arial;color:#ffdfab;letter-spacing:.035em}
#rmBossRush .brStat:last-child{grid-column:1/-1}
#rmBossRush .brResultHero{padding:12px;background:linear-gradient(130deg,#64252b,#25161b);border:1px solid #bc9162;text-align:center;display:grid;gap:6px}
#rmBossRush .brResultHero strong{font:900 italic 26px Impact,Arial;color:#ffdc91}
#rmBossRush .brResultHero b{font:900 44px Impact,Arial;color:#fff0ca;line-height:1}
#rmBossRush .brButtons{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-height:475px) and (orientation:landscape){#rmBossRush .rmPauseCard{padding:10px;gap:7px}#rmBossRush .brBody{gap:7px}#rmBossRush .brStat{padding:6px}#rmBossRush .brCheck{min-height:24px}}
`;
(document.head||document.body).appendChild(css);
const button=document.createElement('button');button.id='bossRushOpen';button.type='button';button.textContent='BOSS RUSH';document.querySelector('#menu .rmCampaign').append(button);
const panel=document.createElement('section');panel.id='rmBossRush';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','brTitle');
panel.innerHTML=`<div class="rmPauseCard">
<header class="rmHeader"><h2 id="brTitle">BOSS RUSH</h2><button id="brBack" type="button">BACK</button></header>
<div id="brSetup" class="brBody">
<label>CHALLENGE<select id="brMode"><option value="0">MAIN BOSSES · 7 FIGHTS</option><option value="1">MINI-BOSSES · 4 FIGHTS</option><option value="2">FULL GAUNTLET · 11 FIGHTS</option></select></label>
<p id="brRoster"></p>
<label>DIFFICULTY<select id="brDifficulty"><option value="0">EASY</option><option value="1" selected>NORMAL</option><option value="2">HARD</option></select></label>
<div class="brStats"><div class="brStat"><small>BEST SCORE</small><strong id="brBestScore">0</strong></div><div class="brStat"><small>BOSSES CLEARED</small><strong id="brBestCleared">0/7</strong></div><div class="brStat"><small>FASTEST COMPLETION</small><strong id="brBestTime">—</strong></div></div>
<label class="brCheck"><input id="brPractice" type="checkbox">INFINITE HEALTH PRACTICE (UNRANKED)</label>
<p class="brNote" id="brRules"></p>
<button id="brStart" type="button">START BOSS RUSH</button>
</div>
<div class="brBody" id="brResults" hidden>
<div class="brResultHero"><strong id="brOutcome">RUN ENDED</strong><span id="brDetail"></span><small>FINAL SCORE</small><b id="brScore">0</b></div>
<div class="brStats"><div class="brStat"><small>BOSSES DEFEATED</small><strong id="brCleared"></strong></div><div class="brStat"><small>BEST COMBO</small><strong id="brCombo"></strong></div><div class="brStat"><small>FIGHT TIME</small><strong id="brTime"></strong></div></div>
<p class="brNote" id="brRecord"></p><div class="brButtons"><button id="brRetry" type="button">RETRY</button><button id="brMain" type="button">MAIN MENU</button></div>
</div></div>`;
document.body.appendChild(panel);
$('bossRushOpen').onclick=()=>showPanel('setup');$('brBack').onclick=$('brMain').onclick=closePanel;
$('brMode').onchange=$('brDifficulty').onchange=$('brPractice').onchange=updatePanel;
$('brStart').onclick=()=>begin(options());$('brRetry').onclick=()=>{if(lastResult)begin(lastResult);};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panelMode!=='closed'&&!rush)closePanel();});
window.RMBossRush=Object.freeze({version:'1.0',start:begin,active:()=>!!rush,status:()=>stats(),record:(m,d)=>({...recordFor(m,d)})});
})();
