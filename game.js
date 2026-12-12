const W=21,H=11,S=60,HUD_H=64,BW=W*S,BH=HUD_H+H*S,cv=document.getElementById('c'),g=cv.getContext('2d');
const D=[[1,0],[-1,0],[0,1],[0,-1]],PCX=10.5,PCY=4.5,PCT=[[10,4],[11,4],[10,5],[11,5]],PORTS=[[3,2],[17,8],[0,8],[20,2]],UOFF=(W*S-900)/2,REGION_END=[4,8];
const inPC=(x,y)=>x>=10&&x<=11&&y>=4&&y<=5;
const LASER_OFF=[[0],[-6.5,6.5],[-10,0,10]]; // one emitter per beam: level 1/2/3 = 1/2/3 beams
const TOW={
 wall:{name:'Wall',cost:5,clean:3,hp:90,col:'#849ca8'},
 scan:{name:'Laser',cost:25,clean:12,hp:60,col:'#45d9ff',range:2.8,dmg:8,cd:.4},
 blast:{name:'Blaster',cost:60,clean:20,hp:70,col:'#ff9f38',range:2.5,dmg:28,cd:1.5,splash:1.1,slow:2},
 cleaner:{name:'Cleaner',cost:80,clean:40,hp:60,col:'#4de89d',aura:3.6,ccd:4}
};
const FOE={
 bug:{hp:28,sp:1.5,dps:6,wall:12,pay:4,hit:5,col:'#ff545e',r:11},
 worm:{hp:80,sp:1.1,dps:6,wall:12,pay:9,hit:8,col:'#ff47c8',r:11},
 brute:{hp:330,sp:.7,dps:36,wall:2,pay:15,hit:15,col:'#f08c2b',r:19,armor:3},
 glitch:{hp:14,sp:3,dps:4,wall:4,pay:3,hit:4,col:'#5ff0ff',r:8}
};
const WAVES=[
 {bug:6},
 {bug:10},
 {bug:12,worm:2},
 {bug:12,worm:3,glitch:3},
 {bug:14,worm:4,brute:1,glitch:4},
 {bug:20,worm:6,brute:3,glitch:7},
 {bug:28,worm:9,brute:5,glitch:9},
 {bug:34,worm:12,brute:8,glitch:12},
 {bug:36,worm:14,brute:8,glitch:12},
 {bug:40,worm:16,brute:10,glitch:14},
 {bug:44,worm:18,brute:11,glitch:16},
 {bug:48,worm:20,brute:13,glitch:18}
];
// Tunables: checkpoint recovery, Glitch boot-up and spawn rhythm
const CP_HEAL=.5,CP_PC_FLOOR=60,GLITCH_BOOT=[1,2],SPAWN={gap:[.15,.85],pause:[1.2,2],group:[4,8],burst:[.12,.22]};
// 80/20 rule: the first ~80% of the run is easy or medium (<= ~1.9x), the last ~20% is hard then extreme (up to 4x); scales to any wave count
const tough=w=>1+3*Math.pow((w-1)/Math.max(1,WAVES.length-1),6);
const bruteRamp=w=>.55+.6*(w-1)/Math.max(1,WAVES.length-1); // brutes start light and finish heavy

// Theme constants: Chunky Retro-Hardware Toybox
const INK='#081219';
const CASE_TOP='#ebe4d5';
const CASE_MID='#d4cbb8';
const CASE_LIP='#b0a692';
const SLATE_TOP='#22333f';
const SLATE_LIP='#121d26';
const SANS='"Plus Jakarta Sans",system-ui,-apple-system,sans-serif';
const MONO='"JetBrains Mono",ui-monospace,SFMono-Regular,monospace';

let G,speed=1,mute=false,AC,intro=false,upHint=false,best=0,resumed=false;
// Local-only test shortcut: ?bits=500 (ignored on any real host such as CrazyGames)
let DEBUG_BITS=0,DEBUG_REGION=1,DEBUG_PRESSURE=0;
try{if(['','localhost','127.0.0.1'].includes(location.hostname)){const q=new URLSearchParams(location.search);DEBUG_BITS=Math.min(9999,+q.get('bits')||0);DEBUG_REGION=Math.max(1,Math.min(3,+q.get('region')||1));DEBUG_PRESSURE=+q.get('pressure')||0;}}catch(e){}
let V={w:BW,h:BH,dpr:1,s:1,fs:1,fox:0,foy:0,ox:0,oy:0};
// Camera: zoom 1 = Fit (whole board); V.s/V.ox/V.oy are the effective transform, V.fs/fox/foy the fit one (used by overlays)
const ZMIN=.85,ZMAX=1.8,cam={z:1,cx:BW/2,cy:HUD_H+H*S/2},clampN=(v,a,b)=>Math.max(a,Math.min(b,v));
let camBack=null,camTouched=0,camT=null,camInit=false,camLand=null,camHint=false,toast=null;
let hover={mx:-999,my:-999,sx:-999,sy:-999,fx:-999,fy:-999};
const HH=0; // no HUD band: chips float in the corners
let pauseFocus=-1;

// CrazyGames SDK v3 state
let cgEnv='',sdkReady=false,sdkMute=false,gameplayActive=false;
try{
 if(new URLSearchParams(location.search).get('muteAudio')==='true')sdkMute=true;
}catch(e){}

const isMuted=()=>sdkMute||mute;
function syncAudioContext(){
 if(!AC)return;
 try{
  if(isMuted()&&AC.state==='running')AC.suspend();
  else if(!isMuted()&&AC.state==='suspended')AC.resume();
 }catch(e){}
}
function syncSdkMute(settings){
 if(settings&&typeof settings.muteAudio==='boolean'){
  sdkMute=settings.muteAudio;
  syncAudioContext();
 }
}
async function initCrazyGames(){
 try{
  const sdk=window.CrazyGames&&window.CrazyGames.SDK;
  if(!sdk){cgEnv='none';uiMobile();return;}
  await sdk.init();
  sdkReady=true;cgEnv=String(sdk.environment||'unknown');uiMobile();
  try{sdk.game.loadingStart&&sdk.game.loadingStart();requestAnimationFrame(()=>requestAnimationFrame(()=>{try{sdk.game.loadingStop&&sdk.game.loadingStop();}catch(e){}}));}catch(e){}
  try{
   const d=sdkData();
   if(d){
    if(d.getItem('sti-intro'))intro=true;if(d.getItem('sti-mute')==='1')mute=true;
    best=Math.max(best,+d.getItem('sti-best')||0);
    const r=d.getItem('sti-run');
    if(!resumed&&r&&G&&G.wave===0&&!G.t.size&&!G.fight&&DEBUG_REGION===1&&loadRun(r))welcomeBack();
   }
  }catch(e){}
  syncSdkMute(sdk.game&&sdk.game.settings);
  if(sdk.game&&sdk.game.addSettingsChangeListener){
   sdk.game.addSettingsChangeListener(syncSdkMute);
  }
 }catch(e){cgEnv=cgEnv||'none';uiMobile();}
}
function sdkHappy(){try{const sdk=window.CrazyGames&&window.CrazyGames.SDK;if(sdkReady&&sdk&&sdk.game&&sdk.game.happytime)sdk.game.happytime();}catch(e){}}
function sdkGameplayStart(){
 if(gameplayActive)return;
 gameplayActive=true;
 try{
  const sdk=window.CrazyGames&&window.CrazyGames.SDK;
  if(sdkReady&&sdk&&sdk.game&&sdk.game.gameplayStart)sdk.game.gameplayStart();
 }catch(e){}
}
function sdkGameplayStop(){
 if(!gameplayActive)return;
 gameplayActive=false;
 try{
  const sdk=window.CrazyGames&&window.CrazyGames.SDK;
  if(sdkReady&&sdk&&sdk.game&&sdk.game.gameplayStop)sdk.game.gameplayStop();
 }catch(e){}
}

try{intro=!!localStorage.getItem('sti-intro');mute=localStorage.getItem('sti-mute')==='1';upHint=!!localStorage.getItem('sti-uphint');camHint=!!localStorage.getItem('sti-camhint');best=+localStorage.getItem('sti-best')||0;}catch(e){}
function welcomeBack(){resumed=true;intro=true;toast={text:"Welcome back! Let's keep going.",until:performance.now()+4500};}
const RUN_V=1;
function saveRun(){const c=G.cp,l=G.live;if(!c||(c.region===1&&c.wave===0&&!l))return;save('sti-run',JSON.stringify({v:RUN_V,first:G.first,cp:c,live:l||null}));}
function clearRun(){save('sti-run','');}
// A saved snapshot is only trusted if every field is sane; otherwise it is dropped
function cleanSnap(c){
 if(!c||!Array.isArray(c.t)||!(c.region>=1&&c.region<=3))return null;
 const num=(v,d)=>Number.isFinite(v)?v:d,t=[];
 for(const q of c.t){
  if(!q||!TOW[q.k]||!Number.isInteger(q.x)||!Number.isInteger(q.y)||q.x<0||q.x>=W||q.y<0||q.y>=H||inPC(q.x,q.y))return null;
  t.push({k:q.k,x:q.x,y:q.y,hp:num(q.hp,TOW[q.k].hp),lv:Math.max(1,Math.min(3,q.lv|0||1)),paid:num(q.paid,TOW[q.k].cost),sick:!!q.sick,spread:0});
 }
 const xl=num(c.xl,3),xr=num(c.xr,17);
 if(xl<0||xl>3||xr<17||xr>20)return null;
 return {...c,t,xl,xr,hp:num(c.hp,100),cycles:Math.max(0,num(c.cycles,0)),wave:Math.max(0,Math.min(WAVES.length-1,c.wave|0)),kills:num(c.kills,0),cleaned:num(c.cleaned,0),pressure:num(c.pressure,1),taught:!!c.taught};
}
function loadRun(raw){
 try{
  const o=JSON.parse(raw);if(!o||o.v!==RUN_V)return false;
  const cp=cleanSnap(o.cp),live=o.live?cleanSnap(o.live):null;
  if(!cp){clearRun();return false;}
  restoreCp(live||cp,o.first==='r'?'r':'l');
  G.cp=cp;G.live=live||null;return true;
 }catch(e){try{resetState('PLAY');}catch(e2){}clearRun();return false;}
}
function newRun(){clearRun();resetState('PLAY');}
function recordBest(won){
 const r=won?WAVES.length:Math.max(0,G.wave-1);
 G.newBest=r>best&&r>0;
 if(r>best){best=r;save('sti-best',String(best));}
}
function sdkData(){try{const d=window.CrazyGames&&window.CrazyGames.SDK&&window.CrazyGames.SDK.data;return sdkReady&&d?d:null;}catch(e){return null;}}
function save(k,v){
 try{localStorage.setItem(k,v);}catch(e){}
 try{const d=sdkData();if(d)d.setItem(k,v);}catch(e){}
}
const pcLabel=()=>'Your PC';

function markIntroDone(){
 intro=true;
 save('sti-intro','1');
}

const at=(x,y)=>G.t.get(x+y*W),inside=(x,y)=>x>=G.xl&&x<=G.xr&&y>=0&&y<H;
const px=v=>v*S+S/2,py=v=>HUD_H+v*S+S/2,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Multi-layered Web Audio Sound Engine (tactile hardware switches, plasma/laser FX, viral alerts, PC voice)
let MASTER,NOISE_BUF;
const SFX_CD={};
function initAudio(){
 if(!AC){
  AC=new AudioContext();
  const comp=AC.createDynamicsCompressor();
  comp.threshold.value=-16;comp.knee.value=14;comp.ratio.value=6;
  comp.attack.value=.003;comp.release.value=.16;
  MASTER=AC.createGain();MASTER.gain.value=.75;
  MASTER.connect(comp);comp.connect(AC.destination);
  const len=Math.floor(AC.sampleRate*1.2);
  NOISE_BUF=AC.createBuffer(1,len,AC.sampleRate);
  const ch=NOISE_BUF.getChannelData(0);
  let b0=0,b1=0,b2=0;
  for(let i=0;i<len;i++){
   const w=Math.random()*2-1;
   b0=.99765*b0+w*.099046;b1=.963*b1+w*.2965164;b2=.57*b2+w*1.0526913;
   ch[i]=(b0+b1+b2+w*.1848)*.18;
  }
 }
 if(AC.state==='suspended')AC.resume();
}
function sfx(name,arg){
 if(isMuted())return;
 try{
  initAudio();
  const nowMs=performance.now();
  const limits={gun:42,kill:45,spit:70,blast:85,infect:120,nav:25};
  if(limits[name]){
   if(SFX_CD[name]&&nowMs-SFX_CD[name]<limits[name])return;
   SFX_CD[name]=nowMs;
  }
  const t0=AC.currentTime;
  const j=(amt=.06)=>1+(Math.random()*2-1)*amt;
  const tone=(f0,f1,dur,type='sine',vol=.12,delay=0,lp=0)=>{
   const st=t0+delay,o=AC.createOscillator(),g0=AC.createGain();
   o.type=type;
   o.frequency.setValueAtTime(Math.max(20,f0),st);
   if(f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),st+dur);
   g0.gain.setValueAtTime(.0001,st);
   g0.gain.linearRampToValueAtTime(vol,st+Math.min(.006,dur*.25));
   g0.gain.exponentialRampToValueAtTime(.0008,st+dur);
   if(lp>0){
    const fl=AC.createBiquadFilter();fl.type='lowpass';fl.frequency.setValueAtTime(lp,st);
    o.connect(fl);fl.connect(g0);
   }else o.connect(g0);
   g0.connect(MASTER);o.start(st);o.stop(st+dur+.01);
  };
  const noise=(dur,freq,q=1.5,fType='bandpass',vol=.12,delay=0,fEnd=0)=>{
   const st=t0+delay,src=AC.createBufferSource(),fl=AC.createBiquadFilter(),g0=AC.createGain();
   src.buffer=NOISE_BUF;
   fl.type=fType;fl.Q.value=q;fl.frequency.setValueAtTime(freq,st);
   if(fEnd>0)fl.frequency.exponentialRampToValueAtTime(fEnd,st+dur);
   g0.gain.setValueAtTime(.0001,st);
   g0.gain.linearRampToValueAtTime(vol,st+Math.min(.005,dur*.25));
   g0.gain.exponentialRampToValueAtTime(.0008,st+dur);
   src.connect(fl);fl.connect(g0);g0.connect(MASTER);
   src.start(st,Math.random()*.5,dur+.02);
  };

  if(name==='click'){
   noise(.022,2400*j(.04),2.2,'bandpass',.14);
   tone(210*j(.03),90,.045,'triangle',.14);
   tone(1180,920,.035,'sine',.05);
  }else if(name==='nav'){
   noise(.014,3200,2.8,'highpass',.07);
   tone(920,740,.03,'sine',.045);
  }else if(name==='pause'){
   noise(.025,1600,1.8,'bandpass',.12);
   tone(560,220,.18,'triangle',.12,0,1800);
   tone(280,110,.2,'sine',.1);
  }else if(name==='resume'){
   noise(.022,2200,2,'bandpass',.1);
   tone(392,392,.09,'triangle',.1,0,2400);
   tone(587.33,587.33,.1,'sine',.11,.05);
   tone(783.99,783.99,.16,'sine',.1,.1);
  }else if(name==='unmute'){
   tone(523.25,523.25,.09,'triangle',.11);
   tone(783.99,783.99,.14,'sine',.12,.055);
  }else if(name==='speed'){
   if(arg){tone(440,440,.06,'triangle',.09);tone(660,660,.06,'triangle',.09,.045);tone(880,880,.1,'sine',.1,.09);}
   else{tone(660,660,.06,'triangle',.09);tone(440,440,.1,'sine',.1,.05);}
  }else if(name==='error'){
   tone(175,155,.08,'sawtooth',.08,0,680);tone(169,148,.08,'triangle',.08,0,680);
   tone(155,128,.12,'sawtooth',.09,.095,620);tone(149,122,.12,'triangle',.09,.095,620);
  }else if(name==='build'){
   noise(.035,1900,1.8,'bandpass',.16);
   tone(160,58,.08,'sine',.18);
   if(arg==='wall'){tone(293.66,293.66,.1,'triangle',.1,.02,1400);tone(440,440,.14,'sine',.11,.06);}
   else if(arg==='blast'){tone(220,330,.12,'sawtooth',.08,.02,1100);tone(440,440,.16,'triangle',.11,.07);}
   else{tone(523.25,659.25,.09,'triangle',.1,.02);tone(1046.5,1046.5,.14,'sine',.09,.07);}
  }else if(name==='repair'){
   noise(.09,4200,1.4,'bandpass',.07,0,6800);
   tone(523.25,523.25,.09,'sine',.1);
   tone(659.25,659.25,.1,'sine',.1,.045);
   tone(783.99,783.99,.14,'sine',.11,.09);
  }else if(name==='sell'){
   noise(.025,2200,2,'bandpass',.1);
   tone(659.25,659.25,.08,'triangle',.1);
   tone(987.77,987.77,.12,'sine',.11,.05);
   tone(1318.5,1318.5,.14,'sine',.09,.1);
  }else if(name==='destroy'){
   noise(.22,950,1.1,'lowpass',.22,0,220);
   tone(150,44,.22,'sawtooth',.14,0,520);
   tone(110,38,.24,'triangle',.15);
  }else if(name==='gun'){
   const p=j(.07);
   tone(1180*p,260*p,.065,'triangle',.075,0,2800);
   tone(2150*p,580*p,.045,'sine',.045);
   noise(.018,3400*p,2.2,'bandpass',.055);
  }else if(name==='blast'){
   const imp=Math.max(.06,.17/speed);
   tone(175*j(.05),48,.16,'sine',.17);
   noise(.09,680,1.2,'lowpass',.15,0,200);
   tone(135*j(.06),36,.22,'triangle',.15,imp,420);
   noise(.24,1400,1,'bandpass',.17,imp,320);
   tone(760*j(.05),240,.14,'sine',.06,imp);
  }else if(name==='spit'){
   const p=j(.06);
   tone(240*p,580*p,.07,'sine',.09);
   tone(560*p,250*p,.11,'triangle',.08,.065,1200);
   noise(.08,1300,3.5,'bandpass',.08,0,620);
  }else if(name==='infect'){
   // Distinct high-clarity cyber-breach tritone alert + FM viral corruption warble
   noise(.03,4200,2.4,'bandpass',.14,0,2200);
   tone(1396.9,1396.9,.07,'triangle',.16,0,4200);
   tone(2093,2093,.06,'sine',.09,0);
   tone(987.77,987.77,.075,'triangle',.16,.085,3600);
   tone(1480,1480,.065,'sine',.08,.085);
   tone(1396.9,1396.9,.07,'triangle',.16,.17,4200);
   const st=t0+.24,dur=.24,o=AC.createOscillator(),lfo=AC.createOscillator(),lg=AC.createGain(),g0=AC.createGain(),fl=AC.createBiquadFilter();
   o.type='sawtooth';o.frequency.setValueAtTime(720,st);o.frequency.exponentialRampToValueAtTime(320,st+dur);
   lfo.type='sine';lfo.frequency.setValueAtTime(28,st);lg.gain.setValueAtTime(85,st);
   lfo.connect(lg);lg.connect(o.frequency);
   fl.type='bandpass';fl.frequency.setValueAtTime(1100,st);fl.Q.value=1.2;
   g0.gain.setValueAtTime(.0001,st);g0.gain.linearRampToValueAtTime(.17,st+.012);g0.gain.exponentialRampToValueAtTime(.0008,st+dur);
   o.connect(fl);fl.connect(g0);g0.connect(MASTER);
   o.start(st);lfo.start(st);o.stop(st+dur+.01);lfo.stop(st+dur+.01);
  }else if(name==='clean'){
   noise(.12,3200,1.2,'highpass',.07,0,6500);
   [587.33,739.99,880,1174.66].forEach((f,idx)=>tone(f,f,.16,'sine',.095,idx*.042));
  }else if(name==='kill'){
   if(arg==='brute'){
    noise(.18,880,1.1,'bandpass',.18,0,260);
    tone(130,42,.18,'triangle',.16);
    tone(659.25,880,.12,'sine',.1,.04);
   }else{
    tone(480*j(.06),920*j(.05),.055,'triangle',.09);
    tone(1046.5*j(.04),1318.5,.09,'sine',.08,.03);
   }
  }else if(name==='pcHit'){
   tone(115,34,.32,'sawtooth',.16,0,480);
   tone(88,28,.34,'sine',.2);
   noise(.26,980,1,'lowpass',.2,0,240);
   tone(310,95,.24,'square',.06,.04,700);
  }else if(name==='pcTap'){
   if(arg===0){tone(660,920,.08,'sine',.12);tone(820,1140,.1,'sine',.11,.07);}
   else if(arg===1){tone(560,620,.07,'sine',.11);tone(540,470,.1,'sine',.1,.075);}
   else if(arg===2){tone(460,360,.14,'triangle',.11,0,1500);tone(390,320,.12,'sine',.09,.09);}
   else if(arg===3){tone(720,560,.07,'triangle',.11);tone(760,540,.09,'triangle',.11,.08);}
   else{tone(330,195,.18,'triangle',.1,0,1100);}
  }else if(name==='waveStart'){
   noise(.04,1800,1.8,'bandpass',.12);
   tone(140,75,.16,'triangle',.15);
   tone(330,495,.13,'sawtooth',.08,.02,1400);
   tone(440,660,.18,'triangle',.11,.11,1800);
  }else if(name==='waveClear'){
   [523.25,659.25,783.99,1046.5].forEach((f,idx)=>{
    tone(f,f,.2,'sine',.1,idx*.065);
    tone(f*1.003,f*1.003,.18,'triangle',.045,idx*.065,2200);
   });
  }else if(name==='win'){
   [523.25,659.25,783.99,1046.5,1318.5].forEach((f,idx)=>{
    tone(f,f,idx===4?.55:.16,'triangle',.11,idx*.09,2600);
    tone(f*1.5,f*1.5,idx===4?.5:.14,'sine',.05,idx*.09);
   });
  }else if(name==='lose'){
   noise(.35,1100,.9,'lowpass',.18,0,180);
   tone(320,62,.5,'sawtooth',.11,0,900);
   tone(240,42,.55,'triangle',.14,.06,700);
  }
 }catch(e){}
}

