'use strict';
const $=id=>document.getElementById(id);
function boot(T){
 const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true});
 renderer.xr.enabled=true;
 // The site's compact Three bundle exports its ArrayCamera through WebXR.
 const Perspective=Object.getPrototypeOf(renderer.xr.getCamera().constructor.prototype).constructor;
 const scene=new T.Scene(),cam=new Perspective(62,1,.06,150),rig=new T.Group();
 scene.add(rig);rig.add(cam);
 function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));renderer.setSize(innerWidth,innerHeight,false);
  cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<1?74:59;cam.updateProjectionMatrix();
 }
 resize();window.onresize=resize;
 renderer.setClearColor(0x9cd6e3);
 scene.add(new T.HemisphereLight(0xfff9ee,0xcfac96,2));
 const sun=new T.DirectionalLight(0xffedd6,2);sun.position.set(-9,16,6);scene.add(sun);
 const cube=new T.BufferGeometry(),verts=[];
 for(let i=0;i<3;i++)for(const sign of [-1,1]){
  for(let j of [0,1,2,0,2,3]){
   const v=[];v[i]=sign*.5;v[(i+1)%3]=[0,3].includes(j)?-.5:.5;v[(i+2)%3]=(j<2?-.5:.5)*sign;verts.push(...v);
  }
 }
 cube.setAttribute('position',new T.Float32BufferAttribute(verts,3));cube.computeVertexNormals();
 const materials=new Map(),ball=new T.SphereGeometry(.5,12,8);
 function part(parent,color,x,y,z,w,h,d,geo=cube){
  if(!materials.has(color))materials.set(color,new T.MeshPhongMaterial({color,flatShading:true}));
  const m=new T.Mesh(geo,materials.get(color));parent.add(m);m.position.set(x,y,z);m.scale.set(w,h,d);return m;
 }
 const walls=[],roofs=[],houses=[-14,0,14],teal=0x087f80,dark=0x233744,gold=0xffae2d;
 function wall(x,z,w,d,c){
  const m=part(scene,c,x,2,z,w,4,d);
  walls.push({x,z,w,d,m});
 }
 part(scene,0xe3bd88,0,-.12,0,120,.24,120);
 part(scene,0xb79673,0,.011,3,54,.02,4);
 for(let i=0;i<38;i++){
  const a=i*2.4,x=42*Math.sin(a),z=42*Math.cos(a);
  part(scene,i%2?0xb48169:0xc79270,x,0,z,14,9+i%8,13,ball);
  if(i%2)continue;
  const tx=x*.69,tz=z*.69;
  part(scene,0x986b48,tx,2.4,tz,.48,5,.48);
  for(let j=0;j<5;j++){
   const b=j*1.257;
   part(scene,j%2?0x3f896c:0x589258,tx+Math.sin(b),5,tz+Math.cos(b),1.6,.75,4,ball).rotation.y=b;
  }
 }
 for(const [i,x] of houses.entries()){
  const color=[0xde8956,0x5aabb1,0xf1cf85][i];
  part(scene,0xb6a28a,x,.035,-6,10,.05,9);
  wall(x,-10.5,10,.35,color);
  for(const side of [-1,1]){
   wall(x+side*5,-6,.35,9,color);
   wall(x+side*3.25,-1.5,3.5,.35,color);
   part(scene,dark,x+side*3.25,2,-1.28,1.8,1.5,.12);
   part(scene,0x8dd6da,x+side*3.25,2,-1.2,1.55,1.2,.08);
   part(scene,dark,x+side*3.25,2,-1.13,.1,1.2,.08);
  }
  const roof=new T.Group();scene.add(roof);roofs.push(roof);
  part(roof,dark,x,4.12,-6,10.8,.32,9.8);
  part(roof,teal,x,3.52,-1.5,3,1,.4);
  for(let j=0;j<=i;j++)part(roof,0x89ffdf,x+(j-i/2)*.48,3.53,-1.26,.22,.54,.12);
  part(roof,0x24464c,x+3,5,-8,1.7,1.7,1.7,new T.CylinderGeometry(.5,.5,1,10));
  for(let j=0;j<4;j++)part(scene,0xf2d49f,x,.029,1+j*2,1.7,.015,1.55);
 }
 const player=new T.Group();scene.add(player);
 const limbs=[];
 for(const side of [-1,1]){
  const leg=new T.Group();player.add(leg);leg.position.set(side*.175,.85,0);limbs.push(leg);
  part(leg,0x344854,0,-.38,0,.29,.76,.33);
  part(leg,0x182832,0,-.72,-.05,.31,.21,.44);
  part(player,teal,side*.41,1.25,-.18,.23,.26,.62).rotation.x=-.32;
 }
 part(player,teal,0,1.2,0,.68,.78,.43);
 part(player,0xd79b73,0,1.72,0,.46,.5,.46,ball);
 part(player,dark,0,1.84,0,.61,.48,.63,ball);
 part(player,gold,0,1.84,0,.62,.085,.64,ball);
 part(player,0x263443,0,1.23,.286,.55,.64,.23);
 part(player,gold,0,1.23,.41,.35,.07,.03);
 part(player,dark,.38,1.22,-.62,.18,.18,.85);
 part(player,0x73ffff,.38,1.22,-1.05,.14,.14,.05);
 part(player,0x957958,0,.046,0,1.25,.025,.85,ball);
 const labels=['H₂O','C₆H₁₂O₆','NaCl','CaCO₃','CO₂','SiO₂'];
 const names=['الماء','الغلوكوز','كلوريد الصوديوم','كربونات الكالسيوم','ثاني أكسيد الكربون','ثاني أكسيد السيليكون'];
 const recipes=[[0,2,'نبضة التعافي'],[1,4,'شحنة السرعة'],[3,5,'درع البلّور']];
 const loot=labels.map((label,i)=>{
  const m=new T.Group();scene.add(m);m.position.set(houses[i>>1]+(i%2?2.55:-2.55),1,-6);
  part(m,teal,0,0,0,.85,1.1,.18);part(m,0x77ffde,0,0,0,.72,.94,.22);
  part(m,dark,0,0,0,.49,.12,.24);part(m,dark,0,0,0,.12,.49,.24);
  return m;
 });
 const bots=houses.map((x,i)=>{
  const m=new T.Group();scene.add(m);
  part(m,dark,0,0,0,1.3,.66,.83,ball);part(m,0xff4434,0,0,.39,.69,.26,.13);
  for(const s of [-1,1]){
   part(m,0xaf3730,.72*s,.1,0,.55,.23,.35);
   part(m,dark,.87*s,.27,0,1.02,.07,1.02,ball);
  }
  m.position.set(x,2.6,5);return {m,x,life:3,cool:3+i};
 });
 const beams=[];
 function beam(a,b,color){
  const m=part(scene,color,0,0,0,.075,.075,a.distanceTo(b));m.position.lerpVectors(a,b,.5);m.lookAt(b);beams.push({m,left:.14});
 }
 const pos=player.position,keys=new Set(),have=new Set(),done=new Set(),map=$('map').getContext('2d');
 let yaw=0,health=100,time=0,cool=0,paused=true,end=false,near=-1,tip='',until=0,joyX=0,joyY=0,walk=0,session;
 pos.set(0,0,14);
 const note=s=>{tip=s;until=time+1.8};
 function blocked(x,z,r=.35){
  return Math.abs(x)>24||Math.abs(z)>21||walls.some(w=>Math.abs(w.x-x)<w.w/2+r&&Math.abs(w.z-z)<w.d/2+r);
 }
 function clear(a,b){
  const n=Math.ceil(a.distanceTo(b)*7);
  for(let i=1;i<n;i++)if(blocked(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,.02))return false;
  return true;
 }
 function collect(){
  if(paused||near<0)return;
  have.add(near);loot[near].visible=false;note('التقطت '+names[near]+' ⁦'+labels[near]+'⁩');near=-1;
 }
 function combine(i){
  const [a,b,name]=recipes[i];
  if(done.has(i)||!have.has(a)||!have.has(b))return;
  have.delete(a);have.delete(b);done.add(i);if(!i)health=100;
  note(name);if(done.size===3)finish(true);else resume();
 }
 function stop(title,info){
  paused=true;keys.clear();resetStick();$('cover').hidden=false;$('hud').hidden=true;
  $('title').textContent=title;$('info').textContent=info;$('guide').hidden=true;$('bag').replaceChildren();
  $('start').textContent=end?'جولة جديدة':'متابعة';
 }
 function finish(win){
  end=true;stop(win?'تم تفعيل الدرع!':'نفدت الطاقة','عمليات الدمج '+done.size+' / 3 • المسيّرات المعطلة '+bots.filter(b=>!b.life).length+' / 3');
  if(session)session.end();
 }
 function bag(){
  if(paused)return;
  stop('حقيبة الدمج','بطاقاتك ⁦'+([...have].map(i=>labels[i]).join(' • ')||'فارغة')+'⁩. هذه قدرات خيالية داخل اللعبة فقط.');
  recipes.forEach(([a,b,name],i)=>{
   const btt=document.createElement('button');btt.disabled=done.has(i)||!have.has(a)||!have.has(b);
   btt.textContent=done.has(i)?'✓ '+name:name+'　⁦'+labels[a]+' + '+labels[b]+'⁩'+(btt.disabled?'　'+(Number(have.has(a))+Number(have.has(b)))+'/2':'　دمج');
   btt.onclick=()=>combine(i);$('bag').append(btt);
  });
 }
 function resume(){
  if(end)return location.reload();
  paused=false;$('cover').hidden=true;$('hud').hidden=false;
 }
 let stickId,lookId,lastX,firing=false;
 function resetStick(){stickId=lookId=null;joyX=joyY=0;firing=false;$('nub').style.transform=''}
 function moveStick(e){
  if(e.pointerId!==stickId)return;
  const r=$('stick').getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const scale=Math.max(41,Math.hypot(x,y));joyX=x/scale;joyY=y/scale;
  $('nub').style.transform='translate('+41*joyX+'px,'+41*joyY+'px)';
 }
 $('stick').onpointerdown=e=>{stickId=e.pointerId;e.currentTarget.setPointerCapture(stickId);moveStick(e)};
 $('stick').onpointermove=moveStick;
 $('stick').onlostpointercapture=()=>{stickId=null;joyX=joyY=0;$('nub').style.transform=''};
 $('view').onpointerdown=e=>{lookId=e.pointerId;lastX=e.clientX;e.currentTarget.setPointerCapture(lookId)};
 $('view').onpointermove=e=>{if(e.pointerId===lookId){yaw-=(e.clientX-lastX)*.007;lastX=e.clientX}};
 $('view').onlostpointercapture=()=>lookId=null;
 $('fire').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);firing=true};
 $('fire').onlostpointercapture=()=>firing=false;
 $('take').onclick=collect;$('mix').onclick=bag;$('start').onclick=resume;
 $('pause').onclick=()=>stop('استراحة','تابع مهمتك من نفس المكان.');
 onkeydown=e=>{
  if(e.repeat)return;
  if(e.code==='Escape')return paused?resume():$('pause').click();
  if(paused)return;
  if(e.code==='Space')e.preventDefault();
  keys.add(e.code);if(e.code==='KeyE')collect();if(e.code==='KeyM')bag();
 };
 onkeyup=e=>keys.delete(e.code);
 window.onblur=()=>{if(!paused&&!session)$('pause').click()};
 const held=k=>Number(keys.has(k));
 function step(dt){
  time+=dt;cool-=dt;
  let x=joyX+held('KeyD')-held('KeyA'),z=joyY+held('KeyS')-held('KeyW')+held('ArrowDown')-held('ArrowUp');
  let shoot=firing||keys.has('Space');
  yaw+=(held('ArrowLeft')-held('ArrowRight'))*dt*2.4;
  if(session)for(const src of session.inputSources){
   const pad=src.gamepad;if(!pad)continue;
   if(src.handedness==='left'){x+=pad.axes[2]||0;z+=pad.axes[3]||0}
   else yaw-=(pad.axes[2]||0)*dt*1.9;
   if(pad.buttons[0]?.pressed)shoot=true;
  }
  const s=Math.sin(yaw),c=Math.cos(yaw),len=Math.hypot(x,z),speed=dt*(done.has(1)?8:5.5)/Math.max(1,len);
  const dx=(x*c+z*s)*speed,dz=(z*c-x*s)*speed;
  if(!blocked(pos.x+dx,pos.z))pos.x+=dx;
  if(!blocked(pos.x,pos.z+dz))pos.z+=dz;
  player.rotation.y=yaw;walk+=dt*10;
  limbs[0].rotation.x=Math.sin(walk)*Math.min(len,1)*.59;limbs[1].rotation.x=-limbs[0].rotation.x;
  near=-1;
  loot.forEach((m,i)=>{
   m.rotation.y=time*1.7;m.position.y=1+.14*Math.sin(time*3+i);
   if(m.visible&&Math.hypot(m.position.x-pos.x,m.position.z-pos.z)<2.3&&clear(pos,m.position))near=i;
  });
  if(session){collect();recipes.forEach((_,i)=>combine(i))}
  const chest=pos.clone();chest.y=1.3;
  let target,best=0;
  for(const b of bots){
   if(!b.life)continue;
   const p=b.m.position;
   p.x=b.x+Math.sin(time*.55+b.x)*3;p.z=5+Math.sin(time*.32+b.x)*3;
   p.y=2.65+.35*Math.cos(time*2+b.x);b.m.lookAt(chest);
   b.cool-=dt;
   const d=p.distanceTo(chest);if(d>22||!clear(pos,p))continue;
   const aim=((pos.x-p.x)*s+(pos.z-p.z)*c)/d;
   if(aim>best||d<2.6){best=aim;target=b}
   if(d<13&&b.cool<=0){
    beam(p,chest,0xff392d);health-=done.has(2)?2:5;b.cool=3.4;
    if(health<=0){finish(false);return}
   }
  }
  if(shoot&&cool<=0){
   cool=.23;
   if(target){
    beam(chest,target.m.position,0xffdf57);
    if(!--target.life){target.m.visible=false;note('تم تعطيل المسيّرة')}
   }else {
    let reach=.1;
    while(reach<16&&!blocked(pos.x-s*reach,pos.z-c*reach,.02))reach+=.1;
    beam(chest,new T.Vector3(pos.x-s*reach,1.6,pos.z-c*reach),0x86ffee);
   }
  }
  for(let i=beams.length-1;i>=0;i--)if((beams[i].left-=dt)<=0){scene.remove(beams[i].m);beams.splice(i,1)}
 }
 function draw(){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  let dist=4.3;
  for(let k=.2;k<4.3;k+=.1)if(blocked(pos.x+k*s,pos.z+k*c,.13)){dist=k-.1;break}
  rig.position.set(pos.x+dist*s,session?1.35:2.15+dist*.27,pos.z+dist*c);
  rig.rotation.y=yaw;
  if(!session){cam.position.set(0,0,0);cam.rotation.set(-.32,0,0)}
  roofs.forEach((r,i)=>r.visible=Math.abs(pos.x-houses[i])>5.4||pos.z>-.9||pos.z< -11);
  $('stats').textContent='الطاقة '+Math.max(health,0)+'　•　دمج '+done.size+'/3';
  $('hp').style.width=Math.max(health,0)+'%';
  $('take').hidden=near<0;if(near>=0)$('take').textContent='التقاط ⁦'+labels[near]+'⁩';
  const ready=recipes.some(([a,b])=>have.has(a)&&have.has(b));
  $('mix').textContent=ready?'دمج جاهز ✦':'حقيبة الدمج '+have.size;
  $('mix').classList.toggle('hot',ready);
  $('tip').textContent=time<until?tip:ready?'افتح الحقيبة للدمج':near>=0?names[near]:time<6?'اتبع النقاط الفيروزية':'';
  $('tip').hidden=!$('tip').textContent;
  map.clearRect(0,0,200,200);map.save();map.translate(100,100);map.scale(3.6,3.6);
  map.strokeStyle='#fffa';map.lineWidth=.5;houses.forEach(x=>map.strokeRect(x-5,-10.5,10,9));
  function dot(m,color){if(m.visible){map.fillStyle=color;map.beginPath();map.arc(m.position.x,m.position.z,1.15,0,Math.PI*2);map.fill()}}
  loot.forEach(m=>dot(m,'#65ffdc'));bots.forEach(b=>dot(b.m,'#ff5547'));
  map.translate(pos.x,pos.z);map.rotate(-yaw);map.fillStyle='#ffd678';map.beginPath();map.moveTo(0,-2.5);map.lineTo(2,2);map.lineTo(-2,2);map.fill();map.restore();
  renderer.render(scene,cam);
 }
 if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{
  $('vr').hidden=!ok;
  if(ok)$('guide').textContent+=' في VR استخدم العصا اليسرى للحركة واليمنى للدوران والزناد للإطلاق. الالتقاط والدمج تلقائيان.';
 }).catch(()=>{});
 $('vr').onclick=async()=>{
  try{
   session=await navigator.xr.requestSession('immersive-vr');
   session.addEventListener('end',()=>{session=null;resize();if(!end)$('pause').click()});
   await renderer.xr.setSession(session);resume();
  }catch{if(session)await session.end();$('info').textContent='تعذّر تشغيل النظارة. تقدر تلعب بالشاشة.'}
 };
 let last=0,painted=-200;
 $('hud').hidden=true;
 renderer.setAnimationLoop(now=>{
  const dt=Math.min(.05,(now-last)/1000);last=now;
  if(paused&&now-painted<200)return;
  painted=now;
  if(!paused)step(dt);
  draw();
 });
}
try{boot(Bio3D)}catch(err){
 console.error(err);$('title').textContent='تعذّر فتح الساحة';
 $('info').textContent='تحتاج اللعبة متصفحاً يدعم WebGL 2. جرّب تحديث المتصفح وتفعيل تسريع الرسوم.';
 $('guide').hidden=$('start').hidden=true;
}
