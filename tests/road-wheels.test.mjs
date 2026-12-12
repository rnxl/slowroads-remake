import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {makeRoadWheel,makeWheelArchBody} from '../dist/road-wheels.js';
import {DrivingPhysics} from '../dist/driving-physics.js';
import {syncVehicle} from '../dist/city.js';
const run=(p,seconds)=>{for(let i=0;i<seconds*120;i++)p.step(1/120);};

test('road tires match their physics radius and have enough width around the rims',()=>{
  for(const [radius,width]of [[.35,.24],[.48,.30]]){
    const wheel=makeRoadWheel(radius,width),tire=wheel.children[0].geometry.boundingBox;
    assert.ok(Math.abs(tire.max.y-radius)<1e-6);assert.ok(Math.abs(tire.min.y+radius)<1e-6);
    assert.ok(Math.abs(tire.max.x-width/2)<1e-6);assert.ok(Math.abs(tire.min.x+width/2)<1e-6);
    const rim=wheel.children[2].geometry.boundingBox;assert.ok(rim.max.x<=width*.52&&rim.min.x>=-width*.52);
    assert.equal(wheel.userData.axleAxis,'X');
  }
});
test('rendered wheel poses match Cannon without changing any tire contact state',()=>{
  for(const kind of [0,1,2,3]){
    const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(kind,undefined,.4);run(p,2);p.control(h,{throttle:1,steer:.15});run(p,2);
    const contacts=h.vehicle.wheelInfos.map(w=>w.isInContact),expected=h.vehicle.wheelInfos.map((w,i)=>{h.vehicle.updateWheelTransform(i);return {position:new T.Vector3().copy(w.worldTransform.position),quaternion:new T.Quaternion().copy(w.worldTransform.quaternion)};});
    h.vehicle.wheelInfos.forEach((w,i)=>w.isInContact=contacts[i]);
    const group=new T.Group(),nested=new T.Group();nested.position.set(.1,.05,-.1);group.add(nested);
    const map=kind===2?[0,1]:kind===1?[4,5,2,3,0,1]:[2,3,0,1],wheels=map.map(()=>{const wheel=makeRoadWheel(h.spec.radius,h.spec.wheelWidth);nested.add(wheel);return wheel;});
    for(let i=0;i<5;i++)syncVehicle({group,wheels,wheelMap:map},h);
    assert.deepEqual(h.vehicle.wheelInfos.map(w=>w.isInContact),contacts);
    wheels.forEach((wheel,i)=>{assert.ok(wheel.getWorldPosition(new T.Vector3()).distanceTo(expected[map[i]].position)<1e-8);assert.ok(wheel.getWorldQuaternion(new T.Quaternion()).angleTo(expected[map[i]].quaternion)<1e-6);});
  }
});
test('player coupe and coach regain stability after a sideways knock',()=>{
  for(const kind of [0,1]){
    const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(kind);run(p,2);
    h.body.position.y+=1;h.body.quaternion.setFromEuler(0,0,.5);h.body.angularVelocity.set(0,0,.5);h.body.aabbNeedsUpdate=true;
    run(p,4);assert.ok(h.body.quaternion.vmult({x:0,y:1,z:0}).y>.95);assert.equal(h.grounded,h.vehicle.wheelInfos.length);
  }
});
test('coach and traffic body panels leave open space around the wheel axles',()=>{
  for(const spec of [{width:2.5,length:7.8,bottom:.35,top:3.05,wheelbase:5,radius:.48,axleHeight:.48},{width:1.84,length:4.2,bottom:.395,top:.945,wheelbase:2.68,radius:.35,axleHeight:.35}]){
    const body=makeWheelArchBody(spec,new T.MeshBasicMaterial());body.updateMatrixWorld(true);
    const ray=new T.Raycaster(new T.Vector3(spec.width+1,.6,spec.wheelbase/2),new T.Vector3(-1,0,0),0,spec.width*3);
    assert.equal(ray.intersectObject(body).length,0);
    ray.ray.origin.z=0;assert.ok(ray.intersectObject(body).length>0);
  }
});
test('idle car holds its position on a slope and releases when accelerating',()=>{
  const p=new DrivingPhysics();p.addPlane();p.plane.quaternion.setFromEuler(-Math.PI/2+.12,0,0);p.plane.aabbNeedsUpdate=true;p.plane.updateAABB();
  const h=p.createVehicle(0,{x:0,y:1,z:0});run(p,2);const start=h.body.position.clone();run(p,4);
  assert.equal(h.autoHold,true);assert.ok(p.planarSpeed(h)<.03);assert.ok(Math.hypot(h.body.position.x-start.x,h.body.position.z-start.z)<.05);
  p.control(h,{throttle:1});run(p,1);assert.equal(h.autoHold,false);assert.ok(p.planarSpeed(h)>3);
});
