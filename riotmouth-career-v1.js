/* Riot Mouth V12.9 — 30 career achievements. No combat or art changes.
   Local-only profile; excludes training, developer previews and test health. */
(function(){
'use strict';
if(window.RMCareer)return;
const $=id=>document.getElementById(id);
const KEY='riotmouth-career-v1', MODES=['campaign','survival','rush'];
const NAMES=['SINGER','BASSIST','DRUMMER','GUITARIST'];
const RIOTS=['ROAR','BASS DROP','DRUMSTORM','FEEDBACK'];
const cap=(v,max=1e12)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(max,v)):0;
const whole=v=>Math.floor(cap(v)), fmt=v=>whole(v).toLocaleString('en-US');
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const bools=(a,n)=>list(n,i=>a?.[i]===true);
const nums=(a,n)=>list(n,i=>whole(a?.[i]));
const duration=v=>{const n=whole(v),h=Math.floor(n/3600);return (h?h+'h ':'')+Math.floor(n/60)%60+'m '+n%60+'s';};
const defaults=()=>({version:1,kos:0,bosses:0,minis:0,riots:0,tags:0,combo:0,seconds:0,
 killsByFighter:[0,0,0,0],riotsByFighter:[0,0,0,0],killsByMode:[0,0,0],
 scores:[0,0,0],chapters:[false,false,false,false,false,false,false],
 survivalBest:0,survivalScore:0,rushCleared:[0,0,0],rushHard:false,rushTimes:[null,null,null],
 rushScore:0,unlocked:[]});
const load=()=>{
 const data=defaults();
 try{
  const v=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!v||v.version!==1)return data;
  for(const k of ['kos','bosses','minis','riots','tags','combo','survivalBest','survivalScore','rushScore'])data[k]=whole(v[k]);
  data.seconds=cap(v.seconds);
  data.killsByFighter=nums(v.killsByFighter,4);data.riotsByFighter=nums(v.riotsByFighter,4);
  data.killsByMode=nums(v.killsByMode,3);data.scores=nums(v.scores,3);
  data.chapters=bools(v.chapters,7);data.rushHard=v.rushHard===true;
  data.rushCleared=nums(v.rushCleared,3).map((n,i)=>Math.min(n,[7,4,11][i]));
  data.rushTimes=list(3,i=>cap(v.rushTimes?.[i])||null);
  data.unlocked=Array.isArray(v.unlocked)?v.unlocked.filter(x=>typeof x==='string').slice(0,30):[];
 }catch{}
 return data;
};
let data=load(),dirty=false,storageOK=true,saveClock=0,scanClock=0,panelOpen=false,tab='achievements';
const counted=new WeakSet(),disqualified=new WeakSet(),clearedPlayers=new WeakSet();
const toasts=[];let toast=null,toastTime=0;
const goals=[];
function goal(id,group,name,desc,target,progress){goals.push({id,group,name,desc,target,progress});}
const chapterTitles=['LAST CALL','STREET ROYALTY','RUNNING ON EMPTY','SHOP FLOOR HERO','MOSH PIT SURVIVOR','CHICAGO OR BUST','OUR SONGS, OUR RULES'];
for(let i=0;i<7;i++)goal('chapter'+i,'CAMPAIGN',chapterTitles[i],'Defeat '+stages[i][1]+' in the campaign.',1,()=>+data.chapters[i]);
goal('tour','CAMPAIGN','THE WHOLE DAMN TOUR','Clear all seven campaign chapters.',7,()=>data.chapters.filter(Boolean).length);
goal('ko1','COMBAT','FIRST BLOOD','Knock out your first enemy.',1,()=>data.kos);
goal('ko25','COMBAT','BARROOM REGULAR','Knock out 25 enemies.',25,()=>data.kos);
goal('ko100','COMBAT','STREET LEGEND','Knock out 100 enemies.',100,()=>data.kos);
goal('ko500','COMBAT','RIOT MACHINE','Knock out 500 enemies.',500,()=>data.kos);
goal('boss10','COMBAT','KINGSLAYER','Defeat 10 main bosses.',10,()=>data.bosses);
goal('mini5','COMBAT','SMALL PROBLEM','Defeat 5 mini-bosses.',5,()=>data.minis);
goal('combo5','COMBAT','FIND THE RHYTHM','Land a 5-hit combo.',5,()=>data.combo);
goal('combo10','COMBAT','DOUBLE DIGITS','Land a 10-hit combo.',10,()=>data.combo);
goal('combo20','COMBAT','UNSTOPPABLE','Land a 20-hit combo.',20,()=>data.combo);
goal('riot50','COMBAT','START A RIOT','Perform 50 Riot attacks.',50,()=>data.riots);
for(let i=0;i<4;i++)goal('member'+i,'THE BAND',['VOICE OF CHAOS','LOW END RIOT','DOUBLE TIME','WALL OF NOISE'][i],
 'Perform '+RIOTS[i]+' 10 times with the '+NAMES[i].toLowerCase()+'.',10,()=>data.riotsByFighter[i]);
