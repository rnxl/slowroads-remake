import * as T from './vendor/three.module.js';
import {CITY_BLOCK as B,policeEligible} from './driving-physics.js';
import {drivingInput,chaseWaypoint,PursuitRules} from './traffic-ai.js';
import {makeRoadster,makeCybertruck} from './fleet-models.js';

const clamp=T.MathUtils.clamp,UP=new T.Vector3(0,1,0),dummy=new T.Object3D();
function random(x,z,seed=7){let n=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^seed;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296;}
function texture(draw){const c=document.createElement('canvas');c.width=c.height=512;draw(c.getContext('2d'));const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;}
function bake(group){
  const batches=new Map();
  for(const m of [...group.children]){if(!m.isMesh)continue;m.updateMatrix();const g0=m.geometry.clone().applyMatrix4(m.matrix),g=g0.index?g0.toNonIndexed():g0;if(g!==g0)g0.dispose();let b=batches.get(m.material);if(!b){b={p:[],n:[],u:[]};batches.set(m.material,b);}for(const x of g.attributes.position.array)b.p.push(x);for(const x of g.attributes.normal.array)b.n.push(x);if(g.attributes.uv)for(const x of g.attributes.uv.array)b.u.push(x);g.dispose();m.geometry.dispose();group.remove(m);}
  for(const[material,b]of batches){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));if(b.u.length)g.setAttribute('uv',new T.Float32BufferAttribute(b.u,2));g.computeBoundingSphere();const m=new T.Mesh(g,material);m.castShadow=m.receiveShadow=true;group.add(m);}
}
function box(group,w,h,d,mat,x,y,z){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);group.add(m);return m;}
function pole(group,a,b,r,mat){const av=new T.Vector3(...a),bv=new T.Vector3(...b),m=new T.Mesh(new T.CylinderGeometry(r,r,av.distanceTo(bv),6),mat);m.position.copy(av).add(bv).multiplyScalar(.5);m.quaternion.setFromUnitVectors(UP,bv.sub(av).normalize());group.add(m);}
function dispose(group){group.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();});group.removeFromParent();}

export function syncVehicle(model,handle){
  const {body,vehicle,spec}=handle,root=model.group;
  root.position.copy(body.position);root.quaternion.copy(body.quaternion);root.position.add(new T.Vector3(0,-spec.cg,0).applyQuaternion(root.quaternion));root.updateMatrixWorld(true);
  for(let i=0;i<model.wheels.length;i++){
    const index=model.wheelMap?.[i]??i,info=vehicle.wheelInfos[index],w=model.wheels[i];
    // Rendering must not call Cannon's updateWheelTransform: it clears tire
    // contact flags. Derive the visual pose without mutating the simulation.
    const position=new T.Vector3().copy(info.chassisConnectionPointLocal).addScaledVector(info.directionLocal,info.suspensionLength).applyQuaternion(root.quaternion).add(body.position);
    const steering=new T.Quaternion().setFromAxisAngle(new T.Vector3(-info.directionLocal.x,-info.directionLocal.y,-info.directionLocal.z),info.steering);
    const rolling=new T.Quaternion().setFromAxisAngle(new T.Vector3().copy(info.axleLocal),info.rotation);
    const rotation=new T.Quaternion().copy(body.quaternion).multiply(steering).multiply(rolling),parentRotation=new T.Quaternion();
    w.position.copy(w.parent.worldToLocal(position));w.parent.getWorldQuaternion(parentRotation);w.quaternion.copy(parentRotation.invert()).multiply(rotation);
  }
}

