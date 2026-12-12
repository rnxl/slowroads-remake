import test from 'node:test';
import assert from 'node:assert/strict';
import {DrivingPhysics} from '../dist/driving-physics.js';
const run=(p,seconds)=>{for(let i=0;i<seconds*120;i++)p.step(1/120);};
function bike(){const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(2);run(p,2);return {p,h};}
const upright=h=>h.body.quaternion.vmult({x:0,y:1,z:0}).y;

test('Sur-Ron balance is active while stopped and riding without wheelie input',()=>{
  const{p,h}=bike();run(p,6);assert.ok(upright(h)>.98);assert.equal(h.balance.active,true);assert.equal(h.wheelie.engaged,false);
  p.control(h,{throttle:1});run(p,6);assert.ok(upright(h)>.9);assert.equal(h.crashed,false);assert.equal(h.wheelie.engaged,false);assert.ok(p.planarSpeed(h)>35);
});
test('automatic balance recovers a sideways nudge without a key or reset',()=>{
  const{p,h}=bike();h.body.position.y=1.3;h.body.quaternion.setFromEuler(0,0,.9);h.body.angularVelocity.set(0,0,.8);h.body.aabbNeedsUpdate=true;
  run(p,3);assert.ok(upright(h)>.95);assert.equal(h.crashed,false);assert.equal(h.grounded,2);
});
test('the airborne bike rights itself while still falling under gravity',()=>{
  const{p,h}=bike();p.resetVehicle(h,3,6,30);h.body.quaternion.setFromEuler(.4,0,.7);h.body.aabbNeedsUpdate=true;
  run(p,.7);assert.ok(upright(h)>.9);assert.ok(h.body.position.y<4);assert.ok(h.body.velocity.y<-5);assert.equal(h.grounded,0);
});
test('balance stays enabled after a crash and automatically resumes normal riding',()=>{
  const{p,h}=bike();h.crashed=true;h.body.position.y=1.5;h.body.quaternion.setFromEuler(.1,0,1);h.body.aabbNeedsUpdate=true;
  run(p,4);assert.equal(h.balance.active,true);assert.equal(h.balance.recovering,false);assert.equal(h.crashed,false);assert.ok(upright(h)>.95);assert.equal(h.grounded,2);
});
