const W=15,H=11,S=60,HUD_H=64,BW=W*S,BH=HUD_H+H*S,cv=document.getElementById('c'),g=cv.getContext('2d');
const D=[[1,0],[-1,0],[0,1],[0,-1]],PCX=7.5,PCY=4.5,PCT=[[7,4],[8,4],[7,5],[8,5]],PORTS=[[0,2],[14,8]];
const inPC=(x,y)=>x>=7&&x<=8&&y>=4&&y<=5;
const TOW={
 wall:{name:'Wall',cost:5,clean:3,hp:90,col:'#849ca8'},
 scan:{name:'Gun',cost:25,clean:12,hp:60,col:'#45d9ff',range:2.8,dmg:8,cd:.4},
 blast:{name:'Blaster',cost:50,clean:25,hp:70,col:'#ff9f38',range:2.5,dmg:16,cd:1.5,splash:1.1}
};
const FOE={
 bug:{hp:28,sp:1.5,dps:6,wall:12,pay:4,hit:5,col:'#ff545e',r:11},
 worm:{hp:80,sp:1.1,dps:6,wall:12,pay:9,hit:8,col:'#ff47c8',r:11},
 brute:{hp:190,sp:.7,dps:24,wall:2,pay:15,hit:20,col:'#f08c2b',r:19}
};
const WAVES=[
 {bug:7},
 {bug:14},
 {bug:12,worm:3},
 {bug:14,brute:3},
 {bug:16,worm:5,brute:2},
 {bug:20,worm:6,brute:5},
 {bug:28,worm:9,brute:7},
 {bug:34,worm:12,brute:11}
];
const TOUGH=[1,1.15,1.35,1.6,1.9,2.2,2.8,3.4];

// Theme constants: Chunky Retro-Hardware Toybox
const INK='#081219';
const CASE_TOP='#ebe4d5';
const CASE_MID='#d4cbb8';
const CASE_LIP='#b0a692';
const SLATE_TOP='#22333f';
const SLATE_LIP='#121d26';
const SANS='"Plus Jakarta Sans",system-ui,-apple-system,sans-serif';
const MONO='"JetBrains Mono",ui-monospace,SFMono-Regular,monospace';

let G,speed=1,mute=false,AC,intro=false;
let V={w:BW,h:BH,dpr:1,s:1,ox:0,oy:0};
let hover={mx:-999,my:-999};
let pauseFocus=-1;

// CrazyGames SDK v3 state
let sdkReady=false,sdkMute=false,gameplayActive=false;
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
  if(!sdk)return;
  await sdk.init();
  sdkReady=true;
  syncSdkMute(sdk.game&&sdk.game.settings);
  if(sdk.game&&sdk.game.addSettingsChangeListener){
   sdk.game.addSettingsChangeListener(syncSdkMute);
  }
 }catch(e){}
}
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

try{intro=!!localStorage.getItem('sti-intro');}catch(e){}
const pcLabel=()=>'Your PC';

function markIntroDone(){
 intro=true;
 try{localStorage.setItem('sti-intro','1');}catch(e){}
}

const at=(x,y)=>G.t.get(x+y*W),inside=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const px=v=>v*S+S/2,py=v=>HUD_H+v*S+S/2,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function beep(f,d=.08,type='square',v=.04){
 if(isMuted())return;
 try{
  AC=AC||new AudioContext();
  if(AC.state==='suspended')AC.resume();
  const o=AC.createOscillator(),a=AC.createGain();
  o.type=type;o.frequency.value=f;a.gain.value=v;o.connect(a);a.connect(AC.destination);
  a.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.start();o.stop(AC.currentTime+d);
 }catch(e){}
}

function resetState(screen='PLAY'){
 speed=1;
 pauseFocus=-1;
 G={
  t:new Map(),foes:[],queue:[],fx:[],wave:0,fight:false,hp:100,cycles:90,
  menu:null,timer:0,shake:0,surge:0,kills:0,cleaned:0,overAt:null,
  over:null,shots:[],freeze:false,taught:false,
  screen,tutStep:0
 };
 if(screen==='PLAY')sdkGameplayStart();
 else sdkGameplayStop();
}

function enterTutorial(){
 resetState('TUTORIAL');
 G.tutStep=0;
}
function skipTutorial(){
 markIntroDone();
 G.screen='PLAY';
 G.menu=null;
 sdkGameplayStart();
 beep(540,.06,'sine',.05);
}
function pauseGame(){
 if(G.screen!=='PLAY'||G.over)return;
 G.screen='PAUSE';
 G.menu=null;
 pauseFocus=-1;
 sdkGameplayStop();
 beep(420,.05,'sine',.04);
}
function resumeGame(){
 if(G.screen!=='PAUSE')return;
 G.screen='PLAY';
 pauseFocus=-1;
 sdkGameplayStart();
 beep(560,.05,'sine',.05);
}
function toggleMute(){
 if(sdkMute)return;
 mute=!mute;
 syncAudioContext();
 if(!isMuted())beep(620,.05,'sine',.05);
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
const repairCost=t=>Math.ceil(TOW[t.k].cost/2*(1-Math.max(0,t.hp)/TOW[t.k].hp));
const refund=t=>Math.floor(TOW[t.k].cost/2*Math.max(0,t.hp)/TOW[t.k].hp);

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
 if(G.cycles<T.cost){say(x,y,'Need '+T.cost,'#ff545e');return beep(140,.15);}
 G.t.set(x+y*W,{k,x,y,hp:T.hp,cd:0,sick:false,spread:0});
 const open=field(Infinity);
 if(PORTS.some(([a,b])=>open[a+b*W]===Infinity)){
  G.t.delete(x+y*W);say(x,y,'Keep a path open','#ff545e');return beep(140,.15);
 }
 spend(T.cost,x,y);burst(x,y,T.col);beep(420,.1);
 if(G.screen==='TUTORIAL'){
  if(G.tutStep===2&&k==='scan')G.tutStep=3;
  else if(G.tutStep===3&&k==='wall')G.tutStep=4;
 }
}
function remove(t,col){G.t.delete(t.x+t.y*W);burst(t.x,t.y,col,16);G.shake=.15;beep(90,.25,'sawtooth');}
function infect(t){
 t.sick=true;t.spread=0;burst(t.x,t.y,'#ff47c8',20);say(t.x,t.y+1,'Infected!','#ff47c8');
 if(!G.taught){G.taught=G.freeze=true;G.menu=null;}
 G.shake=.25;beep(200,.3,'sawtooth',.07);setTimeout(()=>beep(110,.3,'sawtooth',.07),120);
}
const victim=t=>D.map(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)).find(n=>n&&!n.sick);