export class CityWorld{
  constructor(scene,physics,surfaces,config,forestGeometry){
    this.scene=scene;this.physics=physics;this.config=config;this.tiles=new Map();this.traffic=[];this.cops=[];this.peds=[];this.rules=new PursuitRules();this.active=false;this.seed=7;this.time=0;this.lastCenter='';this.spawnClock=0;
    this.forestGeometry=forestGeometry;
    const concrete=texture(c=>{c.fillStyle='#a5a69f';c.fillRect(0,0,512,512);c.strokeStyle='#5e666760';c.lineWidth=3;for(let i=0;i<=512;i+=64){c.beginPath();c.moveTo(i,0);c.lineTo(i,512);c.stroke();c.beginPath();c.moveTo(0,i);c.lineTo(512,i);c.stroke();}for(let i=0;i<12000;i++){const g=120+random(i,1)*100;c.fillStyle=`rgb(${g},${g},${g})`;c.fillRect(random(i,2)*512,random(i,3)*512,1,1);}});
    const windowMap=texture(c=>{c.fillStyle='#a6a59a';c.fillRect(0,0,512,512);for(let y=0;y<8;y++)for(let x=0;x<8;x++){const lit=random(x,y)>.63;c.fillStyle=lit?'#a9b6b3':'#435c68';c.fillRect(x*64+12,y*64+9,38,43);c.fillStyle='#263c49';c.fillRect(x*64+14,y*64+11,34,3);c.fillStyle='#b2c7c655';c.fillRect(x*64+16,y*64+14,9,34);c.fillStyle='#747f80';c.fillRect(x*64+30,y*64+9,2,43);c.fillRect(x*64+10,y*64+52,42,4);}});
    const emissive=texture(c=>{c.fillStyle='#000';c.fillRect(0,0,512,512);for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(random(x,y)>.63){c.fillStyle='#e8b776';c.fillRect(x*64+14,y*64+11,34,39);}});
    this.m={road:new T.MeshStandardMaterial({map:surfaces.asphalt,normalMap:surfaces.asphaltNormal,normalScale:new T.Vector2(.4,.4),roughnessMap:surfaces.asphaltRoughness,roughness:.88,color:0x656d72}),paving:new T.MeshStandardMaterial({map:concrete,roughness:.94}),white:new T.MeshStandardMaterial({color:0xe6e2cf,roughness:.8}),yellow:new T.MeshStandardMaterial({color:0xd8a753,roughness:.8}),dark:new T.MeshStandardMaterial({color:0x283238,metalness:.55,roughness:.45}),roof:new T.MeshStandardMaterial({color:0x555f63,roughness:.9}),glass:new T.MeshPhysicalMaterial({color:0x253f4c,metalness:.25,roughness:.08,side:T.DoubleSide,clearcoat:1,envMapIntensity:1.5}),green:new T.MeshStandardMaterial({color:0x657b51,roughness:1}),trunk:new T.MeshStandardMaterial({color:0x675447,roughness:.95}),leaf:new T.MeshStandardMaterial({color:0x507049,roughness:.9}),lamp:new T.MeshStandardMaterial({color:0xf3dfb1,emissive:0xffd89d,emissiveIntensity:.3})};
    this.facades=[0xd0c5af,0x9baeb0,0xbc9d85,0xb8b7ae].map(color=>new T.MeshStandardMaterial({color,map:windowMap,emissiveMap:emissive,emissive:0xffce9d,emissiveIntensity:0,roughness:.7,metalness:.08}));
    if(forestGeometry){this.m.leaf.map=surfaces.leaves;this.m.leaf.alphaTest=.38;this.m.leaf.side=T.DoubleSide;this.m.trunk.map=surfaces.bark;}
    this.signs=['MARKET','EASTSIDE COFFEE','NORTH GARAGE','CITY PHARMACY'].map((s,i)=>new T.MeshStandardMaterial({map:texture(c=>{c.fillStyle=['#28493e','#8b5140','#354b63','#656746'][i];c.fillRect(0,0,512,512);c.strokeStyle='#ffffff66';c.strokeRect(18,195,476,120);c.fillStyle='#f0e6cf';c.font=`bold ${s.length>12?34:48}px sans-serif`;c.textAlign='center';c.fillText(s,256,274);}),roughness:.7}));
    this.pedMeshes=[];const skin=new T.MeshStandardMaterial({color:0xbb896a,roughness:.8}),shirt=new T.MeshStandardMaterial({color:0xffffff,roughness:.9}),pants=new T.MeshStandardMaterial({color:0x293c4b,roughness:.95});
    for(const[g,m]of [[new T.SphereGeometry(.15,10,8),skin],[new T.BoxGeometry(.38,.52,.24),shirt],[new T.BoxGeometry(.14,.45,.16),pants],[new T.BoxGeometry(.14,.45,.16),pants],[new T.BoxGeometry(.10,.45,.12),skin],[new T.BoxGeometry(.10,.45,.12),skin]]){const mesh=new T.InstancedMesh(g,m,36);mesh.castShadow=true;mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);this.pedMeshes.push(mesh);}
  }
  activate(seed){this.clear();this.active=true;this.seed=seed;this.physics.addPlane();this.lastCenter='';}
  clear(){for(const[k,t]of this.tiles){dispose(t);this.physics.removeStaticGroup('city:'+k);}this.tiles.clear();for(const car of [...this.traffic,...this.cops])this.removeCar(car);this.traffic=[];this.cops=[];for(const p of this.peds)this.physics.removePedestrian(p.physical);this.peds=[];this.pedMeshes.forEach(m=>m.count=0);this.physics.removePlane();this.rules.reset();this.active=false;}
  buildTile(ix,iz){
    const g=new T.Group(),x=ix*B,z=iz*B,m=this.m,bodies=[],r=(n)=>random(ix*111+n,iz*17,this.seed);
    const road=box(g,B,.04,B,m.road,x+B/2,-.04,z+B/2);const uv=road.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*32,uv.getY(i)*32);
    box(g,136,.18,136,m.paving,x+80,.065,z+80);bodies.push([x+80,.065,z+80,136,.18,136,'sidewalk']);
    // Four lanes, broken separators and pedestrian crossings at every junction.
    for(let s=20;s<150;s+=12){box(g,.12,.02,5,m.white,x+6,.005,z+s);box(g,5,.02,.12,m.white,x+s,.005,z+6);}
    for(const a of [-.16,.16]){box(g,.10,.02,136,m.yellow,x+a,.008,z+80);box(g,136,.02,.10,m.yellow,x+80,.008,z+a);}
    for(let a=-9;a<=9;a+=2.6){box(g,1.5,.025,3.5,m.white,x+a,.009,z+9);box(g,3.5,.025,1.5,m.white,x+9,.009,z+a);}
    const park=r(3)>.72;
    for(let dx=0;dx<3;dx++)for(let dz=0;dz<3;dz++){
      const n=dx*3+dz,cx=x+36+dx*44,cz=z+36+dz*44;
      if(park&&dx===1&&dz===1){box(g,39,.12,39,m.green,cx,.2,cz);continue;}
      const w=26+r(n+10)*11,d=26+r(n+20)*11,h=8+Math.pow(r(n+30),1.4)*69,facade=this.facades[Math.floor(r(n+40)*4)];
      const building=box(g,w,h,d,facade,cx,h/2+.16,cz),u=building.geometry.attributes.uv;
      for(let j=0;j<u.count;j++)u.setXY(j,u.getX(j)*w/28,u.getY(j)*h/28);
      bodies.push([cx,h/2+.16,cz,w,h,d,'building']);box(g,w+.4,.35,d+.4,m.roof,cx,h+.3,cz);box(g,w*.28,1.4,d*.25,m.dark,cx+3,h+1,cz-3);
      if(h>28){box(g,w*.65,.8,d*.7,facade,cx,h+.8,cz);pole(g,[cx,h,cz],[cx,h+5,cz],.07,m.dark);}
      if(dz===0){box(g,w,.9,.15,this.signs[(ix+iz+n+400)%4],cx,3.7,cz+d/2+.11);box(g,w,.14,2.2,m.dark,cx,3.1,cz+d/2+.9);box(g,w*.85,2.3,.10,m.glass,cx,1.5,cz+d/2+.14);}
    }
    for(const [cx,cz]of [[x+15,z+18],[x+145,z+18],[x+15,z+142],[x+145,z+142]]){
      pole(g,[cx,.16,cz],[cx,8.2,cz],.10,m.dark);pole(g,[cx,8.2,cz],[cx-3.5,8.2,cz],.09,m.dark);box(g,1.4,.16,.45,m.lamp,cx-3.2,8.1,cz);
      box(g,.7,.55,.35,m.dark,cx,4,cz);box(g,.18,.18,.02,m.lamp,cx,4.1,cz+.19);
    }
    for(let i=0;i<8;i++){
      const cx=x+(i<4?17:143),cz=z+30+(i%4)*32;
      if(this.forestGeometry){for(const [geometry,material]of [[this.forestGeometry.leaf,m.leaf],[this.forestGeometry.leafTrunk,m.trunk]]){const tree=new T.Mesh(geometry.clone(),material);tree.position.set(cx,.2,cz);tree.scale.set(7,8,7);tree.rotation.y=r(i+120)*Math.PI*2;g.add(tree);}}
      else{pole(g,[cx,.2,cz],[cx,3.6,cz],.16,m.trunk);const tree=new T.Mesh(new T.IcosahedronGeometry(1,1),m.leaf);tree.position.set(cx,5,cz);tree.scale.set(2.4,3.2,2.4);g.add(tree);}
      box(g,2.2,.1,.6,m.trunk,cx+2,.65,cz);for(const a of [-.75,.75])box(g,.1,.6,.55,m.dark,cx+2+a,.3,cz);
    }
    bake(g);g.userData.tile=[ix,iz];this.scene.add(g);this.physics.setStaticGroup(`city:${ix},${iz}`,bodies);return g;
  }
  update(position){
    if(!this.active)return;const ix=Math.floor(position.x/B),iz=Math.floor(position.z/B),center=`${ix},${iz}`;
    if(center!==this.lastCenter){this.lastCenter=center;for(const[k,t]of this.tiles){const[a,b]=t.userData.tile;if(Math.abs(a-ix)>2||Math.abs(b-iz)>2){dispose(t);this.physics.removeStaticGroup('city:'+k);this.tiles.delete(k);}}
      for(let a=ix-2;a<=ix+2;a++)for(let b=iz-2;b<=iz+2;b++){const k=`${a},${b}`;if(!this.tiles.has(k))this.tiles.set(k,this.buildTile(a,b));}}
    this.applyOptions(position);
    this.traffic=this.traffic.filter(c=>{if(c.handle.body.position.distanceTo(position)>520){this.removeCar(c);return false;}return true;});
    if(this.config.traffic)while(this.traffic.length<14)this.spawnTraffic(position,this.traffic.length);
    for(const p of this.peds)if(p.physical.body.position.distanceTo(position)>380)this.placePed(p,position);
  }
  makeCar(police=false,color=0x687e89,kind=0){
    const shell=new T.MeshPhysicalMaterial({color:police?0xe9eae5:kind===3?0xb8bec0:color,roughness:kind===3?.34:.20,metalness:kind===3?.96:.28,clearcoat:kind===3?.18:1,clearcoatRoughness:.055,envMapIntensity:1.4});
    const model=kind===3?makeCybertruck(shell,this.m.glass,{detail:0}):makeRoadster(shell,this.m.glass,{detail:0,police}),g=model.group,dark=this.m.dark;
    let red,blue;
    if(police){
      red=new T.MeshStandardMaterial({color:0xe83935,emissive:0xff1717,emissiveIntensity:2});blue=new T.MeshStandardMaterial({color:0x2689ee,emissive:0x087cff,emissiveIntensity:2});box(g,.47,.10,.26,red,-.28,1.41,-.25);box(g,.47,.10,.26,blue,.28,1.41,-.25);
      box(g,1.85,.16,1.65,dark,0,.53,-.05);
      const map=texture(c=>{c.fillStyle='#162329';c.fillRect(0,0,512,512);c.fillStyle='#eee';c.font='bold 76px sans-serif';c.textAlign='center';c.fillText('POLICE',256,280);});const mat=new T.MeshStandardMaterial({map,roughness:.5});
      for(const side of [-1,1]){const plate=new T.Mesh(new T.PlaneGeometry(1.1,.21),mat);plate.rotation.y=side*Math.PI/2;plate.position.set(side*.947,.59,-.1);g.add(plate);}
    }
    this.scene.add(g);return {...model,red,blue};
  }
  removeCar(c){this.physics.removeVehicle(c.handle);const shared=new Set([...Object.values(this.m),...this.facades,...this.signs]),owned=new Set();c.model.group.traverse(o=>{if(o.material&&!shared.has(o.material)&&!o.material.userData.shared)owned.add(o.material);});dispose(c.model.group);for(const material of owned){material.map?.dispose();material.dispose();}}
  spawnTraffic(p,i){
    const horizontal=i%3===0,direction=i%2?-1:1,line=(horizontal?Math.round(p.z/B):Math.round(p.x/B))*B+(i%3-1)*B;
    const along=(horizontal?p.x:p.z)+(i-5)*31+65;
    const pos=horizontal?{x:along,y:1,z:line-direction*3}:{x:line+direction*3,y:1,z:along};
    if(Math.hypot(pos.x-p.x,pos.z-p.z)<22){if(horizontal)pos.x+=55;else pos.z+=55;}
    const yaw=horizontal?direction*Math.PI/2:direction===1?0:Math.PI,kind=i%5===4?3:0,model=this.makeCar(false,new T.Color().setHSL(random(i,9,this.seed),.50,.28+random(i,11)*.22),kind);
    const handle=this.physics.createVehicle(kind,pos,yaw,'traffic');handle.body.velocity.set(Math.sin(yaw)*9,0,Math.cos(yaw)*9);this.traffic.push({handle,model,horizontal,direction,line,speed:11+random(i,11)*7});
  }
  spawnCops(p){
    const yaw=this.physics.yaw(this.physics.player),fx=Math.sin(yaw),fz=Math.cos(yaw);
    for(let i=0;i<3;i++){const pos={x:p.x-fx*(42+i*17)+(i%2?3:-3)*fz,y:1,z:p.z-fz*(42+i*17)-(i%2?3:-3)*fx};
      // Spawn on the nearest road rather than inside a block.
      const gx=Math.round(pos.x/B)*B,gz=Math.round(pos.z/B)*B;if(Math.abs(pos.x-gx)<Math.abs(pos.z-gz))pos.x=gx+3;else pos.z=gz+3;
      const model=this.makeCar(true),handle=this.physics.createVehicle(0,pos,yaw,'police');handle.spec.accel=9.2;handle.body.velocity.set(fx*26,0,fz*26);this.cops.push({model,handle});}
  }
  applyOptions(p){
    if(!this.active)return;
    if(!this.config.traffic&&this.traffic.length){this.traffic.forEach(c=>this.removeCar(c));this.traffic=[];}
    if(!this.config.pedestrians&&this.peds.length){this.peds.forEach(a=>this.physics.removePedestrian(a.physical));this.peds=[];this.pedMeshes.forEach(m=>m.count=0);}
    if(this.config.pedestrians&&!this.peds.length)for(let i=0;i<30;i++){const ped={physical:this.physics.addPedestrian(0,0),index:i,phase:random(i,1)*10};this.peds.push(ped);this.placePed(ped,p);}
    if(!policeEligible(Number.isFinite(Number(this.config.speedLimit))?Number(this.config.speedLimit):Infinity,this.config.police)&&this.cops.length){this.cops.forEach(c=>this.removeCar(c));this.cops=[];this.rules.clear();}
  }
  placePed(p,origin){
    const i=p.index,ix=Math.round(origin.x/B)+(i%3-1),iz=Math.round(origin.z/B)+(Math.floor(i/3)%3-1),cross=i%5===0;
    p.horizontal=i%2===0;p.cross=cross;p.origin={x:ix*B+(p.horizontal?20+random(i,4)*110:cross?9:14.5),z:iz*B+(p.horizontal?cross?9:14.5:20+random(i,5)*110)};
    p.direction=i%3?1:-1;p.physical.body.position.set(p.origin.x,1.05,p.origin.z);p.physical.body.velocity.setZero();p.physical.body.quaternion.set(0,0,0,1);p.physical.body.angularVelocity.setZero();p.physical.knocked=0;p.physical.body.aabbNeedsUpdate=true;
  }
  beforeStep(dt,player,limit){
    if(!this.active)return;this.time+=dt;const p=player.body.position,speed=this.physics.planarSpeed(player)*3.6;
    const nearest=this.cops.length?Math.min(...this.cops.map(c=>Math.hypot(c.handle.body.position.x-p.x,c.handle.body.position.z-p.z))):Infinity;
    const previous=this.rules.state;this.rules.update(dt,{speed,limit,enabled:this.config.police,nearest});
    if(this.rules.state==='chasing'&&previous!=='chasing'&&!this.cops.length)this.spawnCops(p);
    if((this.rules.state==='escaped'||this.rules.state==='standby')&&this.cops.length){this.cops.forEach(c=>this.removeCar(c));this.cops=[];}
    for(const c of this.traffic){
      const b=c.handle.body,pos=b.position,dir=c.direction;
      // Left-hand lanes: +Z uses +X, +X uses -Z.
      let target=c.horizontal?{x:pos.x+dir*24,z:c.line-dir*3}:{x:c.line+dir*3,z:pos.z+dir*24};
      const yaw=this.physics.yaw(c.handle),v=this.physics.speed(c.handle),f={x:Math.sin(yaw),z:Math.cos(yaw)};let wanted=c.speed;
      for(const other of [...this.traffic,...this.cops,{handle:player}]){if(other===c)continue;const d=other.handle.body.position,dx=d.x-pos.x,dz=d.z-pos.z,forward=dx*f.x+dz*f.z,side=Math.abs(dx*f.z-dz*f.x);if(forward>0&&forward<18&&side<2.8)wanted=Math.min(wanted,Math.max(0,(forward-5)*.7));}
      const input=drivingInput(pos,yaw,v,target,wanted);this.physics.control(c.handle,input,90);
    }
    for(const c of this.cops){const b=c.handle.body,target={x:p.x+player.body.velocity.x*.55,z:p.z+player.body.velocity.z*.55},waypoint=chaseWaypoint(b.position,target),distance=Math.hypot(p.x-b.position.x,p.z-b.position.z),wanted=this.rules.state==='busted'?0:clamp(speed/3.6+11,23,84);
      const input=drivingInput(b.position,this.physics.yaw(c.handle),this.physics.speed(c.handle),waypoint,distance<12?Math.max(0,speed/3.6-4):wanted);input.boost=distance>50;
      this.physics.control(c.handle,input,310);
    }
    for(const ped of this.peds){const physical=ped.physical,b=physical.body;physical.knocked=Math.max(0,physical.knocked-dt);if(physical.knocked>0)continue;
      if(b.position.y<.45){b.position.y=1.04;b.quaternion.set(0,0,0,1);b.angularVelocity.setZero();}
      const side=ped.horizontal?'z':'x',axis=ped.horizontal?'x':'z',range=ped.cross?25:48;
      if(Math.abs(b.position[axis]-ped.origin[axis])>range)ped.direction*=-1;
      const desired=ped.direction*(ped.cross?1.5:1.05);b.force[axis]+=(desired-b.velocity[axis])*75*12;b.force[side]+=(ped.origin[side]-b.position[side])*75*4-b.velocity[side]*75*4;
      const up=b.quaternion.vmult({x:0,y:1,z:0});b.torque.x-=up.z*75*40+b.angularVelocity.x*300;b.torque.z+=up.x*75*40-b.angularVelocity.z*300;
    }
  }
  render(){
    if(!this.active)return;for(const c of [...this.traffic,...this.cops])syncVehicle(c.model,c.handle);
    const night=this.config.time===2;this.facades.forEach(m=>m.emissiveIntensity=night?1.25:0);this.m.lamp.emissiveIntensity=night?2.4:.15;
    for(const c of this.cops){const flash=Math.sin(this.time*14)>0;c.model.red.emissiveIntensity=flash?5:.15;c.model.blue.emissiveIntensity=flash?.15:5;}
    const offsets=[[0,.57,0],[0,.04,0],[-.11,-.48,0],[.11,-.48,0],[-.25,.02,0],[.25,.02,0]];
    for(let j=0;j<this.pedMeshes.length;j++){const mesh=this.pedMeshes[j];mesh.count=this.peds.length;for(let i=0;i<this.peds.length;i++){const p=this.peds[i],b=p.physical.body;dummy.position.set(...offsets[j]);if(j>=2&&p.physical.knocked===0){const swing=Math.sin(this.time*5+p.phase)*(j%2?1:-1)*.27;dummy.position.z+=swing*.25;dummy.rotation.set(swing,0,0);}else dummy.rotation.set(0,0,0);dummy.position.applyQuaternion(new T.Quaternion().copy(b.quaternion)).add(b.position);dummy.quaternion.premultiply(new T.Quaternion().copy(b.quaternion));dummy.scale.set(1,1,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(j===1)mesh.setColorAt(i,new T.Color().setHSL(random(i,13),.28,.35));}mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
  }
  snapshot(){return{active:this.active,tiles:this.tiles.size,traffic:this.traffic.length,police:this.cops.length,pedestrians:this.peds.length,pursuit:this.rules.state,escapeSeconds:this.rules.escape,arrestSeconds:this.rules.arrest,pursuitsStarted:this.rules.starts,nearestPolice:this.cops.length?Math.min(...this.cops.map(c=>c.handle.body.position.distanceTo(this.physics.player.body.position))):null,pedestrianImpacts:this.peds.reduce((s,p)=>s+p.physical.hitCount,0)};}
}