function resetState(screen='PLAY'){
 speed=1;
 pauseFocus=-1;
 G={
  t:new Map(),foes:[],queue:[],fx:[],wave:0,fight:false,hp:100,cycles:90,
  menu:null,timer:0,shake:0,surge:0,kills:0,cleaned:0,overAt:null,
  over:null,shots:[],freeze:false,taught:false,
  screen,tutStep:1,
  pressure:1,wHp:100,lostT:0,xl:3,xr:17,region:1,first:Math.random()<.5?'l':'r',newPort:null,unlockAt:0,unlockSide:null,cp:null
 };
 if(DEBUG_BITS)G.cycles=DEBUG_BITS;
 if(DEBUG_PRESSURE)G.pressure=clampN(DEBUG_PRESSURE,.5,2);
 G.cp=snap();
 if(camInit)camSmart();
 if(screen==='PLAY')sdkGameplayStart();
 else sdkGameplayStop();
}

function snap(){return {hp:G.hp,pressure:G.pressure,t:[...G.t.values()].map(t=>({...t})),cycles:G.cycles,wave:G.wave,region:G.region,xl:G.xl,xr:G.xr,kills:G.kills,cleaned:G.cleaned,taught:G.taught};}
function retryRegion(){restoreCp(G.cp,G.first,true);}
function restoreCp(c,first,ease){
 resetState('PLAY');
 G.first=first;G.cp=c;
 G.t=new Map(c.t.map(t=>[t.x+t.y*W,{...t,hit:0,cd:0}]));
 Object.assign(G,{hp:c.hp||100,cycles:c.cycles,wave:c.wave,region:c.region,xl:c.xl,xr:c.xr,kills:c.kills,cleaned:c.cleaned,taught:c.taught});
 G.pressure=clampN((c.pressure||1)-(ease?.1:0),.75,1.3);
}
function setRegion(r){
 G.region=r;G.wave=(r-1)*4;
 if(r>=2){if(G.first==='l')G.xl=0;else G.xr=20;}
 if(r>=3){G.xl=0;G.xr=20;}
 G.taught=true;G.cp=snap();
}
function expand(){
 const side=G.region===1?G.first:(G.first==='l'?'r':'l');
 if(side==='l'){G.xl=0;G.newPort=2;}else{G.xr=20;G.newPort=3;}
 G.region++;G.unlockAt=performance.now();G.unlockSide=side;
 G.hp=Math.min(100,Math.max(CP_PC_FLOOR,G.hp+(100-G.hp)*CP_HEAL));G.freeze=false;
 for(const t of G.t.values()){t.spread=0;t.hp=Math.min(maxHp(t),t.hp+(maxHp(t)-t.hp)*CP_HEAL);}
 earn(30,PCX,PCY);
 G.reveal={at:performance.now(),title:'New area unlocked!',sub:'Careful, another server woke up.'};
 {const tx=side==='l'?px(1):px(19),prev={z:cam.z,cx:cam.cx,cy:cam.cy};
  if(!onScr(tx,py(5))){camT={z:cam.z,cx:tx,cy:cam.cy};camBack={at:performance.now()+2600,prev,start:performance.now()};}}
 if(!camHint){camHint=true;save('sti-camhint','1');toast={text:'Look around! Drag to move, pinch to zoom.',from:performance.now()+3600,until:performance.now()+9500};}
 G.cp=snap();
 saveRun();sdkHappy();
}
function enterTutorial(){
 resetState('TUTORIAL');
}
function skipTutorial(){
 markIntroDone();
 G.screen='PLAY';
 G.menu=null;
 sdkGameplayStart();
 sfx('click');
}
function pauseGame(){
 if(G.screen!=='PLAY'||G.over)return;
 G.screen='PAUSE';G.help=0;G.helpBtn=false;
 G.menu=null;
 pauseFocus=-1;
 sdkGameplayStop();
 sfx('pause');
}
function openHelp(){pauseGame();if(G.screen==='PAUSE'){G.help=1;G.helpBtn=true;sfx('click');}}
function helpNext(){if(G.help<2){G.help++;return;}closeHelp();}
function closeHelp(){G.help=0;if(G.helpBtn){G.helpBtn=false;resumeGame();}}
function resumeGame(){
 if(G.screen!=='PAUSE')return;
 G.screen='PLAY';
 pauseFocus=-1;
 sdkGameplayStart();
 sfx('resume');
}
function toggleMute(){
 if(sdkMute)return;
 mute=!mute;
 save('sti-mute',mute?'1':'0');
 syncAudioContext();
 if(!isMuted())sfx('unmute');
}

function burst(x,y,col,n=8){
 for(let i=0;i<n;i++)G.fx.push({x,y,vx:Math.random()*4-2,vy:Math.random()*4-2,col,life:.5});
}
const say=(x,y,text,col='#fff')=>G.fx.push({x,y,vx:0,vy:-.7,col,life:1,text});

// Bits stream between the top HUD Bits module and a tile.
const BANK={x:.1,y:-.6};
function flow(x,y,spent,n){
 const a=spent?BANK:{x,y},b=spent?{x,y}:BANK;
 for(let i=0;i<n;i++)G.fx.push({bit:true,a,b,age:-i*.06,life:.5+i*.06});
}
function spend(n,x,y){if(!n)return;G.cycles-=n;flow(x,y,true,Math.min(8,Math.ceil(n/5)));say(x,y,'−'+n,'#45d9ff');}
function earn(n,x,y,count=Math.min(8,Math.ceil(n/4))){G.cycles+=n;flow(x,y,false,count);say(x,y,'+'+n,'#45d9ff');}
const lvl=t=>t.lv||1;
const maxHp=t=>Math.round(TOW[t.k].hp*(1+(t.k==='wall'?.5:.25)*(lvl(t)-1)));
const cleanR=t=>TOW.cleaner.aura+.5*(lvl(t)-1),cleanCd=t=>TOW.cleaner.ccd*(1-.2*(lvl(t)-1)); // radius in tiles, seconds between cleans
const dmgOf=t=>TOW[t.k].dmg*(1+.25*(lvl(t)-1));
const slowOf=t=>(TOW[t.k].slow||0)+(lvl(t)>=3?1:0);
const upCost=t=>lvl(t)>=3?0:Math.round(TOW[t.k].cost*(lvl(t)===1?1:1.5));
const repairCost=t=>Math.ceil((t.paid||TOW[t.k].cost)/2*(1-Math.max(0,t.hp)/maxHp(t)));
const refund=t=>Math.floor((t.paid||TOW[t.k].cost)/2*Math.max(0,t.hp)/maxHp(t));
function upgrade(t){
 if(G.fight){say(t.x,t.y,'After the wave','#ffbe3b');return sfx('error');}
 const c=upCost(t);
 if(G.cycles<c){say(t.x,t.y,'Not enough Bits','#ff545e');return sfx('error');}
 const before=maxHp(t);
 spend(c,t.x,t.y);t.paid=(t.paid||TOW[t.k].cost)+c;t.lv=lvl(t)+1;t.hp+=maxHp(t)-before;
 burst(t.x,t.y,'#ffd45a',18);sfx('repair');
}

function field(cost){
 const d=Array(W*H).fill(Infinity),q=PCT.map(p=>[...p]);for(const [a,b] of PCT)d[a+b*W]=0;
 while(q.length){
  const [x,y]=q.shift(),here=d[x+y*W]+1+(at(x,y)?cost:0);
  for(const [a,b] of D){
   const nx=x+a,ny=y+b,i=nx+ny*W;
   if(!inside(nx,ny)||(cost===Infinity&&at(nx,ny))||here>=d[i])continue;
   d[i]=here;q.push([nx,ny]);
  }
 }
 return d;
}
function step(x,y,d,cost){
 let best,score=Infinity;
 for(const [a,b] of D){
  const nx=x+a,ny=y+b;if(!inside(nx,ny))continue;
  const s=d[nx+ny*W]+(at(nx,ny)?cost:0);
  if(s<score){score=s;best=[nx,ny];}
 }
 return best;
}
function build(k,x,y){
 const T=TOW[k];
 if(G.cycles<T.cost){say(x,y,'Need '+T.cost,'#ff545e');return sfx('error');}
 G.t.set(x+y*W,{k,x,y,hp:T.hp,lv:1,paid:T.cost,cd:0,sick:false,spread:0});
 const open=field(Infinity);
 if(openPorts().some(([a,b])=>open[a+b*W]===Infinity)){
  G.t.delete(x+y*W);say(x,y,'Keep a path open','#ff545e');return sfx('error');
 }
 spend(T.cost,x,y);burst(x,y,T.col);sfx('build',k);
}
function remove(t,col,sound='destroy'){G.t.delete(t.x+t.y*W);burst(t.x,t.y,col,16);G.shake=.15;sfx(sound);}
function infect(t){
 t.sick=true;t.spread=0;burst(t.x,t.y,'#ff47c8',20);say(t.x,t.y+1,'Infected!','#ff47c8');
 if(!G.taught){G.taught=G.freeze=true;G.menu=null;ensureVisible(t.x,t.y);}
 G.shake=.25;sfx('infect');
}
const victim=t=>D.map(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)).find(n=>n&&!n.sick);