for(const [n,name] of [[5,'LAST ONE STANDING'],[10,'NO INTERMISSION'],[20,'STILL HERE SOMEHOW'],[30,'NO FUCKING BELL']])
 goal('survival'+n,'SURVIVAL',name,'Clear '+n+' waves in one ranked Survival run.',n,()=>data.survivalBest);
for(let i=0;i<3;i++)goal('rush'+i,'BOSS RUSH',['BOSS HUNTER','MINI-BOSS MAYHEM','GAUNTLET CONQUEROR'][i],
 'Complete the '+['7-boss Main','4-boss Mini','11-boss Full Gauntlet'][i]+' challenge.',[7,4,11][i],()=>data.rushCleared[i]);
goal('rushHard','BOSS RUSH','THE FINAL RIOT','Complete the 11-boss Full Gauntlet on Hard.',1,()=>+data.rushHard);
const known=new Set(goals.map(a=>a.id));
data.unlocked=[...new Set(data.unlocked.filter(id=>known.has(id)))];
const unlocked=new Set(data.unlocked);
function changed(){dirty=true;}
function flush(){
 if(!dirty)return true;
 try{localStorage.setItem(KEY,JSON.stringify(data));dirty=false;storageOK=true;return true;}
 catch{storageOK=false;return false;}
}
function unlock(quiet=false){
 let count=0;
 for(const a of goals)if(!unlocked.has(a.id)&&a.progress()>=a.target){
  unlocked.add(a.id);data.unlocked.push(a.id);count++;changed();if(!quiet)toasts.push(a.name);
 }
 if(count)flush();
 return count;
}
function increase(key,value){
 if(Number.isFinite(value)&&value>data[key]){data[key]=cap(value);changed();}
}
function scanRankedRecords(quiet=false){
 // Older ranked personal bests are reliable for mode-specific achievements,
 // but cannot reconstruct historical KO or individual fighter totals.
 for(let a=0;a<7;a++)for(let d=0;d<3;d++){
  const rec=window.RMSurvival?.record(a,d);
  if(rec){increase('survivalBest',rec.waves);increase('survivalScore',rec.score);}
 }
 for(let m=0;m<3;m++)for(let d=0;d<3;d++){
  const rec=window.RMBossRush?.record(m,d);
  if(!rec)continue;
  const count=Math.min([7,4,11][m],whole(rec.cleared));
  if(count>data.rushCleared[m]){data.rushCleared[m]=count;changed();}
  increase('rushScore',rec.score);
  if(count===[7,4,11][m]&&Number.isFinite(rec.fastest)&&rec.fastest>0){
   if(data.rushTimes[m]===null||rec.fastest<data.rushTimes[m]){data.rushTimes[m]=cap(rec.fastest);changed();}
   if(m===2&&d===2&&!data.rushHard){data.rushHard=true;changed();}
  }
 }
 unlock(quiet);
}
function rankedMode(){
 if(!playing||!p||trainingMode||SHOW_LAYOUT_TEST)return -1;
 if(window.RMSurvival?.active())return !TEST_INFINITE_HEALTH&&!window.RMSurvival.status().practice?1:-1;
 if(window.RMBossRush?.active())return !TEST_INFINITE_HEALTH&&!window.RMBossRush.status().practice?2:-1;
 if(TEST_INFINITE_HEALTH){disqualified.add(p);return -1;}
 return !showPreviewSession&&!disqualified.has(p)?0:-1;
}
function recordKO(e){
 const mode=rankedMode();
 if(mode<0||!e||e.hp>0||!Number.isFinite(e.hp)||counted.has(e))return;
 counted.add(e);data.kos++;data.killsByMode[mode]++;
 if(fighter>=0&&fighter<4)data.killsByFighter[fighter]++;
 if(e.boss)data.bosses++;else if(e.mini)data.minis++;
 changed();unlock();flush();
}
const oldKO=beginBarKO,oldStrike=barStrike,oldTag=changeTeamFighter,oldUpdate=update,oldDraw=draw,
 oldBossScene=bossScene,oldStart=start,oldEnd=end,oldReturn=returnMainMenu,oldPause=setPause,oldToggle=toggleTestHealth;
