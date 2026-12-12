import test from 'node:test';
import assert from 'node:assert/strict';
import {DrivingPhysics} from '../dist/driving-physics.js';
const run=(p,seconds,observe)=>{for(let i=0;i<seconds*120;i++){p.step(1/120);observe?.(i);}};
function bike(){const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(2);run(p,2);p.control(h,{throttle:1});run(p,1);return {p,h};}

test('wheelie lifts the real front tire and balances on the rear for several seconds',()=>{
  const{p,h}=bike();p.control(h,{wheelie:true},180);let balanced=0;
  run(p,7,i=>{if(i>240&&h.wheelie.phase==='balancing'&&h.wheelie.pitch>.3&&h.wheelie.pitch<1.15&&h.wheelie.rearContact&&!h.wheelie.frontContact)balanced++;});
  assert.ok(balanced>480);assert.equal(h.crashed,false);assert.ok(p.planarSpeed(h)>40);
});
test('automatic balance continues while coasting without throttle',()=>{
  const{p,h}=bike();p.control(h,{wheelie:true});run(p,3);p.control(h,{throttle:0});run(p,4);
  assert.equal(h.wheelie.phase,'balancing');assert.ok(h.wheelie.pitch>.25);assert.equal(h.wheelie.rearContact,true);assert.equal(h.wheelie.frontContact,false);assert.equal(h.crashed,false);
});
test('turning the assist off lowers the front tire and restores normal riding',()=>{
  const{p,h}=bike();p.control(h,{wheelie:true});run(p,3);p.control(h,{wheelie:false,throttle:0});run(p,2);
  assert.equal(h.wheelie.engaged,false);assert.equal(h.grounded,2);assert.ok(Math.abs(h.wheelie.pitch)<.1);assert.equal(h.crashed,false);
});
test('braking overrides wheelie balance and lowers the bike',()=>{
  const{p,h}=bike();p.control(h,{wheelie:true});run(p,3);const before=p.planarSpeed(h);p.control(h,{throttle:0,handbrake:true});run(p,4);
  assert.equal(h.wheelie.engaged,false);assert.equal(h.grounded,2);assert.ok(p.planarSpeed(h)<before*.2);assert.equal(h.crashed,false);
});
test('airborne wheelie input supplies no pitch motor and reset clears the stunt',()=>{
  const{p,h}=bike();p.control(h,{wheelie:true});run(p,2);p.resetVehicle(h,3,15,30);h.body.velocity.set(0,0,8);p.control(h,{throttle:0,wheelie:true});run(p,.2);
  assert.equal(h.wheelie.engaged,false);assert.equal(h.grounded,0);assert.ok(Math.abs(h.body.angularVelocity.x)<.01);
  p.resetVehicle(h,3,1,30);assert.equal(h.wheelie.engaged,false);assert.equal(h.input.wheelie,false);
});
test('wheelie input leaves cars on four wheels',()=>{
  const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(0);run(p,2);p.control(h,{throttle:1,wheelie:true});run(p,3);
  assert.equal(h.wheelie.engaged,false);assert.equal(h.grounded,4);
});