// Hidden adaptive pressure: nudges the next wave's size and toughness to the player's level
function waveCounts(i){
 const P=G.pressure||1,o={};
 for(const k in WAVES[i])o[k]=i<2?WAVES[i][k]:Math.max(1,Math.round(WAVES[i][k]*P));
 return o;
}
function adapt(){
 const loss=G.wHp-G.hp;let d=0;
 if(loss<=0&&G.lostT===0)d+=.06;
 if(G.cycles>=150)d+=.04;
 if(loss>=25||G.lostT>=3)d-=.08;
 G.pressure=clampN((G.pressure||1)+d,G.wave<=5?.65:.75,1.3);
}
function spawnGap(k){
 const r=(a,b)=>a+Math.random()*(b-a);
 if(k==='glitch'&&G.queue[G.queue.length-1]==='glitch')return r(SPAWN.burst[0],SPAWN.burst[1]);
 G.grp=(G.grp||0)-1;
 if(G.grp<=0){G.grp=Math.round(r(SPAWN.group[0],SPAWN.group[1]));return r(SPAWN.pause[0],SPAWN.pause[1]);}
 return r(SPAWN.gap[0],SPAWN.gap[1]);
}
function startWave(){
 G.wHp=G.hp;G.lostT=0;G.grp=0;
 const w=waveCounts(G.wave++),list=[],gl=[];
 for(const k in w)for(let i=0;i<w[k];i++)(k==='glitch'?gl:list).push(k);
 list.sort(()=>Math.random()-.5);
 // Glitches arrive in quick bursts of 2-4, dropped at random points of the wave
 for(let n=gl.length;n>0;){const b=Math.min(n,2+Math.floor(Math.random()*3));list.splice(Math.floor(Math.random()*(list.length+1)),0,...Array(b).fill('glitch'));n-=b;}
 speed=1;markIntroDone();
 G.screen='PLAY';
 G.queue=list;G.fight=true;G.timer=0;G.menu=null;G.newPort=null;
 sdkGameplayStart();
 sfx('waveStart');
}
function hurt(e,n){if(e.boot>0)return;e.hp-=Math.max(1,n-(FOE[e.k].armor||0));e.flash=.08;}
function update(dt){
 G.timer-=dt;
 if(G.queue.length&&G.timer<=0){
  const k=G.queue.pop(),[x,y]=spawnPort(),hp=FOE[k].hp*tough(G.wave)*(k==='brute'?bruteRamp(G.wave):1)*(1+((G.pressure||1)-1)*.5);
  G.foes.push({k,x,y,tx:x,ty:y,hp,max:hp,flash:0,cool:1,spits:2,wait:0,boot:k==='glitch'?GLITCH_BOOT[0]+Math.random()*(GLITCH_BOOT[1]-GLITCH_BOOT[0]):0});G.timer=spawnGap(k);burst(x,y,FOE[k].col,5);
 }
 for(const e of G.foes){
  const F=FOE[e.k];e.flash-=dt;e.slow=(e.slow||0)-dt;e.boot-=dt;
  if(e.hp<=0)continue;
  if(e.k==='worm'){
   e.cool-=dt;e.wait-=dt;
   if(e.cool<=0&&e.spits){
    let t=[...G.t.values()].find(t=>!t.sick&&dist(t,e)<=2.6);
    if(t){
     for(let i=1;i<=20;i++){
      const b=at(Math.round(e.x+(t.x-e.x)*i/20),Math.round(e.y+(t.y-e.y)*i/20));
      if(b){t=b;break;}
     }
     G.shots.push({x:e.x,y:e.y,t});e.spits--;e.cool=4;e.wait=.8;sfx('spit');
    }
   }
   if(e.wait>0)continue;
  }
  if(e.x===e.tx&&e.y===e.ty){
   if(inPC(e.x,e.y)){
    G.hp-=F.hit;G.surge=.6;e.hp=0;e.leaked=true;G.shake=.35;burst(PCX,PCY,'#ff545e',20);sfx('pcHit');continue;
   }
   const [nx,ny]=step(e.x,e.y,field(F.wall),F.wall),t=at(nx,ny);
   if(t){
    t.hp-=F.dps*dt;t.hit=.1;
    if(t.hp<=0){G.lostT++;remove(t,TOW[t.k].col);}
    continue;
   }
   e.tx=nx;e.ty=ny;
  }
  const a=e.tx-e.x,b=e.ty-e.y,l=Math.hypot(a,b),m=F.sp*(e.slow>0?.5:1)*dt;
  if(l<=m){e.x=e.tx;e.y=e.ty;}else{e.x+=a/l*m;e.y+=b/l*m;}
 }
 for(const q of G.shots){
  const d=dist(q.t,q),m=2.5*dt;
  if(d<=m){q.done=true;if(at(q.t.x,q.t.y)===q.t&&!q.t.sick)infect(q.t);}
  else{q.x+=(q.t.x-q.x)/d*m;q.y+=(q.t.y-q.y)/d*m;}
 }
 G.shots=G.shots.filter(q=>!q.done);
 for(const t of [...G.t.values()]){
  if(!G.t.has(t.x+t.y*W))continue;
  const T=TOW[t.k];t.cd-=dt;t.hit-=dt;
  if(t.sick){
   if(victim(t)){t.spread+=dt/6;if(t.spread>=1){infect(victim(t));t.spread=0;}}
  }
  if(T.aura&&!t.sick){
   if(t.cd<=0){
    const R=cleanR(t),s=[...G.t.values()].filter(o=>o.sick&&o!==t&&dist(o,t)<=R).sort((a,b)=>dist(a,t)-dist(b,t))[0];
    if(s){s.sick=false;s.spread=0;G.cleaned++;burst(s.x,s.y,'#4de89d',16);G.fx.push({line:[t.x,t.y,s.x,s.y],col:'#4de89d',life:.3});sfx('clean');t.shotAt=performance.now();t.cd=cleanCd(t);}
   }
   continue;
  }
  if(!T.range||t.cd>0)continue;
  const pool=t.sick?[...G.t.values()].filter(o=>!o.sick):G.foes.filter(e=>e.hp>0&&!(e.boot>0));
  const target=pool.find(o=>dist(o,t)<=T.range+(besideWall(t)?.5:0));
  if(!target)continue;
  t.cd=T.cd;t.aim=Math.atan2(target.y-t.y,target.x-t.x);t.shotAt=performance.now();
  if(T.splash&&!t.sick){const b={x:target.x,y:target.y};G.fx.push({shell:true,a:{x:t.x,y:t.y},b,age:0,life:.18},{ring:T.splash,x:b.x,y:b.y,age:-.18,life:.48});}
  else if(t.k==='scan'){
   const a=t.aim,tip=(lvl(t)>=3?28:lvl(t)===2?25:23)/S;
   for(const o of LASER_OFF[Math.min(3,lvl(t))-1])G.fx.push({line:[t.x+Math.cos(a)*tip-Math.sin(a)*o/S,t.y+.03+Math.sin(a)*tip+Math.cos(a)*o/S,target.x,target.y],col:t.sick?'#ff47c8':T.col,life:.1});
  }
  else G.fx.push({line:[t.x,t.y,target.x,target.y],col:t.sick?'#ff47c8':T.col,life:.1});
  sfx(T.splash?'blast':'gun');
  if(t.sick){target.hp-=dmgOf(t);target.hit=.1;if(target.hp<=0)remove(target,'#ff47c8');}
  else if(T.splash){burst(target.x,target.y,T.col,12);for(const e of G.foes)if(dist(e,target)<=T.splash&&!(e.boot>0)){hurt(e,dmgOf(t));if(T.slow)e.slow=slowOf(t);}}
  else hurt(target,dmgOf(t));
 }
 for(const e of G.foes)if(e.hp<=0&&!e.leaked){
  const F=FOE[e.k];G.kills++;earn(F.pay,e.x,e.y,2);burst(e.x,e.y,F.col,10);sfx('kill',e.k);
 }
 G.foes=G.foes.filter(e=>e.hp>0);
 if(G.hp<=0){G.over='lost';G.hp=0;recordBest(false);sdkGameplayStop();sfx('lose');}
 else if(!G.queue.length&&!G.foes.length){
  G.fight=false;G.shots=[];adapt();earn(15,PCX,PCY);say(PCX,PCY-1.7,'Phew, cleared!','#4de89d');
  if(!upHint&&G.screen==='PLAY'&&[...G.t.values()].some(t=>lvl(t)<3)){upHint=true;save('sti-uphint','1');G.fx.push({x:PCX,y:PCY+2.2,vx:0,vy:-.2,col:'#ffd45a',life:3.2,text:'Tap a defense to upgrade it!'});}
  if(G.wave===WAVES.length){G.over='won';clearRun();recordBest(true);sdkHappy();sdkGameplayStop();sfx('win');}
  else{if(REGION_END.includes(G.wave))expand();G.live=snap();saveRun();sfx('waveClear');}
 }
}
const besideWall=t=>D.some(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)?.k==='wall');

// Buttons that float on the map next to the selected tile.
function options(){
 const m=G.menu;if(!m)return [];
 const t=at(m.x,m.y);
 let list=!t?Object.entries(TOW).map(([k,T])=>({label:T.name,sub:T.cost,k,col:T.col,go:()=>build(k,m.x,m.y)}))
  :t.sick?[{label:'Delete',sub:'free',col:'#ff545e',go:()=>remove(t,'#ff545e')}]
  :[...(G.screen==='TUTORIAL'?[]:[lvl(t)>=3?{label:'Max',sub:'Level 3',col:'#8a969c',go:()=>{}}
     :G.fight?{label:'Upgrade',sub:'After wave',col:'#8a969c',go:()=>upgrade(t)}
     :{label:'Upgrade',sub:'−'+upCost(t),col:'#ffd45a',go:()=>upgrade(t)}]),
   ...(repairCost(t)>0?[{label:'Repair',sub:'−'+repairCost(t),col:'#4de89d',go:()=>{
     const c=repairCost(t);
     if(G.cycles<c){say(t.x,t.y,'Not enough Bits','#ff545e');return sfx('error');}
     spend(c,t.x,t.y);t.hp=maxHp(t);burst(t.x,t.y,'#4de89d',14);sfx('repair');}}]:[]),
   {label:'Sell',sub:'+'+refund(t),col:'#ffbe3b',go:()=>{earn(refund(t),t.x,t.y);remove(t,'#ffbe3b','sell');}}];
 if(G.screen==='TUTORIAL'){const P=tutPlan();if(!t&&P.k)list=list.filter(o=>o.k===P.k);}
 const M=menuScale(),gap=86*M;
 const vx0=Math.max(0,-V.ox/V.s)+8,vx1=Math.min(BW,(V.w-V.ox)/V.s)-4,vy0=Math.max(HUD_H,(54-V.oy)/V.s)+4,vy1=Math.min(BH,(V.h-V.oy)/V.s)-4;
 const left=Math.max(vx0,Math.min(vx1-list.length*gap,px(m.x)-list.length*gap/2));
 const top0=t&&t.sick&&m.y&&m.y<H-1?HUD_H+(m.y+1)*S+6:m.y>1?HUD_H+m.y*S-68*M-6:HUD_H+(m.y+1)*S+6;
 const top=Math.max(vy0,Math.min(vy1-68*M,top0));
 return list.map((o,i)=>({...o,sc:M,x:left+i*gap,y:top}));
}
const cleanButtons=()=>[...G.t.values()].filter(t=>t.sick).map(t=>({t,x:px(t.x),y:t.y?HUD_H+t.y*S-18:HUD_H+S+22,cost:G.freeze?0:TOW[t.k].clean}));
const hit=(o,x,y,w,h)=>x>=o.x&&x<o.x+w&&y>=o.y&&y<o.y+h;
const activePorts=()=>{
 const a=(G.fight?G.wave>=2:G.wave>=1)?[PORTS[0],PORTS[1]]:[PORTS[0]];
 if(G.xl===0)a.push(PORTS[2]);if(G.xr===20)a.push(PORTS[3]);return a;
};
const openPorts=()=>PORTS.filter(p=>p[0]>=G.xl&&p[0]<=G.xr);
const spawnPort=()=>{const a=G.wave<2?[PORTS[0]]:activePorts();return a[G.queue.length%a.length];};

// Top HUD hitboxes (dedicated 64px bar, icon-only Pause button, no Sound on main screen)
// Screen-space HUD boxes (real pixels, never scaled with the board)
function hudL(){
 const w=V.w;
 // touch rectangles are at least 44px; the visuals drawn inside them are smaller
 return {bits:{x:6,y:4,w:84,h:30},ff:{x:w-46-52,y:-2,w:50,h:44},pause:{x:w-46,y:-2,w:44,h:44},help:{x:w-46-52-44,y:-2,w:44,h:44},skip:{x:w-72,y:-2,w:68,h:44}};
}
// Wave info chip, centered and always wide enough for every enemy type (scaled down as a whole on very narrow screens)
function waveBox(){
 const wI=G.fight?G.wave-1:G.wave,next=WAVES[wI]&&waveCounts(wI);if(!next)return null;
 const n=Object.keys(next).length,w0=Math.max(100,18+n*52),h0=38,sc=Math.min(1,Math.max(.6,(V.w-200)/w0));
 return {next,n,w0,h0,sc,x:(V.w-w0*sc)/2,y:3,w:w0*sc,h:h0*sc};
}
// Touch-friendly hit test: grows small board-space buttons to at least 44 screen px
function hitT(o,x,y,sc=V.s){const k=44/sc,px_=Math.max(0,(k-o.w)/2),py_=Math.max(0,(k-o.h)/2);return x>=o.x-px_&&x<o.x+o.w+px_&&y>=o.y-py_&&y<o.y+o.h+py_;}
const menuScale=()=>Math.max(1,Math.min(1.5,46/(68*V.s)));

// Character tutorial speech bar hitbox
const TUT_NEXT_BTN={x:722,y:644,w:122,h:38};

// Pause menu 2x2 tactile mechanical keycap grid inside retro CRT console
const PAUSE_BTNS=[
 {x:263,y:291,w:118,h:84,id:'resume'},
 {x:391,y:291,w:118,h:84,id:'sound'},
 {x:519,y:291,w:118,h:84,id:'restart'}
];

// Ending button
const AGAIN_PLAY={x:430,y:392,w:200,h:40};
const RETRY_BTN={x:366,y:392,w:160,h:40},NEWRUN_BTN={x:536,y:392,w:134,h:40};

function activatePauseAction(id){
 if(id==='resume'){resumeGame();}
 else if(id==='sound'){toggleMute();}
 else if(id==='restart'){newRun();sfx('click');}
 else if(id==='howto'){G.help=1;sfx('click');}
}

function clean({t,cost}){
 if(G.cycles<cost){say(t.x,t.y,'Not enough Bits','#ff545e');return sfx('error');}
 spend(cost,t.x,t.y);G.cleaned++;t.sick=false;G.freeze=false;burst(t.x,t.y,'#4de89d',20);sfx('clean');
}

function toBoard(ev){
 const r=cv.getBoundingClientRect();
 const sx=ev.clientX-r.left,sy=ev.clientY-r.top;
 return {mx:(sx-V.ox)/V.s,my:(sy-V.oy)/V.s,fx:(sx-V.fox)/V.fs,fy:(sy-V.foy)/V.fs,sx,sy};
}

// ---- Camera ----
function applyCam(){
 cam.z=clampN(cam.z,ZMIN,ZMAX);V.s=V.fs*cam.z;
 const vw=V.w/V.s,vh=(V.h-HH)/V.s;
 cam.cx=vw>=BW?BW/2:clampN(cam.cx,vw/2,BW-vw/2);
 {const over=56/V.s,lo=HUD_H+vh/2-over,hi=BH-vh/2+over; // extra scroll room above and below so the top and bottom rows clear the HUD chips
  cam.cy=lo>hi?HUD_H+H*S/2:clampN(cam.cy,lo,hi);}
 V.ox=V.w/2-cam.cx*V.s;V.oy=HH+(V.h-HH)/2-cam.cy*V.s;
}
function camSmart(){
 const t=S*V.fs;cam.z=t<40?Math.min(ZMAX,44/t):1;cam.cx=BW/2;cam.cy=HUD_H+H*S/2;camT=null;applyCam();
}
function zoomAt(sx,sy,z){
 const wx=(sx-V.ox)/V.s,wy=(sy-V.oy)/V.s;
 cam.z=clampN(z,ZMIN,ZMAX);const s=V.fs*cam.z;
 cam.cx=wx-(sx-V.w/2)/s;cam.cy=wy-(sy-(HH+(V.h-HH)/2))/s;applyCam();
}
function camJump(wx,wy){camTouched=performance.now();camT={z:Math.max(cam.z,1.35),cx:wx,cy:wy};}
function onScr(wx,wy){const sx=V.ox+wx*V.s,sy=V.oy+wy*V.s;return sx>=14&&sx<=V.w-14&&sy>=HH+14&&sy<=V.h-14;}
function ensureVisible(x,y){if(!onScr(px(x),py(y)))camJump(px(x),py(y));}
function camBtnAct(id){
 camTouched=performance.now();
 if(id==='in')camT={z:clampN(cam.z*1.35,ZMIN,ZMAX),cx:cam.cx,cy:cam.cy};
 else if(id==='out')camT={z:clampN(cam.z/1.35,ZMIN,ZMAX),cx:cam.cx,cy:cam.cy};
 else camT={z:1,cx:BW/2,cy:HUD_H+H*S/2};
}
const camBtns=()=>[{id:'in',lab:'+',on:cam.z<ZMAX-.01},{id:'out',lab:'−',on:cam.z>ZMIN+.01},{id:'fit',lab:'Fit',on:Math.abs(cam.z-1)>.01}]
 .map((b,i)=>({...b,x:4,y:V.h-4-132+i*44,w:44,h:44}));
const camVisible=()=>(G.screen==='PLAY'||G.screen==='TUTORIAL')&&!G.over;
function computeArrows(){
 if(!camVisible()||G.screen==='TUTORIAL')return[];
 const out=[],cx=V.w/2,cy=HH+(V.h-HH)/2;
 const add=(x,y,col,pulse,kind)=>{
  const wx=px(x),wy=py(y);if(onScr(wx,wy))return true;
  const sx=V.ox+wx*V.s,sy=V.oy+wy*V.s,dx=sx-cx,dy=sy-cy;
  const k=Math.min((V.w/2-50)/Math.abs(dx||1e-9),((V.h-HH)/2-50)/Math.abs(dy||1e-9));
  if(out.length<6)out.push({sx:cx+dx*k,sy:cy+dy*k,ang:Math.atan2(dy,dx),col,pulse,kind,tx:wx,ty:wy,r:34});
  return false;
 };
 for(const t of G.t.values())if(t.sick)add(t.x,t.y,'#ff47c8',true,'virus');
 if(!G.fight){
  if(G.newPort!=null)add(PORTS[G.newPort][0],PORTS[G.newPort][1],'#ffbe3b',false,'server');
  if(!activePorts().some(q=>onScr(px(q[0]),py(q[1]))))add(PORTS[0][0],PORTS[0][1],'#ff545e',false,'server');
 }
 return out;
}
function navIcon(kind,col){
 g.fillStyle=col;g.strokeStyle=col;g.lineWidth=2.2;
 if(kind==='virus'){
  circle(0,0,5,col,true);
  for(let i=0;i<8;i++){const a=i*.785;g.beginPath();g.moveTo(Math.cos(a)*6,Math.sin(a)*6);g.lineTo(Math.cos(a)*10.5,Math.sin(a)*10.5);g.stroke();}
 }else{
  g.beginPath();g.roundRect(-6.5,-8.5,13,17,3);g.fill();
  g.fillStyle='#0a141a';g.beginPath();g.arc(-2.6,-2,1.7,0,7);g.arc(2.6,-2,1.7,0,7);g.fill();
 }
}
function drawNav(now){
 if(G.screen==='PAUSE'||G.over)return;
 for(const a of computeArrows()){
  g.save();g.translate(a.sx,a.sy);
  const pu=a.pulse?1+Math.sin(now/150)*.1:1;g.scale(pu,pu);
  const ux=Math.cos(a.ang),uy=Math.sin(a.ang),x1=ux*21,y1=uy*21,x2=ux*40,y2=uy*40;
  g.lineCap='round';g.lineJoin='round';
  for(const [w,c] of [[9,'#0a141a'],[5,a.col]]){
   g.lineWidth=w;g.strokeStyle=c;
   g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();
   g.beginPath();
   for(const sg of [-1,1]){const aa=a.ang+Math.PI+sg*.75;g.moveTo(x2,y2);g.lineTo(x2+Math.cos(aa)*13,y2+Math.sin(aa)*13);}
   g.stroke();
  }
  circle(0,0,19,'#0a141a',true);g.lineWidth=3.5;circle(0,0,19,a.col);
  navIcon(a.kind,a.col);
  g.restore();
 }
 if(camVisible())for(const b of camBtns()){
  g.save();g.globalAlpha=b.on?.92:.4;
  panel(b.x+6,b.y+6,32,32,b.on?'#45d9ff':'#8a969c',SLATE_TOP,SLATE_LIP,8);
  text(b.lab,b.x+22,b.y+22.5,'#fff',b.lab==='Fit'?11.5:19);
  g.restore();
 }
 if(G.reveal&&!G.over){
  const u=(performance.now()-G.reveal.at)/1000;
  if(u>=0&&u<3.4){
   const e=Math.min(1,u/.3),a=e*Math.min(1,(3.4-u)/.5),y=HH+14-(1-e)*24;
   g.save();g.globalAlpha=a;
   const bw=Math.min(300,V.w-24);
   panel(V.w/2-bw/2,y+36,bw,46,'#4de89d',SLATE_TOP,SLATE_LIP,10,true);
   text(G.reveal.title,V.w/2,y+54,'#4de89d',17);text(G.reveal.sub,V.w/2,y+72,'#ffbe3b',12);
   g.restore();
  }
 }
 if(toast&&now<toast.until&&now>=(toast.from||0)){
  const tw=Math.min(V.w-24,320);
  panel(V.w/2-tw/2,V.h-48,tw,32,'#4de89d',SLATE_TOP,SLATE_LIP,9);
  text(toast.text,V.w/2,V.h-31.5,'#f2f7fa',13);
 }
}

