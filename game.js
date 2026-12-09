const W=15,H=11,S=60,cv=document.getElementById('c'),g=cv.getContext('2d');
const D=[[1,0],[-1,0],[0,1],[0,-1]],PCX=7.5,PCY=4.5,PCT=[[7,4],[8,4],[7,5],[8,5]],PORTS=[[0,2],[14,8]];
const inPC=(x,y)=>x>=7&&x<=8&&y>=4&&y<=5;
const TOW={wall:{name:'Wall',cost:5,clean:3,hp:90,col:'#7fa7b5'},
 scan:{name:'Gun',cost:25,clean:12,hp:60,col:'#45d9ff',range:2.8,dmg:8,cd:.4},
 blast:{name:'Blaster',cost:50,clean:25,hp:70,col:'#ffb347',range:2.5,dmg:16,cd:1.5,splash:1.1}};
const FOE={bug:{hp:28,sp:1.5,dps:6,wall:12,pay:4,hit:5,col:'#ff6b6b',r:11},
 worm:{hp:80,sp:1.1,dps:6,wall:12,pay:9,hit:8,col:'#ff4fd8',r:11},
 brute:{hp:190,sp:.7,dps:24,wall:2,pay:15,hit:20,col:'#e8932a',r:19}};
const WAVES=[{bug:7},{bug:14},{bug:12,worm:3},{bug:14,brute:3},{bug:16,worm:5,brute:2},{bug:20,worm:6,brute:5},{bug:28,worm:9,brute:7},{bug:34,worm:12,brute:11}];
const TOUGH=[1,1.15,1.35,1.6,1.9,2.2,2.8,3.4];
let G,speed=1,mute=false,AC,pcName='',intro=false;
try{pcName=localStorage.getItem('sti-name')||'';intro=!!localStorage.getItem('sti-intro')||!!pcName;}catch(e){}
const pcLabel=()=>pcName||'Your PC';
function finishIntro(){G.skip=true;intro=true;try{localStorage.setItem('sti-intro','1');}catch(e){}}
function confirmName(){pcName=inp.value.trim().slice(0,12);try{if(pcName)localStorage.setItem('sti-name',pcName);}catch(e){}G.talk=1;beep(600,.08,'sine',.06);}
const at=(x,y)=>G.t.get(x+y*W),inside=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const px=v=>v*S+S/2,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function beep(f,d=.08,type='square',v=.04){
 if(mute)return;
 AC=AC||new AudioContext();
 const o=AC.createOscillator(),a=AC.createGain();
 o.type=type;o.frequency.value=f;a.gain.value=v;o.connect(a);a.connect(AC.destination);
 a.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.start();o.stop(AC.currentTime+d);
}
function reset(){
 speed=1;
 G={t:new Map(),foes:[],queue:[],fx:[],wave:0,fight:false,hp:100,cycles:90,menu:null,timer:0,shake:0,surge:0,kills:0,cleaned:0,overAt:null,skip:intro,talk:intro?4:0,over:null,shots:[],freeze:false,taught:false};
}
function burst(x,y,col,n=8){
 for(let i=0;i<n;i++)G.fx.push({x,y,vx:Math.random()*4-2,vy:Math.random()*4-2,col,life:.5});
}
const say=(x,y,text,col='#fff')=>G.fx.push({x,y,vx:0,vy:-.7,col,life:1,text});

// Bits stream between the counter (top left) and a tile.
const BANK={x:0,y:-.05};
function flow(x,y,spent,n){
 const a=spent?BANK:{x,y},b=spent?{x,y}:BANK;
 for(let i=0;i<n;i++)G.fx.push({bit:true,a,b,age:-i*.06,life:.5+i*.06});
}
function spend(n,x,y){if(!n)return;G.cycles-=n;flow(x,y,true,Math.min(8,Math.ceil(n/5)));say(x,y,'−'+n,'#45d9ff');}
function earn(n,x,y,count=Math.min(8,Math.ceil(n/4))){G.cycles+=n;flow(x,y,false,count);say(x,y,'+'+n,'#45d9ff');}
const repairCost=t=>Math.ceil(TOW[t.k].cost/2*(1-Math.max(0,t.hp)/TOW[t.k].hp));
const refund=t=>Math.floor(TOW[t.k].cost/2*Math.max(0,t.hp)/TOW[t.k].hp);

// Cost from every tile to the Kernel. cost = extra price for going through a defence.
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
 if(G.cycles<T.cost){say(x,y,'Need '+T.cost,'#ff6b6b');return beep(140,.15);}
 G.t.set(x+y*W,{k,x,y,hp:T.hp,cd:0,sick:false,spread:0});
 const open=field(Infinity);
 if(PORTS.some(([a,b])=>open[a+b*W]===Infinity)){
  G.t.delete(x+y*W);say(x,y,'Keep a path open','#ff6b6b');return beep(140,.15);
 }
 spend(T.cost,x,y);burst(x,y,T.col);beep(420,.1);
}
function remove(t,col){G.t.delete(t.x+t.y*W);burst(t.x,t.y,col,16);G.shake=.15;beep(90,.25,'sawtooth');}
function infect(t){
 t.sick=true;t.spread=0;burst(t.x,t.y,'#ff4fd8',20);say(t.x,t.y+1,'Infected!','#ff4fd8');
 if(!G.taught){G.taught=G.freeze=true;G.menu=null;}
 G.shake=.25;beep(200,.3,'sawtooth',.07);setTimeout(()=>beep(110,.3,'sawtooth',.07),120);
}
const victim=t=>D.map(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)).find(n=>n&&!n.sick);

