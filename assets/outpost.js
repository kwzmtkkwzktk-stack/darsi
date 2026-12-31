'use strict';
const $=id=>document.getElementById(id);
function boot(T){
 const yard=new URLSearchParams(location.search).get('map')!=='oasis';
 $('region').value=yard?'yard':'oasis';
 $('region').onchange=()=>{location.search='?map='+$('region').value};
 if(yard){
  $('title').textContent='محطة الخريف';
  $('info').textContent='استكشف المخازن والبيوت التسعة قرب برج المياه. اجمع البطاقات الفيروزية وادمجها لتفعيل الدرع. الصناديق الذهبية تعيد ٣٥ نقطة طاقة.';
 }
 const atlas={value:null},loaded={value:0};
 const sheet=new Image();
 if(yard)sheet.src='yard.webp';
 function prepareTextures(){
  if(!yard||loaded.value||!sheet.naturalWidth||!sun.shadow.map)return;
  // Reuse the Texture class of the existing compact Three build.
  const Texture=sun.shadow.map.texture.constructor;
  const tex=new Texture(sheet);tex.needsUpdate=true;
  atlas.value=tex;loaded.value=1;
 }
 const yardShader=`
  uniform sampler2D yardAtlas;
  uniform float atlasReady;
  vec3 tileSample(float n,vec2 uv){
   vec2 cell=vec2(mod(n,4.),2.-floor(n/4.));
   vec2 unit=vec2(4.,3.);
   vec2 coord=(cell+.018+fract(uv)*.964)/unit;
   vec3 c=textureGrad(yardAtlas,coord,dFdx(uv)/unit,dFdy(uv)/unit).rgb;
   return c*c;
  }`;
 const patina={
  earth:`
   vec3 landscape=tileSample(0.,p/68.+.5);
   vec3 gravel=tileSample(1.,p/5.);
   vec3 asphalt=tileSample(2.,(dx<dz?p.yx:p)/vec2(7.,3.5));
   vec3 field=mix(vec3(.16,.155,.056),vec3(.55,.375,.194),smoothstep(.25,.7,blot));
   field=mix(field,landscape*(.62+gravel*2.2),atlasReady*.83);
   vec3 trackColor=mix(vec3(.205,.19,.166),asphalt,atlasReady*.78)*(.8+.24*dust);
   diffuseColor.rgb=mix(trackColor,field,edge)*(.74+.45*grit);
  `,
  timber:`
   vec2 uv=vec2(vPlace.x+vPlace.z,vPlace.y)/3.;
   float seam=step(.94,fract(uv.y*12.));
   diffuseColor.rgb*=mix(vec3(.84-.35*seam),tileSample(4.,uv)*2.25+.05,atlasReady);
  `,
  timber2:`
   vec2 uv=vec2(vPlace.x+vPlace.z,vPlace.y)/3.;
   diffuseColor.rgb*=mix(vec3(.84-.38*step(.92,fract(uv.x*11.))),tileSample(5.,uv)*2.8+.05,atlasReady);
  `,
  concrete:`
   vec2 uv=vec2(vPlace.x+vPlace.z,vPlace.y)/3.5;
   diffuseColor.rgb*=mix(vec3(.8+grain(uv*44.)*.32),tileSample(3.,uv)*3.8+.1,atlasReady);
  `,
  sheet:`
   vec2 uv=vPlace.zx/3.;
   diffuseColor.rgb*=mix(vec3(.8+.16*sin(uv.x*80.)),tileSample(6.,uv)*3.2+.07,atlasReady);
  `,
  bark:`
   vec2 uv=vec2(vPlace.z+vPlace.x,vPlace.y)*vec2(1.3,.35);
   diffuseColor.rgb*=mix(vec3(.5+grain(uv*16.)),tileSample(7.,uv)*6.+.16,atlasReady);
  `,
  rust:`
   vec2 uv=vec2(vPlace.z+vPlace.x,vPlace.y)/2.4;
   diffuseColor.rgb*=mix(vec3(.7+grain(uv*9.)*.46),tileSample(8.,uv)*4.6+.18,atlasReady);
  `,
  panel:`
   vec2 uv=vec2(vPlace.z+vPlace.x,vPlace.y)/4.;
   diffuseColor.rgb*=mix(vec3(.84-.2*step(.96,fract(uv.x*5.))),tileSample(9.,uv)*2.1+.08,atlasReady);
  `,
  barrel:`
   diffuseColor.rgb*=mix(vec3(.89),tileSample(10.,vec2(vPlace.x+vPlace.z,vPlace.y)*.86)*4.8+.17,atlasReady);
  `,
  metal:`
   vec2 uv=vec2(vPlace.x+vPlace.z,vPlace.y)/2.;
   diffuseColor.rgb*=mix(vec3(.7+grain(uv*8.)*.42),tileSample(11.,uv)*6.+.15,atlasReady);
  `
 };
 const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true});
 renderer.xr.enabled=true;
 // The site's compact Three bundle exports its ArrayCamera through WebXR.
 const Perspective=Object.getPrototypeOf(renderer.xr.getCamera().constructor.prototype).constructor;
 const scene=new T.Scene(),cam=new Perspective(62,1,.06,150),rig=new T.Group();
 scene.add(rig);rig.add(cam);
 let scoped=false;
 function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));renderer.setSize(innerWidth,innerHeight,false);
  cam.aspect=innerWidth/innerHeight;const fov=cam.aspect<1?74:59;cam.fov=scoped?360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/4):fov;cam.updateProjectionMatrix();
 }
 resize();window.onresize=resize;
 renderer.setClearColor(0x9cd6e3);
 // Bake the fixed sunlight once. Dynamic actors retain their contact shadows.
 scene.fog={isFog:true,color:new T.Color(0xecd5bb),near:19,far:85};
 scene.add(new T.HemisphereLight(0xd6eaff,0xc89a79,1.47));
 const sun=new T.DirectionalLight(0xffe0ac,2.65);
 sun.position.set(-36,34,-43);scene.add(sun);
 sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-42,right:42,top:37,bottom:-37,near:2,far:136});
 sun.shadow.camera.updateProjectionMatrix();
 const resolution=innerWidth<800?1024:2048;
 sun.shadow.mapSize.set(resolution,resolution);
 sun.shadow.bias=-.00023;sun.shadow.normalBias=.045;
 Object.assign(renderer.shadowMap,{enabled:true,autoUpdate:false,needsUpdate:true,type:2});
 const noiseGL=`
 float grainHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float grain(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(grainHash(a),grainHash(a+vec2(1,0)),b.x),
             mix(grainHash(a+vec2(0,1)),grainHash(a+vec2(1,1)),b.x),b.y);
 }`;
 const surfaces={
  earth:`
   vec2 p=vPlace.xz;
   float blot=grain(p*.42), grit=grain(p*9.),dust=grain(p*2.4);
   float dx=min(abs(abs(p.x)-7.),abs(abs(p.x)-21.));
   float dz=min(abs(p.y+13.5),min(abs(p.y-4.),abs(p.y-12.)));
   float lane=min(max(dx-1.47,abs(p.y)-31.),max(dz-1.76,abs(p.x)-30.));
   float edge=smoothstep(-.25,.24,lane+.28*(dust-.5)+.16*(grit-.5));
   float tyre=abs((dx<dz?dx:dz)+.09*blot-.83);
   float track=1.-smoothstep(.058,.21,tyre);
   vec3 road=mix(vec3(.145,.125,.103),vec3(.29,.235,.168),dust*.39+blot*.61);
   road*=1.-.21*track;
   vec3 soil=mix(vec3(.41,.246,.125),vec3(.84,.61,.33),.57*blot+.43*dust);
   diffuseColor.rgb=mix(road,soil,edge)*(.78+.35*grit+.16*grain(p*44.));
   float line=1.-smoothstep(.023,.052,dz);
   float dash=step(.45,fract((p.x+1.)/3.6))*smoothstep(1.7,2.,dx);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.66,.37),line*dash*(1.-edge)*grit);
  `,
  plaster:`
   vec2 p=vec2(vPlace.x+vPlace.z,vPlace.y);
   float dirt=grain(p*1.7);
   float stain=1.-smoothstep(.08,1.15,p.y+.34*dirt);
   diffuseColor.rgb*=.8+.16*dirt+.14*grain(p*28.)-.27*stain;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.18,.11),stain*.21);
   diffuseColor.rgb*=1.-.16*smoothstep(3.4,4.,p.y);
  `,
  tile:`
   vec2 p=vPlace.xz*1.65;
   vec2 seam=abs(fract(p)-.5);
   float joint=smoothstep(.465,.493,max(seam.x,seam.y));
   diffuseColor.rgb*=.73+.19*grainHash(floor(p))+.1*grain(p*5.)-.25*joint;
  `,
  glass:`
   vec3 r=reflect(normalize(vPlace-cameraPosition),vec3(0.,0.,1.));
   float ridge=.07*grain(vec2(r.x*16.,2.));
   diffuseColor.rgb=mix(vec3(.033,.071,.078),vec3(.28,.47,.56),smoothstep(ridge-.05,ridge+.12,r.y));
   diffuseColor.rgb*=.59+.26*grain(vPlace.xy*.9);
  `,
  canopy:`
   vec2 p=vec2(vPlace.x+.75*vPlace.z,vPlace.y+.43*vPlace.z);
   diffuseColor.rgb*=.58+.44*grain(p*3.)+.31*grain(p*13.);
  `
 };
 function finishSurface(mesh,style){
  const mat=mesh.material.clone();
  mat.flatShading=false;mat.shininess=style==='glass'?65:2;
  mat.specular.set(style==='glass'?0x758c98:0x090807);
  const extra=yard&&patina[style];
  mat.customProgramCacheKey=()=>style+(extra?'-yard':'');
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 vPlace;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 sitePos=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     sitePos=instanceMatrix*sitePos;
    #endif
    vPlace=(modelMatrix*sitePos).xyz;
    #include <project_vertex>`);
   if(extra){shader.uniforms.yardAtlas=atlas;shader.uniforms.atlasReady=loaded}
   const layer=(surfaces[style]||'')+(extra||'');
   shader.fragmentShader=(extra?yardShader:'')+'varying vec3 vPlace;\n'+noiseGL+'\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+layer);
  };
  mesh.material=mat;
 }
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
 // Each facade uses local depth, so the southern street faces the square.
 const houses=[-6,-21,21].flatMap(z=>[-14,0,14].map(x=>({x,z,face:z>0?-1:1})));
 const walls=[],roofs=[],trees=[],teal=0x087f80,dark=0x233744,gold=0xffae2d;
 const garden=new T.Group();scene.add(garden);
 const palettes=[[0xda8657,0x593c45],[0xeed3a2,0x167a7b],[0x81b9b4,0x274661],
 [0xe7a85b,0x904936],[0xe6b6a1,0x555188],[0xeee5c8,0x376963],
 [0x7999ae,0x24394d],[0xecaf80,0x94454b],[0xf4ce88,0x37556b]];
 if(yard){
  const tones=[0x586c54,0xb99d7c,0xa6aaa1,0xa7744d,0x736856,0x928570,0x63736b,0xd7c9b0,0x766754];
  palettes.forEach((p,i)=>{p[0]=tones[i];p[1]=[0x394034,0x4c4135,0x333e41][i%3]});
  scene.fog.color.set(0xd4c5ac);scene.fog.far=69;
 }
 const cone=new T.CylinderGeometry(.04,.5,1,9);
 const pot=new T.CylinderGeometry(.5,.37,1,10);
 const leaf=new T.SphereGeometry(.5,7,5);
 function wall(x,z,w,d,c){
  part(garden,c,x,2,z,w,4,d);
  walls.push({x,z,w,d});
 }
 part(garden,0xe3bd88,0,-.12,0,135,.24,135);
 // Deterministic terrain and planting keep landmarks stable across sessions.
 let seed=307;
 function rand(){seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296}
 for(let layer=0;layer<2;layer++){
  const ridge=[],rings=[];
  for(let j=0;j<192;j++){
   const a=j*Math.PI/96,r=43+layer*18+rand()*4;
   const height=4+layer*7+Math.sin(a*7+layer)*2+Math.cos(a*16)*1.3+rand()*2.8;
   rings.push([0,.43,1].map((t,k)=>{
    const radius=r+8*k+rand()*2;
    return [Math.sin(a)*radius, t*height-1,Math.cos(a)*radius];
   }));
  }
  for(let j=0;j<192;j++)for(let k=0;k<2;k++){
   const a=rings[j],b=rings[(j+1)%192];
   ridge.push(...a[k],...a[k+1],...b[k],...b[k],...a[k+1],...b[k+1]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(ridge,3));geo.computeVertexNormals();
  const cliffs=part(garden,layer?0x997762:0xb88c68,0,0,0,1,1,1,geo);
  cliffs.material.side=T.DoubleSide;
 }
 // Silhouettes and roof tanks beyond the playable streets.
 for(let i=0;i<52;i++){
  const a=i*2.4,r=36+rand()*7,x=Math.sin(a)*r,z=Math.cos(a)*r;
  const h=2.7+Math.floor(rand()*3)*2.2,w=3+rand()*4;
  part(garden,[0xd8b691,0xc19471,0xc2ad94][i%3],x,h/2,z,w,h,4);
  part(garden,0x846857,x,h,z,w+.28,.23,4.3);
  if(i%2)part(garden,0x666361,x,h+.73,z,1.4,1.4,1.4,pot);
  for(const s of [-1,1]){
   part(garden,0x60554c,x+s*w*.28,h-1.28,z-Math.sign(z)*2.03,.78,1.2,.12);
   part(garden,0x60554c,x-Math.sign(x)*w*.5,h-1.28,z+s,.12,1.2,.78);
  }
 }
 const trunk=new T.CylinderGeometry(.38,.57,1,8);
 const stone=new T.SphereGeometry(.5,6,4);
 const grassGeo=new T.BufferGeometry(),blades=[];
 for(let i=0;i<11;i++){
  const a=i*2.4,x=.22*Math.cos(a),z=.22*Math.sin(a);
  blades.push(x-.04,0,z,x+.04,0,z,x*1.9,.24+rand()*.55,z*1.9);
 }
 grassGeo.setAttribute('position',new T.Float32BufferAttribute(blades,3));grassGeo.computeVertexNormals();
 for(let i=0;i<460;i++){
  const x=rand()*62-31,z=rand()*64-32;
  if(houses.some(h=>Math.abs(h.x-x)<5.2&&Math.abs(h.z-z)<5.1))continue;
  if(Math.min(...[-21,-7,7,21].map(v=>Math.abs(x-v)))<1.6||Math.min(...[-13.5,4,12].map(v=>Math.abs(z-v)))<1.84)continue;
  if(i%3){
   const tuft=part(garden,[0x888142,0xb49b5b,0x707338][i%3],x,0,z,1,.28+rand()*.7,1,grassGeo);
   tuft.rotation.y=i;tuft.material.side=T.DoubleSide;
  }else{
   const size=.08+rand()*.39;
   part(garden,0x98795b,x,.025,z,size,size*.54,size*.87,stone).rotation.y=i;
  }
 }
 // Utility poles and suspended cables stay outside the flight corridor.
 for(const side of [-1,1])for(let j=0;j<6;j++){
  const x=side*29,z=-30+j*12;
  part(garden,0x6f5947,x,3.3,z,.22,6.6,.22,trunk);
  part(garden,0x544844,x,6.18,z,2.32,.14,.16);
  for(const off of [-.87,.87]){
   part(garden,0x394744,x+off,6.36,z,.16,.3,.16,pot);
   if(j===5)continue;
   const points=[0,.5,1].map(t=>new T.Vector3(x+off,t===.5?5.6:6.47,z+t*12));
   const line=new T.TubeGeometry(new T.CatmullRomCurve3(points),10,.021,4,false);
   part(garden,0x362f2b,0,0,0,1,1,1,line);
  }
 }
 // Arched midrib and tapering leaflets share one geometry across all palms.
 const palm=new T.BufferGeometry(),frondVerts=[];
 function rib(t){return [0,3.4*t-3.8*t*t,2.65*t]}
 for(let j=0;j<19;j++){
  const t=j/19,a=rib(t),b=rib((j+1)/19);
  frondVerts.push(-.036,a[1],a[2],.036,a[1],a[2],0,b[1],b[2]);
  const span=.49*Math.sin(Math.PI*(t*.87+.1));
  for(const sign of [-1,1]){
   const tip=[sign*span,a[1]-.17-.21*t,a[2]+.47-.22*t];
   frondVerts.push(...a,...tip,...b);
  }
 }
 palm.setAttribute('position',new T.Float32BufferAttribute(frondVerts,3));palm.computeVertexNormals();
 function tree(x,z,i){
  const h=3.6+(i%5)*.33;
  trees.push({x,z});
  part(garden,0x875337,x,h/2,z,.43,h,.43,trunk);
  if(!yard&&i%3===0){
   for(let j=0;j<13;j++){
    const u=j/13;
    const frond=part(garden,j%2?0x496d37:0x74893c,x,h,z,1,.83+.32*u,1-.45*u,palm);
    frond.material.side=T.DoubleSide;
    frond.rotation.set(.36-u*1.28,j*2.4+i,Math.sin(j)*.17,'YXZ');
   }
   for(let j=0;j<9;j++)part(garden,0x67482f,x,h*(.2+.085*j),z,.48-.011*j,.085,.48-.011*j,pot);
  }else if(i%3===1){
   for(let j=0;j<3;j++)part(garden,[0x215e51,0x327962,0x65974e][j],x,h*.54+j*.93,z,3-j*.57,2.6,3-j*.57,cone);
  }else{
   for(let j=0;j<4;j++)part(garden,(yard?[0x6a6226,0x91722e,0x867335,0xb1974c]:[0x477b47,0x789842,0x609344,0x90aa52])[j],x+Math.sin(j*2),h-.9+j*.32,z+Math.cos(j*2),2.95,2.5,2.8,leaf);
  }
  for(let j=0;j<6;j++){
   const a=j*2.4;
   part(garden,0x98795b,x+.54*Math.cos(a),.06,z+.54*Math.sin(a),.4,.22,.3,stone);
  }
 }
 for(const x of [-24,-10,10,24])for(const z of [-28,-14,1,14,28])tree(x,z,trees.length);
 for(const x of [-27,27])for(let z=-25;z<=25;z+=5)tree(x,z,trees.length);
 const obstacles=[];
 if(yard){
  const steel=0x627071,oxide=0x96432b,cement=0xb6b1a2;
  const cylinder=new T.CylinderGeometry(.5,.5,1,20);
  function block(x,z,w,d,h,c){
   obstacles.push({x,z,w,d,h});
   part(garden,c,x,h/2,z,w,h,d);
  }
  for(const [x,z] of [[-13,7],[14,8],[6,-14],[-21,12]]){
   block(x,z,5.5,2.22,2.45,steel);
   for(const side of [-1,1]){
    for(let j=0;j<18;j++)part(garden,0x374344,x-2.55+j*.3,1.23,z+side*1.12,.085,2.36,.06);
    for(const off of [-.71,-.18,.18,.71])part(garden,0x383735,x+side*2.77,1.21,z+off,.08,2.25,.07);
    part(garden,oxide,x,2.41,z+side*1.13,5.56,.095,.1);
   }
  }
  for(const [x,z] of [[-5,6],[5,11],[-6,-14],[19,2],[-20,-9],[19,-15]]){
   block(x,z,3,.52,.93,cement);
   part(garden,0x847f72,x,.1,z,3,.2,.72);
   for(const side of [-1,1]){
    const bx=x+side*2.1;
    obstacles.push({x:bx,z,w:.78,d:.78,h:1.13});
    part(garden,0xb52e1d,bx,.56,z,.76,1.12,.76,cylinder);
    for(const y of [.09,.37,.77,1.06])part(garden,0x392e2a,bx,y,z,.79,.035,.79,cylinder);
   }
  }
  // The reservoir and boarding stairs sit beyond the flight boundary.
  const tx=-12,tz=-33;
  for(const a of [-1,1])for(const b of [-1,1]){
   part(garden,oxide,tx+a*1.6,4,tz+b*1.6,.24,8,.24);
   for(let k=0;k<2;k++)part(garden,steel,tx,2+4*k,tz+b*1.6,.15,5,.16).rotation.z=a*.68;
  }
  part(garden,cement,tx,8,tz,5.3,.3,5.3);
  part(garden,oxide,tx,10.2,tz,4.7,4.3,4.7,cylinder);
  for(let j=0;j<4;j++)part(garden,steel,tx,8.3+j*1.27,tz,4.82,.12,4.82,cylinder);
  part(garden,steel,tx,12.8,tz,5.2,1.1,5.2,cone);
  for(let i=0;i<23;i++)part(garden,steel,tx, .3+i*.34,tz+2.1,.84,.07,.09);
 }
 for(const [i,{x,z,face:f}] of houses.entries()){
  const [color,trim]=palettes[i],front=z+4.5*f;
  const detail=(c,u,y,v,w,h,d,geo)=>part(garden,c,x+u,y,front+v*f,w,h,d,geo);
  detail(0xc6ac8c,0,.043,-4.5,10,.05,9);
  wall(x,z-4.5*f,10,.35,color);
  for(const side of [-1,1]){
   const u=side*3.25;
   wall(x+side*5,z,.35,9,color);wall(x+u,front,3.5,.35,color);
   detail(trim,u,.28,.19,3.5,.48,.08);
   detail(trim,u,2,.22,2.08,1.86,.13);
   detail(0x7ebabc,u,2,.31,1.79,1.57,.09);
   detail(0xffecbd,u,2,.38,.085,1.64,.07);
   detail(0xffecbd,u,2.22,.38,1.87,.085,.07);
   detail(0xffefca,u,1.08,.39,2.29,.13,.58);
   for(let j=-2;j<=2;j++)detail(j%2?trim:0xffebbb,u+j*.49,3.11,.66,.49,.12,1.18).rotation.x=.27*f;
   detail(trim,side*1.58,1.82,.22,.17,3.64,.23);
   detail(0xffcc71,side*1.82,2.57,.38,.23,.45,.23);
   detail(0xa74c31,side*2.18,.38,.85,.64,.74,.64,pot);
   detail(0x437c51,side*2.18,.91,.85,.9,.74,.9,leaf);
   for(let j=0;j<3;j++)detail(j===1?0xffca40:0xec5761,side*2.18+.21*(j-1),1.26,.86,.19,.2,.2,leaf);
   detail(trim,side*4.77,2,.17,.19,4,.12);
   detail(0x785d47,side*4.58,1.98,.36,.105,3.96,.105,trunk);
   for(const edge of [-1,1]){
    const shutter=u+edge*1.24;
    detail(trim,shutter,2,.245,.37,1.85,.105);
    for(let slat=0;slat<8;slat++)
     detail(0x614c3d,shutter,1.3+slat*.192,.33,.32,.059,.095).rotation.x=.18*f;
   }
   detail(0x604837,side*3.4,1.06,-8.57,2.6,2.2,.15);
   detail(0x5d5143,side*4.79,1.76,-4.1,.07,1.68,2.4);
   detail(0xc3a77f,side*4.74,1.76,-4.1,.055,1.49,2.21);
   for(let j=0;j<4;j++)detail(trim,side*4.69,1.37+j*.23,-4.1,.04,.05,1.2+rand()*.74);
   // Built-in shelving at the back of each room.
   for(const y of [.7,1.43,2.16])detail(trim,side*3.4,y,-8.55,2.4,.1,.46);
   for(let j=0;j<4;j++)detail(j%2?teal:gold,side*3.4+j*.3-.5,1.73,-8.53,.2,.48,.23);
  }
  const roof=new T.Group();scene.add(roof);roofs.push(roof);
  part(roof,trim,x,4.1,z,10.8,.32,9.8);
  part(roof,trim,x,3.55,front,3.2,.89,.44);
  for(let j=0;j<=i%3;j++)part(roof,0xffebaa,x+(j-i%3/2)*.48,3.55,front+.24*f,.24,.43,.1);
  if(yard||i%3===0){
   for(const side of [-1,1]){
    part(roof,yard?0x8d8c80:0x9b4835,x+side*2.64,4.9,z,5.7,.25,9.85).rotation.z=-side*.27;
    for(let j=0;j<13;j++)part(roof,yard?0x555853:0x803b2c,x+side*2.64,5.03,z+j*.77-4.62,5.68,.065,.105).rotation.z=-side*.27;
   }
   part(roof,color,x,4.2,z,9.7,2.55,9.2,leaf);
  }else if(i%3===1){
   part(roof,trim,x,4.2,z,5.3,4.2,5.3,ball);
   part(roof,gold,x,6.36,z,.36,.49,.36,ball);
  }else{
   for(const side of [-1,1])part(roof,color,x+side*5,4.49,z,.24,.64,9.6);
   part(roof,trim,x+2.9,4.99,z-2,1.85,1.7,1.85,pot);
   part(roof,0x345679,x-1.4,4.68,z,4,.14,2.7).rotation.x=.29;
  }
  for(let j=0;j<3;j++)detail(0xf2d49f,0,.04,.6+j*1.05,2.15,.026,.82);
 }
 // Batch scenery by geometry and material to keep mobile draw calls low.
 function batch(group){
  const sets=new Map();
  for(const obj of group.children){
   const id=obj.geometry.id+'/'+obj.material.id;
   if(!sets.has(id))sets.set(id,[]);
   sets.get(id).push(obj);
  }
  for(const items of sets.values()){
   if(items.length<2)continue;
   const mesh=new T.InstancedMesh(items[0].geometry,items[0].material,items.length);
   items.forEach((obj,i)=>{obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);group.remove(obj)});
   group.add(mesh);
  }
 }
 batch(garden);
 roofs.forEach(batch);
 // Only the fixed village participates in the baked shadow pass.
 const plaster=new Set(palettes.map(pair=>materials.get(pair[0])));
 for(const obj of garden.children){
  const m=obj.material;
  const ground=m===materials.get(0xe3bd88);
  if(ground)finishSurface(obj,'earth');
  else if(m===materials.get(0x7ebabc))finishSurface(obj,'glass');
  else if(m===materials.get(0xc6ac8c))finishSurface(obj,'tile');
  else if(yard&&m===materials.get(0x875337))finishSurface(obj,'bark');
  else if(yard&&m===materials.get(0x96432b))finishSurface(obj,'rust');
  else if(yard&&m===materials.get(0xb6b1a2))finishSurface(obj,'concrete');
  else if(yard&&m===materials.get(0x627071))finishSurface(obj,'metal');
  else if(yard&&m===materials.get(0xb52e1d))finishSurface(obj,'barrel');
  else if(yard&&plaster.has(m))finishSurface(obj,['timber','panel','concrete','timber2'][palettes.findIndex(p=>materials.get(p[0])===m)%4]);
  else if(plaster.has(m))finishSurface(obj,'plaster');
  else if(obj.geometry===leaf||obj.geometry===cone||obj.geometry===palm)finishSurface(obj,'canopy');
  obj.castShadow=!ground&&obj.geometry!==grassGeo;
  obj.receiveShadow=true;
 }
 for(const roof of roofs)for(const m of roof.children)m.castShadow=m.receiveShadow=true;

 if(yard)for(const roof of roofs)for(const m of roof.children){
  if(m.material===materials.get(0x8d8c80))finishSurface(m,'sheet');
 }
 const player=new T.Group();scene.add(player);
 const limbs=[];
 for(const side of [-1,1]){
  const leg=new T.Group();player.add(leg);leg.position.set(side*.175,.85,0);limbs.push(leg);
  part(leg,0x344854,0,-.38,0,.29,.76,.33);
  part(leg,0x182832,0,-.72,-.05,.31,.21,.44);
 }
 const V=T.Vector3;
 const sky=new T.Mesh(new T.SphereGeometry(110,40,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:noiseGL+`
   varying vec3 d;
   void main(){
    vec3 v=normalize(d);
    float a=max(0.,dot(v,normalize(vec3(-36.,34.,-43.))));
    float h=pow(clamp(v.y*1.5,0.,1.),.52);
    vec3 col=mix(vec3(.99,.84,.7),vec3(.115,.41,.64),h);
    vec2 p=v.xz/max(.095,v.y)*vec2(1.15,2.7);
    float cloud=grain(p)*.52+grain(p*2.13)*.28+grain(p*4.7)*.14+grain(p*11.)*.06;
    col=mix(col,vec3(1.,.956,.88),smoothstep(.49,.76,cloud)*.79*h);
    col+=vec3(1.,.73,.46)*(.31*pow(a,9.)+.6*pow(a,170.)+smoothstep(.9995,.9999,a));
    gl_FragColor=vec4(col,1.);
   }`
 }));
 scene.add(sky);
 function shade(w,d){
  const m=part(scene,0x342437,0,0,0,w,.016,d,ball);
  m.material=new T.MeshBasicMaterial({color:0x37273b,transparent:true,opacity:.25,depthWrite:false});
  return m;
 }
 const arm=new T.Group();player.add(arm);arm.position.set(.38,1.4,0);
 const suits=[
  [0x087f80,0xffb330,0x193547,0xbc8150],
  [0x59457d,0xf08ba6,0x302844,0xd99663],
  [0xae5033,0x78ecd2,0x2b3842,0x85482d]
 ];
 const outfit=new T.Group();player.add(outfit);
 const sleeve=part(arm,teal,0,0,-.28,.225,.23,.62);
 function equip(){
  const n=Number($('hero').value)||0;
  const [fabric,accent,armor,skin]=suits[n];
  outfit.clear();sleeve.material=materials.get(fabric)||new T.MeshPhongMaterial({color:fabric});
  materials.set(fabric,sleeve.material);
  part(outfit,fabric,0,1.17,0,.69,.76,.47);
  part(outfit,armor,0,.9,0,.74,.15,.52);
  part(outfit,skin,0,1.72,0,.49,.56,.5,ball);
  part(outfit,armor,0,1.86,0,.62,.49,.65,ball);
  part(outfit,accent,0,1.86,0,.63,.065,.67,ball);
  part(outfit,armor,0,1.75,-.22,.52,.17,.16,ball);
  part(outfit,accent,0,1.76,-.29,.41,.09,.05,ball);
  part(outfit,fabric,-.41,1.25,-.18,.23,.26,.62).rotation.x=-.32;
  for(const s of [-1,1]){
   part(outfit,armor,s*.38,1.44,0,.3,.34,.43,ball);
   part(outfit,accent,s*.38,1.45,.04,.315,.082,.45,ball);
   part(outfit,armor,s*.28,1.74,0,.105,.22,.18);
   part(outfit,armor,s*.35,.89,.13,.16,.2,.26);
   part(outfit,accent,s*.19,1.25,.33,.053,.54,.055);
  }
  part(outfit,armor,0,1.23,.28,.54,.6,.21);
  part(outfit,fabric,0,1.16,.4,.43,.32,.09);
  part(outfit,accent,0,1.16,.46,.24,.06,.03);
  if(n===0){
   part(outfit,accent,0,1.16,.46,.06,.24,.03);
   part(outfit,armor,-.24,1.64,.35,.033,.54,.033);
  }else if(n===1){
   part(outfit,armor,0,1.78,.29,.29,.32,.34,ball);
   part(outfit,accent,0,1.57,0,.71,.15,.6,ball);
   part(outfit,accent,-.29,1.28,.31,.14,.68,.09).rotation.z=-.17;
  }else{
   part(outfit,armor,0,1.98,0,.21,.34,.44,ball);
   for(const s of [-1,1])part(outfit,accent,s*.24,1.24,.38,.1,.48,.11,pot);
  }
 }
 $('hero').onchange=equip;equip();
 for(const leg of limbs){
  part(leg,0x152930,0,-.35,-.15,.31,.27,.17,ball);
  part(leg,0x4f5a58,0,-.22,0,.31,.063,.36);
  part(leg,0x0e1c23,0,-.8,-.05,.34,.07,.46);
 }

 part(arm,0x372e29,0,0,-.64,.19,.19,.21,ball);
 part(arm,0x1a2730,0,.04,-.7,.14,.31,.14).rotation.x=.2;
 part(arm,0x465965,0,.17,-.84,.16,.16,.58);
 part(arm,gold,0,.19,-1.09,.17,.08,.065);
 const barrel=part(arm,dark,0,.16,-1.28,.11,.11,.55);
 const muzzle=new T.Object3D();arm.add(muzzle);
 const craft=new T.Group();scene.add(craft);
 const rotors=[];
 const planes=['falcon','owl'].map((name,i)=>{
  const body=new T.Group();craft.add(body);
  const paint=i?0xf1ad42:0x247580;
  part(body,paint,0,0,0,1.1,.78,3.5,ball);
  part(body,0x183846,0,.31,-.43,.8,.64,1.58,ball);
  for(const side of [-1,1]){
   part(body,paint,side*1.24,0,.15,2.25,.14,i ? .79 : 1.12).rotation.y=-side*(i ? .08 : .38);
   part(body,dark,side*.51,.3,1.28,.12,.85,.7).rotation.z=-side*.38;
   part(body,0x75ffff,side*.33,0,1.51,.3,.31,.5,ball);
   part(body,0xffda75,side*2.18,0,i?.22:.53,.22,.19,.59);
   if(i)for(const z of [-.72,.72]){
    part(body,dark,side*1.75,.1,z,.38,.32,1.13);
    rotors.push(part(body,dark,side*1.75,.35,z,1.33,.046,.13));
   }
  }
  return body;
 });
 const shadow=shade(4,2.1);
 let flying=false,pitch=-.055,lastY,queued=false,hitUntil=0;
 function zoom(on){
  scoped=on;$('reticle').classList.toggle('zoom',on);$('scope').textContent=on?'عودة':'قنص ×4';
  barrel.visible=on;muzzle.position.set(0,.16,on?-1.57:-1.16);resize();
 }
 zoom(false);
 function indoors(x,z){return houses.some(h=>Math.abs(x-h.x)<5.65&&Math.abs(z-h.z)<5.08)}
 function fly(){
  if(paused||session)return;
  if(indoors(pos.x,pos.z)||blocked(pos.x,pos.z))return note('انتقل إلى أرض مكشوفة');
  flying=!flying;zoom(false);pitch=flying?-.42:-.055;
  $('fly').textContent=flying?'هبوط':'إقلاع';
  note(flying?'حرّك العصا للتحليق':'تم الهبوط');
 }
 $('fly').onclick=fly;
 $('scope').onclick=()=>zoom(!scoped);
 part(player,0x957958,0,.046,0,1.25,.025,.85,ball);
 const labels=['H₂O','C₆H₁₂O₆','NaCl','CaCO₃','CO₂','SiO₂'];
 const names=['الماء','الغلوكوز','كلوريد الصوديوم','كربونات الكالسيوم','ثاني أكسيد الكربون','ثاني أكسيد السيليكون'];
 const recipes=[[0,2,'نبضة التعافي'],[1,4,'شحنة السرعة'],[3,5,'درع البلّور']];
 const spots=[...houses];
 for(let i=spots.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[spots[i],spots[j]]=[spots[j],spots[i]];
 }
 const loot=spots.map(({x,z},i)=>{
  const m=new T.Group();scene.add(m);m.position.set(x+(i%2?1.62:-1.62),1,z);
  if(i>=6){
   part(m,0x935024,0,0,0,1,.74,.64);
   for(const side of [-1,1]){
    part(m,gold,0,0,.34*side,.47,.13,.05);
    part(m,gold,0,0,.34*side,.13,.47,.05);
   }
   return m;
  }
  part(m,teal,0,0,0,.85,1.1,.18);part(m,0x77ffde,0,0,0,.72,.94,.22);
  part(m,dark,0,0,0,.49,.12,.24);part(m,dark,0,0,0,.12,.49,.24);
  return m;
 });
 const levels=[
  {count:3,life:2,damage:4,delay:4,speed:.72},
  {count:6,life:3,damage:6,delay:3,speed:1},
  {count:9,life:4,damage:8,delay:2.4,speed:1.28}
 ];
 let level,started=false,preview=false;
 $('preview').onclick=()=>{preview=true;$('cover').hidden=true;$('returnMenu').hidden=false};
 $('returnMenu').onclick=()=>{preview=false;$('cover').hidden=false;$('returnMenu').hidden=true;player.rotation.y=0};

 const bots=houses.map(({x},i)=>{
  const m=new T.Group();scene.add(m);
  part(m,dark,0,0,0,1.3,.66,.83,ball);part(m,0xff4434,0,0,.39,.69,.26,.13);
  const blades=[];
  part(m,0x872e28,0,.22,0,.94,.26,.74,ball);
  part(m,0xffae3b,0,0,.48,.24,.24,.1,ball);
  for(const s of [-1,1]){
   part(m,0xaf3730,.72*s,.1,0,.55,.23,.35);
   part(m,0x434951,.87*s,.21,0,.24,.28,.24);
   blades.push(part(m,dark,.87*s,.38,0,1.16,.065,.14));
   part(m,0xff9252,.61*s,-.13,.18,.14,.16,.34);
  }
  const lane=[4,-13.5,13][Math.floor(i/3)];
  m.position.set(x,2.6,lane);return {m,x,lane,blades,life:3,cool:3+i*.63};
 
 });
 function difficulty(){
  level=levels[Number($('level').value)]||levels[1];
  bots.forEach((b,i)=>{b.m.visible=i<level.count;b.life=b.m.visible?level.life:0});
 }
 $('level').onchange=difficulty;difficulty();
 const rounds=[],sparks=[];
 const glow=new T.MeshBasicMaterial({color:0xffdb71});
 function lit(p,size){
  const m=new T.Mesh(ball,glow);m.position.copy(p);m.scale.setScalar(size);scene.add(m);return m;
 }
 function impact(p){
  for(let i=0;i<7;i++)sparks.push({m:lit(p,.1),v:new V(Math.random()-.5,Math.random()-.25,Math.random()-.5).multiplyScalar(5),ttl:.24});
 }
 function solid(p){
  if(p.y<.05||obstacles.some(o=>p.y<o.h&&Math.abs(p.x-o.x)<o.w/2+.03&&Math.abs(p.z-o.z)<o.d/2+.03))return true;
  if(p.y<3.6&&trees.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<.23))return true;
  if(p.y>4.32)return false;
  if(p.y>3.9&&indoors(p.x,p.z))return true;
  return walls.some(w=>Math.abs(w.x-p.x)<w.w/2+.03&&Math.abs(w.z-p.z)<w.d/2+.03);
 }
 function aimLine(){
  const s=Math.sin(yaw),c=Math.cos(yaw),cp=Math.cos(pitch);
  const dir=new V(-s*cp,Math.sin(pitch),-c*cp);
  const side=flying?0:.64;
  const origin=new V(pos.x+c*side,flying?8.5:1.72,pos.z-s*side);
  if(!flying&&(blocked(origin.x,origin.z,.08)||!clear(pos,origin))){origin.x=pos.x;origin.z=pos.z}
  return {dir,origin};
 }
 function launch(){
  const {dir,origin}=aimLine();
  let goal=origin.clone();
  for(let n=0;n<500;n++){
   goal.addScaledVector(dir,.12);
   if(solid(goal)||bots.some(b=>b.life&&b.m.position.distanceTo(goal)<.65))break;
  }
  const source=flying?craft.position.clone():muzzle.getWorldPosition(new V());
  const start=pos.clone();start.y=flying?7:1.55;
  for(let i=1;i<=18;i++){
   const p=start.clone().lerp(source,i/18);
   if(solid(p)){impact(p);return}
  }
  const velocity=goal.sub(source).normalize();
  if(velocity.dot(dir)<.1){impact(source);return}
  const m=lit(source,.105);m.scale.z=.9;m.lookAt(source.clone().add(velocity));
  rounds.push({m,velocity,speed:scoped?55:36,damage:scoped?3:1,ttl:1.8});
  sparks.push({m:lit(source,.29),ttl:.07,v:new V()});
 }
 function advance(dt){
  for(let i=rounds.length-1;i>=0;i--){
   const r=rounds[i],p=r.m.position,dist=dt*r.speed,n=Math.ceil(dist/.09);
   r.ttl-=dt;
   for(let j=0;j<n;j++){
    p.addScaledVector(r.velocity,dist/n);
    if(solid(p)){impact(p);r.ttl=0;break}
    const b=bots.find(b=>b.life>0&&p.distanceTo(b.m.position)<.72);
    if(!b)continue;
    b.life=Math.max(0,b.life-r.damage);hitUntil=time+.18;
    if(!b.life){b.m.visible=false;note('تم تعطيل المسيّرة')}
    impact(p);r.ttl=0;break;
   }
   if(r.ttl<=0){scene.remove(r.m);rounds.splice(i,1)}
  }
  for(let i=sparks.length-1;i>=0;i--){
   const a=sparks[i];a.m.position.addScaledVector(a.v,dt);a.v.y-=7*dt;
   if((a.ttl-=dt)<=0){scene.remove(a.m);sparks.splice(i,1)}
  }
 }
 const beams=[];
 function beam(a,b,color){
  const m=part(scene,color,0,0,0,.075,.075,a.distanceTo(b));m.position.lerpVectors(a,b,.5);m.lookAt(b);beams.push({m,left:.14});
 }
 const pos=player.position,keys=new Set(),have=new Set(),done=new Set(),map=$('map').getContext('2d');
 let damageUntil=0,yaw=0,health=100,time=0,cool=0,paused=true,end=false,near=-1,tip='',until=0,joyX=0,joyY=0,walk=0,session;
 pos.set(0,0,9);
 const note=s=>{tip=s;until=time+1.8};
 function blocked(x,z,r=.35){
  return Math.abs(x)>24||Math.abs(z)>29||obstacles.some(o=>Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r)||trees.some(t=>Math.hypot(x-t.x,z-t.z)<.21+r)||walls.some(w=>Math.abs(w.x-x)<w.w/2+r&&Math.abs(w.z-z)<w.d/2+r);
 }
 function clear(a,b){
  const n=Math.ceil(a.distanceTo(b)*7);
  for(let i=1;i<n;i++)if(blocked(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,.02))return false;
  return true;
 }
 function collect(){
  if(paused||near<0)return;
  if(near>=6){
   if(health>=100){note('طاقتك كاملة');return}
   health=Math.min(100,health+35);loot[near].visible=false;near=-1;note('استعدت الطاقة');return;
  }
  have.add(near);loot[near].visible=false;note('التقطت '+names[near]+' ⁦'+labels[near]+'⁩');near=-1;
 }
 function combine(i){
  const [a,b,name]=recipes[i];
  if(done.has(i)||!have.has(a)||!have.has(b))return;
  have.delete(a);have.delete(b);done.add(i);if(!i)health=100;
  note(name);if(done.size===3)finish(true);else resume();
 }
 function stop(title,info){
  $('choices').hidden=true;paused=true;keys.clear();queued=false;resetStick();$('cover').hidden=false;$('hud').hidden=true;
  $('title').textContent=title;$('info').textContent=info;$('guide').hidden=true;$('bag').replaceChildren();
  $('vr').hidden=true;
  $('start').textContent=end?'جولة جديدة':'متابعة';
 }
 function finish(win){
  end=true;stop(win?'تم تفعيل الدرع!':'نفدت الطاقة','عمليات الدمج '+done.size+' / 3 • المسيّرات المعطلة '+(level.count-bots.filter(b=>b.life>0).length)+' / '+level.count);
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
  if(!started){difficulty();equip();started=true;player.rotation.y=0}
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
 $('view').onpointerdown=e=>{lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY;e.currentTarget.setPointerCapture(lookId)};
 $('view').onpointermove=e=>{if(e.pointerId===lookId){const k=scoped ? .00115 : .0048;
   yaw-=(e.clientX-lastX)*k;pitch=Math.max(-1.22,Math.min(.92,pitch-(e.clientY-lastY)*k));lastX=e.clientX;lastY=e.clientY}};
 $('view').onlostpointercapture=()=>lookId=null;
 $('fire').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);queued=true;firing=true};
 $('fire').onlostpointercapture=()=>firing=false;
 $('take').onclick=collect;$('mix').onclick=bag;$('start').onclick=resume;
 $('pause').onclick=()=>stop('استراحة','تابع مهمتك من نفس المكان.');
 onkeydown=e=>{
  if(e.repeat)return;
  if(preview){if(e.code==='Escape')$('returnMenu').click();return}
  if(e.code==='Escape')return paused?resume():$('pause').click();
  if(paused)return;
  if(e.code==='Space'){e.preventDefault();queued=true}
  if(e.code==='KeyQ'&&!session)zoom(!scoped);
  if(e.code==='KeyF')fly();
  keys.add(e.code);if(e.code==='KeyE')collect();if(e.code==='KeyM')bag();
 };
 onkeyup=e=>keys.delete(e.code);
 window.onblur=()=>{if(!paused&&!session)$('pause').click()};
 const held=k=>Number(keys.has(k));
 function step(dt){
  time+=dt;cool-=dt;
  if(time>damageUntil)$('hud').classList.remove('hurt');
  let x=joyX+held('KeyD')-held('KeyA'),z=joyY+held('KeyS')-held('KeyW')+held('ArrowDown')-held('ArrowUp');
  let shoot=queued||firing||keys.has('Space');
  yaw+=(held('ArrowLeft')-held('ArrowRight'))*dt*2.4;
  if(session)for(const src of session.inputSources){
   const pad=src.gamepad;if(!pad)continue;
   if(src.handedness==='left'){x+=pad.axes[2]||0;z+=pad.axes[3]||0}
   else {yaw-=(pad.axes[2]||0)*dt*1.9;pitch=Math.max(-1,Math.min(.9,pitch-(pad.axes[3]||0)*dt))}
   if(pad.buttons[0]?.pressed)shoot=true;
  }
  const s=Math.sin(yaw),c=Math.cos(yaw),len=Math.hypot(x,z),speed=dt*(flying?($('plane').value==='owl'?7:12):done.has(1)?8:5.5)/Math.max(1,len);
  const dx=(x*c+z*s)*speed,dz=(z*c-x*s)*speed;
  if(flying?Math.abs(pos.x+dx)<24:!blocked(pos.x+dx,pos.z))pos.x+=dx;
  if(flying?Math.abs(pos.z+dz)<29:!blocked(pos.x,pos.z+dz))pos.z+=dz;
  player.rotation.y=yaw;
  arm.rotation.x=pitch+Math.max(0,cool-(scoped ? .72 : .15))*.68;
  craft.position.set(pos.x,7,pos.z);craft.rotation.set(pitch*.39,yaw,-x*.19,'YXZ');
  planes[0].visible=$('plane').value!=='owl';planes[1].visible=!planes[0].visible;
  for(const rotor of rotors)rotor.rotation.y=time*44;
  shadow.visible=flying&&!indoors(pos.x,pos.z);shadow.position.set(pos.x,.07,pos.z);
  walk+=dt*10;
  limbs[0].rotation.x=Math.sin(walk)*Math.min(len,1)*.59;limbs[1].rotation.x=-limbs[0].rotation.x;
  near=-1;
  loot.forEach((m,i)=>{
   m.rotation.y=time*1.7;m.position.y=1+.14*Math.sin(time*3+i);
   if(!flying&&m.visible&&Math.hypot(m.position.x-pos.x,m.position.z-pos.z)<2.3&&clear(pos,m.position))near=i;
  });
  if(session){collect();recipes.forEach((_,i)=>combine(i))}
  const chest=pos.clone();chest.y=flying?7:1.3;

  for(const b of bots){
   if(!b.life)continue;
   const p=b.m.position;
   const t=time*level.speed;
   p.x=b.x+Math.sin(t*.55+b.x)*4.6;p.z=b.lane+Math.sin(t*.46+b.x)*(b.lane<0?1.55:2.1);
   p.y=2.65+.35*Math.cos(time*2+b.x);b.m.lookAt(chest);
   b.m.rotateZ(.13*Math.sin(time*2+b.x));
   b.blades.forEach((r,i)=>r.rotation.y=time*(i?39:-39));
   b.cool-=dt;
   const d=p.distanceTo(chest);if(d>22||!clear(pos,p))continue;
   if(d<13&&b.cool<=0){
    beam(p,chest,0xff392d);health-=done.has(2)?Math.ceil(level.damage*.45):level.damage;b.cool=level.delay;
    $('hud').classList.add('hurt');damageUntil=time+.21;
    if(health<=0){finish(false);return}
   }
  }
  if(shoot&&cool<=0){cool=scoped ? .85 : .23;launch()}
  queued=false;advance(dt);
  for(let i=beams.length-1;i>=0;i--)if((beams[i].left-=dt)<=0){scene.remove(beams[i].m);beams.splice(i,1)}
 }
 function draw(){
  const {origin,dir}=aimLine();
  const maxDist=scoped?0:flying?6:3.65;
  let dist=0;
  for(let k=.1;k<=maxDist;k+=.1){
   const p=origin.clone().addScaledVector(dir,-k);
   if(p.y<.45||solid(p))break;
   dist=k;
  }
  rig.position.copy(origin).addScaledVector(dir,-dist);
  if(session)rig.position.y-=1.1;
  rig.rotation.y=yaw;
  if(!started){
   if(preview){rig.position.set(1.55,1.22,11.3);rig.rotation.y=.59}
   else {rig.position.set(16,10,14);rig.rotation.y=.65}
  }
  if(!session){cam.position.set(0,0,0);cam.rotation.set(!started&&!preview?-.38:pitch,0,0)}
  player.visible=!flying&&!scoped&&dist>.65;craft.visible=flying&&!scoped;
  $('reticle').classList.toggle('hit',time<hitUntil);
  roofs.forEach((r,i)=>r.visible=flying||Math.abs(pos.x-houses[i].x)>5.42||Math.abs(pos.z-houses[i].z)>5.06);
  $('stats').textContent='الطاقة '+Math.max(health,0)+'　•　دمج '+done.size+'/3';
  $('hp').style.width=Math.max(health,0)+'%';
  $('take').hidden=near<0;if(near>=0)$('take').textContent=near>=6?'استعادة الطاقة':'التقاط ⁦'+labels[near]+'⁩';
  const ready=recipes.some(([a,b])=>have.has(a)&&have.has(b));
  $('mix').textContent=ready?'دمج جاهز ✦':'حقيبة الدمج '+have.size;
  $('mix').classList.toggle('hot',ready);
  $('tip').textContent=time<until?tip:ready?'افتح الحقيبة للدمج':near>=6?'صندوق طاقة':near>=0?names[near]:time<6?'اتبع النقاط الفيروزية':'';
  $('tip').hidden=!$('tip').textContent;
  map.clearRect(0,0,200,200);map.save();map.translate(100,100);map.scale(2.64,2.64);
  map.strokeStyle='#fffa';map.lineWidth=.5;houses.forEach(({x,z})=>map.strokeRect(x-5,z-4.5,10,9));
  function dot(m,color){if(m.visible){map.fillStyle=color;map.beginPath();map.arc(m.position.x,m.position.z,1.15,0,Math.PI*2);map.fill()}}
  map.fillStyle='#eac295';obstacles.forEach(o=>map.fillRect(o.x-o.w/2,o.z-o.d/2,o.w,o.d));
  loot.forEach((m,i)=>dot(m,i<6?'#65ffdc':'#ffb343'));bots.forEach(b=>dot(b.m,'#ff5547'));
  map.translate(pos.x,pos.z);map.rotate(-yaw);map.fillStyle='#ffd678';map.beginPath();map.moveTo(0,-2.5);map.lineTo(2,2);map.lineTo(-2,2);map.fill();map.restore();
  prepareTextures();sky.position.copy(rig.position);renderer.render(scene,cam);
 }
 if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{
  $('vr').hidden=!ok;
  if(ok)$('guide').textContent+=' في VR استخدم العصا اليسرى للحركة واليمنى للدوران والزناد للإطلاق. الالتقاط والدمج تلقائيان.';
 }).catch(()=>{});
 $('vr').onclick=async()=>{
  try{
   if(flying) return;zoom(false);
   session=await navigator.xr.requestSession('immersive-vr');
   session.addEventListener('end',()=>{session=null;resize();if(!end)$('pause').click()});
   await renderer.xr.setSession(session);resume();
  }catch{if(session)await session.end();$('info').textContent='تعذّر تشغيل النظارة. تقدر تلعب بالشاشة.'}
 };
 let last=0,painted=-200;
 $('hud').hidden=true;
 renderer.setAnimationLoop(now=>{
  const dt=Math.min(.05,(now-last)/1000);last=now;
  if(preview)player.rotation.y=now*.0014;
  if(paused&&!preview&&now-painted<200)return;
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
