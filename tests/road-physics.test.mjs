import test from 'node:test';
import assert from 'node:assert/strict';
import {roadCoordinatesAt,roadCollisionHeight,updateRoadCollision} from '../dist/road-physics.js';
import {DrivingPhysics} from '../dist/driving-physics.js';
import {drivingInput} from '../dist/traffic-ai.js';

const shape={
  roadX:s=>-(Math.sin(s*.0028+.4)-Math.sin(.4))*65-Math.sin(s*.0076)*13,
  roadY:s=>Math.sin(s*.0022)*9+Math.sin(s*.0065)*3.2+Math.sin(s*.0007)*13,
  roadAngle:s=>Math.atan2(shape.roadX(s+1)-shape.roadX(s-1),2),
  ground:(s,lateral)=>shape.roadY(s)-.08+Math.max(0,Math.abs(lateral)-4)*.12
};
const worldAt=(s,lateral)=>({x:shape.roadX(s)-Math.cos(shape.roadAngle(s))*lateral,y:shape.ground(s,lateral),z:s+Math.sin(shape.roadAngle(s))*lateral});
test('collision height follows the curved road cross section in both lanes',()=>{
  for(let s=-320;s<=1280;s+=13)for(const lane of [-3,-1.9,0,1.9,3]){
    const p=worldAt(s,lane),c=roadCoordinatesAt(p.x,p.z,shape);
    assert.ok(Math.abs(c.s-s)<.00003);assert.ok(Math.abs(c.lateral-lane)<.00003);
    assert.ok(Math.abs(roadCollisionHeight(p.x,p.z,shape)-(p.y+.027))<.00001);
  }
});
test('fine road fields overlap chunk seams and are regenerated after a world reset',()=>{
  const p=new DrivingPhysics();updateRoadCollision(p,0,shape);
  assert.equal(p.statics.size,18);
  for(const [key,[b]]of p.statics)if(key.startsWith('road:')){
    const f=b.shapes[0];assert.ok(f.data.length>=f.data[0].length);assert.equal(f.elementSize,1);
  }
  for(const [center,seams]of [[0,[159.99,160,160.01,191.99,192,192.01]],[2,[319.99,320,320.01]]]){
    updateRoadCollision(p,center,shape);
    for(const z of seams)for(const lane of [-1.9,1.9]){const v=worldAt(z,lane),ray=p.world.raycastClosest({x:v.x,y:v.y+3,z:v.z},{x:v.x,y:v.y-3,z:v.z});assert.equal(ray,true,`seam ${z} lane ${lane}`);}
  }
  assert.equal(p.statics.size,18);assert.ok(!p.statics.has('road:0:0'));
  p.clearStatics();updateRoadCollision(p,2,shape);assert.equal(p.statics.size,18);
});
test('four tires track the hills across streaming seams without right-side suspension chatter',()=>{
  const p=new DrivingPhysics(),start=worldAt(0,-1.9),h=p.createVehicle(0,{...start,y:start.y+.85},shape.roadAngle(0));updateRoadCollision(p,0,shape);
  for(let i=0;i<240;i++)p.step(1/120);
  let previous=null,samples=0,misses=0;const squared=[0,0,0,0],max=[0,0,0,0];
  for(let i=0;i<3600;i++){
    updateRoadCollision(p,Math.floor(h.body.position.z/160),shape);
    const target=worldAt(h.body.position.z+20,-1.9);p.control(h,drivingInput(h.body.position,p.yaw(h),p.speed(h),target,17));p.step(1/120);
    const lengths=h.vehicle.wheelInfos.map(w=>w.suspensionLength);
    if(i>360&&previous){samples++;lengths.forEach((value,j)=>{const d=value-previous[j];squared[j]+=d*d;max[j]=Math.max(max[j],Math.abs(d));if(!h.vehicle.wheelInfos[j].isInContact)misses++;});}previous=lengths;
  }
  assert.ok(h.body.position.z>450);assert.equal(misses,0);assert.equal(h.collisions,0);
  squared.forEach((s,j)=>assert.ok(Math.sqrt(s/samples)<.00020,`wheel ${j} suspension RMS`));
  max.forEach((s,j)=>assert.ok(s<.0015,`wheel ${j} suspension step`));
});