function startWave(){
 const w=WAVES[G.wave++],list=[];
 for(const k in w)for(let i=0;i<w[k];i++)list.push(k);
 list.sort(()=>Math.random()-.5);
 speed=1;finishIntro();G.queue=list;G.fight=true;G.timer=0;G.menu=null;beep(300,.2,'triangle',.08);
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
     // the first defence in the way takes the hit, so walls are shields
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
    G.hp-=F.hit;G.surge=.6;e.hp=0;e.leaked=true;G.shake=.35;burst(PCX,PCY,'#ff6b6b',20);beep(70,.35,'sawtooth',.09);continue;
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
  else G.fx.push({line:[t.x,t.y,target.x,target.y],col:t.sick?'#ff4fd8':T.col,life:.1});
  beep(T.splash?120:700,T.splash?.15:.03,T.splash?'triangle':'square',.02);
  if(t.sick){target.hp-=T.dmg;target.hit=.1;if(target.hp<=0)remove(target,'#ff4fd8');}
  else if(T.splash){burst(target.x,target.y,T.col,12);for(const e of G.foes)if(dist(e,target)<=T.splash)hurt(e,T.dmg);}
  else hurt(target,T.dmg);
 }
 for(const e of G.foes)if(e.hp<=0&&!e.leaked){
  const F=FOE[e.k];G.kills++;earn(F.pay,e.x,e.y,2);burst(e.x,e.y,F.col,10);beep(520,.06,'triangle');
 }
 G.foes=G.foes.filter(e=>e.hp>0);
 if(G.hp<=0){G.over='lost';G.hp=0;}
 else if(!G.queue.length&&!G.foes.length){
  G.fight=false;G.shots=[];earn(15,PCX,PCY);say(PCX,PCY-1.7,'Wave cleared','#7dffb2');beep(660,.3,'sine',.08);
  if(G.wave===WAVES.length)G.over='won';
 }
}
const besideWall=t=>D.some(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)?.k==='wall');

// Buttons that float on the map next to the selected tile.
function options(){
 const m=G.menu;if(!m)return [];
 const t=at(m.x,m.y);
 const list=!t?Object.entries(TOW).map(([k,T])=>({label:T.name,sub:T.cost,k,col:T.col,go:()=>build(k,m.x,m.y)}))
  :t.sick?[{label:'Delete',sub:'free',col:'#ff6b6b',go:()=>remove(t,'#ff6b6b')}]
  :[...(repairCost(t)>0?[{label:'Repair',sub:'−'+repairCost(t),col:'#7dffb2',go:()=>{
     const c=repairCost(t);
     if(G.cycles<c){say(t.x,t.y,'Not enough Bits','#ff6b6b');return beep(140,.15);}
     spend(c,t.x,t.y);t.hp=TOW[t.k].hp;burst(t.x,t.y,'#7dffb2',14);beep(760,.2,'sine',.07);}}]:[]),
   {label:'Sell',sub:'+'+refund(t),col:'#ffd23f',go:()=>{earn(refund(t),t.x,t.y);remove(t,'#ffd23f');}}];
 const left=Math.max(4,Math.min(900-list.length*84,px(m.x)-list.length*42));
 const top=t&&t.sick&&m.y&&m.y<H-1?(m.y+1)*S+4:m.y>1?m.y*S-72:(m.y+1)*S+4;
 return list.map((o,i)=>({...o,x:left+i*84,y:top}));
}
const cleanButtons=()=>[...G.t.values()].filter(t=>t.sick).map(t=>({t,x:px(t.x),y:t.y?t.y*S-18:S+22,cost:G.freeze?0:TOW[t.k].clean}));
const hit=(o,x,y,w,h)=>x>=o.x&&x<o.x+w&&y>=o.y&&y<o.y+h;
const activePorts=()=>(G.fight?G.wave>=2:G.wave>=1)?PORTS:[PORTS[0]];
const FF={x:742,y:608};
function clean({t,cost}){
 if(G.cycles<cost){say(t.x,t.y,'Not enough Bits','#ff6b6b');return beep(140,.15);}
 spend(cost,t.x,t.y);G.cleaned++;t.sick=false;G.freeze=false;burst(t.x,t.y,'#7dffb2',20);beep(880,.25,'sine',.08);
}
cv.onpointerdown=ev=>{
 const r=cv.getBoundingClientRect(),mx=(ev.clientX-r.left)*900/r.width,my=(ev.clientY-r.top)*660/r.height;
 if(G.over){if(hit(AGAIN,mx,my,200,52)&&performance.now()-G.overAt>1400)reset();return;}

 if(!G.wave&&!G.skip){
  if(hit(SKIP,mx,my,90,44)){finishIntro();return;}
  if(G.talk===0){if(hit(OK,mx,my,100,44))confirmName();return;}
  if(G.talk<4){G.talk++;beep(500,.04);return;}
 }
 const c=cleanButtons().find(c=>Math.hypot(mx-c.x,my-c.y-4)<=30);
 if(c)return clean(c);
 if(G.freeze)return;
 const o=options().find(o=>hit(o,mx,my,80,68));
 if(o){o.go();G.menu=null;return;}
 if(G.fight&&hit(FF,mx,my,150,44)){speed=3-speed;return beep(500,.05);}
 const x=Math.floor(mx/S),y=Math.floor(my/S);
 if(PORTS.some(p=>p[0]===x&&p[1]===y)){
  if(!G.fight&&activePorts().some(p=>p[0]===x&&p[1]===y))startWave();
  return;
 }
 if(inPC(x,y)){pcTap();return;}
 const busy=G.foes.some(e=>(Math.round(e.x)===x&&Math.round(e.y)===y)||(e.tx===x&&e.ty===y));
 if(busy||(G.fight&&!at(x,y))){G.menu=null;return;}
 G.menu={x,y};beep(500,.03);
};