// ---- Pointer: tap = build/menu, drag = pan, pinch = zoom ----
const ptrs=new Map();let gest=null;
const camLocked=()=>G.screen!=='PLAY'||G.over;
const panBy=(dx,dy)=>{if(camLocked()||cam.z<=1.001)return;camTouched=performance.now();camT=null;cam.cx-=dx/V.s;cam.cy-=dy/V.s;applyCam();};
cv.onpointermove=ev=>{
 if(ev.pointerType!=='touch')hover=toBoard(ev);
 const p=ptrs.get(ev.pointerId);if(!p||!gest)return;
 const lx=p.x,ly=p.y;p.x=ev.clientX;p.y=ev.clientY;
 if(gest.pinch&&ptrs.size>=2){
  const [a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2,r=cv.getBoundingClientRect();
  if(!camLocked()){camT=null;zoomAt(mx-r.left,my-r.top,gest.z0*d/gest.d0);panBy(mx-gest.mx,my-gest.my);}
  gest.mx=mx;gest.my=my;return;
 }
 if(ptrs.size===1&&gest.id===ev.pointerId){
  const dx=ev.clientX-gest.x0,dy=ev.clientY-gest.y0;
  if(!gest.moved&&Math.hypot(dx,dy)>(ev.pointerType==='mouse'?5:10)){gest.moved=true;G.menu=null;panBy(dx,dy);}
  else if(gest.moved)panBy(ev.clientX-lx,ev.clientY-ly);
 }
};
cv.onpointerleave=()=>{hover={mx:-999,my:-999,sx:-999,sy:-999,fx:-999,fy:-999};};
cv.onpointerdown=ev=>{
 try{initAudio();}catch(e){}
 ptrs.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
 try{cv.setPointerCapture(ev.pointerId);}catch(e){}
 if(ptrs.size===1)gest={id:ev.pointerId,x0:ev.clientX,y0:ev.clientY,moved:false,pinch:false};
 else if(gest&&ptrs.size===2){
  const [a,b]=[...ptrs.values()];
  gest.pinch=gest.moved=true;gest.d0=Math.hypot(a.x-b.x,a.y-b.y)||1;gest.z0=cam.z;gest.mx=(a.x+b.x)/2;gest.my=(a.y+b.y)/2;
 }
 if(ev.pointerType!=='touch')hover=toBoard(ev);
};
cv.onpointerup=ev=>{
 const had=ptrs.delete(ev.pointerId);
 if(!had||!gest||ptrs.size>0)return;
 const g0=gest;gest=null;
 if(!g0.moved&&!g0.pinch)handleTap(ev);
};
cv.onpointercancel=ev=>{ptrs.delete(ev.pointerId);if(!ptrs.size)gest=null;};
cv.addEventListener('wheel',e=>{
 e.preventDefault();if(camLocked())return;
 const r=cv.getBoundingClientRect();camTouched=performance.now();camT=null;zoomAt(e.clientX-r.left,e.clientY-r.top,cam.z*Math.exp(-e.deltaY*.0015));
},{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false});
const keysDown=new Set();
window.addEventListener('keyup',e=>keysDown.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>keysDown.clear());

function handleTap(ev){
 const {mx,my,sx,sy}=toBoard(ev),HB=hudL(),{ux,uy,s:ous}=ovPt(sx,sy);
 try{initAudio();}catch(e){}

 // Pause Menu interactions
 if(G.screen==='PAUSE'){
  if(G.help){helpNext();sfx('click');return;}
  if(hit(HB.pause,sx,sy,HB.pause.w,HB.pause.h)){resumeGame();return;}
  for(const b of PAUSE_BTNS){
   if(hit(b,ux,uy,b.w,b.h)){activatePauseAction(b.id);return;}
  }
  return;
 }

 // Ending Screen interactions
 if(G.over){
  if(performance.now()-G.overAt>1400){
   const fs=ous;
   if(G.over==='lost'&&G.region>1){
    if(hitT(RETRY_BTN,ux,uy,fs)){retryRegion();sfx('click');}
    else if(hitT(NEWRUN_BTN,ux,uy,fs)){newRun();sfx('click');}
   }else if(hitT(AGAIN_PLAY,ux,uy,fs)){newRun();sfx('click');}
  }
  return;
 }

 // Tutorial Screen interactions
 if(G.screen==='TUTORIAL'){
  if(hit(HB.skip,sx,sy,HB.skip.w,HB.skip.h)){skipTutorial();return;}
 }

 // Play HUD controls
 if(G.screen==='PLAY'&&hit(HB.pause,sx,sy,HB.pause.w,HB.pause.h)){pauseGame();return;}
 if(G.screen==='PLAY'&&!G.over&&hit(HB.help,sx,sy,HB.help.w,HB.help.h)){openHelp();return;}
 if(G.reveal&&performance.now()-G.reveal.at>700&&performance.now()-G.reveal.at<3400){G.reveal.at=-1e9;if(camBack)camBack.at=0;}
 if(camVisible()){
  const cb=camBtns().find(b=>hit(b,sx,sy,b.w,b.h));
  if(cb){if(cb.on){camBtnAct(cb.id);sfx('click');}return;}
  const ar=computeArrows().find(a=>Math.hypot(sx-a.sx,sy-a.sy)<=a.r);
  if(ar){camJump(ar.tx,ar.ty);sfx('click');return;}
 }

 // Active board interactions (PLAY & interactive tutorial steps 1..3)
 if(G.screen==='PLAY'){
  const cr=Math.max(30,24/V.s),c=cleanButtons().find(c=>Math.hypot(mx-c.x,my-c.y-4)<=cr);
  if(c)return clean(c);
 }
 if(G.freeze)return;
 const o=options().find(o=>hit(o,mx,my,80*o.sc,68*o.sc));
 if(o){o.go();G.menu=null;return;}
 if(G.fight&&G.screen==='PLAY'&&hit(HB.ff,sx,sy,HB.ff.w,HB.ff.h)){speed=3-speed;return sfx('speed',speed>1);}

 {const WB=waveBox();if(hit(HB.bits,sx,sy,HB.bits.w,HB.bits.h)||(WB&&hit(WB,sx,sy,WB.w,WB.h))){G.menu=null;return;}}
 const x=Math.floor(mx/S),y=Math.floor((my-HUD_H)/S);
 if(!inside(x,y)){G.menu=null;return;}

 if(PORTS.some(p=>p[0]===x&&p[1]===y)){
  G.menu=null;
  if(G.screen==='TUTORIAL'&&!tutPlan().done)return;
  if(!G.fight&&activePorts().some(p=>p[0]===x&&p[1]===y))startWave();
  return;
 }
 if(inPC(x,y)){G.menu=null;pcTap();return;}
 if(G.screen==='TUTORIAL'){const P=tutPlan();if(!P.done&&(x!==P.at[0]||y!==P.at[1])){G.menu=null;return;}}
 const busy=G.foes.some(e=>(Math.round(e.x)===x&&Math.round(e.y)===y)||(e.tx===x&&e.ty===y));
 if(busy||(G.fight&&!at(x,y))){G.menu=null;return;}
 if(G.menu&&G.menu.x===x&&G.menu.y===y){G.menu=null;sfx('click');return;}
 G.menu={x,y};sfx('click');
};

window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();
 if(G.screen==='PAUSE'){
  if(G.help){if(k==='escape'||k==='p'){e.preventDefault();closeHelp();}else if(k==='enter'||k===' '){e.preventDefault();helpNext();}return;}
  if(k==='escape'||k==='p'){e.preventDefault();resumeGame();return;}
  if(k==='m'){toggleMute();return;}
  if(k==='arrowright'||k==='arrowdown'||k==='tab'){
   e.preventDefault();
   pauseFocus=(pauseFocus+1)%PAUSE_BTNS.length;
   sfx('nav');
  }else if(k==='arrowleft'||k==='arrowup'){
   e.preventDefault();
   pauseFocus=(pauseFocus-1+PAUSE_BTNS.length)%PAUSE_BTNS.length;
   sfx('nav');
  }else if((k==='enter'||k===' ')&&pauseFocus>=0){
   e.preventDefault();
   activatePauseAction(PAUSE_BTNS[pauseFocus].id);
  }
  return;
 }
 if(G.screen==='PLAY'&&!G.over){
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keysDown.add(k);e.preventDefault();return;}
  if(k==='+'||k==='='){camBtnAct('in');return;}
  if(k==='-'||k==='_'){camBtnAct('out');return;}
  if(k==='0'){camBtnAct('fit');return;}
 }
 if(k==='p'){
  if(G.screen==='PLAY'&&!G.over)pauseGame();
 }else if(k==='escape'){
  if(G.menu)G.menu=null;
  else if(G.screen==='PLAY'&&!G.over)pauseGame();
 }else if(k==='m'){
  toggleMute();
 }else if(k===' '&&G.screen==='PLAY'&&!G.over&&!G.freeze){
  e.preventDefault();
  if(!G.fight)startWave();
  else{speed=3-speed;sfx('speed',speed>1);}
 }
});

// Typography & primitive helpers
function text(s,x,y,col='#e8fbff',size=14,mono=false,align='center'){
 g.fillStyle=col;
 g.font=`700 ${size}px ${mono?MONO:SANS}`;
 g.textAlign=align;g.textBaseline='middle';
 g.fillText(s,x,y);
}
function circle(x,y,r,col,fill,end=7){
 g.beginPath();g.arc(x,y,r,-1.57,end-1.57);g.strokeStyle=g.fillStyle=col;fill?g.fill():g.stroke();
}
function screw(x,y,r=2.5){
 g.fillStyle='#8c9aa4';g.beginPath();g.arc(x,y,r,0,7);g.fill();
 g.strokeStyle=INK;g.lineWidth=1.2;g.stroke();
 g.beginPath();g.moveTo(x-r*.55,y-r*.3);g.lineTo(x+r*.55,y+r*.3);g.stroke();
}
function chip(x,y,r=10){
 g.save();
 g.shadowColor='#45d9ff';g.shadowBlur=r*.9;
 g.fillStyle='#1c8ba8';
 g.beginPath();g.roundRect(x-r,y-r+1.5,r*2,r*2,r*.35);g.fill();
 g.shadowBlur=0;
 g.fillStyle='#45d9ff';g.strokeStyle=INK;g.lineWidth=1.8;
 g.beginPath();g.roundRect(x-r,y-r,r*2,r*2,r*.35);g.fill();g.stroke();
 g.fillStyle='#b8f3ff';g.fillRect(x-r*.6,y-r*.82,r*1.2,r*.24);
 g.restore();
 text('01',x,y+.5,INK,Math.round(r*1.05),true);
}
function panel(x,y,w,h,col,fill=SLATE_TOP,lip=SLATE_LIP,rad=11,screws=false,hovered=false,focused=false){
 g.save();
 g.fillStyle='rgba(4,10,14,0.42)';
 g.beginPath();g.roundRect(x+1,y+4,w,h+2,rad);g.fill();
 g.fillStyle=lip;g.strokeStyle=INK;g.lineWidth=2.5;
 g.beginPath();g.roundRect(x,y+3,w,h,rad);g.fill();g.stroke();
 const dy=hovered?-1.5:0;
 g.fillStyle=fill;
 g.beginPath();g.roundRect(x,y+dy,w,h,rad);g.fill();
 g.strokeStyle='rgba(255,255,255,0.16)';g.lineWidth=1.5;
 g.beginPath();g.roundRect(x+2,y+dy+2,w-4,h-4,Math.max(4,rad-2));g.stroke();
 g.strokeStyle=col;g.lineWidth=2.4;
 g.beginPath();g.roundRect(x,y+dy,w,h,rad);g.stroke();
 if(focused){
  g.strokeStyle='#ffffff';g.lineWidth=2.5;
  g.beginPath();g.roundRect(x-4,y+dy-4,w+8,h+8,rad+3);g.stroke();
 }
 if(screws){screw(x+8,y+dy+8,2.2);screw(x+w-8,y+dy+8,2.2);}
 g.restore();
}
let OVX=0,OVS=1;
let CT=null;
// Overlays are laid out in a fixed 900-wide design space, then scaled to real screen pixels per overlay
const OVB={pause:{cx:450,cy:306,w:440,h:200,max:1,fr:.6},help:{cx:450,cy:312,w:670,h:250,max:1,fr:.78},end:{cx:450,cy:340,w:490,h:230,max:1.2,fr:.74}};
function ovGeo(){
 const k=G.over?'end':G.screen==='PAUSE'?(G.help?'help':'pause'):null;
 if(!k)return null;
 const b=OVB[k],s=Math.max(.3,Math.min(V.w*.95/b.w,V.h*b.fr/b.h,b.max));
 const tx=V.w/2-s*b.cx,ty=V.h/2-s*b.cy;
 return {s,tx,ty};
}
function ovPt(sx,sy){const o=ovGeo();return o?{ux:(sx-o.tx)/o.s,uy:(sy-o.ty)/o.s,s:o.s}:{ux:-999,uy:-999,s:1};}
function ovl(fn){const o=ovGeo();if(!o)return;g.save();g.setTransform(V.dpr,0,0,V.dpr,0,0);g.translate(o.tx,o.ty);g.scale(o.s,o.s);CT={s:o.s,ox:o.tx,oy:o.ty};OVX=0;OVS=o.s;const hs=hover;hover={...hover,mx:(hover.sx-o.tx)/o.s,my:(hover.sy-o.ty)/o.s};try{fn();}finally{hover=hs;CT=null;g.restore();}}
function fullRect(fill){
 const T=CT||V,x=-T.ox/T.s-2-OVX,y=-T.oy/T.s-2,w=V.w/T.s+4,h=V.h/T.s+4;
 g.fillStyle=fill;g.fillRect(x,y,w,h);
}