beginBarKO=function(e){
 const result=oldKO.apply(this,arguments);recordKO(e);return result;
};
barStrike=function(){
 const member=fighter,prior=p?.strike,wasReady=teamRiot[member]===0,mode=rankedMode();
 const result=oldStrike.apply(this,arguments);
 // Count the committed attack once, not each pulse of Drumstorm/Feedback.
 if(mode>=0&&wasReady&&p?.strike!==prior&&p?.strike?.special&&teamRiot[member]>0){
  data.riots++;data.riotsByFighter[member]++;changed();unlock();flush();
 }
 return result;
};
changeTeamFighter=function(i,forced){
 const mode=rankedMode(),result=oldTag.apply(this,arguments);
 if(mode>=0&&result&&!forced){data.tags++;changed();flush();}
 return result;
};
start=function(){
 const result=oldStart.apply(this,arguments);
 if(p&&TEST_INFINITE_HEALTH&&!window.RMSurvival?.active()&&!window.RMBossRush?.active())disqualified.add(p);
 return result;
};
toggleTestHealth=function(){
 const result=oldToggle.apply(this,arguments);
 if(p&&playing&&TEST_INFINITE_HEALTH&&!window.RMSurvival?.active()&&!window.RMBossRush?.active())disqualified.add(p);
 return result;
};
$('testHealthToggle').onclick=$('menuHealth').onclick=toggleTestHealth;
bossScene=function(){
 const mode=rankedMode();
 if(mode===0&&wave===6&&pending===0&&enemies.some(e=>e.boss&&e.hp<=0)&&
  enemies.every(e=>e.hp<=0&&!(e.ko>0))&&!clearedPlayers.has(p)){
  clearedPlayers.add(p);if(!data.chapters[level]){data.chapters[level]=true;changed();unlock();flush();}
 }
 const result=oldBossScene.apply(this,arguments);
 scanRankedRecords();flush();return result;
};
function rememberScore(mode){
 if(mode<0)return;
 if(Number.isFinite(score)&&score>data.scores[mode]){data.scores[mode]=whole(score);changed();}
 increase('combo',bestCombo);
}
end=function(){
 rememberScore(rankedMode());const result=oldEnd.apply(this,arguments);scanRankedRecords();flush();return result;
};
returnMainMenu=function(){
 rememberScore(rankedMode());const result=oldReturn.apply(this,arguments);scanRankedRecords();flush();return result;
};
setPause=function(){
 const result=oldPause.apply(this,arguments);flush();return result;
};
update=function(d){
 const mode=rankedMode(),advance=Number.isFinite(d)&&d>0&&!paused&&!helpOpen;
 const rest=mode===1?window.RMSurvival.status().rest:mode===2?window.RMBossRush.status().rest:0;
 if(advance&&mode>=0)rememberScore(mode);
 const before=playing,oldMode=mode;
 const r=oldUpdate.apply(this,arguments);
 if(advance){
  if(mode>=0){
   if(!rest){data.seconds+=d;changed();}
   rememberScore(oldMode);unlock();
  }
  scanClock+=d;saveClock+=d;
  if(toastTime>0)toastTime=Math.max(0,toastTime-d);
  if(toastTime<=0){toast=toasts.shift()||null;if(toast)toastTime=3.6;}
  if(scanClock>=1||before&&!playing){scanClock=0;scanRankedRecords();}
  if(saveClock>=5||before&&!playing){saveClock=0;flush();}
 }
 return r;
};
draw=function(){
 const r=oldDraw.apply(this,arguments);
 if(!playing||!toast||toastTime<=0||rankedMode()<0)return r;
 // Canvas toast stays out of the health HUD, boss gauge and touch controls.
 g.save();g.globalAlpha=Math.min(1,toastTime*2);
 g.fillStyle='#1b1216f2';g.fillRect(16,100,244,65);
 g.strokeStyle='#d3ac71';g.lineWidth=2;g.strokeRect(16,100,244,65);
 g.fillStyle='#c59c5c';g.fillRect(16,100,5,65);
 g.textAlign='left';g.fillStyle='#e8bb73';g.font='bold 12px Arial';g.fillText('ACHIEVEMENT UNLOCKED',30,121);
 g.fillStyle='#fff0c9';g.font='bold italic 20px Impact,Arial';g.fillText(toast,30,147,216);
 g.restore();return r;
};
window.addEventListener('pagehide',flush);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
scanRankedRecords(true);unlock(true);flush();
const raceTime=v=>v===null?'—':Math.floor(v/60)+':'+String(Math.floor(v)%60).padStart(2,'0')+'.'+String(Math.floor(v*100)%100).padStart(2,'0');
const tile=(k,v)=>'<div class="crStat"><small>'+k+'</small><strong>'+v+'</strong></div>';
function renderPanel(){
 scanRankedRecords(true);flush();
 $('crCount').textContent=unlocked.size+' / '+goals.length+' UNLOCKED';
 $('crOverall').value=unlocked.size;
 $('crAchievementsTab').setAttribute('aria-pressed',String(tab==='achievements'));
 $('crStatsTab').setAttribute('aria-pressed',String(tab==='stats'));
 $('crAchievements').hidden=tab!=='achievements';$('crStats').hidden=tab!=='stats';
 $('crStorage').textContent=storageOK?'Progress saves automatically on this device.':'Local storage is unavailable; progress may be lost when you close the game.';
 if(tab==='achievements'){
  $('crAchievements').innerHTML=['CAMPAIGN','COMBAT','THE BAND','SURVIVAL','BOSS RUSH'].map(group=>{
   const groupGoals=goals.filter(a=>a.group===group);
   return '<section class="crGroup"><h3>'+group+' <span>'+groupGoals.filter(a=>unlocked.has(a.id)).length+'/'+groupGoals.length+'</span></h3>'+
   groupGoals.map(a=>{
    const yes=unlocked.has(a.id),progress=Math.min(a.target,whole(a.progress()));
    return '<article class="crAchievement '+(yes?'earned':'')+'"><div class="crEmblem" aria-hidden="true">'+(yes?'✓':'◆')+'</div><div><b>'+a.name+'</b><p>'+a.desc+'</p><div class="crProgress"><progress max="'+a.target+'" value="'+(yes?a.target:progress)+'"></progress><span>'+(yes?'UNLOCKED':progress+'/'+a.target)+'</span></div></div></article>';
   }).join('')+'</section>';
  }).join('');
 }else{
  $('crStats').innerHTML='<h3>CAREER TOTALS</h3><div class="crGrid">'+
   tile('ENEMIES DEFEATED',fmt(data.kos))+tile('MAIN BOSSES',fmt(data.bosses))+tile('MINI-BOSSES',fmt(data.minis))+
   tile('BEST COMBO','x'+fmt(data.combo))+tile('RIOT ATTACKS',fmt(data.riots))+tile('MANUAL TAGS',fmt(data.tags))+
   tile('FIGHT TIME',duration(data.seconds))+tile('CAMPAIGN CLEARS',data.chapters.filter(Boolean).length+'/7')+
   '</div><h3>THE BAND</h3><div class="crMembers">'+NAMES.map((n,i)=>'<div class="crMember" style="--member:'+['#d44b42','#73c34d','#eabd4b','#53b4e7'][i]+'"><b>'+n+'</b><span>'+fmt(data.killsByFighter[i])+' KOs</span><span>'+fmt(data.riotsByFighter[i])+' RIOTS</span></div>').join('')+
   '</div><h3>MODE RECORDS</h3><div class="crGrid">'+tile('CAMPAIGN HIGH SCORE',fmt(data.scores[0]))+
   tile('SURVIVAL HIGH SCORE',fmt(Math.max(data.scores[1],data.survivalScore)))+tile('BEST SURVIVAL WAVES',fmt(data.survivalBest))+
   tile('BOSS RUSH HIGH SCORE',fmt(Math.max(data.scores[2],data.rushScore)))+
   '</div><div class="crMembers">'+['MAIN BOSSES','MINI-BOSSES','FULL GAUNTLET'].map((n,i)=>'<div class="crMember"><b>'+n+'</b><span>'+data.rushCleared[i]+'/'+[7,4,11][i]+' CLEARED</span><span>'+raceTime(data.rushTimes[i])+'</span></div>').join('')+'</div>';
 }
}
function openPanel(){
 if(playing)return;
 panelOpen=true;tab='achievements';$('rmCareer').hidden=false;menu.inert=true;$('tools').inert=true;
 renderPanel();$('crBack').focus();
}
function closePanel(){
 panelOpen=false;$('rmCareer').hidden=true;menu.inert=false;$('tools').inert=false;$('careerOpen').focus();
}
const style=document.createElement('style');
style.textContent=`
#menu .rmCampaign #careerOpen{grid-column:1/-1;background:linear-gradient(#6c452c,#301c1b);border-color:#e0b276;min-height:44px!important;color:#ffdf9f}
#rmCareer[hidden],#rmCareer [hidden]{display:none!important}
#rmCareer{position:fixed;inset:0;z-index:31;display:flex;justify-content:center;align-items:safe center;padding:12px;box-sizing:border-box;background:#110d10f7;overflow:auto;touch-action:pan-y;color:#f9dfbe;font:13px Arial}
#rmCareer .rmPauseCard{box-sizing:border-box;width:min(100%,620px);margin:auto;padding:16px;display:grid;gap:12px;background:var(--rmPrint),linear-gradient(145deg,#3c292b,#191116 70%);border:2px solid #9a7c5f;box-shadow:4px 5px #070506;min-height:0}
#rmCareer h2{font:900 italic clamp(24px,5vw,34px) Impact,Arial;color:#ffdb9d;letter-spacing:.04em;margin:0;text-shadow:2px 2px #17090d}
#rmCareer h3{font:900 italic 17px Impact,Arial;color:#e7bb80;letter-spacing:.055em;margin:10px 0 5px;display:flex;justify-content:space-between}
#rmCareer h3 span{font:700 12px Arial}
#rmCareer button{width:100%;min-height:44px;padding:8px;border:1px solid #a78a71;background:linear-gradient(#4e3a39,#271c20);box-shadow:0 3px #080608;font:bold 13px Arial;color:#fbe1c3;touch-action:manipulation;clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);cursor:pointer}
#rmCareer .rmHeader{position:sticky;top:0;z-index:2;background:#2d1e22;padding:5px 0}
#rmCareer .rmHeader button{width:auto;min-width:82px;min-height:35px}
#rmCareer .crTabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#rmCareer button[aria-pressed="true"]{background:linear-gradient(#9c262c,#5f151b);border:2px solid #d4b293;color:#fff0d4}
#rmCareer .crHero{padding:10px 12px;background:linear-gradient(130deg,#64252b,#25161b);border:1px solid #bc9162;display:grid;gap:7px}
#rmCareer #crCount{font:900 italic 24px Impact,Arial;color:#ffdc91}
#rmCareer progress{appearance:none;width:100%;height:8px;border:0;border-radius:0;background:#100d0e;color:#ce9450;vertical-align:middle}
#rmCareer progress::-webkit-progress-bar{background:#100d0e}
#rmCareer progress::-webkit-progress-value{background:linear-gradient(90deg,#b66a42,#f2c97e)}
#rmCareer progress::-moz-progress-bar{background:#d9ad64}
#rmCareer .crNote{font:12px/1.4 Arial;color:#ddc6ad;margin:0}
#rmCareer .crGroup{display:grid;gap:5px}
#rmCareer .crAchievement{display:grid;grid-template-columns:38px minmax(0,1fr);align-items:center;gap:10px;padding:10px;border:1px solid #68564a;background:#20191c}
#rmCareer .crAchievement.earned{border-color:#b19359;background:linear-gradient(130deg,#4b3026,#2c181a)}
#rmCareer .crAchievement b{font:bold 13px Arial;color:#ffdfad}
#rmCareer .crAchievement p{font:12px/1.4 Arial;color:#cdbba9;margin:3px 0 6px}
#rmCareer .crEmblem{width:34px;height:34px;display:grid;place-items:center;border:1px solid #776b5d;color:#9d9284;background:#171417;font:bold 19px Arial;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
#rmCareer .earned .crEmblem{color:#331c13;background:linear-gradient(#ffe0a5,#c18a46);border-color:#f1ca81}
#rmCareer .crProgress{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}
#rmCareer .crProgress span{font:bold 10px Arial;color:#e0bf8a}
#rmCareer .crGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#rmCareer .crStat{border:1px solid #775648;border-left:3px solid #ac433d;background:linear-gradient(130deg,#4a2427,#21151a);padding:9px;display:grid;gap:4px}
#rmCareer .crStat small{color:#d6b58c;font:bold 10px Arial;letter-spacing:.05em}
#rmCareer .crStat strong{font:900 22px Impact,Arial;color:#ffdfab;letter-spacing:.02em;overflow-wrap:anywhere}
#rmCareer .crMembers{display:grid;gap:6px;margin-top:7px}
#rmCareer .crMember{display:grid;grid-template-columns:1.25fr 1fr .9fr;gap:6px;align-items:center;border:1px solid #775648;border-left:3px solid var(--member,#bd9568);background:#281c20;padding:10px;min-width:0}
#rmCareer .crMember b{color:#ffdfab;font-size:12px}
#rmCareer .crMember span{font-size:11px;color:#e2c29b;text-align:right}
@media(max-width:375px){#rmCareer{padding:6px}#rmCareer .rmPauseCard{padding:10px}#rmCareer .crStat strong{font-size:19px}}
`;
(document.head||document.body).appendChild(style);
const button=document.createElement('button');button.id='careerOpen';button.type='button';button.textContent='CAREER & ACHIEVEMENTS';document.querySelector('#menu .rmCampaign').append(button);
const panel=document.createElement('section');panel.id='rmCareer';panel.hidden=true;
panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','crTitle');
panel.innerHTML=`<div class="rmPauseCard">
<header class="rmHeader"><h2 id="crTitle">RIOT MOUTH CAREER</h2><button id="crBack" type="button">BACK</button></header>
<div class="crHero"><strong id="crCount">0 / 30 UNLOCKED</strong><progress id="crOverall" max="30" value="0" aria-label="Achievements unlocked"></progress></div>
<p class="crNote">Ranked fights only. Switch infinite health OFF for campaign achievements. Practice and level previews do not count.</p>
<div class="crTabs"><button id="crAchievementsTab" type="button" aria-pressed="true">ACHIEVEMENTS</button><button id="crStatsTab" type="button" aria-pressed="false">CAREER STATS</button></div>
<div id="crAchievements"></div><div id="crStats" hidden></div>
<p class="crNote" id="crStorage"></p>
</div>`;
document.body.appendChild(panel);
$('careerOpen').onclick=openPanel;$('crBack').onclick=closePanel;
$('crAchievementsTab').onclick=()=>{tab='achievements';renderPanel();};
$('crStatsTab').onclick=()=>{tab='stats';renderPanel();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panelOpen)closePanel();});
window.RMCareer=Object.freeze({version:'1.0',stats:()=>JSON.parse(JSON.stringify(data)),
 achievements:()=>goals.map(a=>({id:a.id,group:a.group,name:a.name,description:a.desc,target:a.target,
  progress:Math.min(a.target,whole(a.progress())),unlocked:unlocked.has(a.id)})),flush});
})();