function startWave(){
 const w=WAVES[G.wave++],list=[];
 for(const k in w)for(let i=0;i<w[k];i++)list.push(k);
 list.sort(()=>Math.random()-.5);
 speed=1;markIntroDone();
 G.screen='PLAY';
 G.queue=list;G.fight=true;G.timer=0;G.menu=null;
 sdkGameplayStart();
 beep(300,.2,'triangle',.08);
}
function hurt(e,n){e.hp-=n;e.flash=.08;}
function update(dt){
 G.timer-=dt;
 if(G.queue.length&&G.timer<=0){
  const k=G.queue.pop(),[x,y]=PORTS[G.wave<2?0:G.queue.length%2],hp=FOE[k].hp*TOUGH[G.wave-1];
  G.foes.push({k,x,y,tx:x,ty:y,hp,max:hp,flash:0,cool:1,spits:2,wait:0});G.timer=.7;burst(x,y,FOE[k].col,5);
 }
 for(const e of G.foes){
  const F=FOE[e.k];e.flash-=dt;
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
     G.shots.push({x:e.x,y:e.y,t});e.spits--;e.cool=4;e.wait=.8;beep(260,.2,'sine',.07);
    }
   }
   if(e.wait>0)continue;
  }
  if(e.x===e.tx&&e.y===e.ty){
   if(inPC(e.x,e.y)){
    G.hp-=F.hit;G.surge=.6;e.hp=0;e.leaked=true;G.shake=.35;burst(PCX,PCY,'#ff545e',20);beep(70,.35,'sawtooth',.09);continue;
   }
   const [nx,ny]=step(e.x,e.y,field(F.wall),F.wall),t=at(nx,ny);
   if(t){
    t.hp-=F.dps*dt;t.hit=.1;
    if(t.hp<=0)remove(t,TOW[t.k].col);
    continue;
   }
   e.tx=nx;e.ty=ny;
  }
  const a=e.tx-e.x,b=e.ty-e.y,l=Math.hypot(a,b),m=F.sp*dt;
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
  if(!T.range||t.cd>0)continue;
  const pool=t.sick?[...G.t.values()].filter(o=>!o.sick):G.foes.filter(e=>e.hp>0);
  const target=pool.find(o=>dist(o,t)<=T.range+(besideWall(t)?.5:0));
  if(!target)continue;
  t.cd=T.cd;t.aim=Math.atan2(target.y-t.y,target.x-t.x);t.shotAt=performance.now();
  if(T.splash&&!t.sick){const b={x:target.x,y:target.y};G.fx.push({shell:true,a:{x:t.x,y:t.y},b,age:0,life:.18},{ring:T.splash,x:b.x,y:b.y,age:-.18,life:.48});}
  else G.fx.push({line:[t.x,t.y,target.x,target.y],col:t.sick?'#ff47c8':T.col,life:.1});
  beep(T.splash?120:700,T.splash?.15:.03,T.splash?'triangle':'square',.02);
  if(t.sick){target.hp-=T.dmg;target.hit=.1;if(target.hp<=0)remove(target,'#ff47c8');}
  else if(T.splash){burst(target.x,target.y,T.col,12);for(const e of G.foes)if(dist(e,target)<=T.splash)hurt(e,T.dmg);}
  else hurt(target,T.dmg);
 }
 for(const e of G.foes)if(e.hp<=0&&!e.leaked){
  const F=FOE[e.k];G.kills++;earn(F.pay,e.x,e.y,2);burst(e.x,e.y,F.col,10);beep(520,.06,'triangle');
 }
 G.foes=G.foes.filter(e=>e.hp>0);
 if(G.hp<=0){G.over='lost';G.hp=0;sdkGameplayStop();}
 else if(!G.queue.length&&!G.foes.length){
  G.fight=false;G.shots=[];earn(15,PCX,PCY);say(PCX,PCY-1.7,'Wave cleared','#4de89d');beep(660,.3,'sine',.08);
  if(G.wave===WAVES.length){G.over='won';sdkGameplayStop();}
 }
}
const besideWall=t=>D.some(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)?.k==='wall');

// Buttons that float on the map next to the selected tile.
function options(){
 const m=G.menu;if(!m)return [];
 const t=at(m.x,m.y);
 const list=!t?Object.entries(TOW).map(([k,T])=>({label:T.name,sub:T.cost,k,col:T.col,go:()=>build(k,m.x,m.y)}))
  :t.sick?[{label:'Delete',sub:'free',col:'#ff545e',go:()=>remove(t,'#ff545e')}]
  :[...(repairCost(t)>0?[{label:'Repair',sub:'−'+repairCost(t),col:'#4de89d',go:()=>{
     const c=repairCost(t);
     if(G.cycles<c){say(t.x,t.y,'Not enough Bits','#ff545e');return beep(140,.15);}
     spend(c,t.x,t.y);t.hp=TOW[t.k].hp;burst(t.x,t.y,'#4de89d',14);beep(760,.2,'sine',.07);}}]:[]),
   {label:'Sell',sub:'+'+refund(t),col:'#ffbe3b',go:()=>{earn(refund(t),t.x,t.y);remove(t,'#ffbe3b');}}];
 const left=Math.max(8,Math.min(BW-list.length*86-4,px(m.x)-list.length*43));
 const top=t&&t.sick&&m.y&&m.y<H-1?HUD_H+(m.y+1)*S+6:m.y>1?HUD_H+m.y*S-74:HUD_H+(m.y+1)*S+6;
 return list.map((o,i)=>({...o,x:left+i*86,y:top}));
}
const cleanButtons=()=>[...G.t.values()].filter(t=>t.sick).map(t=>({t,x:px(t.x),y:t.y?HUD_H+t.y*S-18:HUD_H+S+22,cost:G.freeze?0:TOW[t.k].clean}));
const hit=(o,x,y,w,h)=>x>=o.x&&x<o.x+w&&y>=o.y&&y<o.y+h;
const activePorts=()=>(G.fight?G.wave>=2:G.wave>=1)?PORTS:[PORTS[0]];