function text(s,x,y,col='#e8fbff',size=14){
 g.fillStyle=col;g.font=`600 ${size}px system-ui`;g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y);
}
function circle(x,y,r,col,fill,end=7){
 g.beginPath();g.arc(x,y,r,-1.57,end-1.57);g.strokeStyle=g.fillStyle=col;fill?g.fill():g.stroke();
}
function chip(x,y,r=10){
 g.save();g.shadowColor='#45d9ff';g.shadowBlur=r;g.fillStyle='#45d9ff';
 g.beginPath();g.roundRect(x-r,y-r,r*2,r*2,r*.35);g.fill();g.restore();
 text('01',x,y+.5,'#06141c',Math.round(r*1.15));
}
function panel(x,y,w,h,col){
 g.save();g.lineWidth=2;g.fillStyle='#06141cd9';g.strokeStyle=col;g.beginPath();g.roundRect(x,y,w,h,12);g.fill();g.stroke();g.restore();
}
// Your PC: a 2x2 monitor whose face reacts as red infection fills the screen.
const pInf=()=>1-Math.max(0,G.hp)/100;
const STAGE=['#7dffb2','#d6ff7d','#ffd23f','#ff9a3f','#ff4d4d'];
function fitText(s,x,y,col,size,maxW){
 g.font=`600 ${size}px system-ui`;const w=g.measureText(s).width;
 text(s,x,y,col,w>maxW?size*maxW/w:size);
}
function pcEye(ex,ey,m,look,blink,now){
 g.lineWidth=3;g.strokeStyle='#06141c';
 if(m==='dead'){g.beginPath();g.moveTo(ex-6,ey-6);g.lineTo(ex+6,ey+6);g.moveTo(ex+6,ey-6);g.lineTo(ex-6,ey+6);g.stroke();return;}
 if(m==='win'){g.beginPath();g.moveTo(ex-7,ey+4);g.quadraticCurveTo(ex,ey-9,ex+7,ey+4);g.stroke();return;}
 if(m==='ouch'){const s=ex<0?1:-1;g.beginPath();g.moveTo(ex-6*s,ey-6);g.lineTo(ex+5*s,ey);g.lineTo(ex-6*s,ey+6);g.stroke();return;}
 const r=m===3?11:9,ry=blink?1.2:m===2?5.5:r;
 g.beginPath();g.ellipse(ex,ey,r,ry,0,0,7);g.fillStyle='#fff';g.fill();g.stroke();
 if(blink)return;
 if(m===4){g.lineWidth=2;g.beginPath();for(let t=0;t<=16;t++){const a=t*.55+now/220;g.lineTo(ex+Math.cos(a)*t*.5,ey+Math.sin(a)*t*.5);}g.stroke();return;}
 g.beginPath();g.arc(ex+(m===3?0:look.x*3.2),ey+(m===3?0:look.y*3.2+(m===2?1.5:0)),m===3?2.6:4.6,0,7);g.fillStyle='#06141c';g.fill();
}
// o.p = infection 0..1, o.mood = 'win' | 'dead' | 'ouch' | stage 0-4, o.look = where the pupils point
function pcDraw(cx,cy,sc,now,o={}){
 const p=o.p??pInf(),st=p<.2?0:p<.4?1:p<.6?2:p<.8?3:4,m=o.mood??(G.surge>0&&!o.calm?'ouch':st),lk=o.look||{x:0,y:0};
 const sh=m===3||m==='ouch'?2.2:m===4?1:0;
 g.save();g.translate(cx+(Math.random()*2-1)*sh,cy+(Math.random()*2-1)*sh);g.scale(sc,sc);g.lineJoin=g.lineCap='round';
 g.strokeStyle='#06141c';g.lineWidth=3;
 g.fillStyle='#8fa2ad';g.beginPath();g.roundRect(-10,26,20,12,3);g.fill();g.stroke();
 g.fillStyle='#d5dde3';g.beginPath();g.roundRect(-54,-56,108,84,13);g.fill();g.stroke();
 g.save();g.beginPath();g.roundRect(-46,-48,92,60,8);g.clip();
 const sg=g.createLinearGradient(0,-48,0,12);sg.addColorStop(0,'#5af0a4');sg.addColorStop(1,'#2fb877');g.fillStyle=sg;g.fillRect(-46,-48,92,60);
 if(p>0){
  const top=12-60*p,hot=m==='ouch',red=g.createLinearGradient(0,top-6,0,12);
  red.addColorStop(0,'#ff6b6b');red.addColorStop(1,'#a3122a');
  g.fillStyle=red;g.beginPath();g.moveTo(-46,14);
  for(let i=-46;i<=46;i+=4)g.lineTo(i,top+Math.sin(now/(hot?40:260)+i/9)*(hot?4:2.2));
  g.lineTo(46,14);g.closePath();g.fill();
 }
 const blink=(now%3800)<130&&typeof m==='number'&&m<3;
 if(m===0||m==='win'){g.fillStyle='#ff8fa3aa';for(const k of [-1,1]){g.beginPath();g.arc(k*31,-8,5,0,7);g.fill();}}
 pcEye(-17,-22,m,lk,blink,now);pcEye(17,-22,m,lk,blink,now);
 g.strokeStyle='#06141c';g.lineWidth=3.5;g.beginPath();
 if(m===1||m===3){const hi=m===3?-4:0;g.moveTo(-27,-33+hi);g.lineTo(-10,-39+hi);g.moveTo(27,-33+hi);g.lineTo(10,-39+hi);g.stroke();g.beginPath();}
 if(m===0){g.moveTo(-12,-4);g.quadraticCurveTo(0,10,12,-4);g.stroke();}
 else if(m==='win'){g.moveTo(-14,-5);g.quadraticCurveTo(0,16,14,-5);g.closePath();g.fillStyle='#06141c';g.fill();g.beginPath();g.ellipse(0,4,6,3.5,0,0,7);g.fillStyle='#ff6b8a';g.fill();}
 else if(m===1){g.moveTo(-9,3);g.quadraticCurveTo(0,-4,9,3);g.stroke();}
 else if(m===2){for(let x=-13;x<=13;x+=2)g.lineTo(x,2+Math.sin(x/3+now/150)*2.5);g.stroke();}
 else if(m===3){g.ellipse(0,3,7,5+Math.sin(now/60)*1.5,0,0,7);g.fillStyle='#06141c';g.fill();}
 else if(m===4){g.moveTo(-9,2);g.lineTo(9,2);g.stroke();g.beginPath();g.ellipse(5,6,4,5,0,0,7);g.fillStyle='#ff8fa3';g.fill();g.stroke();}
 else if(m==='ouch'){let i=0;for(let x=-13;x<=13;x+=4.3)g.lineTo(x,i++%2?5:0);g.stroke();}
 else{g.moveTo(-9,2);g.lineTo(9,2);g.stroke();}
 g.fillStyle='#8fe3ff';
 if(m===3)for(const k of [-1,1]){const ty=((now/260)+(k>0?.5:0))%1;g.beginPath();g.ellipse(k*17,-10+ty*18,2.5,3.5,0,0,7);g.fill();}
 if(m===2){g.beginPath();g.ellipse(36,-30+Math.sin(now/200)*2,3,4.5,0,0,7);g.fill();}
 if(m==='ouch'){g.fillStyle='#ff4d4dbb';for(let i=0;i<4;i++)g.fillRect(-46,-48+Math.random()*60,92,2+Math.random()*3);}
 if(m==='dead')for(let i=0;i<60;i++){g.fillStyle=Math.random()<.5?'#ffffff40':'#00000040';g.fillRect(-46+Math.random()*90,-48+Math.random()*58,6+Math.random()*10,2);}
 g.fillStyle='#ffffff1c';g.beginPath();g.moveTo(-46,-48);g.lineTo(-10,-48);g.lineTo(-46,-12);g.fill();
 g.restore();
 g.strokeStyle='#06141c';g.lineWidth=2;g.beginPath();g.roundRect(-46,-48,92,60,8);g.stroke();
 if(sc>=.7){
  fitText(pcLabel(),0,20,'#51636e',11,84);
  g.fillStyle='#0b1f2a';g.strokeStyle=STAGE[st];g.lineWidth=2;g.beginPath();g.roundRect(-40,36,80,20,7);g.fill();g.stroke();
  text(Math.round(p*100)+'%',0,46.5,'#fff',14);
 }else{g.fillStyle='#8fa2ad';g.strokeStyle='#06141c';g.lineWidth=3;g.beginPath();g.roundRect(-34,36,68,12,5);g.fill();g.stroke();}
 g.restore();
}
function pcTap(){
 const i=Math.min(4,Math.floor(pInf()*5));G.menu=null;
 say(PCX,PCY-1.7,['I feel great!','A bit worried...','I feel sick...','Please hurry!','...help...'][i],'#fff');beep(600+(4-i)*60,.08,'sine',.05);
}
// An infected server: where the viruses come from.
function server(x,y,now){
 const cx=px(x),cy=px(y),pu=Math.sin(now/200);
 g.save();
 const gl=g.createRadialGradient(cx,cy,8,cx,cy,48);gl.addColorStop(0,`rgba(255,77,77,${.5+pu*.15})`);gl.addColorStop(1,'rgba(255,77,77,0)');
 g.fillStyle=gl;g.beginPath();g.arc(cx,cy,48,0,7);g.fill();
 g.translate(cx,cy);g.lineJoin=g.lineCap='round';
 box(-18,-24,36,48,7,'#6a2238');
 eyes(0,-11,8,5.5);
 g.strokeStyle='#06141c';g.lineWidth=3;g.beginPath();
 g.moveTo(-14,-22);g.lineTo(-3,-17);g.moveTo(14,-22);g.lineTo(3,-17);
 g.moveTo(-10,7);g.lineTo(-5,3);g.lineTo(0,7);g.lineTo(5,3);g.lineTo(10,7);g.stroke();
 for(let i=-1;i<=1;i++)circle(i*10,17,2.6,Math.sin(now/120+i*2)>0?'#ff4d4d':'#3a1020',true);
 g.restore();
}
function cleanBadge(c,now){
 const poor=G.cycles<c.cost,y=c.y+Math.sin(now/250+c.x)*2.5,col=poor?'#8a969c':'#7dffb2';
 g.save();
 g.shadowColor=col;g.shadowBlur=poor?0:10+Math.sin(now/160)*6;
 circle(c.x,y,18,poor?'#2b3a42':'#0b6b45',true);g.shadowBlur=0;
 g.lineWidth=4;circle(c.x,y,21,'#ffffff33');
 if(victim(c.t))circle(c.x,y,21,`hsl(${55*(1-c.t.spread)},100%,60%)`,false,c.t.spread*6.283);
 g.lineWidth=2;g.lineJoin='round';g.strokeStyle='#fff';
 g.beginPath();g.moveTo(c.x,y-12);g.lineTo(c.x+10,y-8);g.quadraticCurveTo(c.x+10,y+6,c.x,y+12);g.quadraticCurveTo(c.x-10,y+6,c.x-10,y-8);g.closePath();g.stroke();
 g.beginPath();g.moveTo(c.x-5,y-1);g.lineTo(c.x-1,y+3);g.lineTo(c.x+5,y-5);g.stroke();
 panel(c.x-22,y+21,44,17,col);
 if(c.cost){chip(c.x-10,y+29.5,6);text(c.cost,c.x+8,y+30,poor?'#ff8f8f':'#fff',12);}else text('FREE',c.x,y+30,'#ffd23f',11);
 g.restore();
}

