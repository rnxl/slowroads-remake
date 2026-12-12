import {Vec3} from './vendor/cannon-es.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Mild arcade stability for the player's cars, retaining gravity, suspension,
// collision impulses and driver-controlled yaw.
export function applyCarStability(handle){
  if(handle.tag!=='player'||handle.kind===2)return;
  const {body,spec,vehicle}=handle,up=body.quaternion.vmult(new Vec3(0,1,0)),right=body.quaternion.vmult(new Vec3(1,0,0)),forward=body.quaternion.vmult(new Vec3(0,0,1)),normal=new Vec3();
  let contacts=0;
  for(const wheel of vehicle.wheelInfos)if(wheel.isInContact){normal.vadd(wheel.raycastResult.hitNormalWorld,normal);contacts++;}
  if(contacts)normal.normalize();else normal.set(0,1,0);
  const correction=up.cross(normal),gain=handle.kind===1?18:12,damping=handle.kind===1?6:3;
  for(const axis of [right,forward]){const moment=spec.mass*clamp(correction.dot(axis)*gain-body.angularVelocity.dot(axis)*damping,-8,8);body.torque.x+=axis.x*moment;body.torque.y+=axis.y*moment;body.torque.z+=axis.z*moment;}
}
