import * as CANNON from './vendor/cannon-es.js';
import {steeringLock} from './steering.js';
import {createWheelieState,applyWheelieAssist} from './wheelie.js';
import {createBikeBalance,applyBikeBalance} from './bike-balance.js';
import {applyCarStability} from './vehicle-assists.js';
import {vehicleSpec} from './vehicle-specs.js';

export const FIXED_STEP=1/120;
export const CITY_BLOCK=160;
export const PURSUIT_THRESHOLD=120;
export function parseSpeedLimit(value){
  const text=String(value).trim().toLowerCase();
  if(text==='inf'||text==='infinity'||text==='∞')return Infinity;
  if(!/^(?:\d+\.?\d*|\.\d+)$/.test(text))return null;
  const number=Number(text);return Number.isFinite(number)&&number>0?number:null;
}
export function policeEligible(limit,enabled=true){return enabled&&limit>=180;}
export function shouldStartPursuit(speedKmh,limit,enabled=true){return policeEligible(limit,enabled)&&speedKmh>=PURSUIT_THRESHOLD;}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vec=(x=0,y=0,z=0)=>new CANNON.Vec3(x,y,z);
const LOCAL_FORWARD=vec(0,0,1),LOCAL_UP=vec(0,1,0);

export class DrivingPhysics{
  constructor(){
    this.world=new CANNON.World({gravity:vec(0,-9.81,0),allowSleep:true});
    this.world.broadphase=new CANNON.SAPBroadphase(this.world);
    this.world.solver.iterations=12;this.world.solver.tolerance=1e-7;
    this.world.defaultContactMaterial.friction=.55;
    this.world.defaultContactMaterial.restitution=.025;
    this.world.defaultContactMaterial.contactEquationStiffness=1e8;
    this.world.defaultContactMaterial.contactEquationRelaxation=4;
    this.surface=new CANNON.Material('ground');this.chassis=new CANNON.Material('chassis');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.surface,this.chassis,{friction:.5,restitution:.02}));
    // Character locomotion supplies its own horizontal damping and active force.
    this.walking=new CANNON.Material('walking');this.world.addContactMaterial(new CANNON.ContactMaterial(this.surface,this.walking,{friction:0,restitution:.02}));
    this.vehicles=new Set();this.statics=new Map();this.pedestrians=new Set();this.player=null;this.elapsed=0;this.accumulator=0;this.contacts=0;
    this.world.addEventListener('postStep',()=>{for(const handle of this.vehicles)this.enforceLimiter(handle);});
  }
  addPlane(){const body=new CANNON.Body({mass:0,material:this.surface,shape:new CANNON.Plane()});body.quaternion.setFromEuler(-Math.PI/2,0,0);body.position.y=-.025;body.aabbNeedsUpdate=true;body.updateAABB();body.userData={kind:'ground'};this.world.addBody(body);this.plane=body;return body;}
  removePlane(){if(this.plane){this.world.removeBody(this.plane);this.plane=null;}}
  addBox(x,y,z,w,h,d,kind='building'){
    const body=new CANNON.Body({mass:0,material:this.surface,shape:new CANNON.Box(vec(w/2,h/2,d/2)),position:vec(x,y,z)});body.userData={kind};this.world.addBody(body);return body;
  }
  setStaticGroup(key,definitions){this.removeStaticGroup(key);const bodies=definitions.map(b=>this.addBox(...b));this.statics.set(key,bodies);return bodies;}
  removeStaticGroup(key){for(const body of this.statics.get(key)||[])this.world.removeBody(body);this.statics.delete(key);}
  addHeightfield(key,minX,maxZ,heights,spacing){
    this.removeStaticGroup(key);
    const shape=new CANNON.Heightfield(heights,{elementSize:spacing});
    const body=new CANNON.Body({mass:0,material:this.surface,shape,position:vec(minX,0,maxZ)});
    body.quaternion.setFromEuler(-Math.PI/2,0,0);body.aabbNeedsUpdate=true;body.updateAABB();body.userData={kind:'ground'};this.world.addBody(body);this.statics.set(key,[body]);return body;
  }
  clearStatics(){for(const key of [...this.statics.keys()])this.removeStaticGroup(key);}
  createVehicle(kind=0,position={x:3,y:1,z:30},yaw=0,tag='player'){
    const bike=kind===2,coach=kind===1;
    const spec=vehicleSpec(kind);
    const body=new CANNON.Body({mass:spec.mass,material:this.chassis,linearDamping:.003,angularDamping:bike?.32:.40,allowSleep:false});
    if(bike){body.addShape(new CANNON.Box(vec(.12,.24,.43)),vec(0,0,0));body.addShape(new CANNON.Box(vec(.15,.27,.14)),vec(0,.48,-.12));body.addShape(new CANNON.Sphere(.17),vec(0,.84,-.13));}
    else if(coach)body.addShape(new CANNON.Box(vec(1.31,2.15,7.1)),vec(0,1.0,0));
    else if(kind===3){body.addShape(new CANNON.Box(vec(.99,.38,2.8)),vec(0,-.04,-.14));body.addShape(new CANNON.Box(vec(.83,.29,1.16)),vec(0,.60,.20));}
    else{body.addShape(new CANNON.Box(vec(.96,.25,2.24)),vec(0,-.08,0));body.addShape(new CANNON.Box(vec(.72,.17,1.10)),vec(0,.40,-.10));}
    body.position.set(position.x,position.y,position.z);body.quaternion.setFromAxisAngle(LOCAL_UP,yaw);body.aabbNeedsUpdate=true;body.userData={kind:tag};
    const vehicle=new CANNON.RaycastVehicle({chassisBody:body,indexRightAxis:0,indexUpAxis:1,indexForwardAxis:2});
    const base={radius:spec.radius,directionLocal:vec(0,-1,0),axleLocal:vec(-1,0,0),suspensionStiffness:bike?48:coach?32:40,suspensionRestLength:spec.rest,frictionSlip:bike?2.1:1.6,dampingRelaxation:bike?3.4:6.3,dampingCompression:bike?4.5:6.8,maxSuspensionForce:spec.mass*25,rollInfluence:bike?.65:.18,maxSuspensionTravel:bike?.20:.22,customSlidingRotationalSpeed:-30,useCustomSlidingRotationalSpeed:true};
    if(bike){for(const z of spec.axles)vehicle.addWheel({...base,chassisConnectionPointLocal:vec(0,spec.mount,z),isFrontWheel:z>0});}
    else for(const z of spec.axles)for(const side of [-1,1])vehicle.addWheel({...base,chassisConnectionPointLocal:vec(side*spec.track/2,spec.mount,z),isFrontWheel:z===spec.axles[0]});
    vehicle.addToWorld(this.world);
    const handle={body,vehicle,spec,kind,tag,input:{throttle:0,brake:0,steer:0,handbrake:false,boost:false,wheelie:false},wheelie:createWheelieState(),balance:createBikeBalance(),limit:Infinity,steering:0,lastImpact:0,maxImpact:0,collisions:0,grounded:0,crashed:false};
    body.addEventListener('collide',e=>{const impact=Math.abs(e.contact.getImpactVelocityAlongNormal());if(impact>1.5){handle.lastImpact=impact;handle.maxImpact=Math.max(handle.maxImpact,impact);handle.collisions++;this.contacts++;}if(bike&&impact>12)handle.crashed=true;});
    this.vehicles.add(handle);if(tag==='player')this.player=handle;
    return handle;
  }
  removeVehicle(handle){if(!handle)return;handle.vehicle.removeFromWorld(this.world);this.vehicles.delete(handle);if(this.player===handle)this.player=null;}
  resetVehicle(handle,x,y,z,yaw=0){
    const b=handle.body;b.position.set(x,y,z);b.previousPosition.copy(b.position);b.interpolatedPosition.copy(b.position);b.quaternion.setFromAxisAngle(LOCAL_UP,yaw);b.previousQuaternion.copy(b.quaternion);b.interpolatedQuaternion.copy(b.quaternion);b.velocity.setZero();b.angularVelocity.setZero();b.force.setZero();b.torque.setZero();b.aabbNeedsUpdate=true;b.wakeUp();handle.steering=0;handle.crashed=false;handle.lastImpact=0;
    for(const wheel of handle.vehicle.wheelInfos){wheel.rotation=0;wheel.deltaRotation=0;wheel.suspensionLength=handle.spec.rest;wheel.isInContact=false;wheel.raycastResult.reset();}
    handle.wheelie=createWheelieState();handle.input.wheelie=false;
    handle.balance=createBikeBalance();
    handle.autoHold=false;handle.holdAnchor=null;
  }
  speed(handle){return handle.body.velocity.dot(handle.body.quaternion.vmult(LOCAL_FORWARD));}
  planarSpeed(handle){return Math.hypot(handle.body.velocity.x,handle.body.velocity.z);}
  yaw(handle){const f=handle.body.quaternion.vmult(LOCAL_FORWARD);return Math.atan2(f.x,f.z);}
  control(handle,input,limit=Infinity){handle.input={...handle.input,...input};handle.limit=limit;}
  applyControls(handle,dt){
    const {body,vehicle,spec,input}=handle,speed=this.speed(handle),planar=this.planarSpeed(handle);
    const frontCount=handle.kind===2?1:2;
    const assisted=handle.tag==='player';
    const maxSteer=assisted?steeringLock(spec,planar,handle.kind,input.precision):spec.steer/(1+Math.pow(planar/22,1.35));
    const desiredSteer=-clamp(input.steer,-1,1)*maxSteer;
    if(assisted)handle.steering+=clamp(desiredSteer-handle.steering,-dt*3.6,dt*3.6);
    else handle.steering+=(desiredSteer-handle.steering)*(1-Math.exp(-dt*12));
    for(let i=0;i<vehicle.wheelInfos.length;i++)vehicle.setSteeringValue(i<frontCount?handle.steering:0,i);
    let drive=clamp(input.throttle,-1,1),brake=clamp(input.brake,0,1);
    const hold=assisted&&handle.kind!==2&&Math.abs(input.throttle)<.01&&planar<.7&&vehicle.wheelInfos.filter(w=>w.isInContact).length>=2;
    if(hold&&!handle.autoHold)handle.holdAnchor={x:body.position.x,z:body.position.z};
    if(!hold)handle.holdAnchor=null;
    handle.autoHold=hold;
    if(handle.autoHold)brake=1;
    if(handle.kind===2&&handle.crashed)drive=0;
    if(drive<0&&speed>.8){brake=Math.max(brake,-drive);drive=0;}
    const cap=handle.limit/3.6;
    if(Number.isFinite(cap)&&planar>=cap-.03)drive=0;
    const multiplier=input.boost?1.65:1;
    const totalForce=spec.mass*(drive<0?4.0:spec.accel)*drive*multiplier;
    const driven=handle.kind===2?[1]:vehicle.wheelInfos.map((_,i)=>i);
    for(let i=0;i<vehicle.wheelInfos.length;i++){
      vehicle.applyEngineForce(driven.includes(i)?-totalForce/driven.length:0,i);
      const brakeRate=handle.kind===2?(input.handbrake?8:brake*8):assisted?(input.handbrake?18:brake*12):(input.handbrake?25:brake*15);
      const force=brakeRate*spec.mass*dt/vehicle.wheelInfos.length;
      vehicle.setBrake(force,i);
      vehicle.wheelInfos[i].frictionSlip=handle.kind===2?2.1:input.handbrake&&i>=frontCount?(assisted?.95:.58):(assisted?2.5:1.6);
      if(assisted&&handle.kind!==2)vehicle.wheelInfos[i].rollInfluence=.08;
    }
    if(Math.abs(drive)<.01){const factor=.012*spec.mass+(handle.kind===2?.11:.38)*planar;body.force.x-=body.velocity.x*factor;body.force.z-=body.velocity.z*factor;}
    handle.grounded=vehicle.wheelInfos.filter(w=>w.isInContact).length;
    applyWheelieAssist(handle,dt,this.elapsed);
    applyBikeBalance(handle,dt);
    applyCarStability(handle);
  }
  enforceLimiter(handle){
    if(handle.autoHold&&handle.holdAnchor&&this.planarSpeed(handle)<.7){handle.body.position.x=handle.holdAnchor.x;handle.body.position.z=handle.holdAnchor.z;handle.body.velocity.x=0;handle.body.velocity.z=0;handle.body.aabbNeedsUpdate=true;}
    // Static brake friction prevents the raycast solver's tiny rest oscillation.
    if((handle.input.handbrake||handle.input.brake>.3)&&Math.abs(handle.input.throttle)<.01&&this.planarSpeed(handle)<.25){handle.body.velocity.x=0;handle.body.velocity.z=0;}
    if(!Number.isFinite(handle.limit))return;
    const cap=handle.limit/3.6,speed=this.planarSpeed(handle);
    if(speed>cap&&speed>0){const ratio=cap/speed;handle.body.velocity.x*=ratio;handle.body.velocity.z*=ratio;}
  }
  addPedestrian(x,z,tag='pedestrian'){
    const body=new CANNON.Body({mass:75,material:this.walking,linearDamping:.15,angularDamping:.8,allowSleep:false,position:vec(x,.9,z)});
    body.addShape(new CANNON.Sphere(.25),vec(0,-.60,0));body.addShape(new CANNON.Box(vec(.22,.46,.18)),vec(0,-.03,0));body.addShape(new CANNON.Sphere(.16),vec(0,.57,0));body.userData={kind:tag};
    const ped={body,knocked:0,hitCount:0};body.addEventListener('collide',e=>{if(Math.abs(e.contact.getImpactVelocityAlongNormal())>3){ped.knocked=4;ped.hitCount++;}});this.world.addBody(body);this.pedestrians.add(ped);return ped;
  }
  removePedestrian(ped){this.world.removeBody(ped.body);this.pedestrians.delete(ped);}
  step(dt,beforeStep){
    this.accumulator+=Math.min(dt,.1);let n=0;
    while(this.accumulator>=FIXED_STEP&&n<12){beforeStep?.(FIXED_STEP);for(const handle of this.vehicles)this.applyControls(handle,FIXED_STEP);this.world.step(FIXED_STEP);this.elapsed+=FIXED_STEP;this.accumulator-=FIXED_STEP;n++;}
    return n;
  }
  snapshot(handle=this.player){if(!handle)return null;const b=handle.body;return{mass:handle.spec.mass,position:{x:b.position.x,y:b.position.y,z:b.position.z},velocity:{x:b.velocity.x,y:b.velocity.y,z:b.velocity.z},speed:this.speed(handle),planarSpeed:this.planarSpeed(handle),yaw:this.yaw(handle),grounded:handle.grounded,suspension:handle.vehicle.wheelInfos.map(w=>w.suspensionLength),collisions:handle.collisions,lastImpact:handle.lastImpact,maxImpact:handle.maxImpact,crashed:handle.crashed,balance:handle.kind===2?{...handle.balance}:null,wheelie:handle.kind===2?{...handle.wheelie,angleDegrees:handle.wheelie.pitch*180/Math.PI}:null};}
}