// Your PC: chunky retro-cream CRT desktop unit with expressive Tamagotchi face.
const pInf=()=>1-Math.max(0,G.hp)/100;
const STAGE=['#4de89d','#b7f05d','#ffbe3b','#ff7d38','#ff4757'];
function fitText(s,x,y,col,size,maxW){
 g.font=`700 ${size}px ${SANS}`;const w=g.measureText(s).width;
 text(s,x,y,col,w>maxW?size*maxW/w:size);
}
function pcEye(ex,ey,m,look,blink,now){
 g.lineWidth=3;g.strokeStyle=INK;
 if(m==='dead'){g.beginPath();g.moveTo(ex-6,ey-6);g.lineTo(ex+6,ey+6);g.moveTo(ex+6,ey-6);g.lineTo(ex-6,ey+6);g.stroke();return;}
 if(m==='win'){g.beginPath();g.moveTo(ex-7,ey+4);g.quadraticCurveTo(ex,ey-9,ex+7,ey+4);g.stroke();return;}
 if(m==='ouch'){const s=ex<0?1:-1;g.beginPath();g.moveTo(ex-6*s,ey-6);g.lineTo(ex+5*s,ey);g.lineTo(ex-6*s,ey+6);g.stroke();return;}
 const r=m===3?11:9,ry=blink?1.2:m===2?5.5:r;
 g.beginPath();g.ellipse(ex,ey,r,ry,0,0,7);g.fillStyle='#fff';g.fill();g.stroke();
 if(blink)return;
 if(m===4){g.lineWidth=2;g.beginPath();for(let t=0;t<=16;t++){const a=t*.55+now/220;g.lineTo(ex+Math.cos(a)*t*.5,ey+Math.sin(a)*t*.5);}g.stroke();return;}
 g.beginPath();g.arc(ex+(m===3?0:look.x*3.2),ey+(m===3?0:look.y*3.2+(m===2?1.5:0)),m===3?2.6:4.6,0,7);g.fillStyle=INK;g.fill();
 g.fillStyle='#fff';g.beginPath();g.arc(ex+(m===3?0:look.x*3.2)+1.4,ey+(m===3?0:look.y*3.2)-1.4,1.3,0,7);g.fill();
}
function pcDraw(cx,cy,sc,now,o={}){
 const p=o.p??pInf(),st=p<.2?0:p<.4?1:p<.6?2:p<.8?3:4,m=o.mood??(G.surge>0&&!o.calm?'ouch':st),lk=o.look||{x:0,y:0};
 const sh=m===3||m==='ouch'?2.2:m===4?1:0;
 g.save();
 g.translate(cx+(Math.random()*2-1)*sh,cy+(Math.random()*2-1)*sh);
 g.scale(sc,sc);
 g.lineJoin=g.lineCap='round';

 // Soft drop shadow
 g.fillStyle='rgba(4,10,14,0.42)';
 g.beginPath();g.roundRect(-52,-48,108,106,15);g.fill();

 // Lower desktop drive base / pedestal
 g.fillStyle=CASE_LIP;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(-48,26,96,26,7);g.fill();g.stroke();
 g.fillStyle='#1b272e';g.fillRect(-30,31,34,4);
 g.fillStyle='#91a0a8';g.fillRect(6,31,6,4);

 // Main CRT monitor molded cream chassis
 g.fillStyle=CASE_MID;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(-55,-56,110,88,14);g.fill();g.stroke();
 g.fillStyle=CASE_TOP;
 g.beginPath();g.roundRect(-53,-54,106,78,12);g.fill();
 // Side cooling vents
 g.fillStyle='#a89f8b';
 for(let i=0;i<3;i++)g.fillRect(45,-34+i*7,5,3);

 // Inner monitor bezel
 g.fillStyle='#1a242b';g.strokeStyle=INK;g.lineWidth=2.5;
 g.beginPath();g.roundRect(-47,-48,94,62,9);g.fill();g.stroke();

 g.save();
 g.beginPath();g.roundRect(-44,-45,88,56,7);g.clip();
 const sg=g.createLinearGradient(0,-45,0,11);
 sg.addColorStop(0,'#63f5aa');sg.addColorStop(1,'#279e65');
 g.fillStyle=sg;g.fillRect(-44,-45,88,56);

 if(p>0){
  const top=11-56*p,hot=m==='ouch',red=g.createLinearGradient(0,top-6,0,11);
  red.addColorStop(0,'#ff5d67');red.addColorStop(1,'#961026');
  g.fillStyle=red;g.beginPath();g.moveTo(-44,13);
  for(let i=-44;i<=44;i+=4)g.lineTo(i,top+Math.sin(now/(hot?40:260)+i/9)*(hot?4:2.2));
  g.lineTo(44,13);g.closePath();g.fill();
 }

 const blink=(now%3800)<130&&typeof m==='number'&&m<3;
 if(m===0||m==='win'){g.fillStyle='#ff8fa3bb';for(const k of [-1,1]){g.beginPath();g.arc(k*30,-7,5,0,7);g.fill();}}
 pcEye(-17,-21,m,lk,blink,now);pcEye(17,-21,m,lk,blink,now);
 g.strokeStyle=INK;g.lineWidth=3.5;g.beginPath();
 if(m===1||m===3){const hi=m===3?-4:0;g.moveTo(-27,-32+hi);g.lineTo(-10,-38+hi);g.moveTo(27,-32+hi);g.lineTo(10,-38+hi);g.stroke();g.beginPath();}
 if(m===0){g.moveTo(-12,-4);g.quadraticCurveTo(0,10,12,-4);g.stroke();}
 else if(m==='win'){g.moveTo(-14,-5);g.quadraticCurveTo(0,15,14,-5);g.closePath();g.fillStyle=INK;g.fill();g.beginPath();g.ellipse(0,4,6,3.5,0,0,7);g.fillStyle='#ff6b8a';g.fill();}
 else if(m===1){g.moveTo(-9,3);g.quadraticCurveTo(0,-4,9,3);g.stroke();}
 else if(m===2){for(let x=-13;x<=13;x+=2)g.lineTo(x,2+Math.sin(x/3+now/150)*2.5);g.stroke();}
 else if(m===3){g.ellipse(0,3,7,5+Math.sin(now/60)*1.5,0,0,7);g.fillStyle=INK;g.fill();}
 else if(m===4){g.moveTo(-9,2);g.lineTo(9,2);g.stroke();g.beginPath();g.ellipse(5,6,4,5,0,0,7);g.fillStyle='#ff8fa3';g.fill();g.stroke();}
 else if(m==='ouch'){let i=0;for(let x=-13;x<=13;x+=4.3)g.lineTo(x,i++%2?5:0);g.stroke();}
 else{g.moveTo(-9,2);g.lineTo(9,2);g.stroke();}

 g.fillStyle='#8fe3ff';
 if(m===3)for(const k of [-1,1]){const ty=((now/260)+(k>0?.5:0))%1;g.beginPath();g.ellipse(k*17,-10+ty*18,2.5,3.5,0,0,7);g.fill();}
 if(m===2){g.beginPath();g.ellipse(35,-29+Math.sin(now/200)*2,3,4.5,0,0,7);g.fill();}
 if(m==='ouch'){g.fillStyle='#ff4757bb';for(let i=0;i<4;i++)g.fillRect(-44,-45+Math.random()*56,88,2+Math.random()*3);}
 if(m==='dead')for(let i=0;i<60;i++){g.fillStyle=Math.random()<.5?'#ffffff44':'#00000044';g.fillRect(-44+Math.random()*86,-45+Math.random()*54,6+Math.random()*10,2);}

 g.fillStyle='rgba(0,0,0,0.07)';
 for(let y=-44;y<12;y+=4)g.fillRect(-44,y,88,1);
 g.fillStyle='#ffffff24';g.beginPath();g.moveTo(-44,-45);g.lineTo(-10,-45);g.lineTo(-44,-11);g.fill();
 g.restore();

 g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.roundRect(-44,-45,88,56,7);g.stroke();

 // Power status LED pip on bezel
 const ledCol=m==='dead'?'#4a1a22':STAGE[st];
 g.fillStyle=ledCol;g.strokeStyle=INK;g.lineWidth=1.5;
 g.beginPath();g.arc(38,21,3.5,0,7);g.fill();g.stroke();

 if(sc>=.7){
  fitText(pcLabel(),-4,21,'#3a464e',10.5,72);
  g.fillStyle='#101b22';g.strokeStyle=INK;g.lineWidth=2.5;
  g.beginPath();g.roundRect(-42,37,84,21,6);g.fill();g.stroke();
  g.strokeStyle=STAGE[st];g.lineWidth=1.6;
  g.beginPath();g.roundRect(-40,39,80,17,5);g.stroke();
  text(Math.round(p*100)+'%',0,48,STAGE[st],13,true);
 }else{
  g.fillStyle='#7e8c95';g.strokeStyle=INK;g.lineWidth=2.5;
  g.beginPath();g.roundRect(-34,37,68,12,5);g.fill();g.stroke();
 }
 g.restore();
}
function pcTap(){
 const i=Math.min(4,Math.floor(pInf()*5));G.menu=null;
 say(PCX,PCY-1.7,['I feel great!','A bit worried...','I feel sick...','Please hurry!','...help...'][i],'#fff');sfx('pcTap',i);
}

// Infected server rack: chunky dark crimson hardware module.
function server(x,y,now){
 const cx=px(x),cy=py(y),pu=Math.sin(now/200);
 g.save();
 const gl=g.createRadialGradient(cx,cy,8,cx,cy,50);
 gl.addColorStop(0,`rgba(255,71,87,${.48+pu*.16})`);gl.addColorStop(1,'rgba(255,71,87,0)');
 g.fillStyle=gl;g.beginPath();g.arc(cx,cy,50,0,7);g.fill();
 g.translate(cx,cy);g.lineJoin=g.lineCap='round';
 box(-20,-21,40,48,7,'#3d1121');box(-20,-25,40,48,7,'#6e2139');
 g.strokeStyle='#b34968';g.lineWidth=2;g.beginPath();g.moveTo(-13,-22);g.lineTo(13,-22);g.stroke();
 eyes(0,-11,8,5.5);
 g.strokeStyle=INK;g.lineWidth=3;g.beginPath();
 g.moveTo(-14,-22);g.lineTo(-3,-17);g.moveTo(14,-22);g.lineTo(3,-17);
 g.moveTo(-10,6);g.lineTo(-5,2);g.lineTo(0,6);g.lineTo(5,2);g.lineTo(10,6);g.stroke();
 for(let i=-1;i<=1;i++)circle(i*10,16,2.8,Math.sin(now/120+i*2)>0?'#ff4757':'#3d1121',true);
 g.restore();
}

function cleanBadge(c,now){
 const poor=G.cycles<c.cost,y=c.y+Math.sin(now/250+c.x)*2.5,col=poor?'#8a969c':'#4de89d';
 g.save();
 g.shadowColor=col;g.shadowBlur=poor?0:10+Math.sin(now/160)*6;
 circle(c.x,y+2,18,poor?'#212c33':'#094c31',true);
 circle(c.x,y,18,poor?'#34454f':'#127d51',true);
 g.shadowBlur=0;
 g.lineWidth=2.5;circle(c.x,y,18,INK);
 g.lineWidth=4;circle(c.x,y,22,'#ffffff33');
 if(victim(c.t))circle(c.x,y,22,`hsl(${55*(1-c.t.spread)},100%,60%)`,false,c.t.spread*6.283);
 g.lineWidth=2.2;g.lineJoin='round';g.strokeStyle='#fff';
 g.beginPath();g.moveTo(c.x,y-11);g.lineTo(c.x+10,y-7);g.quadraticCurveTo(c.x+10,y+6,c.x,y+11);g.quadraticCurveTo(c.x-10,y+6,c.x-10,y-7);g.closePath();g.stroke();
 g.beginPath();g.moveTo(c.x-5,y-1);g.lineTo(c.x-1,y+3);g.lineTo(c.x+5,y-5);g.stroke();
 panel(c.x-24,y+21,48,18,col,SLATE_TOP,SLATE_LIP,6);
 if(c.cost){chip(c.x-11,y+30,6);text(c.cost,c.x+9,y+30.5,poor?'#ff8f8f':'#fff',11,true);}
 else text('FREE',c.x,y+30.5,'#ffbe3b',10.5,true);
 g.restore();
}

function box(x,y,w,h,r,col){
 g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=2.8;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();g.stroke();
}
function ball(x,y,r,col){circle(x,y,r,col,true);g.lineWidth=2.8;circle(x,y,r,INK);}
function shield(x,y,s){
 g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();
 g.moveTo(x,y-6*s);g.lineTo(x+5*s,y-4*s);g.quadraticCurveTo(x+5*s,y+3*s,x,y+6*s);g.quadraticCurveTo(x-5*s,y+3*s,x-5*s,y-4*s);g.closePath();g.fill();g.stroke();
}

function icon(k,x,y,col,z=1,aim=-1.57,recoil=0,charge=0,lv=1){
 g.save();g.translate(x,y);{const zz=z*(1+.09*(lv-1));g.scale(zz,zz);}
 const L=lv;
 if(k==='wall'){
  const body=L>=3?'#3d4954':L===2?'#6f8d9c':col,under=L>=3?'#222b33':'#4f6673';
  if(L>=3)for(const sx of [-18,-6,6,18]){g.fillStyle='#222b33';g.strokeStyle=INK;g.lineWidth=2.2;g.beginPath();g.moveTo(sx-5,-21);g.lineTo(sx,-33);g.lineTo(sx+5,-21);g.closePath();g.fill();g.stroke();}
  box(-24,-18,48,44,8,under);
  box(-24,-22,48,44,8,body);
  g.fillStyle='rgba(255,255,255,0.22)';g.fillRect(-18,-20,36,3);
  g.strokeStyle=INK;g.lineWidth=2;g.beginPath();
  for(const [a,b,c,d] of [[-24,-7,24,-7],[-24,8,24,8],[0,-22,0,-7],[-12,-7,-12,8],[12,-7,12,8],[0,8,0,22]]){g.moveTo(a,b);g.lineTo(c,d);}
  g.stroke();
  if(L>=2){g.strokeStyle=L>=3?'#ff6b3a':'#ffd45a';g.lineWidth=2.5;g.beginPath();g.roundRect(-21,-19,42,38,6);g.stroke();}
  for(const rx of [-18,18])for(const ry of [-16,16]){g.fillStyle=L>=2?'#ffd45a':'#d5e3ea';g.beginPath();g.arc(rx,ry,L>=2?2.4:1.8,0,7);g.fill();}
  ball(0,0,11.5,'#1d2730');
  if(L>=3){g.shadowColor='#ff4a1c';g.shadowBlur=14;}
  g.fillStyle=L>=3?'#ff4a1c':'#ff7426';g.beginPath();g.moveTo(0,-8);g.bezierCurveTo(7.5,-2,6.5,5,0,8);g.bezierCurveTo(-6.5,5,-7.5,-2,0,-8);g.fill();
  g.shadowBlur=0;
  g.fillStyle='#ffd244';g.beginPath();g.moveTo(0,-1);g.bezierCurveTo(4,2,3,6,0,7.5);g.bezierCurveTo(-3,6,-4,2,0,-1);g.fill();
 }else if(k==='scan'){
  if(L>=3)for(let i=0;i<8;i++){const a=i*.785+.39;g.fillStyle='#1a1e26';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(Math.cos(a-.2)*18,2+Math.sin(a-.2)*18);g.lineTo(Math.cos(a)*27,2+Math.sin(a)*27);g.lineTo(Math.cos(a+.2)*18,2+Math.sin(a+.2)*18);g.closePath();g.fill();g.stroke();}
  ball(0,5,20.5,L>=3?'#1b1f27':L===2?'#25485a':'#233b48');
  ball(0,2,20,L>=3?'#3b4250':L===2?'#4f7f96':'#395d6f');
  if(L>=2)for(const sx of [-1,1])box(sx*25-4,-8,8,26,3,L>=3?'#59414a':'#8fb3c4');
  for(const a of [-2.4,-.7,.7,2.4]){g.fillStyle='#96b2bf';g.beginPath();g.arc(Math.cos(a)*15,2+Math.sin(a)*15,1.8,0,7);g.fill();}
  shield(0,17.5,.9);
  g.rotate(aim);
  const offs=LASER_OFF[Math.min(3,Math.max(1,L))-1],bh=L>=3?7:L===2?8:9,len=L>=3?28:L===2?25:23;
  for(const o of offs){const b=o-bh/2;box(4-recoil*7,b,len,bh,3,L>=3?'#9aa7b0':'#dceaf0');g.fillStyle=L>=3?'#ff6b3a':'#688999';g.fillRect(len-2-recoil*7,b+1,4,bh-2);}
  ball(-recoil*3,0,L>=3?16:14,L>=3?'#2f3744':col);
  g.strokeStyle='rgba(255,255,255,0.45)';g.lineWidth=2;g.beginPath();g.arc(-recoil*3,0,10.5,-2.5,-.7);g.stroke();
  if(L>=3){g.shadowColor='#ff5a3a';g.shadowBlur=12;}
  circle(6-recoil*3,0,6.5,L>=3?'#ff5a3a':L===2?'#ffe08a':'#fff',true);g.shadowBlur=0;
  circle(6-recoil*3,0,3.6,INK,true);circle(7.5-recoil*3,-1.5,1.4,'#fff',true);
  if(recoil>.6)for(const o of offs)circle(len+7,o,5,'#fff7a8',true);
 }else if(k==='cleaner'){
  const tn=performance.now()/1000,body=L>=3?'#2fbf7a':L===2?'#43d98f':col,under=L>=3?'#14543a':'#208c57';
  if(L>=3){g.strokeStyle='#b8ffe0';g.lineWidth=2.4;g.setLineDash([6,6]);g.lineDashOffset=-tn*22;g.beginPath();g.arc(0,2,31,0,7);g.stroke();g.setLineDash([]);}
  box(-22,-14,44,42,10,under);
  box(-22,-18,44,42,10,body);
  g.fillStyle='rgba(255,255,255,0.28)';g.fillRect(-16,-16,32,3);
  if(L>=2)for(const rx of [-16,16]){g.fillStyle='#ffd45a';g.beginPath();g.arc(rx,-10,2.2,0,7);g.arc(rx,18,2.2,0,7);g.fill();}
  g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.roundRect(-4.5,-12,9,28,2);g.roundRect(-14,-2.5,28,9,2);g.fill();g.stroke();
  g.strokeStyle=INK;g.lineWidth=2.6;g.beginPath();g.moveTo(0,-18);g.lineTo(0,-28);g.stroke();
  circle(0,-31,4.5+charge*2+(L>=2?1:0),L>=2?'#ffd45a':'#fff',true);g.lineWidth=2;circle(0,-31,4.5+charge*2+(L>=2?1:0),INK);
 }else{
  const bw=L>=2?52:44,bcol=L>=3?'#4a2020':'#75523b',bdark=L>=3?'#2a1212':'#4a3222';
  box(-bw/2,4,bw,20,8,bdark);
  box(-bw/2,1,bw,20,8,bcol);
  for(const rx of [-bw/2+7,bw/2-7]){g.fillStyle=L>=2?'#ffd45a':'#b8a898';g.beginPath();g.arc(rx,11,2.2,0,7);g.fill();}
  if(L>=3)for(const rx of [-20,-10,0,10,20]){g.fillStyle='#2a1212';g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(rx-4.5,2);g.lineTo(rx,-7);g.lineTo(rx+4.5,2);g.closePath();g.fill();g.stroke();}
  g.rotate(aim+1.57);g.translate(0,recoil*7);
  const body=L>=3?'#d4472a':L===2?'#ffb347':col;
  if(L>=3)for(const sg of [-1,1]){g.save();g.rotate(sg*.4);box(-9,-24,18,28,7,'#8a2e1e');box(-11,-27,22,8,3,'#2a2e36');g.restore();}
  const w2=L>=2?30:26;
  box(-w2/2,-24,w2,32,9,body);
  g.fillStyle='rgba(255,255,255,0.28)';g.fillRect(-w2/2+3,-20,4,22);
  if(L>=2){g.fillStyle=L>=3?'#2a1212':'#ffd45a';g.fillRect(-w2/2,-14,w2,3);g.fillRect(-w2/2,-4,w2,3);}
  box(-w2/2-3,-28,w2+6,10,4,L>=3?'#20242b':'#424954');
  if(L<3){g.strokeStyle='#613200';g.lineWidth=2.6;g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(-6,-14);g.lineTo(0,-9);g.lineTo(6,-14);g.moveTo(-6,-8);g.lineTo(0,-3);g.lineTo(6,-8);g.stroke();}
  else{g.shadowColor='#ffdd55';g.shadowBlur=14;circle(0,-8,5,'#ffdd55',true);g.shadowBlur=0;}
  circle(0,-23,4+charge*5,`rgba(255,244,160,${.3+charge*.7})`,true);
  ball(0,4,9,body);
 }
 g.restore();
}

