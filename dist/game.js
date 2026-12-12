import * as THREE from './vendor/three.module.js';
import {loadSurfaceTextures,makeTerrainMaterial,makeSky,updateEnvironment,makeForestGeometry,makeFoliageTexture,makeGrassGeometry,makeRailGeometry,addWind,windTime,terrainSnow} from './visuals.js';
import {DrivingPhysics,parseSpeedLimit,policeEligible} from './driving-physics.js';
import {CityWorld,syncVehicle} from './city.js';
import {makeLBX} from './lbx.js';
import {drivingInput} from './traffic-ai.js';
import {keyboardSteering} from './steering.js';
import {makeRoadster,makeCybertruck,makeMegaBus} from './fleet-models.js';
import {vehicleSpec,VEHICLE_NAMES} from './vehicle-specs.js';
import {updateRoadCollision} from './road-physics.js';

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (a,b,x) => { const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t); };
const params = new URLSearchParams(location.search);
const captureMode = params.has('capture');
let seedNumber = 0,roadPhase=0;
const config = {location:0,road:1,season:0,time:0,weather:0,vehicle:0,camera:0,paint:'#c82032',units:'km',side:-1,quality:1.5,volume:.3,seed:'b2005b5b',speedLimit:'180',traffic:true,pedestrians:true,police:true,classicDefaultsVersion:2,vehicleModelsVersion:1};
const defaults={...config};
try {const saved=JSON.parse(localStorage.getItem('slowroads-city-settings-v2')||'{}');Object.assign(config,saved);if(saved.vehicleModelsVersion!==1){if(!saved.paint||saved.paint==='#e8eae4')config.paint='#c82032';config.vehicleModelsVersion=1;}if(saved.classicDefaultsVersion!==2){config.location=0;config.vehicle=0;config.classicDefaultsVersion=2;}} catch {}
if(captureMode)Object.assign(config,defaults);
if(captureMode&&params.has('time'))config.time=clamp(Number(params.get('time'))||0,0,3);
if(captureMode&&params.has('vehicle'))config.vehicle=clamp(Number(params.get('vehicle'))||0,0,3);
if(parseSpeedLimit(config.speedLimit)===null)config.speedLimit='180';
const lists = { location:['HILLS','OFF-WORLD','CITY'],road:['CASUAL','NORMAL','WINDING'],season:['SUMMER','AUTUMN','WINTER','SPRING'],time:['DAY','SUNSET','NIGHT','DAWN'],weather:['CLEAR','MISTY','OVERCAST'],vehicle:VEHICLE_NAMES,camera:['CHASE','BONNET','INTERIOR','DISTANT','SHOWCASE'] };
const state = {started:false,paused:false,auto:false,wheelie:false,sound:false,s:0,speed:0,lateral:-1.9,heading:0,steer:0,distance:0,elapsed:0,frames:0,fps:60,sceneChanges:0};
const keys = new Set();
const save = () => { try {localStorage.setItem('slowroads-city-settings-v2',JSON.stringify(config));} catch {} };
const hashSeed = s => {let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const rand = (x,z=0) => {let n=Math.imul((x|0)^seedNumber,374761393)+Math.imul(z|0,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
function noise(x,z){const a=Math.floor(x),b=Math.floor(z),u=smooth(0,1,x-a),v=smooth(0,1,z-b);return lerp(lerp(rand(a,b),rand(a+1,b),u),lerp(rand(a,b+1),rand(a+1,b+1),u),v);}
function fbm(x,z){return noise(x,z)*.55+noise(x*2.03+7,z*2.03+13)*.28+noise(x*4.1,z*4.1)*.12+noise(x*8.1,z*8.1)*.05;}
seedNumber=hashSeed(config.seed);
roadPhase=((seedNumber^hashSeed('b2005b5b'))>>>0)/4294967296*TAU;

let renderer,scene,camera,sun,ambient,hemi,car,bodyMaterial,glassMaterial,wheels=[],lamps=[],chunks=new Map(),sky,headlight,headlightTarget,forestGeometry,grassGeometry;
const physics=new DrivingPhysics();let player,city,vehicleModel,lbxPaint,terrainPhysicsCenter=NaN,siren,sirenGain;
const speedLimit=()=>parseSpeedLimit(config.speedLimit)??180;
const materials={}, textures={};
const sunOffset=new THREE.Vector3(-170,220,160);
let lastFrame=0,chunkCenter=NaN,tutorialTimer,toastTimer,audioContext,motor,motorGain,windSource,windGain;
const cameraPos = new THREE.Vector3(),lookAt=new THREE.Vector3(),targetPos=new THREE.Vector3(),targetLook=new THREE.Vector3();
const dummy=new THREE.Object3D();
const up=new THREE.Vector3(0,1,0);
const CHUNK=160;
const terrainOffsets=[-1800,-1400,-1050,-800,-600,-450,-330,-240,-170,-120,-85,-60,-43,-31,-23,-17,-13,-10,-8,-6.2,-5.2,-4.5,-4,-3.6,0,3.6,4,4.5,5.2,6.2,8,10,13,17,23,31,43,60,85,120,170,240,330,450,600,800,1050,1400,1800];
const seasons = [
 {grass:0x82945d,grass2:0xaab27d,tree:0x42673f,leaf:0x7d914d,road:0xc0c0b7,sky:0x639bd8,horizon:0xb5d0df,fog:0xb2c2c6},
 {grass:0x9a8b57,grass2:0xbcaa75,tree:0x425c3d,leaf:0xb87632,road:0x7d7b73,sky:0x9ebbd5,horizon:0xd6d5c7,fog:0xc3c9c5},
 {grass:0xd3dce0,grass2:0xf3f0ec,tree:0x52616a,leaf:0x738081,road:0x626b70,sky:0xa6bfd1,horizon:0xd7dce1,fog:0xc5d0d9},
 {grass:0x71964f,grass2:0xa4b970,tree:0x2e6049,leaf:0x638847,road:0x81807a,sky:0x90bcef,horizon:0xc2dbe4,fog:0xb6d0de}
];
function roadX(s){if(config.location===2)return 0;const w=[.5,1,1.7][config.road];return -(Math.sin(s*.0028+.4+roadPhase)-Math.sin(.4+roadPhase))*65*w-(Math.sin(s*.0076+roadPhase)-Math.sin(roadPhase))*13*w;}
function roadY(s){if(config.location===2)return 0;return (Math.sin(s*.0022+roadPhase)-Math.sin(roadPhase))*9+(Math.sin(s*.0065+roadPhase)-Math.sin(roadPhase))*3.2+Math.sin(s*.0007)*13;}
function roadAngle(s){return Math.atan2(roadX(s+1)-roadX(s-1),2);}
function ground(s,lateral){
  if(config.location===2)return 0;
  const a=Math.abs(lateral),q=Math.max(0,a-4.0),edge=smooth(0,15,q);
  if(a<=4)return roadY(s)-.08;
  const rolling=(fbm(lateral*.007,s*.006)-.5)*48*edge;
  const flank=lateral>0?q*.52*Math.exp(-q/560):-q*.19*Math.exp(-q/800);
  const distant=smooth(130,700,a)*(18+fbm(lateral*.0017,s*.0018)*195);
  return roadY(s)-.08+flank+rolling+distant+(fbm(lateral*.07,s*.06)-.5)*2.4*edge;
}
function worldAt(s,lateral,yOffset=0){const angle=roadAngle(s);return new THREE.Vector3(roadX(s)-Math.cos(angle)*lateral,ground(s,lateral)+yOffset,s+Math.sin(angle)*lateral);}

function canvasTexture(size,draw){const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;}
function makeTextures(){
  textures.road=canvasTexture(512,(c,n)=>{c.fillStyle='#a4a29c';c.fillRect(0,0,n,n);const data=c.getImageData(0,0,n,n);let v=1927;for(let i=0;i<data.data.length;i+=4){v=(Math.imul(v,1664525)+1013904223)>>>0;const k=135+(v%75);data.data[i]=k;data.data[i+1]=k;data.data[i+2]=k-3;}c.putImageData(data,0,0);for(let i=0;i<1500;i++){c.fillStyle=i%3?'#fff2':'#0003';c.fillRect(rand(i,5)*n,rand(i,7)*n,1,1);}});
  textures.grass=canvasTexture(512,(c,n)=>{c.fillStyle='#d5d3c0';c.fillRect(0,0,n,n);for(let i=0;i<45000;i++){const x=rand(i,3)*n,y=rand(i,4)*n;const light=100+rand(i,5)*130;c.strokeStyle=`rgba(${light},${light},${light*.91},.5)`;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rand(i,6)-.5)*3,y-1-rand(i,7)*5);c.stroke();}});
  textures.pine=makeTreeTexture(true);textures.tree=makeTreeTexture(false);
  textures.grassTuft=canvasTexture(128,(c,n)=>{c.clearRect(0,0,n,n);for(let i=0;i<110;i++){const x=50+rand(i,21)*28,endX=x+(rand(i,22)-.5)*100,y=15+rand(i,23)*70;c.strokeStyle=`rgba(${150+rand(i,24)*70},${150+rand(i,25)*75},${90+rand(i,26)*45},.9)`;c.lineWidth=1+rand(i,27)*2;c.beginPath();c.moveTo(x,n);c.quadraticCurveTo(x,y+20,endX,y);c.stroke();}});
  textures.shadow=canvasTexture(128,(c,n)=>{const g=c.createRadialGradient(n/2,n/2,5,n/2,n/2,n/2);g.addColorStop(0,'rgba(0,0,0,.65)');g.addColorStop(.55,'rgba(0,0,0,.38)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,n,n);});
}
function makeTreeTexture(pine){return canvasTexture(256,(c,n)=>{
  c.clearRect(0,0,n,n);c.fillStyle='#696055';c.fillRect(124,pine?65:100,7,156);
  for(let i=0;i<22000;i++){let x,y,r;if(pine){y=12+rand(i,31)*210;const w=Math.max(0,(y-8)/220)*91*(.91+.09*Math.sin(y*.28));x=128+(rand(i,32)-.5)*2*w;r=.7+rand(i,33)*2.7;}else{const a=rand(i,34)*TAU,d=Math.sqrt(rand(i,35));x=128+Math.cos(a)*d*(86+12*Math.sin(a*7));y=108+Math.sin(a)*d*(87+8*Math.cos(a*5));r=1+rand(i,33)*3;}
    const l=rand(i,38)*.6+noise(x*.035,y*.035)*.4;c.fillStyle=`rgb(${65+l*68},${96+l*65},${62+l*65})`;c.beginPath();c.ellipse(x,y,r*.9,r,rand(i,30)*3,0,TAU);c.fill();
  }
});}
async function setup(){
  renderer=new THREE.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,config.quality));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xb6cde0,.00075);
  camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,5200);
  hemi=new THREE.HemisphereLight(0xc6dded,0x5c6344,1.12);scene.add(hemi);
  ambient=new THREE.AmbientLight(0xe7e9dd,.10);scene.add(ambient);
  sun=new THREE.DirectionalLight(0xffedce,3.0);sun.position.copy(sunOffset);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-65;sun.shadow.camera.right=65;sun.shadow.camera.top=65;sun.shadow.camera.bottom=-65;sun.shadow.camera.near=1;sun.shadow.camera.far=600;sun.shadow.bias=-.0004;sun.shadow.normalBias=.028;sun.shadow.radius=2;scene.add(sun);scene.add(sun.target);
  makeTextures();
  $('load-state').textContent='loading the landscape…';
  Object.assign(textures,await loadSurfaceTextures(renderer.capabilities.getMaxAnisotropy()));
  materials.ground=makeTerrainMaterial(textures);
  materials.road=new THREE.MeshStandardMaterial({map:textures.asphalt,normalMap:textures.asphaltNormal,normalScale:new THREE.Vector2(.38,.38),roughnessMap:textures.asphaltRoughness,color:0xbfc1bb,roughness:.95});
  materials.shoulder=new THREE.MeshStandardMaterial({map:textures.asphalt,normalMap:textures.asphaltNormal,normalScale:new THREE.Vector2(.65,.65),color:0x9c9985,roughness:1});
  materials.paint=new THREE.MeshStandardMaterial({color:0xe8e7db,side:THREE.DoubleSide,roughness:.85});
  textures.paintWear=canvasTexture(256,(c,n)=>{c.fillStyle='#fff';c.fillRect(0,0,n,n);for(let i=0;i<900;i++){const x=rand(i,221)*n,y=rand(i,222)*n,r=.4+rand(i,223)*1.5;c.fillStyle=rand(i,224)>.5?'#8b8b8b':'#000';c.beginPath();c.ellipse(x,y,r,r*.7,0,0,TAU);c.fill();}for(let y=0;y<n;y+=3){c.fillStyle='#000';c.fillRect(0,y,rand(y,225)*8,3);c.fillRect(n-rand(y,226)*8,y,8,3);}});materials.paint.alphaMap=textures.paintWear;materials.paint.alphaTest=.45;
  materials.rail=new THREE.MeshStandardMaterial({color:0xaeb2af,metalness:.72,roughness:.32});
  materials.post=new THREE.MeshStandardMaterial({color:0x727c7c,roughness:.8});
  materials.pine=new THREE.MeshLambertMaterial({map:textures.pine,color:0x426848,alphaTest:.42,side:THREE.DoubleSide});
  materials.tree=new THREE.MeshLambertMaterial({map:textures.tree,color:0x688c45,alphaTest:.4,side:THREE.DoubleSide});
  materials.tuft=new THREE.MeshLambertMaterial({map:textures.grassTuft,color:0xb7c078,alphaTest:.45,side:THREE.DoubleSide});
  materials.rock=new THREE.MeshStandardMaterial({color:0x96958a,roughness:.95,normalMap:textures.grassNormal,normalScale:new THREE.Vector2(.35,.35)});
  textures.needles=makeFoliageTexture('needles');textures.leaves=makeFoliageTexture('leaves');
  materials.needles=addWind(new THREE.MeshStandardMaterial({map:textures.needles,alphaTest:.38,side:THREE.DoubleSide,vertexColors:true,roughness:.9,emissive:0x10190a,emissiveIntensity:.12}),.014);
  materials.leaves=addWind(new THREE.MeshStandardMaterial({map:textures.leaves,alphaTest:.38,side:THREE.DoubleSide,vertexColors:true,roughness:.88,emissive:0x15200d,emissiveIntensity:.12}),.022);
  materials.bark=new THREE.MeshStandardMaterial({map:textures.bark,roughness:1});
  materials.blades=addWind(new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1,side:THREE.DoubleSide,emissive:0x1e240e,emissiveIntensity:.1}),.13);
  forestGeometry=makeForestGeometry();grassGeometry=makeGrassGeometry();
  for(const g of [...Object.values(forestGeometry),grassGeometry])g.userData.shared=true;
  sky=makeSky();scene.add(sky);
  headlight=new THREE.SpotLight(0xfff3d9,0,140,.42,.65,1.2);headlightTarget=new THREE.Object3D();scene.add(headlight,headlightTarget);headlight.target=headlightTarget;
  city=new CityWorld(scene,physics,textures,config,forestGeometry);buildCar();
  document.body.classList.add('title');
  applyPalette(true);rebuildWorld();updateUI();resize();animate(0);
  $('load-state').textContent='';$('begin').disabled=false;
  if(captureMode){start();if(params.has('camera'))config.camera=clamp(Number(params.get('camera'))||0,0,4);updateUI();}
}
function palette(){return seasons[state.started?config.season:2];}
function applyPalette(title=false){
  const p=palette(),off=config.location===1;
  let top=new THREE.Color(off?0x303f56:p.sky),bottom=new THREE.Color(off?0xb0a39b:p.horizon),fog=new THREE.Color(off?0x9d9995:p.fog);
  let sunlight=0xfff1d9,intensity=2.65,hemisphere=1.12;
  const time=title?1:config.time;
  if(time===1||time===3){top.set(time===1?0x63768c:0x758aa6);bottom.set(time===1?0xe6b39e:0xe8c8b0);fog.set(time===1?0xc4a89d:0xb1b5ba);sunlight=0xffb66f;intensity=1.9;hemisphere=.85;}
  if(time===2){top.set(0x09152b);bottom.set(0x35475e);fog.set(0x2b3c4b);sunlight=0x9dbaff;intensity=.3;hemisphere=.36;}
  if(config.weather){top.lerp(new THREE.Color(0xa1adb4),.6);bottom.lerp(new THREE.Color(0xc1c7ca),.5);fog.lerp(new THREE.Color(0xb6bdc0),.5);intensity*=.55;}
  sky.material.uniforms.top.value.copy(top);sky.material.uniforms.bottom.value.copy(bottom);sky.material.uniforms.night.value=time===2?1:0;
  sunOffset.set(time===1?-220:time===3?190:-170,time===1||time===3?58:time===2?130:220,160);
  sky.material.uniforms.sunDirection.value.copy(sunOffset).normalize();sky.material.uniforms.sunColor.value.set(sunlight);sky.material.uniforms.cloudCover.value=config.weather?1.2:.5;
  scene.fog.color.copy(fog);scene.fog.density=config.weather===1?.0022:config.weather===2?.00125:time===1||time===3?.00095:.00065;
  sun.color.set(sunlight);sun.intensity=intensity;hemi.intensity=hemisphere;hemi.color.copy(bottom);hemi.groundColor.set(off?0x73615d:config.season===2?0x86919c:0x747353);
  materials.road.color.set(off?0xa09b95:0xb3b5ad);materials.road.roughness=config.weather===1?.54:.95;materials.shoulder.color.set(config.season===2?0xb9c3c1:0x9c9985);materials.pine.color.set(p.tree).lerp(new THREE.Color(0xffffff),.18);materials.tree.color.set(p.leaf).lerp(new THREE.Color(0xffffff),.13);materials.tuft.color.set(config.season===2?0xdce2dc:config.season===1?0xb6a26a:0xa6b36f);
  materials.needles.color.set(config.season===2?0x8b9b92:p.tree);materials.leaves.color.set(config.season===2?0x9ca59a:p.leaf);
  materials.blades.color.set(config.season===2?0xc7d0cb:config.season===1?0xb7a478:0xffffff);terrainSnow.value=(state.started?config.season:2)===2?.92:0;
  renderer.toneMappingExposure=time===2?1.08:1.0;
  updateEnvironment(renderer,scene,sky,`${time}-${config.weather}-${config.season}`);
}