// Top HUD hitboxes (dedicated 64px bar, icon-only Pause button, no Sound on main screen)
const FF={x:144,y:10,w:136,h:44};
const PAUSE_BTN={x:846,y:10,w:44,h:44};
const SKIP_TUT_BTN={x:748,y:10,w:142,h:44};

// Character tutorial speech bar hitboxes
const TUT_BACK_BTN={x:622,y:644,w:92,h:38};
const TUT_NEXT_BTN={x:722,y:644,w:122,h:38};

// Pause menu 2x2 retro-hardware button grid
const PAUSE_BTNS=[
 {x:268,y:252,w:174,h:112,id:'resume'},
 {x:458,y:252,w:174,h:112,id:'sound'},
 {x:268,y:380,w:174,h:112,id:'restart'},
 {x:458,y:380,w:174,h:112,id:'howto'}
];

// Ending button
const AGAIN_PLAY={x:350,y:554,w:200,h:52};

function activatePauseAction(id){
 if(id==='resume'){resumeGame();}
 else if(id==='sound'){toggleMute();}
 else if(id==='restart'){resetState('PLAY');beep(520,.08,'sine',.05);}
 else if(id==='howto'){enterTutorial();beep(520,.08,'sine',.05);}
}

function clean({t,cost}){
 if(G.cycles<cost){say(t.x,t.y,'Not enough Bits','#ff545e');return beep(140,.15);}
 spend(cost,t.x,t.y);G.cleaned++;t.sick=false;G.freeze=false;burst(t.x,t.y,'#4de89d',20);beep(880,.25,'sine',.08);
}

function toBoard(ev){
 const r=cv.getBoundingClientRect();
 return {mx:(ev.clientX-r.left-V.ox)/V.s,my:(ev.clientY-r.top-V.oy)/V.s};
}

cv.onpointermove=ev=>{
 if(ev.pointerType==='touch')return;
 hover=toBoard(ev);
};
cv.onpointerleave=()=>{hover={mx:-999,my:-999};};

cv.onpointerdown=ev=>{
 const {mx,my}=toBoard(ev);

 // Pause Menu interactions
 if(G.screen==='PAUSE'){
  if(hit(PAUSE_BTN,mx,my,PAUSE_BTN.w,PAUSE_BTN.h)){resumeGame();return;}
  for(const b of PAUSE_BTNS){
   if(hit(b,mx,my,b.w,b.h)){activatePauseAction(b.id);return;}
  }
  return;
 }

 // Ending Screen interactions
 if(G.over){
  if(performance.now()-G.overAt>1400&&hit(AGAIN_PLAY,mx,my,AGAIN_PLAY.w,AGAIN_PLAY.h)){
   resetState('PLAY');beep(540,.08,'sine',.05);
  }
  return;
 }

 // Tutorial Screen interactions
 if(G.screen==='TUTORIAL'){
  if(hit(SKIP_TUT_BTN,mx,my,SKIP_TUT_BTN.w,SKIP_TUT_BTN.h)){skipTutorial();return;}
  if(G.tutStep<2){
   if(G.tutStep>0&&hit(TUT_BACK_BTN,mx,my,TUT_BACK_BTN.w,TUT_BACK_BTN.h)){G.tutStep--;beep(440,.05,'sine',.04);return;}
   if(hit(TUT_NEXT_BTN,mx,my,TUT_NEXT_BTN.w,TUT_NEXT_BTN.h)){G.tutStep++;beep(560,.06,'sine',.05);return;}
   return;
  }
 }

 // Play HUD controls
 if(G.screen==='PLAY'&&hit(PAUSE_BTN,mx,my,PAUSE_BTN.w,PAUSE_BTN.h)){pauseGame();return;}

 // Active board interactions (PLAY & interactive tutorial steps 2..4)
 if(G.screen==='PLAY'){
  const c=cleanButtons().find(c=>Math.hypot(mx-c.x,my-c.y-4)<=30);
  if(c)return clean(c);
 }
 if(G.freeze)return;
 const o=options().find(o=>hit(o,mx,my,80,68));
 if(o){o.go();G.menu=null;return;}
 if(G.fight&&G.screen==='PLAY'&&hit(FF,mx,my,FF.w,FF.h)){speed=3-speed;return beep(500,.05);}

 if(my<HUD_H){G.menu=null;return;}
 const x=Math.floor(mx/S),y=Math.floor((my-HUD_H)/S);
 if(!inside(x,y)){G.menu=null;return;}

 if(PORTS.some(p=>p[0]===x&&p[1]===y)){
  if(G.screen==='TUTORIAL'&&G.tutStep<4)return;
  if(!G.fight&&activePorts().some(p=>p[0]===x&&p[1]===y))startWave();
  return;
 }
 if(inPC(x,y)){pcTap();return;}
 const busy=G.foes.some(e=>(Math.round(e.x)===x&&Math.round(e.y)===y)||(e.tx===x&&e.ty===y));
 if(busy||(G.fight&&!at(x,y))){G.menu=null;return;}
 G.menu={x,y};beep(500,.03);
};

