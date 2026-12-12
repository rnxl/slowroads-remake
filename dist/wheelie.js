const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(value,target,step)=>value+clamp(target-value,-step,step);

export function createWheelieState(){return {engaged:false,target:0,integral:0,pitch:0,phase:'ready',lastSupport:-Infinity,frontContact:false,rearContact:false};}

// A rider-assist angular motor acts on the rigid body. Suspension, rear-tire
// contact and gravity still determine the bike's position and wheel lift.
export function applyWheelieAssist(handle,dt,elapsed){
  if(handle.kind!==2)return;
  const {body,vehicle,spec,input}=handle,w=handle.wheelie;
  const forward=body.quaternion.vmult({x:0,y:0,z:1}),right=body.quaternion.vmult({x:1,y:0,z:0}),up=body.quaternion.vmult({x:0,y:1,z:0});
  const pitch=Math.atan2(forward.y,Math.hypot(forward.x,forward.z)),pitchRate=-body.angularVelocity.dot(right);
  w.pitch=pitch;w.frontContact=vehicle.wheelInfos[0].isInContact;w.rearContact=vehicle.wheelInfos[1].isInContact;
  if(w.rearContact)w.lastSupport=elapsed;
  const moving=body.velocity.dot(forward)>2,braking=input.handbrake||input.brake>.05||input.throttle<0;
  const requested=!!input.wheelie&&!braking;
  const supported=elapsed-w.lastSupport<.09||(w.engaged&&!requested&&w.frontContact);
  if(handle.crashed||up.y<.22||Math.abs(right.y)>.75){w.engaged=false;w.target=0;w.integral=0;w.phase='unavailable';return;}
  if(requested&&moving&&supported)w.engaged=true;
  if(!w.engaged){w.phase=requested?'accelerate':'ready';return;}
  w.target=approach(w.target,requested&&moving?.68:0,dt*(braking?1.0:requested?1.25:1.35));
  if(!supported){w.phase='airborne';w.integral=0;return;}
  const error=w.target-pitch;
  w.integral=requested?clamp(w.integral+error*dt,-.4,.4):approach(w.integral,0,dt*1.5);
  const moment=spec.mass*clamp(error*28-pitchRate*6+w.integral*8,-12,12);
  body.torque.x-=right.x*moment;body.torque.y-=right.y*moment;body.torque.z-=right.z*moment;
  w.phase=!requested||braking?'lowering':!moving?'accelerate':pitch>.25&&!w.frontContact?'balancing':'lifting';
  if(!requested&&w.target===0&&Math.abs(pitch)<.08&&Math.abs(pitchRate)<.4&&w.frontContact&&w.rearContact){w.engaged=false;w.integral=0;w.phase='ready';}
}