function pushQuad(vertices,uvs,colors,a,b,c,d,color){
  for(const v of [a,b,c,a,c,d]){vertices.push(v.x,v.y,v.z);if(colors)colors.push(color.r,color.g,color.b);}
  if(uvs)uvs.push(0,0,1,0,1,1,0,0,1,1,0,1);
}
function stripGeometry(start,end,l1,l2,yOffset=.02){
  const pos=[],uv=[];for(let s=start;s<end-.01;s+=2){const s2=Math.min(s+2,end);const a=worldAt(s,l1,yOffset),b=worldAt(s2,l1,yOffset),c=worldAt(s2,l2,yOffset),d=worldAt(s,l2,yOffset);pushQuad(pos,null,null,a,d,c,b);uv.push(0,s*.18,1,s*.18,1,s2*.18,0,s*.18,1,s2*.18,0,s2*.18);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}
function buildChunk(index){
  const start=index*CHUNK,end=start+CHUNK,group=new THREE.Group();group.userData.chunk=index;
  group.userData.near=isNearChunk(index);
  const pos=[],col=[],uv=[],indices=[];const color=new THREE.Color(),p=palette();
  const rows=group.userData.near?80:40;
  for(let j=0;j<=rows;j++){const s=start+j*CHUNK/rows;for(let i=0;i<terrainOffsets.length;i++){const x=terrainOffsets[i],v=worldAt(s,x);pos.push(v.x,v.y,v.z);uv.push(x*.22,s*.22);const n=fbm(x*.025,s*.02);color.set(config.location===1?0xb7aa9a:config.season===1?0xd9caa6:0xe6ead9);color.multiplyScalar(.88+n*.24);col.push(color.r,color.g,color.b);}}
  const columns=terrainOffsets.length;for(let j=0;j<rows;j++)for(let i=0;i<columns-1;i++){const a=j*columns+i,b=a+columns;indices.push(a,a+1,b,b,a+1,b+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const land=new THREE.Mesh(g,materials.ground);land.receiveShadow=true;group.add(land);
  const road=new THREE.Mesh(stripGeometry(start,end,-3.6,3.6,.035),materials.road);road.receiveShadow=true;group.add(road);
  for(const side of [-1,1]){const shoulder=new THREE.Mesh(stripGeometry(start,end,Math.min(side*3.6,side*4.12),Math.max(side*3.6,side*4.12),.02),materials.shoulder);shoulder.receiveShadow=true;group.add(shoulder);}
  const markings=new THREE.Group();for(const side of [-1,1]){const line=new THREE.Mesh(stripGeometry(start,end,side*3.45-.045,side*3.45+.045,.06),materials.paint);markings.add(line);}
  for(let s=Math.ceil(start/14)*14;s<end;s+=14){const line=new THREE.Mesh(stripGeometry(s,Math.min(s+6,end),-.065,.065,.065),materials.paint);markings.add(line);}mergeGroup(markings);group.add(markings);
  buildRails(group,start,end);if(config.location===0){buildVegetation(group,index,start,end);if(group.userData.near)buildRoadRocks(group,index,start);}else buildRocks(group,index,start);
  scene.add(group);return group;
}
function beamBetween(a,b,width,height,material){const length=a.distanceTo(b);const m=new THREE.Mesh(new THREE.BoxGeometry(width,height,length),material);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),b.clone().sub(a).normalize());return m;}
function mergeGroup(group){const batches=new Map();for(const mesh of [...group.children]){if(!mesh.isMesh)continue;mesh.updateMatrix();const source=mesh.geometry.clone().applyMatrix4(mesh.matrix);const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();let batch=batches.get(mesh.material);if(!batch){batch={positions:[],normals:[],uvs:[]};batches.set(mesh.material,batch);}batch.positions.push(...g.attributes.position.array);batch.normals.push(...g.attributes.normal.array);if(g.attributes.uv)batch.uvs.push(...g.attributes.uv.array);g.dispose();mesh.geometry.dispose();group.remove(mesh);}for(const[material,batch]of batches){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(batch.normals,3));if(batch.uvs.length)g.setAttribute('uv',new THREE.Float32BufferAttribute(batch.uvs,2));group.add(new THREE.Mesh(g,material));}}
function buildRails(group,start,end){
  const railing=new THREE.Group();
  for(let s=start;s<end;s+=8){const a=worldAt(s,-4.3,.74),b=worldAt(s+8,-4.3,.74),v=b.clone().sub(a);const rail=new THREE.Mesh(makeRailGeometry(v.length()),materials.rail);rail.position.copy(a).add(b).multiplyScalar(.5);rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),v.normalize());railing.add(rail);const p=worldAt(s,-4.3,.36),post=new THREE.Mesh(new THREE.BoxGeometry(.1,.8,.13),materials.post);post.position.copy(p);railing.add(post);if(group.userData.near){const bolt=new THREE.Mesh(new THREE.SphereGeometry(.026,8,5),materials.rail);bolt.position.copy(worldAt(s,-4.235,.74));railing.add(bolt);}}
  mergeGroup(railing);railing.traverse(m=>{if(m.isMesh){m.castShadow=group.userData.near;m.receiveShadow=true;}});group.add(railing);
}
function buildVegetation(group,index,start,end){
  const near=group.userData.near,count=near?110:140,geom=new THREE.PlaneGeometry(1,1);geom.translate(0,.5,0);
  for(let type=0;type<2;type++){
    const mesh=new THREE.InstancedMesh(geom,type?materials.tree:materials.pine,count*2);mesh.castShadow=false;mesh.receiveShadow=false;
    for(let i=0;i<count;i++){const r=i+index*250+8192+type*3541;const s=start+rand(r,50)*CHUNK;const side=rand(r,51)>.96?1:-1;const lateral=side*((near?160:48)+Math.pow(rand(r,52),1.4)*620);const v=worldAt(s,lateral);const size=(type?6:8)+rand(r,53)*(type?8:12);dummy.position.copy(v);dummy.scale.set(size*(type?1.1:.85),size,1);dummy.rotation.set(0,rand(r,55)*Math.PI,0);dummy.updateMatrix();mesh.setMatrixAt(i*2,dummy.matrix);dummy.rotation.y+=Math.PI/2;dummy.updateMatrix();mesh.setMatrixAt(i*2+1,dummy.matrix);const c=new THREE.Color().setScalar(.8+rand(r,57)*.45);mesh.setColorAt(i*2,c);mesh.setColorAt(i*2+1,c);}
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
  }
  if(near){
    for(let type=0;type<2;type++){
      const n=type?28:42,leaves=new THREE.InstancedMesh(type?forestGeometry.leaf:forestGeometry.pine,type?materials.leaves:materials.needles,n),trunks=new THREE.InstancedMesh(type?forestGeometry.leafTrunk:forestGeometry.pineTrunk,materials.bark,n);
      for(let i=0;i<n;i++){const r=i+index*281+4521+type*1973,s=start+rand(r,72)*CHUNK,side=rand(r,73)>.85?1:-1,lateral=side*((type?9:16)+Math.pow(rand(r,74),.8)*(type?100:180));dummy.position.copy(worldAt(s,lateral,-.05));const size=(type?6.5:8)+rand(r,75)*(type?7:10);dummy.scale.set(size*(.85+rand(r,76)*.25),size,size*(.85+rand(r,76)*.25));dummy.rotation.set(0,rand(r,77)*TAU,0);dummy.updateMatrix();leaves.setMatrixAt(i,dummy.matrix);trunks.setMatrixAt(i,dummy.matrix);leaves.setColorAt(i,new THREE.Color(0xffffff).multiplyScalar(.75+rand(r,78)*.4));}
      leaves.castShadow=trunks.castShadow=true;leaves.receiveShadow=trunks.receiveShadow=true;leaves.computeBoundingSphere();trunks.computeBoundingSphere();group.add(leaves,trunks);
    }
    const bladesCount=config.quality===1?2300:config.quality===2?7500:5000,blades=new THREE.InstancedMesh(grassGeometry,materials.blades,bladesCount);
    for(let i=0;i<bladesCount;i++){const r=i+index*6013+34521,s=start+rand(r,91)*CHUNK,side=rand(r,92)>.5?1:-1,lateral=side*(4.05+Math.pow(rand(r,93),1.8)*17);dummy.position.copy(worldAt(s,lateral,-.025));const size=.27+rand(r,94)*.43;dummy.scale.set(.65+rand(r,95)*.8,size,.65+rand(r,96)*.8);dummy.rotation.set(0,rand(r,97)*TAU,0);dummy.updateMatrix();blades.setMatrixAt(i,dummy.matrix);blades.setColorAt(i,new THREE.Color().setHSL(.18+rand(r,98)*.05,.08+rand(r,99)*.1,.75+rand(r,100)*.22));}
    blades.receiveShadow=true;blades.computeBoundingSphere();group.add(blades);
  }
  const tufts=near?300:650,grass=new THREE.InstancedMesh(geom,materials.tuft,tufts*2);
  for(let i=0;i<tufts;i++){const r=i+index*690+9500,s=start+rand(r,60)*CHUNK,lateral=(rand(r,61)>.5?1:-1)*(4.1+Math.pow(rand(r,62),2)*13),v=worldAt(s,lateral,-.03);dummy.position.copy(v);const size=.16+rand(r,63)*.27;dummy.scale.set(size*1.5,size,1);dummy.rotation.set(0,rand(r,64)*TAU,0);dummy.updateMatrix();grass.setMatrixAt(i*2,dummy.matrix);dummy.rotation.y+=Math.PI/2;dummy.updateMatrix();grass.setMatrixAt(i*2+1,dummy.matrix);}
  grass.computeBoundingSphere();group.add(grass);
}
function buildRoadRocks(group,index,start){const g=new THREE.IcosahedronGeometry(1,1),mesh=new THREE.InstancedMesh(g,materials.rock,12);for(let i=0;i<12;i++){const r=i+index*17+18932,s=start+rand(r,161)*CHUNK,lateral=6+rand(r,162)*55;dummy.position.copy(worldAt(s,lateral,-.1));const size=.18+Math.pow(rand(r,163),2)*1.3;dummy.scale.set(size,size*.6,size*.9);dummy.rotation.set(rand(r,164),rand(r,165)*TAU,rand(r,166));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}
function buildRocks(group,index,start){
  const geom=new THREE.IcosahedronGeometry(1,1),mesh=new THREE.InstancedMesh(geom,materials.rock,95);
  for(let i=0;i<95;i++){const r=i+index*100+1200,s=start+rand(r,80)*CHUNK,l=(rand(r,81)>.5?1:-1)*(7+rand(r,82)*400);dummy.position.copy(worldAt(s,l));const size=.5+rand(r,83)*5;dummy.scale.set(size,size*.7,size*.9);dummy.rotation.set(rand(r,84),rand(r,85)*TAU,rand(r,86));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}group.add(mesh);
}
function disposeChunk(group){scene.remove(group);const unique=new Set();group.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)unique.add(o.geometry);if(o.isInstancedMesh)o.dispose();});unique.forEach(g=>g.dispose());}
function isNearChunk(index){const center=Math.floor(state.s/CHUNK);return index>=center-1&&index<=center+(config.quality===1?1:2);}
function updateChunks(force=false){
  if(config.location===2){city.update(player.body.position);return;}
  const center=Math.floor(state.s/CHUNK);if(center===chunkCenter&&!force)return;chunkCenter=center;
  for(const [i,c]of chunks)if(i<center-2||i>center+13||c.userData.near!==isNearChunk(i)){disposeChunk(c);chunks.delete(i);}
  for(let i=center-2;i<=center+13;i++)if(!chunks.has(i))chunks.set(i,buildChunk(i));
  updateTerrainPhysics();
}
function updateTerrainPhysics(){
  const center=Math.floor(state.s/CHUNK);if(center===terrainPhysicsCenter)return;terrainPhysicsCenter=center;
  updateRoadCollision(physics,center,{roadX,roadY,roadAngle,ground});
}
function rebuildWorld(){
  for(const c of chunks.values())disposeChunk(c);chunks.clear();chunkCenter=NaN;terrainPhysicsCenter=NaN;
  city?.clear();physics.clearStatics();seedNumber=hashSeed(config.seed);roadPhase=((seedNumber^hashSeed('b2005b5b'))>>>0)/4294967296*TAU;
  if(config.location===2)city.activate(seedNumber);
  updateChunks(true);
}