window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();
 if(G.screen==='PAUSE'){
  if(k==='escape'||k==='p'){e.preventDefault();resumeGame();return;}
  if(k==='m'){toggleMute();return;}
  if(k==='arrowright'||k==='arrowdown'||k==='tab'){
   e.preventDefault();
   pauseFocus=(pauseFocus+1)%PAUSE_BTNS.length;
   beep(480,.03,'sine',.03);
  }else if(k==='arrowleft'||k==='arrowup'){
   e.preventDefault();
   pauseFocus=(pauseFocus-1+PAUSE_BTNS.length)%PAUSE_BTNS.length;
   beep(480,.03,'sine',.03);
  }else if((k==='enter'||k===' ')&&pauseFocus>=0){
   e.preventDefault();
   activatePauseAction(PAUSE_BTNS[pauseFocus].id);
  }
  return;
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
  else{speed=3-speed;beep(500,.05);}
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
function fullRect(fill){
 const x=-V.ox/V.s-2,y=-V.oy/V.s-2,w=V.w/V.s+4,h=V.h/V.s+4;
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

 g.fillStyle='rgba(4,10,14,0.45)';
 g.beginPath();g.roundRect(-52,-48,108,106,15);g.fill();

 g.fillStyle=CASE_LIP;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(-48,26,96,26,7);g.fill();g.stroke();
 g.fillStyle='#1f2c33';g.fillRect(-30,31,34,4);
 g.fillStyle='#91a0a8';g.fillRect(6,31,6,4);

 g.fillStyle=CASE_MID;g.strokeStyle=INK;g.lineWidth=3;
 g.beginPath();g.roundRect(-55,-56,110,88,14);g.fill();g.stroke();
 g.fillStyle=CASE_TOP;
 g.beginPath();g.roundRect(-53,-54,106,78,12);g.fill();
 g.strokeStyle='#fffaf0';g.lineWidth=2.5;
 g.beginPath();g.moveTo(-42,-51);g.lineTo(36,-51);g.stroke();
 g.fillStyle='#a89f8b';
 for(let i=0;i<3;i++)g.fillRect(45,-34+i*7,5,3);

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
 say(PCX,PCY-1.7,['I feel great!','A bit worried...','I feel sick...','Please hurry!','...help...'][i],'#fff');beep(600+(4-i)*60,.08,'sine',.05);
}

// Infected server rack: chunky dark crimson hardware module.
function server(x,y,now){
 const cx=px(x),cy=py(y),pu=Math.sin(now/200);
 g.save();
 const gl=g.createRadialGradient(cx,cy,8,cx,cy,50);
 gl.addColorStop(0,`rgba(255,71,87,${.48+pu*.16})`);gl.addColorStop(1,'rgba(255,71,87,0)');
 g.fillStyle=gl;g.beginPath();g.arc(cx,cy,50,0,7);g.fill();
 g.translate(cx,cy);g.lineJoin=g.lineCap='round';
 box(-20,-21,40,48,7,'#3d1121');
 box(-20,-25,40,48,7,'#6e2139');
 g.strokeStyle='#a3435f';g.lineWidth=1.8;g.beginPath();g.moveTo(-13,-22);g.lineTo(13,-22);g.stroke();
 eyes(0,-11,8,5.5);
 g.strokeStyle=INK;g.lineWidth=3;g.beginPath();
 g.moveTo(-14,-22);g.lineTo(-3,-17);g.moveTo(14,-22);g.lineTo(3,-17);
 g.moveTo(-10,6);g.lineTo(-5,2);g.lineTo(0,6);g.lineTo(5,2);g.lineTo(10,6);g.stroke();
 for(let i=-1;i<=1;i++)circle(i*10,16,2.8,Math.sin(now/120+i*2)>0?'#ff4757':'#300d19',true);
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

function icon(k,x,y,col,z=1,aim=-1.57,recoil=0,charge=0){
 g.save();g.translate(x,y);g.scale(z,z);
 if(k==='wall'){
  box(-24,-18,48,44,8,'#4f6673');
  box(-24,-22,48,44,8,col);
  g.fillStyle='rgba(255,255,255,0.22)';g.fillRect(-18,-20,36,3);
  g.lineWidth=2;g.strokeStyle=INK;g.beginPath();
  for(const [a,b,c,d] of [[-24,-7,24,-7],[-24,8,24,8],[0,-22,0,-7],[-12,-7,-12,8],[12,-7,12,8],[0,8,0,22]]){g.moveTo(a,b);g.lineTo(c,d);}
  g.stroke();
  for(const rx of [-18,18])for(const ry of [-16,16]){g.fillStyle='#d5e3ea';g.beginPath();g.arc(rx,ry,2,0,7);g.fill();}
  ball(0,0,11.5,'#1d2730');
  g.fillStyle='#ff7d2c';g.beginPath();g.moveTo(0,-8);g.bezierCurveTo(8,-2,7,4,0,8);g.bezierCurveTo(-7,4,-8,-2,0,-8);g.fill();
  g.fillStyle='#ffcf40';g.beginPath();g.moveTo(0,-1);g.bezierCurveTo(4,3,3,6,0,7);g.bezierCurveTo(-3,6,-4,3,0,-1);g.fill();
 }else if(k==='scan'){
  ball(0,5,20.5,'#233b48');
  ball(0,2,20,'#395d6f');
  for(const a of [-2.4,-.7,.7,2.4]){g.fillStyle='#96b2bf';g.beginPath();g.arc(Math.cos(a)*15,2+Math.sin(a)*15,1.8,0,7);g.fill();}
  shield(0,17.5,.9);
  g.rotate(aim);
  for(const b of [-9,2]){
   box(4-recoil*7,b,23,7,3,'#dceaf0');
   g.fillStyle='#688999';g.fillRect(21-recoil*7,b+1,4,5);
  }
  ball(-recoil*3,0,14,col);
  g.strokeStyle='rgba(255,255,255,0.45)';g.lineWidth=2;
  g.beginPath();g.arc(-recoil*3,0,10.5,-2.5,-.7);g.stroke();
  circle(6-recoil*3,0,6.5,'#fff',true);
  circle(6-recoil*3,0,3.6,INK,true);
  circle(7.5-recoil*3,-1.5,1.4,'#fff',true);
  if(recoil>.6){circle(30,-5,6,'#fff7a8',true);circle(30,6,6,'#fff7a8',true);}
 }else{
  box(-22,4,44,20,8,'#4a3222');
  box(-22,1,44,20,8,'#75523b');
  for(const rx of [-15,15]){g.fillStyle='#b8a898';g.beginPath();g.arc(rx,11,2.2,0,7);g.fill();}
  g.rotate(aim+1.57);g.translate(0,recoil*7);
  box(-13,-24,26,32,9,col);
  g.fillStyle='rgba(255,255,255,0.28)';g.fillRect(-10,-20,4,22);
  box(-16,-28,32,10,4,'#424954');
  text('01',0,-9,'#613200',10.5,true);
  circle(0,-23,4+charge*5,`rgba(255,244,160,${.3+charge*.7})`,true);
  ball(0,4,9,col);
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
  for(const s of [-1,1]){g.beginPath();g.moveTo(10,s*4);g.quadraticCurveTo(18,s*5,20,s*12);g.stroke();}
  g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=2.6;g.beginPath();g.ellipse(-2,0,14,11,0,0,7);g.fill();g.stroke();
  g.strokeStyle='rgba(255,255,255,0.38)';g.lineWidth=2;g.beginPath();g.ellipse(-3,-4,7,3,-.2,0,3.1);g.stroke();
  g.strokeStyle=INK;g.lineWidth=2.4;g.beginPath();g.moveTo(-15,0);g.lineTo(4,0);g.stroke();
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
 }else{
  const stomp=Math.abs(Math.sin(now/220));g.translate(0,-stomp*4);
  for(const s of [-1,1])box(s*11-7,12+stomp*4-(s>0?stomp*5:0),14,10,4,'#7a4410');
  g.fillStyle='#5c2414';g.strokeStyle=INK;g.lineWidth=2.2;
  for(let i=0;i<5;i++){const n=-2.7+i*.57;g.beginPath();g.moveTo(Math.cos(n-.2)*18,Math.sin(n-.2)*18);g.lineTo(Math.cos(n)*29,Math.sin(n)*29);g.lineTo(Math.cos(n+.2)*18,Math.sin(n+.2)*18);g.fill();g.stroke();}
  ball(0,0,20,col);
  g.strokeStyle='rgba(255,255,255,0.28)';g.lineWidth=2.5;g.beginPath();g.arc(0,0,15,-2.4,-.9);g.stroke();
  eyes(0,-3,7,5.5);
  g.strokeStyle=INK;g.lineWidth=4;g.beginPath();g.moveTo(-14,-13);g.lineTo(-2,-7);g.moveTo(14,-13);g.lineTo(2,-7);g.moveTo(-8,11);g.quadraticCurveTo(0,5,8,11);g.stroke();
  const h=e.hp/e.max;g.lineWidth=2;g.beginPath();
  if(h<.66){g.moveTo(-18,2);g.lineTo(-11,6);g.lineTo(-14,10);g.lineTo(-8,15);}
  if(h<.33){g.moveTo(17,-6);g.lineTo(10,2);g.lineTo(15,7);g.lineTo(9,14);}
  g.stroke();
 }
 g.restore();
}

// Pre-rendered PCB motherboard for the 15x11 arena
const BG=document.createElement('canvas');BG.width=BW;BG.height=H*S;
(()=>{
 const c=BG.getContext('2d');let sd=11;const r=()=>(sd=sd*16807%2147483647)/2147483647;
 c.fillStyle='#142029';c.fillRect(0,0,BW,H*S);c.lineCap=c.lineJoin='round';
 for(let i=0;i<56;i++){
  let x=Math.floor(r()*31)*30,y=Math.floor(r()*23)*30,dir=r()<.5?0:1;
  c.strokeStyle='#1d3240';c.lineWidth=2.5;c.beginPath();c.moveTo(x,y);
  for(let j=0;j<3;j++){
   const l=(1+Math.floor(r()*4))*30*(r()<.5?-1:1);
   if(dir)y+=l;else x+=l;
   dir=1-dir;c.lineTo(x,y);
  }
  c.stroke();
  c.fillStyle='#c49b4e';c.globalAlpha=.28;c.beginPath();c.arc(x,y,4.2,0,7);c.fill();
  c.fillStyle='#0d171f';c.beginPath();c.arc(x,y,1.8,0,7);c.fill();
  c.globalAlpha=1;
 }
 c.strokeStyle='#1b2e3b';c.lineWidth=1;
 for(let x=0;x<W;x++)for(let y=0;y<H;y++)c.strokeRect(x*S+.5,y*S+.5,S,S);
 for(let x=0;x<=W;x++)for(let y=0;y<=H;y++){
  c.fillStyle='#2a4859';c.beginPath();c.arc(x*S,y*S,2.2,0,7);c.fill();
 }
 c.globalAlpha=.16;c.strokeStyle='#45d9ff';c.lineWidth=2;
 for(const [gx,gy] of [[13,0],[1,10],[14,4],[3,8],[11,10],[4,0],[10,1]]){
  const x=gx*S+30,y=gy*S+30;
  c.beginPath();c.roundRect(x-16,y-16,32,32,4);
  for(const p of [-8,0,8]){
   c.moveTo(x+p,y-16);c.lineTo(x+p,y-22);c.moveTo(x+p,y+16);c.lineTo(x+p,y+22);
   c.moveTo(x-16,y+p);c.lineTo(x-22,y+p);c.moveTo(x+16,y+p);c.lineTo(x+22,y+p);
  }
  c.stroke();
 }
})();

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

 const bx=V.ox-8*V.s,by=V.oy-8*V.s,bw=BW*V.s+16*V.s,bh=BH*V.s+16*V.s;
 g.fillStyle='#080e13';
 g.beginPath();g.roundRect(bx-4*V.s,by-2*V.s,bw+8*V.s,bh+10*V.s,16*V.s);g.fill();
 g.fillStyle='#1f2e38';g.strokeStyle='#050a0e';g.lineWidth=2*V.s;
 g.beginPath();g.roundRect(bx,by,bw,bh,12*V.s);g.fill();g.stroke();
 if(V.h>BH*V.s+12){
  g.fillStyle='#c49b4e';
  for(let i=0;i<16;i++)g.fillRect(V.ox+(150+i*38)*V.s,V.oy+BH*V.s+2*V.s,18*V.s,6*V.s);
 }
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

// Vector icons for top bar & Pause Menu
function drawMuteIcon(cx,cy,muted,col=INK,sc=1){
 g.save();g.translate(cx,cy);g.scale(sc,sc);
 g.strokeStyle=col;g.fillStyle=col;g.lineWidth=2.2;g.lineJoin=g.lineCap='round';
 g.beginPath();g.moveTo(-8,-4);g.lineTo(-4,-4);g.lineTo(1,-8);g.lineTo(1,8);g.lineTo(-4,4);g.lineTo(-8,4);g.closePath();g.fill();
 if(muted){
  g.strokeStyle='#ff6b74';g.lineWidth=2.6;
  g.beginPath();g.moveTo(4,-4);g.lineTo(10,4);g.moveTo(10,-4);g.lineTo(4,4);g.stroke();
 }else{
  g.beginPath();g.arc(2,0,5,-0.9,0.9);g.stroke();
  g.beginPath();g.arc(2,0,8.5,-0.9,0.9);g.stroke();
 }
 g.restore();
}
function drawPauseIcon(cx,cy){
 g.save();g.translate(cx,cy);g.fillStyle=INK;
 g.beginPath();g.roundRect(-7,-8,5,16,1.5);g.fill();
 g.beginPath();g.roundRect(2,-8,5,16,1.5);g.fill();
 g.restore();
}
function drawPlayIcon(cx,cy,col){
 g.save();g.translate(cx,cy);g.fillStyle=col;g.strokeStyle=INK;g.lineWidth=2.2;g.lineJoin='round';
 g.beginPath();g.moveTo(-9,-12);g.lineTo(13,0);g.lineTo(-9,12);g.closePath();g.fill();g.stroke();
 g.restore();
}
function drawRestartIcon(cx,cy,col){
 g.save();g.translate(cx,cy);g.strokeStyle=col;g.fillStyle=col;g.lineWidth=3.4;g.lineCap='round';g.lineJoin='round';
 g.beginPath();g.arc(0,0,11,-1.1,Math.PI*1.35);g.stroke();
 g.beginPath();g.moveTo(3,-15);g.lineTo(13,-10);g.lineTo(6,-2);g.closePath();g.fill();
 g.restore();
}
function drawGuideIcon(cx,cy,col){
 g.save();g.translate(cx,cy);
 circle(0,0,14,col,false);
 g.lineWidth=2.6;circle(0,0,14,INK);
 circle(0,0,12,'#45d9ff',true);
 text('?',0,1,INK,17);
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

// Character-led tutorial across all steps (no plain text-only screens)
function drawTutorial(now){
 // Steps 0..1: Character introduces map targets with spotlight cutouts
 if(G.tutStep<2){
  let sx=px(0),sy=py(2),sr=58;
  let line1='Viruses spawn from this red server and follow';
  let line2='the glowing path straight toward me!';
  if(G.tutStep===1){
   sx=72;sy=32;sr=70;
   line1='Stop viruses to earn Bits (01). Spend Bits';
   line2='on tiles to build Guns, Blasters, and Walls!';
  }

  g.save();
  g.fillStyle='rgba(5,10,14,0.68)';
  g.beginPath();
  g.rect(-V.ox/V.s-2,-V.oy/V.s-2,V.w/V.s+4,V.h/V.s+4);
  g.arc(sx,sy,sr,0,7);
  g.fill('evenodd');

  if(G.tutStep===0){
   drawPaths(now,true);
   server(0,2,now);
  }else{
   for(let i=0;i<3;i++){
    const k=((now/1200)+i/3)%1;
    chip(px(2)+(72-px(2))*k,py(4)+(32-py(4))*k-Math.sin(k*3.14)*45,8);
   }
  }
  g.lineWidth=3.5;circle(sx,sy,sr,'#ffbe3b');
  drawPointerArrow(sx,sy+(G.tutStep===0?4:10),now);
  g.restore();

  // Character-led speech bar at bottom
  pcDraw(62,658,.46,now,{p:0,calm:true});
  panel(112,626,742,72,'#4de89d',SLATE_TOP,SLATE_LIP,12,false);
  text(line1,134,650,'#f2f7fa',15.5,false,'left');
  text(line2,134,674,'#b8cfd8',14.5,false,'left');

  if(G.tutStep>0){
   const bHov=hit(TUT_BACK_BTN,hover.mx,hover.my,TUT_BACK_BTN.w,TUT_BACK_BTN.h);
   panel(TUT_BACK_BTN.x,TUT_BACK_BTN.y,TUT_BACK_BTN.w,TUT_BACK_BTN.h,'#8a969c',CASE_TOP,CASE_LIP,8,false,bHov);
   text('◂ Back',TUT_BACK_BTN.x+TUT_BACK_BTN.w/2,TUT_BACK_BTN.y+19+(bHov?-1:0),INK,14);
  }
  const nHov=hit(TUT_NEXT_BTN,hover.mx,hover.my,TUT_NEXT_BTN.w,TUT_NEXT_BTN.h);
  panel(TUT_NEXT_BTN.x,TUT_NEXT_BTN.y,TUT_NEXT_BTN.w,TUT_NEXT_BTN.h,'#4de89d','#1f6b4e','#103a2a',8,false,nHov);
  text(G.tutStep===0?'Next ▸':'Build ▸',TUT_NEXT_BTN.x+TUT_NEXT_BTN.w/2,TUT_NEXT_BTN.y+19+(nHov?-1:0),'#fff',14.5);
  return;
 }

 // Steps 2..4: Interactive character-led building practice
 const all=[...G.t.values()],gun=all.find(t=>t.k==='scan');
 let x=2,y=3,msg='1/3  Tap the glowing tile and build a Gun to shoot viruses!';
 if(G.tutStep>=3&&gun){
  const wall=all.some(t=>t.k==='wall');
  if(!wall&&G.tutStep===3){
   [x,y]=[[0,1],[1,0],[-1,0],[0,-1]].map(([a,b])=>[gun.x+a,gun.y+b]).find(([a,b])=>inside(a,b)&&!at(a,b)&&!PORTS.some(p=>p[0]===a&&p[1]===b)&&!inPC(a,b))||[gun.x,gun.y];
   msg='2/3  Build a Wall beside it. Walls boost Gun range!';
  }else{
   [x,y]=PORTS[0];
   msg='3/3  Awesome! Tap the red server to start Wave 1.';
  }
 }
 if(!G.menu){
  g.save();
  g.fillStyle='rgba(5,10,14,0.58)';g.beginPath();
  g.rect(-V.ox/V.s-2,-V.oy/V.s-2,V.w/V.s+4,V.h/V.s+4);
  g.arc(px(x),py(y),42,0,7);g.fill('evenodd');
  g.lineWidth=3;circle(px(x),py(y),42,'#ffbe3b');
  drawPointerArrow(px(x),py(y),now);
  g.restore();
 }
 pcDraw(62,658,.46,now,{p:0,calm:true});
 panel(112,636,640,46,'#4de89d',SLATE_TOP,SLATE_LIP,10);
 text(msg,432,659,'#f2f7fa',15.5);
}

// Game-themed, accessible Pause Menu (2x2 retro-hardware keycap deck, icons + clean labels, zero clutter)
function drawPauseMenu(){
 fullRect('rgba(5,10,14,0.74)');
 panel(240,164,420,356,'#45d9ff',SLATE_TOP,SLATE_LIP,16,true);
 text('PAUSED',450,208,CASE_TOP,26);

 const styles={
  resume:{border:'#4de89d',fill:'#196146',lip:'#0d3828',text:'#ffffff',label:'Resume'},
  sound:{border:isMuted()?'#ff545e':'#45d9ff',fill:isMuted()?'#4a1c24':'#1b3d4d',lip:isMuted()?'#290e13':'#0e222b',text:'#ffffff',label:sdkMute?'Muted':isMuted()?'Sound Off':'Sound On'},
  restart:{border:'#ffbe3b',fill:'#423012',lip:'#241908',text:'#fff4d4',label:'Restart'},
  howto:{border:'#849ca8',fill:CASE_TOP,lip:CASE_LIP,text:INK,label:'How to Play?'}
 };

 PAUSE_BTNS.forEach((b,idx)=>{
  const st=styles[b.id];
  const hov=(b.id==='sound'&&sdkMute)?false:hit(b,hover.mx,hover.my,b.w,b.h);
  const foc=pauseFocus===idx;
  const dy=hov?-1.5:0;
  panel(b.x,b.y,b.w,b.h,st.border,st.fill,st.lip,12,false,hov,foc);
  const cx=b.x+b.w/2,cy=b.y+42+dy;
  if(b.id==='resume')drawPlayIcon(cx,cy,'#4de89d');
  else if(b.id==='sound')drawMuteIcon(cx,cy,isMuted(),isMuted()?'#ff8f96':'#45d9ff',1.45);
  else if(b.id==='restart')drawRestartIcon(cx,cy,'#ffbe3b');
  else if(b.id==='howto')drawGuideIcon(cx,cy,INK);
  text(st.label,cx,b.y+88+dy,st.text,16);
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
 panel(215,44,470,594,col,SLATE_TOP,SLATE_LIP,14,true);
 pcDraw(450,152,1.3,now,{p:lost?1:0,mood:lost?'dead':'win'});
 if(!lost)for(let i=0;i<6;i++){const u=(now/1200+i/6)%1;text('♥',450+(i%2?1:-1)*(95+i*7),216-u*140,`rgba(255,143,163,${1-u})`,22);}
 text(lost?lab+' is infected.':lab+' is safe!',450,260,col,30);
 (lost?['Your files were corrupted.','Malware took over your system.']:['All virus waves neutralized.','Your system and files are completely clean!']).forEach((l,i)=>text(l,450,300+i*26,'#d5e6ec',16.5));
 [['Waves survived',(lost?G.wave-1:G.wave)+' / '+WAVES.length],['Viruses destroyed',G.kills],['Infections cleaned',G.cleaned],['PC infection',Math.round(100-G.hp)+'%']].forEach(([a,b],i)=>{
  text(a,275,382+i*40,'#b8cfd8',17,false,'left');
  text(b,625,382+i*40,'#fff',21,true,'right');
 });
 const pHov=hit(AGAIN_PLAY,hover.mx,hover.my,AGAIN_PLAY.w,AGAIN_PLAY.h);
 panel(AGAIN_PLAY.x,AGAIN_PLAY.y,AGAIN_PLAY.w,AGAIN_PLAY.h,col,'#1f6b4e','#103a2a',11,false,pHov);
 text(lost?'Try Again':'Play Again',450,AGAIN_PLAY.y+26+(pHov?-1:0),'#fff',18);
}

function drawTopHud(){
 g.fillStyle='#101a22';
 g.fillRect(0,0,BW,HUD_H);
 g.fillStyle='#081016';
 g.fillRect(0,HUD_H-3,BW,3);

 // Bits module
 panel(10,10,124,44,'#45d9ff',SLATE_TOP,SLATE_LIP,10);
 chip(33,32,11);
 text(Math.floor(G.cycles),90,33,'#fff',21,true);

 // Fast-Forward button (only during active wave)
 if(G.fight&&G.screen!=='TUTORIAL'){
  const hov=hit(FF,hover.mx,hover.my,FF.w,FF.h);
  panel(FF.x,FF.y,FF.w,FF.h,speed>1?'#ff9f38':'#45d9ff',speed>1?'#452811':SLATE_TOP,speed>1?'#261407':SLATE_LIP,10,false,hov);
  text(speed>1?'▶▶ Fast: ON':'▶▶ Fast',FF.x+FF.w/2,FF.y+22+(hov?-1:0),speed>1?'#ffbe3b':'#fff',14.5);
 }

 // Wave info module
 const next=WAVES[G.fight?G.wave-1:G.wave];
 if(next){
  panel(295,8,310,48,'#ff545e',SLATE_TOP,SLATE_LIP,10,true);
  text('Wave '+(G.fight?G.wave:G.wave+1)+' of '+WAVES.length,450,22,'#fff',14);
  text(Object.entries(next).map(([k,n])=>n+' '+k+(n>1?'s':'')).join('  ·  '),450,41,'#ffb8bd',12.5);
 }

 // Icon-only Pause button (no text label, no Sound button on main screen)
 if(G.screen!=='TUTORIAL'&&!G.over){
  const pHov=hit(PAUSE_BTN,hover.mx,hover.my,PAUSE_BTN.w,PAUSE_BTN.h);
  panel(PAUSE_BTN.x,PAUSE_BTN.y,PAUSE_BTN.w,PAUSE_BTN.h,G.screen==='PAUSE'?'#45d9ff':'#8a969c',CASE_TOP,CASE_LIP,9,false,pHov);
  drawPauseIcon(PAUSE_BTN.x+22,PAUSE_BTN.y+22+(pHov?-1:0));
 }
}

function draw(now){
 g.setTransform(V.dpr,0,0,V.dpr,0,0);
 drawDesk();

 g.save();
 g.translate(V.ox,V.oy);
 g.scale(V.s,V.s);

 g.save();
 if(G.shake>0)g.translate(Math.random()*8-4,Math.random()*8-4);
 g.drawImage(BG,0,HUD_H);

 // Hover tile cursor reticle
 if((G.screen==='PLAY'||(G.screen==='TUTORIAL'&&G.tutStep>=2))&&!G.over&&!G.freeze&&hover.mx>=0&&hover.mx<BW&&hover.my>=HUD_H&&hover.my<BH){
  const hx=Math.floor(hover.mx/S),hy=Math.floor((hover.my-HUD_H)/S);
  const overMenu=options().some(o=>hit(o,hover.mx,hover.my,80,68));
  if(!overMenu&&!inPC(hx,hy)){
   const x0=hx*S+4,y0=HUD_H+hy*S+4,x1=hx*S+S-4,y1=HUD_H+hy*S+S-4,len=10;
   g.strokeStyle='rgba(235,228,213,0.45)';g.lineWidth=2;
   g.beginPath();
   g.moveTo(x0,y0+len);g.lineTo(x0,y0);g.lineTo(x0+len,y0);
   g.moveTo(x1-len,y0);g.lineTo(x1,y0);g.lineTo(x1,y0+len);
   g.moveTo(x1,y1-len);g.lineTo(x1,y1);g.lineTo(x1-len,y1);
   g.moveTo(x0+len,y1);g.lineTo(x0,y1);g.lineTo(x0,y1-len);
   g.stroke();
   const ht=at(hx,hy);
   if(ht&&TOW[ht.k].range&&!G.menu){
    const boost=besideWall(ht),r=(TOW[ht.k].range+(boost?.5:0))*S;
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
  icon(t.k,x,y,col,1,t.aim,Math.max(0,1-since/.15),Math.min(1,since/(T.cd||1)));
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
  if(t.hp<T.hp){
   g.fillStyle=INK;g.fillRect(x-21,y+23,42,6);
   g.fillStyle='#ff545e';g.fillRect(x-20,y+24,40*Math.max(0,t.hp)/T.hp,4);
  }
 }

 for(const e of G.foes){
  const F=FOE[e.k],x=px(e.x),y=py(e.y),col=e.flash>0?'#fff':F.col;
  foe(e,x,y,col,now);
  g.fillStyle=INK;g.fillRect(x-16,y-35,32,5);
  g.fillStyle='#4de89d';g.fillRect(x-15,y-34,30*e.hp/e.max,3);
 }

 if(!G.over)for(const [x,y] of activePorts()){
  server(x,y,now);
  if(!G.fight&&G.screen==='PLAY'){
   const tx=x?px(x)-32:px(x)+32;
   panel(tx-48,py(y)-64,96,26,'#ff545e',SLATE_TOP,SLATE_LIP,7);
   text('Tap to start',tx,py(y)-51,'#fff',12);
  }
 }
 if(!G.fight&&G.wave===1&&G.screen==='PLAY'){
  const [x,y]=PORTS[1];
  panel(px(x)-174,py(y)+28,200,26,'#ffbe3b',SLATE_TOP,SLATE_LIP,7);
  text('New portal opening!',px(x)-74,py(y)+41,'#ffbe3b',13);
 }

 for(const f of G.fx){
  if(f.shell){
   const k=Math.min(1,f.age/.18);
   if(k<1){
    const sx=px(f.a.x+(f.b.x-f.a.x)*k),sy=py(f.a.y+(f.b.y-f.a.y)*k)-Math.sin(k*3.14)*45;
    g.save();g.shadowColor='#ff9f38';g.shadowBlur=14;circle(sx,sy,9,'#ff9f38',true);g.restore();
    text('01',sx,sy,'#522900',9,true);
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
  g.lineWidth=3;g.strokeStyle=CASE_TOP;g.strokeRect(G.menu.x*S+2,HUD_H+G.menu.y*S+2,S-4,S-4);
  const t=at(G.menu.x,G.menu.y);
  if(t&&TOW[t.k].range){
   const boost=besideWall(t),r=(TOW[t.k].range+(boost?.5:0))*S,x=px(t.x),y=py(t.y);
   circle(x,y,r,boost?'#ffbe3b1a':'#ffffff10',true);
   g.lineWidth=2.5;circle(x,y,r,boost?'#ffbe3b':'#eae4d599');
   if(boost)text('Wall boost +0.5',x+(t.x>11?-92:92),y,'#ffbe3b',13);
  }
 }
 g.restore();

 drawTopHud();

 if(G.screen==='TUTORIAL'){
  drawTutorial(now);
  const sHov=hit(SKIP_TUT_BTN,hover.mx,hover.my,SKIP_TUT_BTN.w,SKIP_TUT_BTN.h);
  panel(SKIP_TUT_BTN.x,SKIP_TUT_BTN.y,SKIP_TUT_BTN.w,SKIP_TUT_BTN.h,'#ffbe3b',CASE_TOP,CASE_LIP,9,false,sHov);
  text('Skip Tutorial',SKIP_TUT_BTN.x+SKIP_TUT_BTN.w/2,SKIP_TUT_BTN.y+22+(sHov?-1:0),INK,14.5);
 }

 for(const o of (G.over||G.screen==='PAUSE'||(G.screen==='TUTORIAL'&&G.tutStep<2))?[]:options()){
  const hov=hit(o,hover.mx,hover.my,80,68);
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
 }

 if(G.freeze&&G.screen==='PLAY'){
  fullRect('rgba(5,10,14,0.72)');
  pcDraw(90,116,.5,now,{p:.5,mood:3});
  panel(150,80,640,58,'#ff47c8',SLATE_TOP,SLATE_LIP,11,true);
  text('Eek! Something got infected!',470,98,'#fff',19);
  text('Tap the shield to clean it before it spreads.',470,121,'#ffb8ef',15);
 }

 if(!G.over&&G.screen==='PLAY')for(const c of cleanButtons())cleanBadge(c,now);
 if(G.screen==='PAUSE')drawPauseMenu();
 if(G.over)ending(now);

 g.restore();
}

function resize(){
 const w=window.innerWidth||BW,h=window.innerHeight||BH;
 const dpr=Math.min(window.devicePixelRatio||1,2);
 cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
 const s=Math.min(w/BW,h/BH);
 V={w,h,dpr,s,ox:(w-BW*s)/2,oy:(h-BH*s)/2};
}
window.addEventListener('resize',resize);

let last=0;
function loop(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if((G.screen==='PLAY'||G.screen==='TUTORIAL')&&!G.freeze){
  for(let i=0;i<speed;i++){
   if(G.screen==='PLAY'&&G.fight&&!G.over)update(dt);
   G.shake-=dt;G.surge-=dt;
   for(const f of G.fx){f.life-=dt;if(f.age!==undefined)f.age+=dt;if(f.vx!==undefined){f.x+=f.vx*dt;f.y+=f.vy*dt;}}
   G.fx=G.fx.filter(f=>f.life>0);
  }
 }
 draw(now);requestAnimationFrame(loop);
}

initCrazyGames();
resetState(intro?'PLAY':'TUTORIAL');
resize();
requestAnimationFrame(loop);
