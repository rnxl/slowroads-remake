const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// A short tap gives a small input; a held key progressively reaches full lock.
// Release and countersteering respond faster than building steering lock.
export function keyboardSteering(current,target,dt){
  target=clamp(target,-1,1);
  const rate=target===0?10:current*target<0?12:6.5;
  const step=rate*clamp(dt,0,.1);
  return current+clamp(target-current,-step,step);
}

// Limit lateral acceleration rather than letting a binary key demand a huge
// tire angle at high speed. Tight low-speed turns retain full steering lock.
export function steeringLock(spec,speed,kind=0,precision=false){
  const lateral=kind===2?6.7:kind===1?8:12;
  const lowSpeedLock=kind===2?.52:kind===1?.60:.66;
  const limit=Math.atan(lateral*spec.wheelbase/Math.max(1,speed*speed));
  return Math.min(lowSpeedLock,limit)*(precision?.42:1);
}
