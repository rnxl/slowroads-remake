import test from 'node:test';
import assert from 'node:assert/strict';
import {DrivingPhysics,parseSpeedLimit,shouldStartPursuit} from '../dist/driving-physics.js';
import {PursuitRules,drivingInput,chaseWaypoint} from '../dist/traffic-ai.js';
import {CityWorld} from '../dist/city.js';
const run=(p,seconds,callback)=>{for(let i=0;i<seconds*120;i++)p.step(1/120,callback);};
function world(kind=0){const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(kind);run(p,2);return {p,h};}

test('speed entry accepts positive decimal numbers and inf, rejects invalid values',()=>{
  for(const [value,result]of [['180',180],[' 245.5 ',245.5],['INF',Infinity],['inf',Infinity],['.5',.5]])assert.equal(parseSpeedLimit(value),result);
  for(const value of ['',0,-1,'foo','1e999','NaN','Infinityx'])assert.equal(parseSpeedLimit(value),null);
});
test('police require 120 km/h and cap >=180, including infinity',()=>{
  assert.equal(shouldStartPursuit(119.99,180),false);assert.equal(shouldStartPursuit(120,180),true);assert.equal(shouldStartPursuit(120,200),true);assert.equal(shouldStartPursuit(120,Infinity),true);assert.equal(shouldStartPursuit(180,179),false);assert.equal(shouldStartPursuit(180,180,false),false);
});
test('pursuit clears when disabled, can be evaded, and can arrest a stopped car',()=>{
  const rules=new PursuitRules(),input={speed:120,limit:180,nearest:30};rules.update(.01,input);assert.equal(rules.state,'chasing');rules.update(.01,{...input,limit:100});assert.equal(rules.state,'standby');rules.update(.01,input);for(let i=0;i<121;i++)rules.update(.1,{...input,nearest:250});assert.equal(rules.state,'escaped');
  rules.reset();rules.update(.01,input);for(let i=0;i<31;i++)rules.update(.1,{...input,speed:0,nearest:3});assert.equal(rules.state,'busted');rules.update(.01,{...input,enabled:false});assert.equal(rules.state,'standby');
});
test('vehicle rests on spring suspension and all wheels contact the surface',()=>{
  for(const kind of [0,1,2,3]){const{p,h}=world(kind);assert.equal(p.snapshot(h).grounded,h.vehicle.wheelInfos.length);assert.ok(Math.abs(h.body.position.y-h.spec.cg)<.06);assert.ok(h.vehicle.wheelInfos.every(w=>w.suspensionLength>0&&w.suspensionLength<h.spec.rest));}
});
test('finite cap contains the actual velocity; inf continues accelerating beyond it',()=>{
  for(const kind of [0,2]){const{p,h}=world(kind);p.control(h,{throttle:1},180);let maximum=0;run(p,15,()=>maximum=Math.max(maximum,p.planarSpeed(h)*3.6));assert.ok(maximum<=180.0001);assert.ok(p.planarSpeed(h)*3.6>179);p.control(h,{},Infinity);run(p,8);assert.ok(p.planarSpeed(h)*3.6>300);}
});
test('brakes reduce motion without changing direction',()=>{
  const{p,h}=world();p.control(h,{throttle:1});run(p,5);assert.ok(p.speed(h)>30);p.control(h,{throttle:0,handbrake:true});run(p,4);assert.ok(Math.abs(p.speed(h))<.1);
});
test('solid buildings stop a car through collision impulses',()=>{
  const{p,h}=world();p.addBox(3,3,65,20,6,4);p.control(h,{throttle:1});run(p,6);assert.ok(h.collisions>0);assert.ok(h.maxImpact>5);assert.ok(h.body.position.z<62);assert.ok(p.planarSpeed(h)<2);
});
test('traffic receives momentum from another vehicle',()=>{
  const{p,h}=world();const traffic=p.createVehicle(0,{x:3,y:.70,z:60},0,'traffic');p.control(h,{throttle:1});run(p,5);assert.ok(h.collisions>0);assert.ok(traffic.collisions>0);assert.ok(traffic.body.position.z>65);assert.ok(p.planarSpeed(traffic)>2);
});
test('pedestrian is a dynamic collision body, toggled removal removes it from physics',()=>{
  const{p,h}=world();const ped=p.addPedestrian(3,52);p.control(h,{throttle:1});run(p,4);assert.ok(ped.hitCount>0);assert.ok(ped.body.position.distanceTo({x:3,y:.9,z:52})>2);p.removePedestrian(ped);assert.equal(p.world.bodies.includes(ped.body),false);
});
test('bike steers and leans under tire forces, reset restores an upright suspension',()=>{
  const{p,h}=world(2);p.control(h,{throttle:1});run(p,2);p.control(h,{throttle:.5,steer:.6});run(p,1);assert.ok(p.yaw(h)<-.1);assert.ok(Math.abs(h.body.quaternion.z)>.05);assert.equal(h.crashed,false);p.resetVehicle(h,3,1,30,0);p.control(h,{throttle:0,steer:0});run(p,2);assert.equal(h.crashed,false);assert.equal(h.grounded,2);assert.ok(Math.abs(h.body.quaternion.z)<.01);
});
test('AI steering reduces target error and chases along road intersections',()=>{
  const{p,h}=world();p.control(h,drivingInput(h.body.position,0,0,{x:-8,z:60},14));run(p,1.5,()=>p.control(h,drivingInput(h.body.position,p.yaw(h),p.speed(h),{x:-8,z:60},14)));assert.ok(h.body.position.x<2);assert.ok(h.body.position.z>35);
  assert.deepEqual(chaseWaypoint({x:3,z:45},{x:163,z:200}),{x:0,z:160});
});
test('a physical police car catches a stopped player and completes the arrest timer',()=>{
  const{p,h}=world(),cop=p.createVehicle(0,{x:3,y:.7,z:-20},0,'police');cop.spec.accel=9.2;p.control(h,{handbrake:true});
  const c=Object.create(CityWorld.prototype);Object.assign(c,{active:true,time:0,physics:p,config:{police:true},rules:new PursuitRules(),traffic:[],peds:[],cops:[{handle:cop}]});c.rules.state='chasing';
  run(p,15,dt=>c.beforeStep(dt,h,180));assert.ok(cop.collisions>0);assert.equal(c.rules.state,'busted');
});
test('walking pedestrians remain upright and recover after a knockdown',()=>{
  const{p,h}=world(),physical=p.addPedestrian(14,45),ped={physical,index:0,phase:0,horizontal:false,cross:false,direction:1,origin:{x:14,z:45}};
  const c=Object.create(CityWorld.prototype);Object.assign(c,{active:true,time:0,physics:p,config:{police:false},rules:new PursuitRules(),traffic:[],peds:[ped],cops:[]});
  run(p,4,dt=>c.beforeStep(dt,h,180));assert.ok(physical.body.position.z>48);assert.ok(physical.body.quaternion.vmult({x:0,y:1,z:0}).y>.95);
  physical.body.quaternion.setFromEuler(1.5,0,0);physical.knocked=.3;run(p,5,dt=>c.beforeStep(dt,h,180));assert.ok(physical.body.quaternion.vmult({x:0,y:1,z:0}).y>.95);
});
