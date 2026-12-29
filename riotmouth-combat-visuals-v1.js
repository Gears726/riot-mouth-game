/* Riot Mouth V12.4: render-only combat motion, existing artwork and hit timings preserved. */
(()=>{
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),E=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(q,a,b)=>Math.sin(Math.PI*clamp((q-a)/(b-a)));
const isRiot=e=>e.barReact?.kind==='riot';
const orig={member:barMemberPose,bass:drawNewBassist,singer:drawNewSinger,drum:drawNewDrummer,guitar:drawNewGuitar,shop:shopPose,gas:gasPose,show:showFallPose,lot:lotKOFrame,lotDraw:drawLotEnemy,bar:drawBarReaction,ko:drawBarKO,impact:drawBarImpact};
function attackActive(a){return combatMode()&&p.at>0&&(a===2||a===3)&&p.hurt<=0&&!p.dodgeTimer&&!p.knockTime&&!p.blocking;}
function ordinary(a){return attackActive(a)&&!['finish','riot','throw'].includes(p.attackStyle);}
function hitTime(){return clamp(barHitMoment(p.attackStyle,fighter));}
/* Accelerate into the actual contact beat, follow through and return smoothly.
   The render offset is never fed back into the player's world position. */
function motion(a,q){
 const style=activeStrikeStyle(a),hit=Math.max(.16,Math.min(.8,hitTime()));
 const power=style==='heavy'||style==='counter',kick=a===3,run=style==='run',air=style==='air';
 const retreat=(power?[9,11,8,12]:[3,4,3,4])[fighter];
 const reach=(power?[24,30,20,29]:[11,16,10,17])[fighter]+(kick?3:0);
 const windEnd=hit*.62,after=Math.min(.90,hit+.075);
 let dx,lean;
 if(q<windEnd){const u=E(q/windEnd);dx=-retreat*u;lean=-.05*u;}
 else if(q<hit){const u=E((q-windEnd)/(hit-windEnd));dx=-retreat+(reach+retreat)*u;lean=-.05+(.05+(kick?-.027:.065))*u;}
 else if(q<after){const u=E((q-hit)/(after-hit));dx=reach+(power?4:2)*u;lean=(kick?-.027:.065)*(1-.28*u);}
 else {const u=E((q-after)/(1-after));dx=(reach+(power?4:2))*(1-u);lean=(kick?-.02:.047)*(1-u);}
 // Feet remain anchored; keep only a small, readable shoulder/torso rotation.
 if(run)dx+=5*pulse(q,0,1);
 const lift=air?2*pulse(q,0,1):kick?2.5*pulse(q,hit-.16,after+.1):0;
 g.translate(dx,-lift);g.rotate(lean);
}
function standardPose(a,q,m){
 if(!ordinary(a))return orig.member(a,q,m);
 const style=activeStrikeStyle(a),hit=barHitMoment(style,m),kick=a===3;
 if(style==='air'||style==='ground'||style==='run')return orig.member(a,q,m);
 const heavy=style==='heavy'||style==='counter';
 if(kick){
  if(q<hit-.16)return heavy&&q<.14?0:5;
  if(q<hit-.045)return 5; // articulated chamber is rendered by the member wrapper
  if(q<hit+.13)return 7;
  if(q<hit+.21)return 5;
  return q>.91?0:5;
 }
 if(q<hit-.065)return heavy&&q<.15?0:5;
 if(q<hit+.12)return 6;
 return q>.89?0:5;
}
barMemberPose=standardPose;
function swingTrail(a,q,m){
 if(!attackActive(a)||p.attackStyle==='finish'||p.attackStyle==='throw')return;
 const hit=barHitMoment(p.attackStyle,m),z=(q-(hit-.105))/.225;
 if(z<=0||z>=1)return;
 const strong=p.attackStyle==='heavy'||p.attackStyle==='counter'||p.attackStyle==='run',kick=a===3;
 const h=PLAYER_STAND_HEIGHT[m]*PLAYER_DRAW_SCALE[m]*(level<=1?1:167/200),r=kick?h*.59:h*.46;
 const x=(kick?.34:.19)*h,y=kick?-.51*h:-.73*h,u=E(z),a0=Math.sin(Math.PI*z);
 g.save();try{
  // Short contact-adjacent directional streaks, no translucent duplicate fighters.
  g.lineCap='round';g.lineJoin='round';g.globalAlpha=(strong?.56:.30)*a0;
  g.strokeStyle=strong?'#f1a955':'#dbcbbb';g.lineWidth=strong?4.5:2.2;
  g.beginPath();g.moveTo(x-r*.30,y+(kick?24:8));g.quadraticCurveTo(x+r*.43,y-(kick?38:10),x+r*(.8+.22*u),y+(kick?-8:-5));g.stroke();
  g.globalAlpha=(strong?.72:.42)*a0;g.strokeStyle='#fff4d7';g.lineWidth=strong?2.2:1.25;
  g.beginPath();g.moveTo(x+r*.06,y+(kick?14:4));g.quadraticCurveTo(x+r*.56,y-(kick?21:3),x+r*(.86+.20*u),y-2);g.stroke();
 }finally{g.restore();}
}
/*
 Segment the existing extension frame at a measured elbow/knee joint. The
 detached forearm or calf rotates rigidly, while the head, torso and planted
 foot keep the exact source dimensions. No new artwork or body scaling.
*/
const joint={
 0:{p:[124,52,116,29,81],k:[121,88,115,32,128]},
 2:{p:[123,46,116,24,75],k:[121,87,114,33,130]},
 3:{p:[118,68,111,43,95],k:[129,88,122,36,131]}
};
function articulate(m,a,q){
 if(!ordinary(a)||['air','ground','run'].includes(p.attackStyle))return false;
 const kick=a===3,hit=barHitMoment(p.attackStyle,m),before=hit-(kick?.17:.14),contact=hit-.023,back=hit+(kick?.115:.105),end=hit+(kick?.235:.21);
 let theta;
 if(q>=before&&q<contact)theta=(kick?1.22:1.18)*(1-E((q-before)/(contact-before)));
 else if(q>=back&&q<end)theta=(kick?1.18:1.10)*E((q-back)/(end-back));
 else return false;
 if(theta<.035)return false;
 const i=kick?7:6,im=([SINGER_FRAMES,null,DRUM_FRAMES,GUIT_FRAMES][m])[i];
 if(!im?.complete||!im.naturalWidth)return false;
 const [px,py,cut,top0,bot0]=joint[m][kick?'k':'p'],top=PLAYER_BODY_TOP[m][0][i],height=PLAYER_BODY_HEIGHT[m][0][i];
 const sc=PLAYER_DRAW_SCALE[m]*PLAYER_STAND_HEIGHT[m]/height*(level<=1?1:167/200),ground=m===2&&i===7?210:PLAYER_GROUND[m][0][i],anchor=PLAYER_ANCHOR[m][0][i];
 const crop=m===3&&top>0?Math.max(0,top-2):0,bottom=m===2&&i===7?210:im.naturalHeight,w=im.naturalWidth;
 const y0=Math.max(crop,top0),y1=Math.min(bottom,bot0),split=cut+4;
 // Keep a little overlap over the joint so no transparent cut is visible.
 function part(x,y,width,h){if(width>0&&h>0)g.drawImage(im,x,y,width,h,(x-anchor)*sc,(y-ground)*sc,width*sc,h*sc);}
 g.save();try{
  g.save();g.translate((px-anchor)*sc,(py-ground)*sc);g.rotate(theta);
  g.drawImage(im,cut,y0,w-cut,y1-y0,(cut-px)*sc,(y0-py)*sc,(w-cut)*sc,(y1-y0)*sc);
  g.restore();
  part(0,crop,split,bottom-crop);
  part(split,crop,w-split,y0-crop);
  part(split,y1,w-split,bottom-y1);
 }finally{g.restore();}
 return true;
}
drawNewSinger=function(a,q){swingTrail(a,q,0);return articulate(0,a,q)||orig.singer(a,q);};
drawNewDrummer=function(a,q){swingTrail(a,q,2);return articulate(2,a,q)||orig.drum(a,q);};
drawNewGuitar=function(a,q){swingTrail(a,q,3);return articulate(3,a,q)||orig.guitar(a,q);};
drawNewBassist=function(a,q){
 swingTrail(a,q,1);
 if(!ordinary(a)||weapon>0&&instrument===3&&a===2)return orig.bass(a,q);
 const style=activeStrikeStyle(a),hit=barHitMoment(style,1),k=a===3?3:2;
 if(['air','ground','run'].includes(style))return orig.bass(a,q);
 // Bassist has six actual punch and kick frames. Contact uses the fully extended frame.
 let i;
 if(k===2)i=q<hit-.20?0:q<hit-.045?1:q<hit+.105?2:q<hit+.19?3:q<hit+.29?4:5;
 else i=q<hit-.19?0:q<hit-.095?1:q<hit-.018?2:q<hit+.13?3:q<hit+.23?4:5;
 return drawAlignedPlayer(BASS_FRAMES[k][i],1,k,i,true)||orig.bass(a,q);
};
/* Shared fall timing: recoil -> braced stagger/knee -> actual prone -> settle.
   Never squash or change an enemy's sprite scale; reuse the already calibrated dimensions. */
function phase(e,stand,fall,stagger,knee=stagger){
 const dead=e.hp<=0,down=e.down>0,r=e.barReact,f=dead?e.lotKO:r;
 let idx=stand,lift=0,shift=0,tilt=0,face=0;
 if((dead||down)&&f){
  const land=Math.max(.12,dead?f.land:f.fall||.23),u=clamp(f.age/land);
  face=dead?f.face:-f.dir;
  if(u<.32){const z=E(u/.32);idx=stagger;shift=-9*z;tilt=-.08*z;lift=-3*Math.sin(Math.PI*z);}
  else if(u<.68){const z=E((u-.32)/.36);idx=knee;shift=-9-5*z;tilt=-.08-.08*Math.sin(Math.PI*z);lift=0;}
  else if(u<1){const z=clamp((u-.68)/.32);idx=fall;shift=-14*(1-E(z));lift=-20*(1-z*z);}
  else{
   idx=fall;
   const bounce=clamp((f.age-land)/.15);lift=-3.5*Math.sin(bounce*Math.PI);
   if(!dead&&e.down<=.30){
    const z=E(1-e.down/.30);
    if(z>.30&&z<.83){idx=knee;shift=-7*(1-z);tilt=-.16*(1-z);}
    else if(z>=.83){idx=stand;shift=-2*(1-z);}
   }
  }
 }else if(dead||down){idx=fall;}
 else if(r&&e.hit>0){
  const u=clamp(r.age/Math.max(.12,r.stun)),z=u<.20?E(u/.20):1-E((u-.20)/.80);
  const strength=r.kind==='quick'?.65:r.kind==='kick'?.86:1;
  idx=stagger;face=-r.dir;shift=-11*z*strength;tilt=-.095*z*strength;lift=-1.5*pulse(u,0,1);
 }
 return {idx,lift,shift,tilt,face,sy:1};
}
shopPose=function(e,stand,fall,stagger){if(isRiot(e))return orig.shop(e,stand,fall,stagger);return phase(e,stand,fall,stagger);};
gasPose=function(e,stand,fall,stagger=stand){
 if(isRiot(e))return orig.gas(e,stand,fall,stagger);
 return phase(e,stand,fall,stagger,stagger);
};
showFallPose=function(e,stand){if(isRiot(e))return orig.show(e,stand);return phase(e,stand,11,9,10);};
lotKOFrame=function(e){
 if(isRiot(e)||!e.lotKO)return orig.lot(e);
 const p0=phase(e,0,5,6,7);return {idx:p0.idx,lift:p0.lift,shift:p0.shift,tilt:p0.tilt};
};
drawLotEnemy=function(e){
 if(isRiot(e)||e.hp>0&&!(e.down>0||e.hit>0)||!e.barReact&&!e.lotKO)return orig.lotDraw(e);
 const row=LOT_FOES[e.type];if(!row)return orig.lotDraw(e);
 const dead=e.hp<=0,m=lotMotion(e,true),pose=phase(e,0,5,6,7),a=row[pose.idx],use=a?.img.complete&&a.img.naturalWidth?a:row[0];
 if(!use?.img.complete||!use.img.naturalWidth)return orig.lotDraw(e);
 const scale=LOT_HEIGHTS[e.type]/use.base;
 g.save();try{
  g.scale(pose.face||m.face,1);
  if(e.throwFlight>0&&!dead)g.translate(0,-Math.sin(e.throwFlight/.38*Math.PI)*36);
  if(dead)g.globalAlpha*=Math.min(1,(e.ko||0)/.36);
  else if(e.hit>0&&e.down<=0)g.filter='brightness(1.05)';
  g.translate(pose.shift,pose.lift);g.rotate(pose.tilt);
  g.drawImage(use.img,-use.x*scale,-use.y*scale,use.w*scale,use.h*scale);
 }finally{g.restore();}
};
drawBarReaction=function(e,k,poses,idle){
 if(isRiot(e)||e.hp<=0||!e.barReact)return orig.bar(e,k,poses,idle);
 const r=e.barReact,down=e.down>0;
 if(!down&&r.age>=r.stun)return false;
 const recoil=poses[2],prone=poses[3],kneel=EXTRA_POSES[k][3],crop=[[248,282],[217,287],[214,278],[227,303]][k],scale=174/poses[0].h;
 if(![recoil,prone,kneel].every(x=>x?.img.complete&&x.img.naturalWidth)||!idle?.naturalWidth)return orig.bar(e,k,poses,idle);
 // Using the original kneeling and grounded art avoids rotating an upright character onto the floor.
 const pose=phase(e,0,3,2,4),face=pose.face||-r.dir||1;g.save();
 try{
  g.scale(face,1);g.translate(pose.shift,pose.lift);g.rotate(pose.tilt);
  if(pose.idx===0){const h=174,w=h*idle.naturalWidth/idle.naturalHeight;g.drawImage(idle,-w/2,-h,w,h);}
  else if(pose.idx===2){const w=crop[0]*scale,h=crop[1]*scale;g.drawImage(recoil.img,0,0,crop[0],crop[1],-w/2,-h,w,h);}
  else{const a=pose.idx===4?kneel:prone,w=a.w*scale,h=a.h*scale;g.drawImage(a.img,-w/2-(pose.idx===3?18:0),-h,w,h);}
 }finally{g.restore();}
 return true;
};
/* Crisp comic-book impact accents. Keep all of the signature Riot effects exactly as shipped. */
drawBarImpact=function(f){
 const kind=f.barImpact;
 if(kind==='riot'||kind==='block'||kind==='land')return orig.impact(f);
 const q=clamp(1-f.life/f.total),dir=f.dir||1,finish=kind==='finish'||kind==='throw',heavy=finish||['heavy','counter','run','air'].includes(kind);
 const r=finish?29:heavy?21:kind==='kick'?15:11,expand=1+q*.8;
 g.save();try{
  g.translate(f.x,f.y);g.lineCap='round';g.lineJoin='round';
  // Bright contact core is brief rather than a prolonged flash on the whole screen.
  const core=Math.pow(1-q,1.8);
  if(q<.58){
   g.globalAlpha=core;g.fillStyle=finish?'#fff3cc':heavy?'#ffe0a0':'#fff2db';g.strokeStyle='#3a1e1a';g.lineWidth=1.7;
   g.beginPath();for(let j=0;j<20;j++){const th=j*Math.PI/10,rad=(j%2===0?1:.34)*r*expand,xx=Math.cos(th)*rad*(1.18+q*.3),yy=Math.sin(th)*rad*.82;j?g.lineTo(xx,yy):g.moveTo(xx,yy);}g.closePath();g.fill();g.stroke();
  }
  const rays=heavy?9:5;g.globalAlpha=Math.pow(1-q,.65)*.92;
  for(let j=0;j<rays;j++){
   const th=(j-(rays-1)/2)*(heavy?.34:.44),x=Math.cos(th)*dir,y=Math.sin(th);
   const start=r*.7+q*(finish?64:heavy?46:26),len=(finish?29:heavy?21:12)*(1-q)+3;
   g.strokeStyle=j%3===0?'#fff9e9':j%2?'#ffb95b':'#ffda96';g.lineWidth=(heavy?2.7:1.8)*(1-q*.65);
   g.beginPath();g.moveTo(x*start,y*start);g.lineTo(x*(start+len),y*(start+len));g.stroke();
  }
  if(heavy){
   g.globalAlpha=(1-q)*.62;g.strokeStyle=finish?'#ffcc74':'#e9af73';g.lineWidth=finish?3:2;
   g.beginPath();g.ellipse(dir*q*12,0,r+q*(finish?84:57),Math.max(1,r*.55+q*(finish?36:24)),0,0,Math.PI*2);g.stroke();
   for(let j=0;j<(finish?7:4);j++){
    const a=(j*2.399+kind.length*.3),d=12+q*(30+j*6);
    g.globalAlpha=(1-q)*.63;g.fillStyle=j%2?'#f6d2a0':'#ffb45e';g.beginPath();g.arc(dir*Math.cos(a)*d,Math.sin(a)*d*.7+q*q*12,Math.max(.6,(1-q)*(j%2?2.5:1.5)),0,2*Math.PI);g.fill();
   }
  }
 }finally{g.restore();}
};
window.RMCombatVisuals={motion};
})();
