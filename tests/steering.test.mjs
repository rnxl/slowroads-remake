import test from 'node:test';
import assert from 'node:assert/strict';
import {keyboardSteering,steeringLock} from '../dist/steering.js';
import {DrivingPhysics} from '../dist/driving-physics.js';

test('short steering taps are progressive; release and countersteer are quicker',()=>{
  const tap=keyboardSteering(0,1,1/60);assert.ok(tap>0&&tap<.15);
  let held=0;for(let i=0;i<12;i++)held=keyboardSteering(held,1,1/60);assert.equal(held,1);
  let released=1;for(let i=0;i<6;i++)released=keyboardSteering(released,0,1/60);assert.ok(Math.abs(released)<1e-9);
  let reverse=1;for(let i=0;i<7;i++)reverse=keyboardSteering(reverse,-1,1/60);assert.ok(reverse<0);
});
test('high-speed steering stays inside the lateral grip target and precision reduces it',()=>{
  const spec={wheelbase:2.68};assert.ok(steeringLock(spec,4)>.6);
  const fast=steeringLock(spec,50);assert.ok(fast<.014);assert.ok(50*50*Math.tan(fast)/spec.wheelbase<=12.000001);
  assert.ok(steeringLock(spec,50,0,true)<fast*.5);
});
test('full steering at 180 km/h makes a controlled turn on the car and bike',()=>{
  for(const kind of [0,2]){
    const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(kind);
    for(let i=0;i<240;i++)p.step(1/120);
    h.body.velocity.set(0,0,50);let steer=0;
    for(let i=0;i<240;i++){steer=keyboardSteering(steer,1,1/120);p.control(h,{throttle:1,steer},180);p.step(1/120);}
    assert.ok(p.yaw(h)<-.08&&p.yaw(h)>-.65,`kind ${kind}: yaw ${p.yaw(h)}`);
    assert.ok(h.body.quaternion.vmult({x:0,y:1,z:0}).y>.65);
    assert.equal(h.crashed,false);assert.ok(h.grounded>0);
  }
});
