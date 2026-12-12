import {Quaternion,Vec3} from './vendor/cannon-es.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function createBikeBalance(){return {active:true,recovering:false,stableTime:0};}

// Always-active angular assistance. This changes torque, never position,
// velocity, or orientation directly; gravity and collision impulses remain.
export function applyBikeBalance(handle,dt){
  if(handle.kind!==2)return;
  const {body,spec,vehicle,wheelie,balance}=handle;
  const right=body.quaternion.vmult(new Vec3(1,0,0)),forward=body.quaternion.vmult(new Vec3(0,0,1)),up=body.quaternion.vmult(new Vec3(0,1,0));
  const yaw=Math.atan2(forward.x,forward.z),normal=new Vec3(0,0,0);
  let contacts=0;
  for(const wheel of vehicle.wheelInfos)if(wheel.isInContact){normal.vadd(wheel.raycastResult.hitNormalWorld,normal);contacts++;}
  if(contacts)normal.normalize();else normal.set(0,1,0);
  const groundPitch=Math.atan2(-(normal.x*Math.sin(yaw)+normal.z*Math.cos(yaw)),Math.max(.25,normal.y));
  const groundRoll=Math.atan2(-(normal.x*Math.cos(yaw)-normal.z*Math.sin(yaw)),Math.max(.25,normal.y));
  const speed=Math.hypot(body.velocity.x,body.velocity.z),stunt=wheelie.engaged&&wheelie.phase!=='airborne'&&wheelie.phase!=='unavailable';
  const lean=contacts&&!handle.crashed?clamp(Math.atan2(speed*speed*(-handle.steering)/spec.wheelbase,9.81),stunt?-.18:-.55,stunt?.18:.55):0;
  const pitch=stunt?wheelie.pitch:groundPitch,roll=groundRoll+lean;
  const target=new Quaternion();target.setFromEuler(-pitch,yaw,roll,'YXZ');
  const error=target.mult(body.quaternion.conjugate());
  if(error.w<0){error.x=-error.x;error.y=-error.y;error.z=-error.z;error.w=-error.w;}
  const length=Math.hypot(error.x,error.y,error.z),angle=2*Math.atan2(length,Math.max(0,error.w)),scale=length>1e-7?angle/length:2;
  const rotation=new Vec3(error.x*scale,error.y*scale,error.z*scale);
  const rollMoment=spec.mass*clamp(rotation.dot(forward)*18-body.angularVelocity.dot(forward)*3.5,-14,14);
  body.torque.x+=forward.x*rollMoment;body.torque.y+=forward.y*rollMoment;body.torque.z+=forward.z*rollMoment;
  if(!stunt){
    const pitchMoment=spec.mass*clamp(rotation.dot(right)*14-body.angularVelocity.dot(right)*3.5,-12,12);
    body.torque.x+=right.x*pitchMoment;body.torque.y+=right.y*pitchMoment;body.torque.z+=right.z*pitchMoment;
  }
  balance.recovering=handle.crashed||up.y<.65;
  if(contacts&&up.y>.86&&body.angularVelocity.length()<1.5){balance.stableTime+=dt;if(balance.stableTime>.35){handle.crashed=false;balance.recovering=false;}}
  else balance.stableTime=0;
}