function box(x,y,w,h,r,col){
 g.fillStyle=col;g.strokeStyle='#06141c';g.lineWidth=3;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();g.stroke();
}
function ball(x,y,r,col){circle(x,y,r,col,true);g.lineWidth=3;circle(x,y,r,'#06141c');}
function shield(x,y,s){
 g.fillStyle='#fff';g.strokeStyle='#06141c';g.lineWidth=2;g.beginPath();
 g.moveTo(x,y-6*s);g.lineTo(x+5*s,y-4*s);g.quadraticCurveTo(x+5*s,y+3*s,x,y+6*s);g.quadraticCurveTo(x-5*s,y+3*s,x-5*s,y-4*s);g.closePath();g.fill();g.stroke();
}
function icon(k,x,y,col,z=1,aim=-1.57,recoil=0,charge=0){
 g.save();g.translate(x,y);g.scale(z,z);
 if(k==='wall'){
  box(-24,-22,48,44,8,col);g.lineWidth=2;g.beginPath();
  for(const [a,b,c,d] of [[-24,-7,24,-7],[-24,8,24,8],[0,-22,0,-7],[-12,-7,-12,8],[12,-7,12,8],[0,8,0,22]]){g.moveTo(a,b);g.lineTo(c,d);}
  g.stroke();
  ball(0,0,11,'#2a2f3a');
  g.fillStyle='#ff8a3d';g.beginPath();g.moveTo(0,-8);g.bezierCurveTo(8,-2,7,4,0,8);g.bezierCurveTo(-7,4,-8,-2,0,-8);g.fill();
  g.fillStyle='#ffd23f';g.beginPath();g.moveTo(0,0);g.bezierCurveTo(4,3,3,6,0,7);g.bezierCurveTo(-3,6,-4,3,0,0);g.fill();
 }else if(k==='scan'){
  ball(0,4,20,'#33596b');shield(0,18.5,.9);g.rotate(aim);
  for(const b of [-9,2])box(4-recoil*7,b,23,7,3,'#cfe9f2');
  ball(-recoil*3,0,14,col);
  circle(6-recoil*3,0,6.5,'#fff',true);circle(6-recoil*3,0,3.6,'#0b2a38',true);circle(7.5-recoil*3,-1.5,1.4,'#fff',true);
  if(recoil>.6){circle(30,-5,6,'#fff7a8',true);circle(30,6,6,'#fff7a8',true);}
 }else{
  box(-22,2,44,20,8,'#6b4a33');g.rotate(aim+1.57);g.translate(0,recoil*7);
  box(-13,-24,26,32,9,col);box(-16,-28,32,10,4,'#4a4a5a');
  text('01',0,-9,'#7a4300',11);
  circle(0,-23,4+charge*5,`rgba(255,240,150,${.25+charge*.75})`,true);ball(0,4,9,col);
 }
 g.restore();
}
function eyes(x,y,gap,r){
 for(const d of [-gap,gap]){ball(x+d,y,r,'#fff');circle(x+d,y+1,r*.45,'#06141c',true);}
}
function foe(e,x,y,col,now){
 if(e.tx!==e.x||e.ty!==e.y)e.dir=Math.atan2(e.ty-e.y,e.tx-e.x);
 const a=e.dir||0;
 g.save();g.translate(x,y);g.lineCap='round';
 if(e.k==='bug'){
  g.rotate(a);g.strokeStyle='#ffb0b0';g.lineWidth=3;
  for(let i=-1;i<=1;i++)for(const s of [-1,1]){const w=Math.sin(now/60+i*2+s)*4;g.beginPath();g.moveTo(i*7,s*7);g.lineTo(i*9+w,s*17);g.stroke();}
  for(const s of [-1,1]){g.beginPath();g.moveTo(10,s*4);g.quadraticCurveTo(18,s*5,20,s*12);g.stroke();}
  g.fillStyle=col;g.strokeStyle='#06141c';g.beginPath();g.ellipse(-2,0,14,11,0,0,7);g.fill();g.stroke();
  g.beginPath();g.moveTo(-15,0);g.lineTo(4,0);g.stroke();
  for(const s of [-1,1]){ball(9,s*5,4.5,'#fff');circle(10.5,s*5,2,'#06141c',true);}
 }else if(e.k==='worm'){
  g.rotate(a);
  for(let i=5;i>=1;i--)ball(-i*8,Math.sin(now/110-i*.9)*5,10-i*.9,i%2?col:'#ff8be8');
  ball(0,0,11,col);
  for(const s of [-1,1]){ball(5,s*5,4.2,'#fff');circle(6.5,s*5,1.9,'#06141c',true);}
  g.strokeStyle='#06141c';g.lineWidth=2.5;
  if(e.wait>0){g.fillStyle='#06141c';g.beginPath();g.ellipse(9,0,3,4,0,0,7);g.fill();}
  else{g.beginPath();g.moveTo(8,-3);g.quadraticCurveTo(11,0,8,3);g.stroke();}
 }else{
  const stomp=Math.abs(Math.sin(now/220));g.translate(0,-stomp*4);
  for(const s of [-1,1])box(s*11-7,12+stomp*4-(s>0?stomp*5:0),14,10,4,'#8a4f12');
  g.fillStyle='#6b2d1a';g.strokeStyle='#06141c';g.lineWidth=2;
  for(let i=0;i<5;i++){const n=-2.7+i*.57;g.beginPath();g.moveTo(Math.cos(n-.2)*18,Math.sin(n-.2)*18);g.lineTo(Math.cos(n)*29,Math.sin(n)*29);g.lineTo(Math.cos(n+.2)*18,Math.sin(n+.2)*18);g.fill();g.stroke();}
  ball(0,0,20,col);eyes(0,-3,7,5.5);
  g.strokeStyle='#06141c';g.lineWidth=4;g.beginPath();g.moveTo(-14,-13);g.lineTo(-2,-7);g.moveTo(14,-13);g.lineTo(2,-7);g.moveTo(-8,11);g.quadraticCurveTo(0,5,8,11);g.stroke();
  const h=e.hp/e.max;g.lineWidth=2;g.beginPath();
  if(h<.66){g.moveTo(-18,2);g.lineTo(-11,6);g.lineTo(-14,10);g.lineTo(-8,15);}
  if(h<.33){g.moveTo(17,-6);g.lineTo(10,2);g.lineTo(15,7);g.lineTo(9,14);}
  g.stroke();
 }
 g.restore();
}
// The map is the internet: a dark circuit board with faint infected machines in the background.
const BG=document.createElement('canvas');BG.width=900;BG.height=660;
(()=>{
 const c=BG.getContext('2d');let sd=11;const r=()=>(sd=sd*16807%2147483647)/2147483647;
 c.fillStyle='#06131d';c.fillRect(0,0,900,660);c.lineCap=c.lineJoin='round';
 for(let i=0;i<52;i++){
  let x=Math.floor(r()*31)*30,y=Math.floor(r()*23)*30,dir=r()<.5?0:1;
  c.strokeStyle='#0e3141';c.lineWidth=2;c.beginPath();c.moveTo(x,y);
  for(let j=0;j<3;j++){const l=(1+Math.floor(r()*4))*30*(r()<.5?-1:1);if(dir)y+=l;else x+=l;dir=1-dir;c.lineTo(x,y);}
  c.stroke();c.fillStyle='#103a4c';c.beginPath();c.arc(x,y,4,0,7);c.fill();
 }
 c.strokeStyle='#0d2a39';c.lineWidth=1;
 for(let x=0;x<W;x++)for(let y=0;y<H;y++)c.strokeRect(x*S+.5,y*S+.5,S,S);
 c.fillStyle='#1f4d60';for(let x=0;x<=W;x++)for(let y=0;y<=H;y++){c.beginPath();c.arc(x*S,y*S,2,0,7);c.fill();}
 c.globalAlpha=.14;c.strokeStyle='#ff6b6b';c.lineWidth=2.5;
 for(const [gx,gy] of [[13,0],[1,10],[14,4],[3,8],[11,10],[4,0],[10,1]]){
  const x=gx*S+30,y=gy*S+30;
  c.beginPath();c.roundRect(x-18,y-18,36,28,5);c.moveTo(x,y+10);c.lineTo(x,y+18);c.moveTo(x-10,y+18);c.lineTo(x+10,y+18);
  for(const e of [-6,6]){c.moveTo(x+e-4,y-10);c.lineTo(x+e+4,y-2);c.moveTo(x+e+4,y-10);c.lineTo(x+e-4,y-2);}
  c.stroke();
 }
})();