function eyes(x,y,gap,r){
 for(const d of [-gap,gap]){ball(x+d,y,r,'#fff');circle(x+d,y+1,r*.45,INK,true);}
}

function foe(e,x,y,col,now){
 if(e.tx!==e.x||e.ty!==e.y)e.dir=Math.atan2(e.ty-e.y,e.tx-e.x);
 const a=e.dir||0;
 g.save();g.translate(x,y);g.lineCap='round';
 g.fillStyle='rgba(4,10,14,0.35)';g.beginPath();g.ellipse(0,8,FOE[e.k].r*.95,FOE[e.k].r*.5,0,0,7);g.fill();
 if(e.k==='bug'){
  g.rotate(a);g.strokeStyle='#ffb3b8';g.lineWidth=3;
  for(let i=-1;i<=1;i++)for(const s of [-1,1]){const w=Math.sin(now/60+i*2+s)*4;g.beginPath();g.moveTo(i*7,s*7);g.lineTo(i*9+w,s*17);g.stroke();}
  for(const s of [-1,1]){g.beginPath();g.moveTo(10,s*4);g.quadraticCurveTo(18,s*4,20,s*12);g.stroke();}
  g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=2.6;g.beginPath();g.ellipse(-2,0,14,11,0,0,7);g.fill();g.stroke();
  g.strokeStyle='rgba(255,255,255,0.38)';g.lineWidth=2;g.beginPath();g.ellipse(-3,-4,7,3,-.2,0,3.1);g.stroke();
  g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(-15,0);g.lineTo(4,0);g.stroke();
  for(const s of [-1,1]){ball(9,s*5,4.5,'#fff');circle(10.5,s*5,2,INK,true);}
 }else if(e.k==='worm'){
  g.rotate(a);
  for(let i=5;i>=1;i--){
   const sy=Math.sin(now/110-i*.9)*5,sr=10-i*.9;
   ball(-i*8,sy,sr,i%2?col:'#ff8ce6');
   g.fillStyle='rgba(255,255,255,0.32)';g.beginPath();g.arc(-i*8-sr*.25,sy-sr*.3,sr*.3,0,7);g.fill();
  }
  ball(0,0,11,col);
  for(const s of [-1,1]){ball(5,s*5,4.2,'#fff');circle(6.5,s*5,1.9,INK,true);}
  g.strokeStyle=INK;g.lineWidth=2.5;
  if(e.wait>0){g.fillStyle=INK;g.beginPath();g.ellipse(9,0,3,4,0,0,7);g.fill();}
  else{g.beginPath();g.moveTo(8,-3);g.quadraticCurveTo(11,0,8,3);g.stroke();}
 }else if(e.k==='glitch'){
  const ba=e.boot>0?.4+.25*Math.sin(now/45):1;
  if(e.boot>0){g.strokeStyle='#5ff0ff';g.lineWidth=2;g.setLineDash([3,3]);g.beginPath();g.arc(0,0,15+Math.sin(now/90)*2,0,7);g.stroke();g.setLineDash([]);}
  g.rotate(a);
  for(let i=3;i>=1;i--){g.globalAlpha=.35/i*ba;g.fillStyle=col;g.beginPath();g.moveTo(-i*7+8,0);g.lineTo(-i*7-2,-6);g.lineTo(-i*7-6,0);g.lineTo(-i*7-2,6);g.closePath();g.fill();}
  g.globalAlpha=ba;
  const j=Math.sin(now/40)*1.2;
  g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=2.4;g.beginPath();g.moveTo(11,j);g.lineTo(0,-8);g.lineTo(-9,-3);g.lineTo(-9,3);g.lineTo(0,8);g.closePath();g.fill();g.stroke();
  g.fillStyle='rgba(255,255,255,0.5)';g.fillRect(-4,-5+j,8,2);
  for(const s of [-1,1]){ball(3,s*3.5,3,'#fff');circle(4,s*3.5,1.3,INK,true);}
 }else{
  const stomp=Math.abs(Math.sin(now/220));g.translate(0,-stomp*4);
  for(const s of [-1,1])box(s*11-7,12+stomp*4-(s>0?stomp*5:0),14,10,4,'#7a4410');
  g.fillStyle='#5c2414';g.strokeStyle=INK;g.lineWidth=2.2;
  for(let i=0;i<5;i++){const n=-2.7+i*.57;g.beginPath();g.moveTo(Math.cos(n-.2)*18,Math.sin(n-.2)*18);g.lineTo(Math.cos(n)*29,Math.sin(n)*29);g.lineTo(Math.cos(n+.2)*18,Math.sin(n+.2)*18);g.fill();g.stroke();}
  ball(0,0,20,col);
  eyes(0,-3,7,5.5);
  g.strokeStyle=INK;g.lineWidth=4;g.beginPath();g.moveTo(-14,-13);g.lineTo(-2,-7);g.moveTo(14,-13);g.lineTo(2,-7);g.moveTo(-8,11);g.quadraticCurveTo(0,5,8,11);g.stroke();
  const h=e.hp/e.max;g.lineWidth=2;g.beginPath();
  if(h<.66){g.moveTo(-18,2);g.lineTo(-11,6);g.lineTo(-14,10);g.lineTo(-8,15);}
  if(h<.33){g.moveTo(17,-6);g.lineTo(10,2);g.lineTo(15,7);g.lineTo(9,14);}
  g.stroke();
 }
 g.restore();
}

// Pre-rendered retro PCB board (board-size W*S x H*S)
const BG=document.createElement('canvas');let bgScale=0;
function ensureBG(){
 const need=Math.min(2,Math.max(1,V.s*V.dpr));
 if(!bgScale||(need>bgScale*1.08&&(ptrs.size===0||need>bgScale*1.6)))buildBG(Math.min(2,Math.ceil(need*1.25*4)/4));
}
function buildBG(sc){
 bgScale=sc;BG.width=Math.round(BW*sc);BG.height=Math.round(H*S*sc);
 const c=BG.getContext('2d');c.setTransform(sc,0,0,sc,0,0);let sd=11;const r=()=>(sd=sd*16807%2147483647)/2147483647;
 c.fillStyle='#142029';c.fillRect(0,0,BW,H*S);c.lineCap=c.lineJoin='round';

 // Calm checker tiles so every tile is easy to identify
 for(let x=0;x<W;x++)for(let y=0;y<H;y++){c.fillStyle=(x+y)%2?'#182a37':'#112029';c.fillRect(x*S,y*S,S,S);}
 c.strokeStyle='#27455a';c.lineWidth=1.5;
 for(let x=0;x<=W;x++){c.beginPath();c.moveTo(x*S+.5,0);c.lineTo(x*S+.5,H*S);c.stroke();}
 for(let y=0;y<=H;y++){c.beginPath();c.moveTo(0,y*S+.5);c.lineTo(W*S,y*S+.5);c.stroke();}
 // A few tiny corner details that never reach the middle of a tile
 for(let x=0;x<W;x++)for(let y=0;y<H;y++){
  if(r()>.14)continue;
  const lx=r()<.5,ly=r()<.5,cx=x*S+(lx?9:S-9),cy=y*S+(ly?9:S-9),dx=lx?1:-1;
  c.strokeStyle='#223a4a';c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+dx*9,cy);c.stroke();
  c.fillStyle='#c49b4e';c.globalAlpha=.3;c.beginPath();c.arc(cx,cy,2.6,0,7);c.fill();c.globalAlpha=1;
 }
}

// Locked columns: fogged "unknown network" until a region opens
function drawFog(now){
 for(const [sd,c0] of [['l',0],['r',18]]){
  let p=0;
  if(sd==='l'?G.xl===0:G.xr===20){
   const u=G.unlockSide===sd?(performance.now()-G.unlockAt)/1600:2;
   if(u>=1)continue;
   p=u<0?0:1-Math.pow(1-u,2);
  }
  const x0=c0*S,y0=HUD_H,w=3*S,h=H*S;
  // fog covers the part not yet revealed; the wipe starts at the board edge and moves outward
  const fx0=sd==='l'?x0:x0+w*p,fw=w*(1-p),front=sd==='l'?x0+w*(1-p):x0+w*p;
  g.save();
  if(p>0){g.fillStyle=`rgba(69,217,255,${.2*(1-p)})`;g.fillRect(sd==='l'?front:x0,y0,w*p,h);}
  if(fw>1){
   g.beginPath();g.rect(fx0,y0,fw,h);g.clip();
   g.fillStyle='#070d12';g.fillRect(x0,y0,w,h);
   const ex0=sd==='l'?x0+w:x0,ex1=sd==='l'?x0:x0+w;
   const gr=g.createLinearGradient(ex0,0,ex1,0);gr.addColorStop(0,'#2a4a5e');gr.addColorStop(1,'#2a4a5e00');
   g.strokeStyle=gr;g.lineWidth=2;g.beginPath();
   for(let i=-h;i<w;i+=22){g.moveTo(x0+i,y0+h);g.lineTo(x0+i+h,y0);}
   g.stroke();
  }
  g.restore();
  g.save();
  if(p===0){const ex=sd==='l'?x0+w:x0;g.setLineDash([8,8]);g.strokeStyle='#45d9ff55';g.lineWidth=3;g.beginPath();g.moveTo(ex,y0);g.lineTo(ex,y0+h);g.stroke();}
  else{g.shadowColor='#45d9ff';g.shadowBlur=18;g.strokeStyle='#9be8ff';g.lineWidth=4;g.beginPath();g.moveTo(front,y0);g.lineTo(front,y0+h);g.stroke();}
  g.restore();
 }
}

// Ambient extended workbench/motherboard drawn across the full viewport
function drawDesk(){
 g.fillStyle='#0d151c';
 g.fillRect(0,0,V.w,V.h);
 g.strokeStyle='#15232e';g.lineWidth=1;
 const stepPx=S*V.s;
 const startX=((V.ox%stepPx)+stepPx)%stepPx-stepPx;
 const startY=(((V.oy+HUD_H*V.s)%stepPx)+stepPx)%stepPx-stepPx;
 g.beginPath();
 for(let x=startX;x<V.w;x+=stepPx){g.moveTo(x,0);g.lineTo(x,V.h);}
 for(let y=startY;y<V.h;y+=stepPx){g.moveTo(0,y);g.lineTo(V.w,y);}
 g.stroke();

 const bx=V.ox-8*V.s,by=V.oy+HUD_H*V.s-8*V.s,bw=BW*V.s+16*V.s,bh=H*S*V.s+16*V.s;
 g.fillStyle='#080e13';
 g.beginPath();g.roundRect(bx-4*V.s,by-2*V.s,bw+8*V.s,bh+10*V.s,16*V.s);g.fill();
 g.fillStyle='#1f2e38';g.strokeStyle='#050a0e';g.lineWidth=2*V.s;
 g.beginPath();g.roundRect(bx,by,bw,bh,12*V.s);g.fill();g.stroke();
}

function drawPointerArrow(x,y,now){
 const bob=Math.sin(now/180)*6;
 g.save();g.translate(x,y+52+bob);
 g.fillStyle='#ffbe3b';g.strokeStyle=INK;g.lineWidth=2.5;g.lineJoin='round';
 g.beginPath();
 g.moveTo(0,-14);g.lineTo(12,2);g.lineTo(5,2);g.lineTo(5,14);g.lineTo(-5,14);g.lineTo(-5,2);g.lineTo(-12,2);
 g.closePath();g.fill();g.stroke();
 g.restore();
}

// Chunky cartoon-outlined icons for top bar & Pause Console keycaps
function drawMuteIcon(cx,cy,muted,sc=1){
 g.save();g.translate(cx,cy);g.scale(sc,sc);
 g.lineJoin=g.lineCap='round';g.strokeStyle=INK;g.lineWidth=2.6;
 // Speaker: one outlined shape, same stroke weight as the waves
 g.fillStyle='#ffffff';
 g.beginPath();
 g.moveTo(-13,-5);g.lineTo(-7,-5);g.lineTo(1,-12);g.lineTo(1,12);g.lineTo(-7,5);g.lineTo(-13,5);
 g.closePath();g.fill();g.stroke();
 g.fillStyle='none';
 if(muted){
  g.beginPath();g.moveTo(7,-5);g.lineTo(16,5);g.moveTo(16,-5);g.lineTo(7,5);g.stroke();
 }else{
  g.beginPath();g.arc(1,0,7.5,-.95,.95);g.stroke();
  g.beginPath();g.arc(1,0,13.5,-.95,.95);g.stroke();
 }
 g.restore();
}
function drawPauseIcon(cx,cy){
 g.save();g.translate(cx,cy);g.fillStyle=INK;
 g.beginPath();g.roundRect(-7,-8,5,16,1.5);g.fill();
 g.beginPath();g.roundRect(2,-8,5,16,1.5);g.fill();
 g.restore();
}
function drawPlayIcon(cx,cy){
 g.save();g.translate(cx,cy);g.lineJoin='round';
 g.fillStyle='#ffffff';g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.moveTo(-10,-14);g.lineTo(15,0);g.lineTo(-10,14);g.closePath();
 g.fill();g.stroke();
 g.strokeStyle='#b8ffe0';g.lineWidth=2.2;
 g.beginPath();g.moveTo(-6,-8);g.lineTo(7,-1);g.stroke();
 g.restore();
}
function drawRestartIcon(cx,cy){
 g.save();g.translate(cx,cy);g.lineJoin=g.lineCap='round';
 // Solid white arrow with an ink outline, same look as the play and speaker icons
 const a1=-.95,a2=a1+Math.PI*1.5,ro=14,ri=8.5,rm=(ro+ri)/2,P=(r,a)=>[Math.cos(a)*r,Math.sin(a)*r];
 g.fillStyle='#fff';g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();
 g.moveTo(...P(ro,a1));g.arc(0,0,ro,a1,a2);
 g.lineTo(...P(ro+4.5,a2));
 const tip=[Math.cos(a2)*rm-Math.sin(a2)*10,Math.sin(a2)*rm+Math.cos(a2)*10];
 g.lineTo(...tip);
 g.lineTo(...P(ri-4.5,a2));
 g.lineTo(...P(ri,a2));g.arc(0,0,ri,a2,a1,true);
 g.closePath();g.fill();g.stroke();
 g.restore();
}
function drawGuideIcon(cx,cy){
 g.save();g.translate(cx,cy);
 ball(0,0,15.5,'#45d9ff');
 g.strokeStyle='rgba(255,255,255,0.55)';g.lineWidth=2.2;
 g.beginPath();g.arc(0,0,11.5,-2.4,-.7);g.stroke();
 text('?',0,1,INK,19);
 g.restore();
}

function drawPaths(now,bright=false){
 const d=field(12);g.lineCap=g.lineJoin='round';
 for(const [w,col,dash] of [[18,'#1b0e18',0],[11,bright?'#571e38':'#3a1929',0],[4,bright?'#ff6b74':'#ff545e',1]]){
  g.lineWidth=w;g.strokeStyle=col;
  if(dash){g.setLineDash([2,20]);g.lineDashOffset=-now/25;}else g.setLineDash([]);
  for(let [x,y] of activePorts()){
   g.beginPath();g.moveTo(px(x),py(y));
   for(let i=0;i<99&&!inPC(x,y);i++){[x,y]=step(x,y,d,12);g.lineTo(px(x),py(y));}
   g.stroke();
  }
 }
 g.setLineDash([]);g.lineCap='butt';
}

// Character-led tutorial across all steps (no currency explanation step)
// Forced tutorial: Laser at a fixed tile, then a Wall in front of it (the Wall is the infection bait).
function tutPlan(){
 // Winning setup: two Lasers side by side, two Walls between them and the path
 const has=(k,p)=>at(p[0],p[1])?.k===k;
 const L1=[6,4],L2=[7,4],W1=[6,3],W2=[7,3];
 if(!has('scan',L1))return {at:L1,k:'scan',msg:['Tap the glowing tile and build a Laser to protect me!']};
 if(!has('scan',L2))return {at:L2,k:'scan',msg:['One more Laser beside it. Teamwork, please!']};
 if(!has('wall',W1))return {at:W1,k:'wall',msg:['Now a Wall in front. It takes the infection and boosts my Lasers\' range!']};
 if(!has('wall',W2))return {at:W2,k:'wall',msg:['One more Wall to cover both Lasers!']};
 return {done:true,at:PORTS[0],msg:['Perfect! Walls up front keep my Lasers healthy. Tap the server!']};
}
function tutGlide(at){
 const mx=px(PCX),my=py(PCY),span=Math.abs(mx-px(at[0]))+120,z=clampN(Math.min(56/(S*V.fs),.8*V.w/(span*V.fs)),1,ZMAX);
 camT={z,cx:(px(at[0])+mx)/2,cy:(py(at[1])+my)/2+V.h*.1/(V.fs*z)};
}