function buildCar(){
  state.wheelie=false;
  if(car){scene.remove(car);const sharedMaps=new Set(Object.values(textures)),maps=new Set();car.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();if(o.material){for(const key of ['map','normalMap','alphaMap','roughnessMap','emissiveMap'])if(o.material[key]&&!sharedMaps.has(o.material[key]))maps.add(o.material[key]);if(o.material!==bodyMaterial&&o.material!==glassMaterial&&!o.material.userData.shared)o.material.dispose?.();}});for(const map of maps)map.dispose();}
  wheels=[];lamps=[];car=new THREE.Group();
  bodyMaterial?.dispose();glassMaterial?.dispose();bodyMaterial=new THREE.MeshPhysicalMaterial({color:config.vehicle===3?0xb8bec0:config.paint,roughness:config.vehicle===3?.34:.20,metalness:config.vehicle===3?.96:.28,clearcoat:config.vehicle===3?.18:1,clearcoatRoughness:.055,envMapIntensity:1.45});glassMaterial=new THREE.MeshPhysicalMaterial({color:0x253f4c,roughness:.065,metalness:.25,transparent:true,opacity:.93,depthWrite:false,side:THREE.DoubleSide,envMapIntensity:1.6,clearcoat:1,clearcoatRoughness:.04});glassMaterial.forceSinglePass=true;
  let model;
  if(config.vehicle===2){model=makeLBX(config.paint);lbxPaint=model.paint;}
  else if(config.vehicle===1)model=makeMegaBus(bodyMaterial,glassMaterial);
  else if(config.vehicle===3)model=makeCybertruck(bodyMaterial,glassMaterial);
  else model=makeRoadster(bodyMaterial,glassMaterial);
  car.add(model.group);wheels=model.wheels;lamps=model.lamps;
  const dimensions=vehicleSpec(config.vehicle);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(dimensions.width+1,dimensions.length+1.4),new THREE.MeshBasicMaterial({map:textures.shadow,transparent:true,depthWrite:false,color:0x000000,opacity:.8}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;car.add(shadow);
  scene.add(car);
  const old=player?.body.position;const position=old?{x:old.x,y:old.y+1,z:old.z}:{x:3,y:1.2,z:30};
  const yaw=player?physics.yaw(player):0;physics.removeVehicle(player);player=physics.createVehicle(config.vehicle,position,yaw);
  vehicleModel={group:car,wheels,wheelMap:model.wheelMap||[0,1]};
  updateVehicleTransform(1);updateCamera(1,true);
}
function updateVehicleTransform(dt){
  if(!player)return;syncVehicle(vehicleModel,player);
  const braking=keys.has('KeyS')||keys.has('ArrowDown')||keys.has('Space');for(const lamp of lamps)lamp.material.emissiveIntensity=braking?3.4:config.time===2?1.3:.45;
  city?.render();
}
function updateCamera(dt,instant=false){
  const angle=player?physics.yaw(player):roadAngle(state.s)+state.heading,forward=new THREE.Vector3(Math.sin(angle),0,Math.cos(angle)),right=new THREE.Vector3(-Math.cos(angle),0,Math.sin(angle));
  const base=car.position,spec=player?.spec||vehicleSpec(config.vehicle);let [height,behind,ahead,lookHeight]=spec.chase;
  if(config.camera===1)[height,behind,ahead,lookHeight]=spec.bonnet;
  if(config.camera===2)[height,behind,ahead,lookHeight]=spec.interior;
  if(config.camera===3){height=spec.height+6.5;behind=spec.length+8;ahead=16;lookHeight=spec.height*.4;}
  targetPos.copy(base).addScaledVector(forward,-behind);targetPos.y+=height;
  if(config.camera===4){targetPos.copy(base).addScaledVector(forward,spec.showcase[0]).addScaledVector(right,spec.showcase[1]);targetPos.y+=spec.showcase[2];}
  if(config.camera===2)targetPos.addScaledVector(right,config.vehicle===1?.70:.43);
  targetLook.copy(base).addScaledVector(forward,config.camera===4?0:ahead);targetLook.y+=config.camera===4?spec.showcase[3]:lookHeight;
  if(keys.has('KeyB')){targetPos.copy(base).addScaledVector(forward,behind);targetPos.y+=height;targetLook.copy(base).addScaledVector(forward,-ahead);targetLook.y+=lookHeight;}
  if(instant||config.camera===1||config.camera===2||!camera.userData.followBase){cameraPos.copy(targetPos);lookAt.copy(targetLook);}
  else{
    // Carry the camera with translation, damping only changes in its offset.
    // This avoids both snap turns and a long camera lag at unlimited speeds.
    const delta=base.clone().sub(camera.userData.followBase);delta.y=0;cameraPos.add(delta);lookAt.add(delta);
    cameraPos.lerp(targetPos,1-Math.exp(-dt*12));lookAt.lerp(targetLook,1-Math.exp(-dt*10));
  }
  camera.userData.followBase=base.clone();camera.position.copy(cameraPos);camera.lookAt(lookAt);
  const baseFov=Number($('fov').value)+(config.camera===0?Math.min(9,Math.abs(state.speed)*.15):0);const portraitScale=Math.min(1.9,Math.max(1,.9/camera.aspect));camera.fov=Math.min(110,THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov)/2)*portraitScale)));camera.updateProjectionMatrix();
  car.visible=config.camera!==1||config.vehicle!==2;car.traverse(m=>{if(m.userData.window||m.userData.exteriorBody)m.visible=config.camera!==2;});sky.position.copy(camera.position);sun.position.copy(base).add(sunOffset);sun.target.position.copy(base);sun.target.updateMatrixWorld();
  headlight.position.copy(base).addScaledVector(forward,spec.headlamp[0]);headlight.position.y+=spec.headlamp[1];headlightTarget.position.copy(base).addScaledVector(forward,45);headlightTarget.position.y+=roadY(state.s+45)-roadY(state.s)+.10;headlight.intensity=config.time===2?1100:0;
}