// Name box: a real input floated over the canvas while the PC asks for its name.
const inp=document.createElement('input');
inp.maxLength=12;inp.placeholder='Name me!';inp.autocomplete='off';inp.spellcheck=false;
Object.assign(inp.style,{position:'fixed',display:'none',boxSizing:'border-box',font:'600 18px system-ui',textAlign:'center',border:'2px solid #7dffb2',borderRadius:'10px',background:'#06141c',color:'#fff',outline:'none',zIndex:5});
inp.onkeydown=e=>{if(e.key==='Enter')confirmName();};
document.body.appendChild(inp);
function placeInput(){
 const show=!G.skip&&!G.over&&!G.wave&&G.talk===0;
 inp.style.display=show?'block':'none';
 if(!show)return;
 const r=cv.getBoundingClientRect(),k=r.width/900;
 Object.assign(inp.style,{left:r.left+270*k+'px',top:r.top+468*k+'px',width:250*k+'px',height:44*k+'px',fontSize:18*k+'px'});
}

// Guided start: the PC introduces itself, tells the story, then teaches the first build.
const SKIP={x:802,y:8},OK={x:530,y:468};
function dialog(now){
 const t=G.talk,L=[
  ['Hey! I\'m your PC.','What\'s my name?'],
  [pcName?pcName+'... I love it!':'No name? That\'s okay!','Help! A virus took over the internet.','I\'m the last PC alive!'],
  ['Viruses keep coming from those red servers.','Hold them off until they get weak!'],
  ['Destroy viruses to earn Bits.','Spend them on defenses. Let\'s build!']][t];
 g.fillStyle='#020a10';g.fillRect(0,0,900,660);
 if(t===0)text('SAVE THE INTERNET',450,60,'#7dffb2',40);
 pcDraw(450,225,1.5,now,{p:[0,.3,.3,0][t],calm:true});
 const h=40+L.length*32;
 panel(130,352,640,h,'#7dffb2');
 g.fillStyle='#06141cd9';g.beginPath();g.moveTo(436,353);g.lineTo(450,338);g.lineTo(464,353);g.fill();
 L.forEach((l,i)=>text(l,450,380+i*32,'#fff',22));
 if(t===0){panel(OK.x,OK.y,100,44,'#7dffb2');text('OK',OK.x+50,OK.y+22,'#7dffb2',20);}
 else text('Tap to continue ▸',450,352+h+26+Math.sin(now/200)*2,'#b8cfd8',16);
}
function tutorial(now){
 if(G.wave||G.skip||G.over)return;
 if(G.talk<4)dialog(now);
 else{
  const all=[...G.t.values()],gun=all.find(t=>t.k==='scan');
  let x=2,y=3,msg='1/3  Tap the glowing tile and build a Gun. It shoots viruses!';
  if(gun){
   const wall=all.some(t=>t.k==='wall');
   if(!wall){
    [x,y]=[[0,1],[1,0],[-1,0],[0,-1]].map(([a,b])=>[gun.x+a,gun.y+b]).find(([a,b])=>inside(a,b)&&!at(a,b)&&!PORTS.some(p=>p[0]===a&&p[1]===b)&&!inPC(a,b))||[gun.x,gun.y];
    msg='2/3  Add a Wall beside it. Walls boost its range!';
   }else{[x,y]=PORTS[0];msg='3/3  Great! Tap the red server to start the wave.';}
  }
  if(!G.menu){
   g.fillStyle='#0008';g.beginPath();g.rect(0,0,900,660);g.arc(px(x),px(y),42,0,7);g.fill('evenodd');
   g.lineWidth=3;circle(px(x),px(y),42,'#fff');
   text('👆',px(x),px(y)+54+Math.sin(now/180)*7,'#fff',34);
  }
  pcDraw(62,584,.42,now,{p:0,calm:true});
  panel(112,562,620,44,'#7dffb2');text(msg,422,584,'#fff',17);
 }
 panel(SKIP.x,SKIP.y,90,44,'#8a969c');text('Skip',SKIP.x+45,SKIP.y+22,'#fff',16);
}
// Ending: the PC reacts, then a summary.
const AGAIN={x:350,y:528};
function ending(now){
 G.overAt??=now;
 const s=(now-G.overAt)/1000,lost=G.over==='lost',k=Math.min(1,s/1.2),x=px(PCX),y=px(PCY),lab=pcLabel(),col=lost?'#ff6b6b':'#7dffb2';
 circle(x,y,k*760,lost?'#7a0a18d0':'#2fae5f66',true);
 if(!lost){g.lineWidth=10;circle(x,y,(s*500)%760,'#b8ffd5aa');}
 else if(s<1.6){g.fillStyle='#ff4d4d99';for(let i=0;i<14;i++)g.fillRect(Math.random()*900-100,Math.random()*660,100+Math.random()*300,3+Math.random()*10);}
 if(s<1.4)return;
 g.fillStyle='#06141c';g.beginPath();g.roundRect(215,18,470,600,12);g.fill();
 panel(215,18,470,600,col);
 pcDraw(450,125,1.3,now,{p:lost?1:0,mood:lost?'dead':'win'});
 if(!lost)for(let i=0;i<6;i++){const u=(now/1200+i/6)%1;text('♥',450+(i%2?1:-1)*(95+i*7),190-u*140,`rgba(255,143,163,${1-u})`,22);}
 text(lost?lab+' is dead.':lab+' survived!',450,232,col,32);
 (lost?['Your files are gone.','The internet stays infected.']:['The viruses are fading.','Other computers are starting to fight back!']).forEach((l,i)=>text(l,450,272+i*26,'#d5e6ec',18));
 [['Waves survived',(lost?G.wave-1:G.wave)+' / '+WAVES.length],['Viruses destroyed',G.kills],['Infections cleaned',G.cleaned],['PC infection',Math.round(100-G.hp)+'%']].forEach(([a,b],i)=>{
  text(a,370,352+i*40,'#b8cfd8',18);text(b,560,352+i*40,'#fff',22);
 });
 panel(AGAIN.x,AGAIN.y,200,52,'#fff');text(lost?'Try again':'Play again',450,554,'#fff',20);
}
function draw(now){
 g.save();g.fillStyle='#06131d';g.fillRect(0,0,900,660);
 if(G.shake>0)g.translate(Math.random()*8-4,Math.random()*8-4);
 g.drawImage(BG,0,0);
 if(!G.fight){
  const d=field(12);g.lineCap=g.lineJoin='round';
  for(const [w,col,dash] of [[18,'#1b0b18',0],[11,'#3d1829',0],[4,'#ff6b6b',1]]){
   g.lineWidth=w;g.strokeStyle=col;
   if(dash){g.setLineDash([.1,22]);g.lineDashOffset=-now/25;}else g.setLineDash([]);
   for(let [x,y] of activePorts()){
    g.beginPath();g.moveTo(px(x),px(y));
    for(let i=0;i<99&&!inPC(x,y);i++){[x,y]=step(x,y,d,12);g.lineTo(px(x),px(y));}
    g.stroke();
   }
  }
  g.setLineDash([]);g.lineCap='butt';
 }
 let lk={x:0,y:0};
 const nf=G.foes.filter(e=>e.hp>0).sort((a,b)=>dist(a,{x:PCX,y:PCY})-dist(b,{x:PCX,y:PCY}))[0];
 if(nf){const dx=nf.x-PCX,dy=nf.y-PCY,l=Math.hypot(dx,dy)||1;lk={x:dx/l,y:dy/l};}
 pcDraw(px(PCX),px(PCY),1,now,{look:lk});
 g.lineWidth=3;
 for(const t of G.t.values()){
  const T=TOW[t.k],j=t.sick?Math.random()*5-2.5:0,x=px(t.x)+j,y=px(t.y),col=t.sick?'#ff4fd8':t.hit>0?'#fff':T.col;
  const since=(now-(t.shotAt||-1e5))/1000;
  icon(t.k,x,y,col,1,t.aim,Math.max(0,1-since/.15),Math.min(1,since/(T.cd||1)));
  g.lineWidth=3;
  if(t.sick){
   text('✕',x,y,'#fff',24);
   const v=victim(t);
   if(v){circle(x,y,28,'#fff',false,t.spread*6.283);g.setLineDash([4,5]);g.strokeStyle='#ff4fd8';g.beginPath();g.moveTo(x,y);g.lineTo(x+(px(v.x)-x)*t.spread,y+(px(v.y)-y)*t.spread);g.stroke();g.setLineDash([]);}
  }
  if(t.hp<T.hp){g.fillStyle='#ff6b6b';g.fillRect(x-20,y+24,40*t.hp/T.hp,4);}
 }
 for(const e of G.foes){
  const F=FOE[e.k],x=px(e.x),y=px(e.y),col=e.flash>0?'#fff':F.col;
  foe(e,x,y,col,now);
  g.lineWidth=3;
  g.fillStyle='#7dffb2';g.fillRect(x-15,y-34,30*e.hp/e.max,3);
 }
 if(!G.over)for(const [x,y] of activePorts()){
  server(x,y,now);
  if(!G.fight){
   const tx=x?px(x)-30:px(x)+30;
   panel(tx-44,px(y)-62,88,24,'#ff6b6b');text('Tap to start',tx,px(y)-50,'#fff',13);
  }
 }
 if(!G.fight&&G.wave===1){const [x,y]=PORTS[1];panel(px(x)-170,px(y)+28,196,26,'#ffd23f');text('New portal opening!',px(x)-72,px(y)+41,'#ffd23f',14);}
 for(const f of G.fx){
  if(f.shell){const k=Math.min(1,f.age/.18);if(k<1){const sx=px(f.a.x+(f.b.x-f.a.x)*k),sy=px(f.a.y+(f.b.y-f.a.y)*k)-Math.sin(k*3.14)*45;g.save();g.shadowColor='#ffb347';g.shadowBlur=14;circle(sx,sy,9,'#ffb347',true);g.restore();text('01',sx,sy,'#5a3200',9);}}
  else if(f.ring){if(f.age>=0){g.lineWidth=5*f.life/.3;circle(px(f.x),px(f.y),f.ring*S*Math.min(1,f.age/.3),'#ffb347');g.lineWidth=3;}}
  else if(f.bit){if(f.age>=0){const k=Math.min(1,f.age/.5);chip(px(f.a.x+(f.b.x-f.a.x)*k),px(f.a.y+(f.b.y-f.a.y)*k)-Math.sin(k*3.14)*40,7);}}
  else if(f.line){g.strokeStyle=f.col;g.beginPath();g.moveTo(px(f.line[0]),px(f.line[1]));g.lineTo(px(f.line[2]),px(f.line[3]));g.stroke();}
  else if(f.text)text(f.text,px(f.x),px(f.y)-20,f.col,16);
  else{g.fillStyle=f.col;g.fillRect(px(f.x)-3,px(f.y)-3,5,5);}
 }
 for(const q of G.shots)circle(px(q.x),px(q.y),9+Math.sin(now/60)*2,'#ff4fd8',true);
 // link every boosted gun to its wall
 for(const t of G.t.values()){
  if(!TOW[t.k].range||t.sick)continue;
  const w=D.map(([a,b])=>inside(t.x+a,t.y+b)&&at(t.x+a,t.y+b)).find(n=>n&&n.k==='wall');
  if(!w)continue;
  const mx=(px(t.x)+px(w.x))/2,my=(px(t.y)+px(w.y))/2;
  g.lineWidth=4;g.strokeStyle='#ffd23f';g.beginPath();g.moveTo(mx-(w.x-t.x)*9,my-(w.y-t.y)*9);g.lineTo(mx+(w.x-t.x)*9,my+(w.y-t.y)*9);g.stroke();
  circle(mx,my,4,'#ffd23f',true);
 }
 if(G.menu){
  g.lineWidth=3;g.strokeStyle='#fff';g.strokeRect(G.menu.x*S+2,G.menu.y*S+2,S-4,S-4);
  const t=at(G.menu.x,G.menu.y);
  if(t&&TOW[t.k].range){
   const boost=besideWall(t),r=(TOW[t.k].range+(boost?.5:0))*S,x=px(t.x),y=px(t.y);
   circle(x,y,r,boost?'#ffd23f18':'#ffffff10',true);circle(x,y,r,boost?'#ffd23f':'#ffffff88');
   if(boost)text('Wall boost +0.5',x+(t.x>11?-90:90),y,'#ffd23f',13);
  }
 }
 g.restore();
 // overlays
 panel(8,8,112,42,'#45d9ff');chip(30,29,12);text(Math.floor(G.cycles),82,30,'#fff',22);
 const next=WAVES[G.fight?G.wave-1:G.wave];
 if(next){
  panel(300,6,300,46,'#ff6b6b');
  text('Wave '+(G.fight?G.wave:G.wave+1)+' of '+WAVES.length,450,20,'#fff',15);
  text(Object.entries(next).map(([k,n])=>n+' '+k+(n>1?'s':'')).join('  ·  '),450,40,'#ffb3b3',13);
 }
 if(G.fight){panel(FF.x,FF.y,150,44,speed>1?'#ffb347':'#45d9ff');text(speed>1?'▶▶ Fast: ON':'▶▶ Fast',FF.x+75,FF.y+22,speed>1?'#ffb347':'#fff',16);}
 tutorial(now);
 for(const o of G.over?[]:options()){
  g.lineWidth=2;panel(o.x,o.y,80,68,o.col);
  if(o.k){icon(o.k,o.x+40,o.y+18,o.col,.55);text(o.label,o.x+40,o.y+41,o.col,13);chip(o.x+27,o.y+57,7);text(o.sub,o.x+49,o.y+57);}
  else{text(o.label,o.x+40,o.y+24,o.col);if(/^[+−]/.test(o.sub)){chip(o.x+22,o.y+47,7);text(o.sub,o.x+50,o.y+47);}else text(o.sub,o.x+40,o.y+47);}
 }
 if(G.freeze){
  g.fillStyle='#000a';g.fillRect(0,0,900,660);
  pcDraw(90,80,.5,now,{p:.5,mood:3});
  panel(150,44,640,56,'#ff4fd8');text('Eek! Something got infected!',470,62,'#fff',20);text('Tap the shield to clean it before it spreads.',470,84,'#ffb3f0',16);
 }
 if(!G.over)for(const c of cleanButtons())cleanBadge(c,now);
 if(G.over)ending(now);
 placeInput();
}
let last=0;
function loop(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(!G.freeze){
  for(let i=0;i<speed;i++){
   if(G.fight&&!G.over)update(dt);
   G.shake-=dt;G.surge-=dt;
   for(const f of G.fx){f.life-=dt;if(f.age!==undefined)f.age+=dt;if(f.vx!==undefined){f.x+=f.vx*dt;f.y+=f.vy*dt;}}
   G.fx=G.fx.filter(f=>f.life>0);
  }
 }
 draw(now);requestAnimationFrame(loop);
}
reset();requestAnimationFrame(loop);