// The real PC on the board does the talking: a bubble above it, or docked at the bottom with its tail pointing toward the PC
function pcBubble(msg,col){
 const fs=V.w<700?13:14.5,maxW=Math.min(V.w-24,340),n=Math.floor((maxW-24)/(fs*.54));
 const lines=wrapLines(msg,n),lh=fs+4,w=Math.min(maxW,Math.max(...lines.map(l=>l.length))*fs*.54+28),h=lines.length*lh+14;
 const pcx=V.ox+px(PCX)*V.s,pcy=V.oy+py(PCY)*V.s,half=58*V.s;
 let x=Math.max(8,Math.min(V.w-w-8,pcx-w/2)),y=pcy-half-h-12;
 const onScreen=pcx>0&&pcx<V.w&&pcy>0&&pcy<V.h;
 if(!onScreen||y<48){x=V.w/2-w/2;y=V.h-h-12;}
 const tx=Math.max(10,Math.min(V.w-10,pcx)),ty=Math.max(10,Math.min(V.h-10,onScreen&&y<pcy?pcy-half:pcy));
 g.save();g.setTransform(V.dpr,0,0,V.dpr,0,0);
 const ax=Math.max(x+14,Math.min(x+w-14,tx)),ay=ty<y?y:ty>y+h?y+h:(ty<y+h/2?y:y+h),dir=ty<y?-1:1;
 if(Math.abs(ty-ay)>6||ty<y||ty>y+h){
  const len=Math.min(24,Math.max(10,Math.abs(ty-ay)));
  g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=2.4;g.lineJoin='round';
  g.beginPath();g.moveTo(ax-8,ay);g.lineTo(ax+(tx-ax)*.2,ay+dir*len);g.lineTo(ax+8,ay);g.closePath();g.fill();g.stroke();
 }
 panel(x,y,w,h,col,SLATE_TOP,SLATE_LIP,10,true);
 lines.forEach((l,i)=>text(l,x+w/2,y+7+lh*(i+.5)+1,'#f2f7fa',fs));
 g.restore();
}
function drawTutorial(now){
 const P=tutPlan(),[x,y]=P.at;
 if(!G.menu){
  g.save();
  g.fillStyle='rgba(5,10,14,0.58)';g.beginPath();
  g.rect(-V.ox/V.s-2,-V.oy/V.s-2,V.w/V.s+4,V.h/V.s+4);
  g.arc(px(x),py(y),42,0,7);g.fill('evenodd');
  g.lineWidth=3;circle(px(x),py(y),42,'#ffbe3b');
  drawPointerArrow(px(x),py(y),now);
  g.restore();
 }
 pcBubble(P.msg[0],'#4de89d');
}

// Retro Cream CRT Hardware Console Pause Menu (matches game toybox hardware art style)
function drawKeycap(b,face,lip,rim,hov,foc){
 const dy=hov?-2:0;
 g.save();
 // Keybed drop shadow
 g.fillStyle='rgba(4,10,14,0.5)';
 g.beginPath();g.roundRect(b.x+2,b.y+7,b.w,b.h,13);g.fill();
 // 3D molded keycap bottom skirt
 g.fillStyle=lip;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(b.x,b.y+5,b.w,b.h,12);g.fill();g.stroke();
 // Tactile keycap face
 g.fillStyle=face;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(b.x,b.y+dy,b.w,b.h-2,12);g.fill();g.stroke();
 // Top glossy bevel highlight
 g.strokeStyle=rim;g.lineWidth=2.4;g.lineCap='round';
 g.beginPath();g.moveTo(b.x+14,b.y+dy+5);g.lineTo(b.x+b.w-14,b.y+dy+5);g.stroke();
 // Keyboard accessibility focus ring
 if(foc){
  g.strokeStyle='#ffbe3b';g.lineWidth=6;
  g.beginPath();g.roundRect(b.x-4,b.y+dy-4,b.w+8,b.h+6,15);g.stroke();
  g.strokeStyle='#ffffff';g.lineWidth=2.5;
  g.beginPath();g.roundRect(b.x-4,b.y+dy-4,b.w+8,b.h+6,15);g.stroke();
 }
 g.restore();
 return dy;
}

function wrapLines(str,n){const out=[];let cur='';for(const w of str.split(' ')){if((cur+' '+w).trim().length>n){out.push(cur);cur=w;}else cur=(cur+' '+w).trim();}if(cur)out.push(cur);return out;}
function drawHelp(now){
 fullRect('rgba(5,10,14,0.74)');
 panel(126,196,648,236,'#45d9ff',SLATE_TOP,SLATE_LIP,16,true);
 text('How to Play  '+G.help+'/2',450,224,'#fff',21);
 const pages=[[
  ['Build','Tap a tile to place a defense. Bits pay for it!','scan'],
  ['Wall first','A Wall in front takes the infection and boosts range.','wall'],
  ['Clean up','Tap a sick defense to clean it, fast!','sick'],
  ['Go!','Tap the red server to start a wave. Keep me safe!','bug']],[
  ['Cleaner','Place one near sick defenses. It cleans them for you!','cleaner'],
  ['Blaster','Big blasts hit groups and slow them down.','blast'],
  ['Upgrade','Between waves, tap a defense to make it stronger.','up'],
  ['Bits','Beating viruses earns Bits. Spend them wisely!','chip']]];
 pages[G.help-1].forEach(([ti,bd,ic],i)=>{
  const x=148+i*154,cx=x+71;
  panel(x,246,142,132,'#3a4f5e',SLATE_TOP,SLATE_LIP,10);
  if(ic==='bug'){g.save();g.translate(cx,282);g.scale(.85,.85);foe({k:'bug',x:0,y:0,tx:0,ty:0,hp:1,max:1,wait:0,boot:0},0,0,FOE.bug.col,now);g.restore();}
  else if(ic==='sick'){icon('scan',cx,282,'#ff47c8',.75,0,0,1,1);text('✕',cx,282,'#fff',18);}
  else if(ic==='chip')chip(cx,282,15);
  else if(ic==='up')icon('scan',cx,282,TOW.scan.col,.75,0,0,1,3);
  else icon(ic,cx,282,TOW[ic].col,.75,0,0,1,1);
  text(ti,cx,318,'#4de89d',15);
  wrapLines(bd,21).slice(0,3).forEach((l,j)=>text(l,cx,336+j*14,'#d5e6ec',12));
 });
 const bk={x:370,y:388,w:160,h:34},hv=hit(bk,hover.mx,hover.my,bk.w,bk.h);
 panel(bk.x,bk.y,bk.w,bk.h,'#4de89d','#1f6b4e','#103a2a',10,false,hv);
 text(G.help<2?'Next':'Got it!',450,bk.y+17,'#fff',15);
}

function drawPauseMenu(now){
 if(G.help)return drawHelp(now);
 fullRect('rgba(5,10,14,0.74)');
 g.save();
 g.fillStyle='rgba(4,10,14,0.56)';
 g.beginPath();g.roundRect(243,224,422,185,18);g.fill();
 g.fillStyle=CASE_LIP;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(239,222,422,185,16);g.fill();g.stroke();
 g.fillStyle=CASE_MID;
 g.beginPath();g.roundRect(239,214,422,185,16);g.fill();g.stroke();
 g.fillStyle=CASE_TOP;
 g.beginPath();g.roundRect(242,217,416,173,14);g.fill();
 // phosphor screen header
 g.fillStyle='#1a242b';g.strokeStyle=INK;g.lineWidth=2.6;
 g.beginPath();g.roundRect(251,226,398,44,10);g.fill();g.stroke();
 g.save();
 g.beginPath();g.roundRect(256,231,388,34,7);g.clip();
 const sg=g.createLinearGradient(0,231,0,265);
 sg.addColorStop(0,'#63f5aa');sg.addColorStop(1,'#279e65');
 g.fillStyle=sg;g.fillRect(256,231,388,34);
 g.fillStyle='rgba(0,0,0,0.08)';
 for(let y=233;y<265;y+=4)g.fillRect(256,y,388,1);
 g.restore();
 g.strokeStyle=INK;g.lineWidth=2;
 g.beginPath();g.roundRect(256,231,388,34,7);g.stroke();
 pcDraw(286,248,.2,now,{p:0,calm:true});
 text('PAUSED',455,248.5,INK,22);
 screw(250,222,2.4);screw(650,222,2.4);screw(250,391,2.4);screw(650,391,2.4);
 // keybed
 g.fillStyle='#141e25';g.strokeStyle=INK;g.lineWidth=2.6;
 g.beginPath();g.roundRect(251,280,398,104,10);g.fill();g.stroke();
 g.restore();

 const muted=isMuted();
 const styles={
  resume:{face:'#4de89d',lip:'#208c57',rim:'#b8ffe0',text:INK,label:'Resume'},
  sound:muted
   ?{face:'#d93640',lip:'#7d171e',rim:'#ff8a92',text:'#ffffff',label:sdkMute?'Muted':'Sound Off'}
   :{face:'#45d9ff',lip:'#1887a8',rim:'#b8f3ff',text:INK,label:'Sound On'},
  restart:{face:'#ffbe3b',lip:'#a86c0e',rim:'#ffe79e',text:INK,label:'Restart'}
 };
 PAUSE_BTNS.forEach((b,idx)=>{
  const st=styles[b.id];
  const hov=(b.id==='sound'&&sdkMute)?false:hit(b,hover.mx,hover.my,b.w,b.h);
  const foc=pauseFocus===idx;
  const dy=drawKeycap(b,st.face,st.lip,st.rim,hov,foc);
  const cx=b.x+b.w/2,cy=b.y+30+dy;
  g.save();g.translate(cx,cy);g.scale(.85,.85);
  if(b.id==='resume')drawPlayIcon(0,0);
  else if(b.id==='sound')drawMuteIcon(0,0,muted,1.15);
  else if(b.id==='restart')drawRestartIcon(0,0);
  g.restore();
  text(st.label,cx,b.y+64+dy,st.text,14.5);
 });
}

// Ending: the PC reacts, then a retro-hardware summary card.
function ending(now){
 G.overAt??=now;
 const s=(now-G.overAt)/1000,lost=G.over==='lost',k=Math.min(1,s/1.2),x=px(PCX),y=py(PCY),lab=pcLabel(),col=lost?'#ff545e':'#4de89d';
 const maxR=Math.hypot(V.w/V.s,V.h/V.s);
 circle(x,y,k*maxR,lost?'#6b0a16d8':'#1f8f4e66',true);
 if(!lost){g.lineWidth=10;circle(x,y,(s*500)%maxR,'#b8ffd5aa');}
 else if(s<1.6){g.fillStyle='#ff4d4d99';for(let i=0;i<14;i++)g.fillRect(Math.random()*BW-100,Math.random()*BH,100+Math.random()*300,3+Math.random()*10);}
 if(s<1.4)return;
 ovl(()=>endingPanel(now,s,lost,col));
}
function endingPanel(now,s,lost,col){
 panel(215,235,470,210,col,SLATE_TOP,SLATE_LIP,14,true);
 pcDraw(285,335,.85,now,{p:lost?1:0,mood:lost?'dead':'win'});
 if(!lost)for(let i=0;i<5;i++){const u=(now/1200+i/5)%1;text('♥',285+(i%2?1:-1)*(46+i*5),298-u*60,`rgba(255,143,163,${1-u})`,17);}
 text(lost?"Oh no, I'm infected!":'You saved me!',525,267,col,24);
 text(lost?"Let's try again!":'The viruses are gone!',525,292,'#d5e6ec',14);
 // wave track: one pip per wave, gaps between regions, amber marker on the best wave
 const reached=lost?Math.max(0,G.wave-1):G.wave,N=WAVES.length,pw=15,gap=3,rg=9;
 const total=N*pw+(N-1)*gap+(REGION_END.length)*(rg-gap),x0=525-total/2;
 let x=x0;
 for(let i=0;i<N;i++){
  g.fillStyle=i<reached?col:'#1a2a33';g.strokeStyle=INK;g.lineWidth=2;
  g.beginPath();g.roundRect(x,310,pw,16,4);g.fill();g.stroke();
  if(i===Math.min(N,best)-1){g.fillStyle='#ffbe3b';g.beginPath();g.moveTo(x+pw/2-5,305);g.lineTo(x+pw/2+5,305);g.lineTo(x+pw/2,300);g.closePath();g.fill();}
  x+=pw+gap+(REGION_END.includes(i+1)?rg-gap:0);
 }
 // icon chips: viruses destroyed, infections cleaned
 g.save();g.translate(445,356);g.scale(.42,.42);foe({k:'bug',x:0,y:0,tx:0,ty:0,hp:1,max:1,wait:0,boot:0},0,0,FOE.bug.col,now);g.restore();
 text('×'+G.kills,466,357,'#fff',15,true,'left');
 circle(545,356,9,'#4de89d',true);g.fillStyle='#fff';g.fillRect(541,354.5,8,3);g.fillRect(543.5,352,3,8);
 text('×'+G.cleaned,560,357,'#fff',15,true,'left');
 if(G.newBest)text('New best!',625,357,'#ffbe3b',13);
 if(lost&&G.region>1){
  const a=hitT(RETRY_BTN,hover.mx,hover.my,OVS),b=hitT(NEWRUN_BTN,hover.mx,hover.my,OVS);
  panel(RETRY_BTN.x,RETRY_BTN.y,RETRY_BTN.w,RETRY_BTN.h,col,'#1f6b4e','#103a2a',10,false,a);
  text('Retry Wave '+(REGION_END[G.region-2]+1),RETRY_BTN.x+RETRY_BTN.w/2,RETRY_BTN.y+20+(a?-1:0),'#fff',14);
  panel(NEWRUN_BTN.x,NEWRUN_BTN.y,NEWRUN_BTN.w,NEWRUN_BTN.h,'#8a969c',SLATE_TOP,SLATE_LIP,10,false,b);
  text('New Game',NEWRUN_BTN.x+NEWRUN_BTN.w/2,NEWRUN_BTN.y+20+(b?-1:0),'#fff',14);
 }else{
  const pHov=hitT(AGAIN_PLAY,hover.mx,hover.my,OVS);
  panel(AGAIN_PLAY.x,AGAIN_PLAY.y,AGAIN_PLAY.w,AGAIN_PLAY.h,col,'#1f6b4e','#103a2a',10,false,pHov);
  text(lost?'Try Again':'Play Again',530,AGAIN_PLAY.y+20+(pHov?-1:0),'#fff',15);
 }
}

function drawTopHud(){
 const B=hudL(),hx=hover.sx,hy=hover.sy;
 // Bits chip (top-left)
 panel(B.bits.x,B.bits.y,B.bits.w,B.bits.h,'#45d9ff',SLATE_TOP,SLATE_LIP,8);
 chip(B.bits.x+17,B.bits.y+16,8);
 text(Math.floor(G.cycles),B.bits.x+54,B.bits.y+16.5,'#fff',15,true);

 // Wave info chip (top-center)
 const WB=waveBox();
 if(WB){
  g.save();g.translate(WB.x,WB.y);g.scale(WB.sc,WB.sc);
  panel(0,0,WB.w0,WB.h0,'#ff545e',SLATE_TOP,SLATE_LIP,9);
  text('Wave '+(G.fight?G.wave:G.wave+1)+'/'+WAVES.length,WB.w0/2,11,'#fff',12);
  const es=Object.entries(WB.next),cell=(WB.w0-12)/es.length,tn=performance.now();
  es.forEach(([k,n],i)=>{
   const cx=6+cell*(i+.5);
   g.save();g.translate(cx-11,27);g.scale(.34,.34);foe({k,x:0,y:0,tx:0,ty:0,hp:1,max:1,wait:0,boot:0},0,0,FOE[k].col,tn);g.restore();
   text('×'+n,cx+9,27.5,'#ffb8bd',12,true);
  });
  g.restore();
 }

 // Fast-forward (compact icon, during an active wave)
 if(G.fight&&G.screen==='PLAY'){
  const F=B.ff,hov=hit(F,hx,hy,F.w,F.h),on=speed>1;
  panel(F.x+5,F.y+6,F.w-10,30,on?'#ff9f38':'#45d9ff',on?'#452811':SLATE_TOP,on?'#261407':SLATE_LIP,8,false,hov);
  text('▶▶',F.x+F.w/2,F.y+21+(hov?-1:0),on?'#ffbe3b':'#fff',13);
 }

 // How to Play (compact icon next to Pause)
 if(G.screen==='PLAY'&&!G.over){
  const Q=B.help,qHov=hit(Q,hx,hy,Q.w,Q.h);
  panel(Q.x+6,Q.y+6,32,32,'#45d9ff',SLATE_TOP,SLATE_LIP,8,false,qHov);
  text('?',Q.x+22,Q.y+22.5+(qHov?-1:0),'#fff',17);
 }

 // Pause (top-right corner)
 if(G.screen!=='TUTORIAL'&&!G.over){
  const P=B.pause,pHov=hit(P,hx,hy,P.w,P.h);
  panel(P.x+6,P.y+6,32,32,G.screen==='PAUSE'?'#45d9ff':'#8a969c',CASE_TOP,CASE_LIP,8,false,pHov);
  drawPauseIcon(P.x+22,P.y+22+(pHov?-1:0));
 }

 // Tutorial skip (small, always lit)
 if(G.screen==='TUTORIAL'){
  const K=B.skip,sHov=hit(K,hx,hy,K.w,K.h);
  panel(K.x+6,K.y+6,K.w-12,30,'#ffbe3b','#ffd45a','#a86c0e',8,false,sHov);
  text('Skip',K.x+K.w/2,K.y+21+(sHov?-1:0),INK,13);
 }
}