function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2200);}
function start(){
  state.started=true;state.paused=false;state.auto=false;state.speed=0;state.lateral=config.side*1.9;
  document.body.classList.remove('title');$('splash').hidden=true;$('hud').hidden=false;$('pause-indicator').hidden=true;
  applyPalette();rebuildWorld();resetCar(true,false);updateCamera(1,true);$('tutorial').classList.remove('fade');clearTimeout(tutorialTimer);
  tutorialTimer=setTimeout(()=>$('tutorial').classList.add('fade'),6500);if(captureMode)$('tutorial').classList.add('fade');$('world').focus();
}
function resetCar(resetJourney=false,notify=true){
  state.speed=0;state.heading=state.steer=0;state.wheelie=false;state.lateral=config.side*1.9;
  if(resetJourney){state.s=config.location===2?30:0;state.distance=0;}
  if(config.location===2){city.rules.clear();for(const c of city.cops)city.removeCar(c);city.cops=[];
    if(resetJourney){for(const c of city.traffic)city.removeCar(c);city.traffic=[];for(const p of city.peds)physics.removePedestrian(p.physical);city.peds=[];city.pedMeshes.forEach(m=>m.count=0);}}
  const p=worldAt(state.s,state.lateral,.08);physics.resetVehicle(player,p.x,p.y+player.spec.cg+.15,p.z,roadAngle(state.s));
  if(config.location===2){city.traffic=city.traffic.filter(c=>{if(c.handle.body.position.distanceTo(player.body.position)<12){city.removeCar(c);return false;}return true;});}
  updateChunks(true);physics.control(player,{throttle:0,brake:0,steer:0,handbrake:false,boost:false,wheelie:false},speedLimit());
  for(let i=0;i<100;i++)physics.step(1/120);updateVehicleTransform(0);updateCamera(1,true);if(notify)toast('Back on the road');
}
function toggleAuto(){state.auto=!state.auto;$('autodrive').setAttribute('aria-pressed',String(state.auto));toast(state.auto?'Autodrive enabled':'Autodrive disabled');}
function toggleWheelie(){
  if(config.vehicle!==2||city.rules.state==='busted')return;
  state.wheelie=!state.wheelie;state.auto=false;$('autodrive').setAttribute('aria-pressed','false');
  toast(state.wheelie?'Wheelie on · accelerate to lift':'Lowering front wheel · auto-balance stays on');
}
function togglePause(force){if(!state.started)return;state.paused=force??!state.paused;$('pause-indicator').hidden=!state.paused;keys.clear();}
function cycle(type,direction){
  config[type]=(config[type]+direction+lists[type].length)%lists[type].length;
  if(type==='season'||type==='location'){applyPalette();rebuildWorld();if(type==='location')resetCar(true,false);state.sceneChanges++;}
  if(type==='weather'||type==='time')applyPalette();
  if(type==='road'){rebuildWorld();resetCar(false,false);}
  if(type==='vehicle')buildCar();
  if(type==='camera')updateCamera(1,true);
  updateUI();save();
}
function updateUI(){if(bodyMaterial)document.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color.slice(1).toLowerCase()===bodyMaterial.color.getHexString())));for(const type of Object.keys(lists))if($(`${type}-name`))$(`${type}-name`).textContent=lists[type][config[type]];$('seed').value=config.seed;$('world-code').textContent=`${config.location?'B':'A'}${config.road+1}-${config.seed}`;$('units').value=config.units;$('drive-side').value=String(config.side);$('quality').value=String(config.quality);$('volume').value=String(config.volume);$('distance-unit').textContent=config.units==='mi'?'MILES':'KILOMETERS';$('speed-unit').textContent=config.units==='mi'?'MILES PER HOUR':'KILOMETERS PER HOUR';$('speed-limit').value=config.speedLimit;for(const name of ['traffic','pedestrians','police'])$(name+'-toggle').checked=config[name];$('city-options-help').textContent=config.location===2?'Pursuits at 120 km/h with a cap of 180+.':'Available in the City location.';}
function switchPanel(name){const current=document.querySelector('[data-panel].active');const open=current?.dataset.panel!==name;document.querySelectorAll('[data-panel]').forEach(b=>b.classList.toggle('active',open&&b.dataset.panel===name));$('config-panel').hidden=!open;document.body.classList.toggle('panel-open',open);for(const key of ['world','style','vehicle'])$(`panel-${key}`).hidden=key!==name;}