function draw(now){
 ensureBG();
 g.setTransform(V.dpr,0,0,V.dpr,0,0);
 drawDesk();

 g.save();
 g.translate(V.ox,V.oy);
 g.scale(V.s,V.s);

 g.save();
 if(G.shake>0)g.translate(Math.random()*8-4,Math.random()*8-4);
 g.drawImage(BG,0,HUD_H,BW,H*S);
 drawFog(now);

 // Hover tile cursor reticle
 if((G.screen==='PLAY'||(G.screen==='TUTORIAL'&&G.tutStep>=1))&&!G.over&&!G.freeze&&hover.mx>=0&&hover.mx<BW&&hover.my>=HUD_H&&hover.my<BH){
  const hx=Math.floor(hover.mx/S),hy=Math.floor((hover.my-HUD_H)/S);
  const overMenu=options().some(o=>hit(o,hover.mx,hover.my,80,68));
  if(!overMenu&&!inPC(hx,hy)&&inside(hx,hy)){
   const x0=hx*S+4,y0=HUD_H+hy*S+4,x1=hx*S+S-4,y1=HUD_H+hy*S+S-4,len=10;
   g.strokeStyle='rgba(235,228,213,0.45)';g.lineWidth=2;
   g.beginPath();
   g.moveTo(x0,y0+len);g.lineTo(x0,y0);g.lineTo(x0+len,y0);
   g.moveTo(x1-len,y0);g.lineTo(x1,y0);g.lineTo(x1,y0+len);
   g.moveTo(x1,y1-len);g.lineTo(x1,y1);g.lineTo(x1-len,y1);
   g.moveTo(x0+len,y1);g.lineTo(x0,y1);g.lineTo(x0,y1-len);
   g.stroke();
   const ht=at(hx,hy);
   if(ht&&(TOW[ht.k].range||TOW[ht.k].aura)&&!G.menu){
    const boost=ht.k!=='cleaner'&&besideWall(ht),r=(ht.k==='cleaner'?cleanR(ht):TOW[ht.k].range+(boost?.5:0))*S;
    circle(px(ht.x),py(ht.y),r,'rgba(235,228,213,0.06)',true);
    g.lineWidth=1.5;circle(px(ht.x),py(ht.y),r,'rgba(235,228,213,0.28)');
   }
  }
 }

 if(!G.fight)drawPaths(now,false);

 let lk={x:0,y:0};
 const nf=G.foes.filter(e=>e.hp>0).sort((a,b)=>dist(a,{x:PCX,y:PCY})-dist(b,{x:PCX,y:PCY}))[0];
 if(nf){const dx=nf.x-PCX,dy=nf.y-PCY,l=Math.hypot(dx,dy)||1;lk={x:dx/l,y:dy/l};}
 pcDraw(px(PCX),py(PCY),1,now,{look:lk});
 g.lineWidth=3;

 for(const t of G.t.values()){
  const T=TOW[t.k],j=t.sick?Math.random()*5-2.5:0,x=px(t.x)+j,y=py(t.y),col=t.sick?'#ff47c8':t.hit>0?'#fff':T.col;
  const since=(now-(t.shotAt||-1e5))/1000;
  icon(t.k,x,y,col,1,t.aim,Math.max(0,1-since/.15),Math.min(1,since/(T.cd||1)),lvl(t));
  g.lineWidth=3;
  if(t.sick){
   text('✕',x,y,'#fff',24);
   const v=victim(t);
   if(v){
    circle(x,y,28,'#fff',false,t.spread*6.283);
    g.setLineDash([4,5]);g.strokeStyle='#ff47c8';
    g.beginPath();g.moveTo(x,y);g.lineTo(x+(px(v.x)-x)*t.spread,y+(py(v.y)-y)*t.spread);g.stroke();
    g.setLineDash([]);
   }
  }
  const mh=maxHp(t);
  if(t.hp<mh){
   g.fillStyle=INK;g.fillRect(x-21,y+23,42,6);
   g.fillStyle='#ff545e';g.fillRect(x-20,y+24,40*Math.max(0,t.hp)/mh,4);
  }
 }

 for(const e of G.foes){
  const F=FOE[e.k],x=px(e.x),y=py(e.y),col=e.flash>0?'#fff':F.col;
  foe(e,x,y,col,now);
  if(e.slow>0){g.save();g.lineWidth=2.5;g.strokeStyle='#7fe8ff';g.setLineDash([5,6]);g.lineDashOffset=-now/40;g.beginPath();g.arc(x,y,F.r+8,0,7);g.stroke();g.restore();}
  g.fillStyle=INK;g.fillRect(x-16,y-35,32,5);
  g.fillStyle='#4de89d';g.fillRect(x-15,y-34,30*e.hp/e.max,3);
 }

 if(!G.over)for(const [x,y] of activePorts()){
  server(x,y,now);
  if(!G.fight&&G.screen==='PLAY'&&x===PORTS[0][0]&&y===PORTS[0][1]){
   const tx=x<10?px(x)+32:px(x)-32;
   panel(tx-48,py(y)+40,96,26,'#ff545e',SLATE_TOP,SLATE_LIP,7);
   text('Tap to start',tx,py(y)+53,'#fff',12);
  }
 }
 if(G.newPort!=null&&!G.fight&&G.screen==='PLAY'){
  const [x,y]=PORTS[G.newPort];
  g.save();g.lineWidth=3;circle(px(x),py(y),36+Math.sin(now/220)*5,'#ffbe3b');g.restore();
  panel(px(x)-28,py(y)-64,56,26,'#ffbe3b',SLATE_TOP,SLATE_LIP,7);
  text('New!',px(x),py(y)-51,'#ffbe3b',13);
 }
 if(!G.fight&&G.wave===1&&G.screen==='PLAY'){
  const [x,y]=PORTS[1];
  panel(px(x)-64,py(y)-64,56,26,'#ffbe3b',SLATE_TOP,SLATE_LIP,7);
  text('New!',px(x)-36,py(y)-51,'#ffbe3b',13);
 }

 for(const f of G.fx){
  if(f.shell){
   const k=Math.min(1,f.age/.18);
   if(k<1){
    const sx=px(f.a.x+(f.b.x-f.a.x)*k),sy=py(f.a.y+(f.b.y-f.a.y)*k)-Math.sin(k*3.14)*45;
    g.save();g.shadowColor='#ff9f38';g.shadowBlur=14;circle(sx,sy,9,'#ff9f38',true);g.restore();
    circle(sx-2.5,sy-2.5,3,'#ffe3b0',true);
   }
  }
  else if(f.ring){if(f.age>=0){g.lineWidth=5*f.life/.3;circle(px(f.x),py(f.y),f.ring*S*Math.min(1,f.age/.3),'#ff9f38');g.lineWidth=3;}}
  else if(f.bit){if(f.age>=0){const k=Math.min(1,f.age/.5);chip(px(f.a.x+(f.b.x-f.a.x)*k),py(f.a.y+(f.b.y-f.a.y)*k)-Math.sin(k*3.14)*40,7);}}
  else if(f.line){g.strokeStyle=f.col;g.beginPath();g.moveTo(px(f.line[0]),py(f.line[1]));g.lineTo(px(f.line[2]),py(f.line[3]));g.stroke();}
  else if(f.text)text(f.text,px(f.x),py(f.y)-20,f.col,15);
  else{g.fillStyle=f.col;g.fillRect(px(f.x)-3,py(f.y)-3,5,5);}
 }

 for(const q of G.shots)circle(px(q.x),py(q.y),9+Math.sin(now/60)*2,'#ff47c8',true);

 for(const t of G.t.values()){
  if(!TOW[t.k].range||t.sick)continue;
  const w=D.map(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)).find(n=>n&&n.k==='wall');
  if(!w)continue;
  const mx=(px(t.x)+px(w.x))/2,my=(py(t.y)+py(w.y))/2;
  g.lineWidth=7;g.strokeStyle=INK;g.beginPath();g.moveTo(mx-(w.x-t.x)*10,my-(w.y-t.y)*10);g.lineTo(mx+(w.x-t.x)*10,my+(w.y-t.y)*10);g.stroke();
  g.lineWidth=4;g.strokeStyle='#ffbe3b';g.beginPath();g.moveTo(mx-(w.x-t.x)*9,my-(w.y-t.y)*9);g.lineTo(mx+(w.x-t.x)*9,my+(w.y-t.y)*9);g.stroke();
  ball(mx,my,4.5,'#ffbe3b');
 }

 if(G.menu){
  {
   const sx0=G.menu.x*S,sy0=HUD_H+G.menu.y*S,pu=.5+.5*Math.sin(now/260);
   g.fillStyle=`rgba(69,217,255,${.10+.07*pu})`;g.fillRect(sx0+2,sy0+2,S-4,S-4);
   g.lineWidth=3;g.strokeStyle='#45d9ff';g.strokeRect(sx0+2,sy0+2,S-4,S-4);
   g.lineWidth=5;g.beginPath();
   for(const [cx,cy,dx,dy] of [[sx0+2,sy0+2,1,1],[sx0+S-2,sy0+2,-1,1],[sx0+2,sy0+S-2,1,-1],[sx0+S-2,sy0+S-2,-1,-1]]){g.moveTo(cx+dx*14,cy);g.lineTo(cx,cy);g.lineTo(cx,cy+dy*14);}
   g.stroke();
  }
  const t=at(G.menu.x,G.menu.y);
  if(t&&(TOW[t.k].range||TOW[t.k].aura)){
   const boost=t.k!=='cleaner'&&besideWall(t),r=(t.k==='cleaner'?cleanR(t):TOW[t.k].range+(boost?.5:0))*S,x=px(t.x),y=py(t.y);
   circle(x,y,r,boost?'#ffbe3b1a':'#ffffff10',true);
   g.lineWidth=2.5;circle(x,y,r,boost?'#ffbe3b':'#eae4d599');
   if(boost)text('+Range',x+(t.x>11?-92:92),y,'#ffbe3b',13);
  }
 }
 g.restore();

 if(G.screen==='TUTORIAL')drawTutorial(now);
 g.save();g.setTransform(V.dpr,0,0,V.dpr,0,0);drawNav(now);drawTopHud();g.restore();

 for(const o0 of (G.over||G.screen==='PAUSE'||(G.screen==='TUTORIAL'&&G.tutStep<1))?[]:options()){
  let o=o0;
  const hov=hit(o0,hover.mx,hover.my,80*o0.sc,68*o0.sc);o={...o0,x:0,y:0};
  g.save();g.translate(o0.x,o0.y);g.scale(o0.sc,o0.sc);
  panel(o.x,o.y,80,68,o.col,SLATE_TOP,SLATE_LIP,10,false,hov);
  const dy=hov?-1:0;
  if(o.k){
   icon(o.k,o.x+40,o.y+18+dy,o.col,.55);
   text(o.label,o.x+40,o.y+41+dy,o.col,12.5);
   chip(o.x+27,o.y+57+dy,7);
   text(o.sub,o.x+49,o.y+57.5+dy,'#fff',13,true);
  }else{
   text(o.label,o.x+40,o.y+24+dy,o.col,14);
   if(/^[+−]/.test(o.sub)){
    chip(o.x+22,o.y+47+dy,7);
    text(o.sub,o.x+50,o.y+47.5+dy,'#fff',13,true);
   }else text(o.sub,o.x+40,o.y+47+dy,'#fff',13);
  }
  g.restore();
 }

 if(G.freeze&&G.screen==='PLAY'){
  fullRect('rgba(5,10,14,0.6)');
  pcBubble('Eek, I feel sick! Tap the shield to clean it.','#ff47c8');
 }

 if(!G.over&&G.screen==='PLAY')for(const c of cleanButtons())cleanBadge(c,now);
 if(G.screen==='PAUSE')ovl(()=>drawPauseMenu(now));
 if(G.over)ending(now);

 g.restore();
}

function resize(){
 const w=window.innerWidth||BW,h=window.innerHeight||BH;
 const dpr=Math.min(window.devicePixelRatio||1,2);
 cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
 const fs=Math.max(.2,Math.min(w/BW,(h-HH)/(H*S)));
 V={w,h,dpr,s:fs,fs,fox:(w-BW*fs)/2,foy:HH+Math.max(0,(h-HH-H*S*fs)/2)-HUD_H*fs,ox:0,oy:0};
 if(!camInit||camLand!==(w>h)){camInit=true;camLand=w>h;camSmart();}else applyCam();
}
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){pauseGame();try{if(AC&&AC.state==='running')AC.suspend();}catch(e){}}
 else syncAudioContext();
});
window.addEventListener('pagehide',()=>{pauseGame();try{saveRun();}catch(e){}});
for(const ev of ['pointerdown','keydown'])window.addEventListener(ev,()=>{try{if(AC&&!isMuted()&&AC.state==='suspended')AC.resume();}catch(e){}},{passive:true});

let last=0;
let errN=0;
function loop(now){
 try{loopBody(now);errN=0;}
 catch(e){
  errN++;try{console.error(e);localStorage.setItem('sti-err',String(e&&e.stack||e).slice(0,600));}catch(e2){}
  try{resize();}catch(e2){}
  if(errN===3){ // something is badly wrong: drop the saved run and start clean instead of a frozen screen
   try{clearRun();resetState('PLAY');camSmart();toast={text:'Something glitched, so I restarted. Sorry!',until:performance.now()+5000};}catch(e2){}
  }
 }
 requestAnimationFrame(loop);
}
function loopBody(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(camBack&&performance.now()>camBack.at){if(camTouched<camBack.start)camT=camBack.prev;camBack=null;}
 if(camT){
  const k=1-Math.exp(-dt*10);cam.z+=(camT.z-cam.z)*k;cam.cx+=(camT.cx-cam.cx)*k;cam.cy+=(camT.cy-cam.cy)*k;
  if(Math.abs(camT.z-cam.z)<.002&&Math.abs(camT.cx-cam.cx)<.5&&Math.abs(camT.cy-cam.cy)<.5){cam.z=camT.z;cam.cx=camT.cx;cam.cy=camT.cy;camT=null;}
  applyCam();
 }
 if(keysDown.size&&camVisible()){
  const sp=520*dt/cam.z;
  cam.cx+=((keysDown.has('d')||keysDown.has('arrowright')?1:0)-(keysDown.has('a')||keysDown.has('arrowleft')?1:0))*sp;
  cam.cy+=((keysDown.has('s')||keysDown.has('arrowdown')?1:0)-(keysDown.has('w')||keysDown.has('arrowup')?1:0))*sp;
  camT=null;camTouched=performance.now();applyCam();
 }
if(G.screen==='TUTORIAL'){const P1=tutPlan(),key=P1.at.join(',');if(G.tutKey!==key){G.tutKey=key;tutGlide(P1.at);}}
if(G.screen==='TUTORIAL'&&!G.fight&&!tutPlan().done){
  const P0=tutPlan(),need=P0.k?TOW[P0.k].cost:0;
  if(G.cycles<need)G.cycles=need;
 }
 if((G.screen==='PLAY'||G.screen==='TUTORIAL')&&!G.freeze){
  for(let i=0;i<speed;i++){
   if(G.screen==='PLAY'&&G.fight&&!G.over)update(dt);
   G.shake-=dt;G.surge-=dt;
   for(const f of G.fx){f.life-=dt;if(f.age!==undefined)f.age+=dt;if(f.vx!==undefined){f.x+=f.vx*dt;f.y+=f.vy*dt;}}
   G.fx=G.fx.filter(f=>f.life>0);
  }
 }
 draw(now);
}

// ---- Mobile helpers (test fullscreen button + landscape notice): never shown on CrazyGames ----
let fsBtn=null,rotEl=null;
const CG_HOST=(()=>{try{return /crazygames/i.test(document.referrer||'')||[...(location.ancestorOrigins||[])].some(o=>/crazygames/i.test(o));}catch(e){return false;}})();
function uiMobile(){
 try{
  const off=cgEnv==='crazygames'||CG_HOST,coarse=window.matchMedia&&matchMedia('(pointer:coarse)').matches;
  const de=document.documentElement,canFs=!!(de.requestFullscreen||de.webkitRequestFullscreen);
  const isFs=!!(document.fullscreenElement||document.webkitFullscreenElement);
  if(!fsBtn){
   fsBtn=document.createElement('button');fsBtn.setAttribute('aria-label','Fullscreen');
   fsBtn.style.cssText='position:fixed;right:8px;bottom:8px;width:40px;height:40px;padding:0;border:2px solid #45d9ff;border-radius:10px;background:rgba(16,26,34,.7);display:none;z-index:5;touch-action:manipulation';
   fsBtn.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#45d9ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
   fsBtn.onclick=async()=>{
    try{await (de.requestFullscreen?de.requestFullscreen({navigationUI:'hide'}):de.webkitRequestFullscreen());}catch(e){}
    try{await screen.orientation.lock('landscape');}catch(e){}
    uiMobile();
   };
   document.body.appendChild(fsBtn);
   rotEl=document.createElement('div');
   rotEl.style.cssText='position:fixed;inset:0;display:none;z-index:10;background:#101820;color:#f2f7fa;font-family:"Plus Jakarta Sans",system-ui,sans-serif;text-align:center;align-items:center;justify-content:center;flex-direction:column;padding:24px';
   rotEl.innerHTML='<svg viewBox="0 0 64 64" width="88" height="88" fill="none" stroke="#45d9ff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="28" width="48" height="26" rx="5"/><path d="M48 41h.01"/><path d="M20 20c6-7 18-7 24 0"/><path d="M45 11v9h-9"/></svg><div style="font-size:21px;font-weight:700;margin-top:14px">Please turn your phone sideways!</div><div style="font-size:15px;color:#b8cfd8;margin-top:6px">I need more room. This game is played in landscape.</div>';
   document.body.appendChild(rotEl);
  }
  fsBtn.style.display=(!off&&coarse&&canFs&&!isFs)?'block':'none';
  const portrait=window.innerHeight>window.innerWidth;
  const showRot=!off&&coarse&&portrait;
  rotEl.style.display=showRot?'flex':'none';
  if(showRot&&G&&G.screen==='PLAY'&&!G.over)pauseGame();
 }catch(e){}
}
window.addEventListener('resize',uiMobile);
document.addEventListener('fullscreenchange',uiMobile);
document.addEventListener('webkitfullscreenchange',uiMobile);

uiMobile();
initCrazyGames();
let rawRun='';try{rawRun=localStorage.getItem('sti-run')||'';}catch(e){}
resetState(intro?'PLAY':'TUTORIAL');
if(rawRun&&DEBUG_REGION===1&&loadRun(rawRun))welcomeBack();
if(DEBUG_REGION>1){resetState('PLAY');setRegion(DEBUG_REGION);}
resize();
requestAnimationFrame(loop);