function drive(dt){
  const accelerating=keys.has('KeyW')||keys.has('ArrowUp'),braking=keys.has('KeyS')||keys.has('ArrowDown'),left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight'),handbrake=keys.has('Space');
  if(state.auto&&(accelerating||braking||left||right||handbrake)){state.auto=false;$('autodrive').setAttribute('aria-pressed','false');}
  let input={throttle:Number(accelerating)-Number(braking),brake:0,steer:Number(right)-Number(left),handbrake,boost:keys.has('ShiftLeft')||keys.has('ShiftRight')};
  if(state.auto){const ahead=state.s+Math.max(12,Math.abs(state.speed)*1.2),target=config.location===2?{x:Math.round(player.body.position.x/160)*160-config.side*3,z:ahead}:worldAt(ahead,config.side*1.9);
    input=drivingInput(player.body.position,physics.yaw(player),physics.speed(player),target,Math.min(19,speedLimit()/3.6));}
  if(city?.rules.state==='busted')input={throttle:0,brake:1,steer:0,handbrake:true,boost:false};
  if(braking||handbrake||player.crashed||city.rules.state==='busted'||state.auto)state.wheelie=false;
  input.wheelie=config.vehicle===2&&state.wheelie;
  state.steer=keyboardSteering(state.steer,input.steer,dt);input.steer=state.steer;input.precision=keys.has('KeyX');
  physics.control(player,input,speedLimit());
  const before=player.body.position.clone();
  physics.step(dt,step=>{if(config.location===2)city.beforeStep(step,player,speedLimit());});
  state.speed=physics.speed(player);state.s=player.body.position.z;state.lateral=roadX(state.s)-player.body.position.x;state.heading=physics.yaw(player)-roadAngle(state.s);
  state.distance+=Math.hypot(player.body.position.x-before.x,player.body.position.z-before.z);state.elapsed+=dt;
  if(player.body.position.y<-40||!Number.isFinite(state.s))resetCar(false);
  updateChunks();updateVehicleTransform(dt);updateCamera(dt);
}
function drawMap(){if(config.location===2){drawCityMap();return;}const c=$('minimap').getContext('2d');c.clearRect(0,0,320,240);c.save();c.translate(160,208);const angle=roadAngle(state.s);c.lineWidth=7;c.lineCap='round';c.shadowBlur=12;c.shadowColor='#fff';c.strokeStyle='rgba(255,255,246,.85)';c.beginPath();for(let i=0;i<=100;i++){const s=state.s+i*1.6,dx=roadX(s)-roadX(state.s),dz=s-state.s,x=(dx*Math.cos(angle)-dz*Math.sin(angle))*.95,y=-(dx*Math.sin(angle)+dz*Math.cos(angle))*.95;if(!i)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();c.shadowBlur=0;c.fillStyle='#515e61';c.fillRect(-3,-3,6,6);c.restore();}
function drawCityMap(){
  const c=$('minimap').getContext('2d'),p=player.body.position,scale=.48;c.clearRect(0,0,320,240);c.save();c.translate(160,120);c.lineWidth=10;c.strokeStyle='#eff5ec66';
  for(let a=-3;a<=3;a++){const x=(Math.round(p.x/160)*160+a*160-p.x)*scale,z=(Math.round(p.z/160)*160+a*160-p.z)*scale;c.beginPath();c.moveTo(x,-120);c.lineTo(x,120);c.stroke();c.beginPath();c.moveTo(-160,-z);c.lineTo(160,-z);c.stroke();}
  for(const npc of [...city.traffic,...city.cops]){const b=npc.handle.body.position;c.fillStyle=npc.handle.tag==='police'?'#ff7165':'#ded7b1';c.beginPath();c.arc((b.x-p.x)*scale,-(b.z-p.z)*scale,npc.handle.tag==='police'?5:3,0,TAU);c.fill();}
  c.rotate(physics.yaw(player));c.fillStyle='#fff';c.beginPath();c.moveTo(0,-8);c.lineTo(5,6);c.lineTo(-5,6);c.closePath();c.fill();c.restore();
}
function updateStats(){
  const factor=config.units==='mi'?.621371:1;$('speed').textContent=(physics.planarSpeed(player)*3.6*factor).toFixed(1);$('distance').textContent=(state.distance/1000*factor).toFixed(1);
  const pursuit=city.snapshot();$('pursuit-status').hidden=config.location!==2;$('pursuit-status').dataset.state=pursuit.pursuit;
  $('bike-controls').hidden=config.vehicle!==2;
  if(config.vehicle===2){const w=player.wheelie;$('bike-controls').dataset.phase=w.phase;$('wheelie-toggle').setAttribute('aria-pressed',String(state.wheelie));
    $('wheelie-status').textContent=player.balance.recovering?'AUTO-BALANCE ON · righting the bike':w.phase==='balancing'?`AUTO-BALANCE ON · ${Math.round(w.pitch*180/Math.PI)}° wheelie · Z or brake to lower`:w.phase==='lowering'?'AUTO-BALANCE ON · lowering front wheel':state.wheelie?'AUTO-BALANCE ON · accelerate to wheelie':'AUTO-BALANCE ALWAYS ON · Z to wheelie';}
  $('pursuit-status').textContent=config.location!==2?'Scenic free drive':!config.police?'Police off':!policeEligible(speedLimit())?'Police standby · cap below 180':pursuit.pursuit==='chasing'?`POLICE PURSUIT · ${pursuit.police} units${pursuit.escapeSeconds>0?' · escaping '+Math.floor(pursuit.escapeSeconds)+'/12s':''}`:pursuit.pursuit==='busted'?'BUSTED · Press R to reset':pursuit.pursuit==='escaped'?'PURSUIT EVADED':'Police standby · pursuit at 120 km/h';
  $('world').dataset.telemetry=JSON.stringify({...state,config:{...config},physics:physics.snapshot(),city:pursuit,bodies:physics.world.bodies.length,chunks:chunks.size,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles});drawMap();
}

function initAudio(){
  if(audioContext)return;audioContext=new AudioContext();motor=audioContext.createOscillator();motor.type='sine';motorGain=audioContext.createGain();motorGain.gain.value=0;motor.connect(motorGain).connect(audioContext.destination);motor.start();const length=audioContext.sampleRate*2,buffer=audioContext.createBuffer(1,length,audioContext.sampleRate),data=buffer.getChannelData(0);let brown=0;for(let i=0;i<length;i++){brown=(brown+(Math.random()*2-1)*.02)/1.02;data[i]=brown*3;}windSource=audioContext.createBufferSource();windSource.buffer=buffer;windSource.loop=true;windGain=audioContext.createGain();windGain.gain.value=0;windSource.connect(windGain).connect(audioContext.destination);windSource.start();siren=audioContext.createOscillator();siren.type='triangle';sirenGain=audioContext.createGain();sirenGain.gain.value=0;siren.connect(sirenGain).connect(audioContext.destination);siren.start();
}
function toggleSound(){initAudio();audioContext.resume();state.sound=!state.sound;$('mute-slash').style.display=state.sound?'none':'';$('sound').setAttribute('aria-label',state.sound?'Mute sound':'Enable sound');toast(state.sound?'Sound on':'Sound off');}
function updateAudio(){if(!audioContext)return;const volume=state.sound&&state.started&&!state.paused?Number(config.volume):0,speed=Math.abs(state.speed);motor.frequency.setTargetAtTime(Math.min(audioContext.sampleRate*.45,38+speed*4),audioContext.currentTime,.1);motorGain.gain.setTargetAtTime(volume*Math.min(.12,.02+speed*.001),audioContext.currentTime,.1);windGain.gain.setTargetAtTime(volume*Math.min(.4,.025+speed*.004),audioContext.currentTime,.15);siren.frequency.setTargetAtTime(700+Math.sin(audioContext.currentTime*5)*280,audioContext.currentTime,.02);sirenGain.gain.setTargetAtTime(volume*(city.rules.state==='chasing'?.045:0),audioContext.currentTime,.1);}

function resize(){if(!renderer)return;renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
function animate(time){
  requestAnimationFrame(animate);const frameTime=(time-lastFrame)/1000||.016,dt=Math.min(frameTime,.1);lastFrame=time;state.frames++;state.fps=lerp(state.fps,1/frameTime,.03);
  if(state.started&&!state.paused&&!captureMode)drive(dt);
  else if(!state.started){const s=state.s+32;camera.position.set(roadX(s)-23,roadY(s)+15,s-20);camera.lookAt(roadX(s+100)+5,roadY(s+100)+10,s+100);sky.position.copy(camera.position);car.visible=false;}
  if(captureMode){updateVehicleTransform(0);updateCamera(1,true);}
  windTime.value=captureMode?0:time*.001;
  if(state.frames%6===0)updateStats();updateAudio();renderer.render(scene,camera);
}

function bind(){
  $('begin').disabled=true;$('load-state').textContent='finding the road…';
  $('begin').addEventListener('click',start);$('about-open').onclick=()=>$('about-dialog').showModal();$('about-drive').onclick=()=>{$('about-dialog').close();start();};
  document.querySelectorAll('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
  document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>switchPanel(b.dataset.panel));
  document.querySelectorAll('[data-cycle]').forEach(b=>b.onclick=()=>{const [type,n]=b.dataset.cycle.split(':');cycle(type,Number(n));});
  document.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{config.paint=b.dataset.color;bodyMaterial.color.set(config.paint);if(config.vehicle===2)lbxPaint.color.set(config.paint);document.querySelectorAll('[data-color]').forEach(p=>p.setAttribute('aria-pressed',String(p===b)));save();});
  $('autodrive').onclick=toggleAuto;$('wheelie-toggle').onclick=()=>{toggleWheelie();$('world').focus();};$('camera').onclick=()=>cycle('camera',1);$('reset-car').onclick=()=>resetCar();$('resume').onclick=()=>togglePause(false);$('sound').onclick=toggleSound;
  $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Fullscreen is unavailable in this browser');}};
  $('settings').onclick=()=>{$('settings-dialog').showModal();keys.clear();};
  document.querySelectorAll('[data-settings-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-settings-tab]').forEach(t=>t.classList.toggle('active',t===b));for(const tab of ['gameplay','graphics','controls'])$(`settings-${tab}`).hidden=tab!==b.dataset.settingsTab;});
  $('speed-limit').addEventListener('focus',()=>keys.clear());
  const changeCap=()=>{const cap=parseSpeedLimit($('speed-limit').value);if(cap===null){$('speed-limit').setAttribute('aria-invalid','true');$('speed-help').textContent='Enter a number greater than 0, or inf for unlimited.';return;}
    config.speedLimit=cap===Infinity?'inf':String(cap);$('speed-limit').value=config.speedLimit;$('speed-limit').removeAttribute('aria-invalid');$('speed-help').textContent='Enter a speed in km/h, or inf for unlimited.';physics.control(player,{},cap);physics.enforceLimiter(player);city.applyOptions(player.body.position);save();};
  $('speed-limit').addEventListener('change',changeCap);$('speed-limit').addEventListener('keydown',e=>{if(e.key==='Enter'){changeCap();e.target.blur();$('world').focus();}});
  for(const name of ['traffic','pedestrians','police'])$(name+'-toggle').onchange=e=>{config[name]=e.target.checked;city.applyOptions(player.body.position);if(city.active)city.update(player.body.position);save();e.target.blur();$('world').focus();};
  $('units').onchange=e=>{config.units=e.target.value;updateUI();updateStats();save();};$('drive-side').onchange=e=>{config.side=Number(e.target.value);save();};$('quality').onchange=e=>{config.quality=Number(e.target.value);renderer.setPixelRatio(Math.min(devicePixelRatio,config.quality));rebuildWorld();resize();save();};$('volume').oninput=e=>{config.volume=Number(e.target.value);save();};$('show-ui').onchange=e=>document.body.classList.toggle('ui-hidden',!e.target.checked);
  $('restart').onclick=()=>{resetCar(true);$('settings-dialog').close();};$('return-title').onclick=()=>{$('settings-dialog').close();state.started=false;state.speed=0;state.auto=false;$('hud').hidden=true;$('splash').hidden=false;document.body.classList.add('title');applyPalette(true);};
  $('reset-settings').onclick=()=>{Object.assign(config,defaults);state.auto=false;$('autodrive').setAttribute('aria-pressed','false');resetCar(true);buildCar();applyPalette();rebuildWorld();updateUI();save();toast('Settings restored');};
  $('random-seed').onclick=()=>{$('seed').value=Math.floor(Math.random()*4294967295).toString(16).padStart(8,'0');};
  $('generate').onclick=()=>{config.seed=$('seed').value.trim()||'b2005b5b';state.s=0;state.lateral=config.side*1.9;state.heading=0;rebuildWorld();resetCar(true,false);updateUI();save();toast('A new world awaits');};$('seed').addEventListener('keydown',e=>{if(e.key==='Enter')$('generate').click();});
  $('new-scene').onclick=()=>{cycle('season',1);toast(lists.season[config.season].toLowerCase());};
  window.addEventListener('keydown',e=>{
    if(e.target.matches('input,select,textarea')||document.querySelector('dialog[open]'))return;
    if(!state.started){if(e.code==='Enter'){e.preventDefault();start();}return;}
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab'].includes(e.code)&&e.code!=='Tab')e.preventDefault();
    keys.add(e.code);if(e.repeat)return;
    const actions={KeyF:toggleAuto,KeyZ:toggleWheelie,KeyC:()=>cycle('camera',1),KeyR:()=>resetCar(),KeyQ:()=>cycle('season',-1),KeyE:()=>cycle('season',1),KeyP:togglePause,Escape:togglePause,KeyM:toggleSound,KeyH:()=>{document.body.classList.toggle('ui-hidden');$('show-ui').checked=!document.body.classList.contains('ui-hidden');}};
    if(actions[e.code])actions[e.code]();
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear();});window.addEventListener('resize',resize);
  document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(b.dataset.key);});
  $('world').addEventListener('webglcontextlost',e=>{e.preventDefault();state.paused=true;toast('Graphics interrupted — reload to resume');});
  $('world').addEventListener('pointerdown',()=>{if(document.body.classList.contains('ui-hidden')){document.body.classList.remove('ui-hidden');$('show-ui').checked=true;}});
}

// Read-only telemetry for checking gameplay in a browser without simulating hidden input.
Object.defineProperty(window,'drivingState',{get:()=>({...state,config:{...config},chunks:chunks.size,drawCalls:renderer?.info.render.calls,triangles:renderer?.info.render.triangles,physics:physics.snapshot(),city:city?.snapshot(),carPosition:car?.position.toArray(),cameraPosition:camera?.position.toArray()})});
(async()=>{try{bind();await setup();}catch(error){console.error(error);$('error-message').textContent=error.message;$('error').hidden=false;}})();
