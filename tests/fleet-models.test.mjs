import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {makeRoadster,makeCybertruck,makeMegaBus} from '../dist/fleet-models.js';
import {vehicleSpec} from '../dist/vehicle-specs.js';
import {DrivingPhysics} from '../dist/driving-physics.js';

// Only text decals need a canvas; geometry is checked without a renderer.
globalThis.document={createElement(type){assert.equal(type,'canvas');return{width:0,height:0,getContext(){return{fillRect(){},fillText(){}};}};}};
const run=(p,s)=>{for(let i=0;i<s*120;i++)p.step(1/120);};
test('Roadster, Cybertruck and double-decker wheels match every physics mount',()=>{
  const bounds=[];
  for(const [kind,factory]of [[0,makeRoadster],[3,makeCybertruck],[1,makeMegaBus]]){
    const model=factory(new T.MeshPhysicalMaterial(),new T.MeshPhysicalMaterial({transparent:true,depthWrite:false})),p=new DrivingPhysics(),h=p.createVehicle(kind),spec=vehicleSpec(kind);
    assert.equal(model.wheels.length,h.vehicle.wheelInfos.length);assert.equal(model.wheels.length,kind===1?6:4);
    model.wheels.forEach((wheel,i)=>{const connection=h.vehicle.wheelInfos[model.wheelMap[i]].chassisConnectionPointLocal;assert.equal(wheel.position.x,connection.x);assert.equal(wheel.position.z,connection.z);assert.equal(wheel.userData.radius,spec.radius);});
    const unique=new Set();model.group.traverse(o=>{if(o.geometry)unique.add(o.geometry);if(o.userData.window){assert.equal(o.material.depthWrite,true);assert.equal(o.material.transparent,false);}});
    for(const g of unique){const pos=g.attributes.position;for(let i=0;i<pos.count;i++)assert.ok(Number.isFinite(pos.getX(i)+pos.getY(i)+pos.getZ(i)));}
    model.group.updateMatrixWorld(true);bounds[kind]=new T.Box3().setFromObject(model.group).getSize(new T.Vector3());
  }
  assert.ok(bounds[1].z>bounds[0].z*3);assert.ok(bounds[1].y>bounds[0].y*3);
  assert.ok(bounds[3].z>5.6&&bounds[3].z<6.3);assert.ok(bounds[0].y<1.4);
});
test('large bus and Cybertruck accelerate, respect a cap, turn, brake and reset all axles',()=>{
  for(const kind of [1,3]){
    const p=new DrivingPhysics();p.addPlane();const h=p.createVehicle(kind);run(p,2);assert.equal(h.grounded,h.vehicle.wheelInfos.length);
    p.control(h,{throttle:1},72);run(p,12);assert.ok(p.planarSpeed(h)*3.6>71);assert.ok(p.planarSpeed(h)*3.6<=72.0001);
    p.control(h,{steer:.25});run(p,2);assert.ok(Math.abs(p.yaw(h))>.02);assert.ok(h.body.quaternion.vmult({x:0,y:1,z:0}).y>.9);
    p.control(h,{throttle:0,steer:0,brake:1});run(p,4);assert.ok(p.planarSpeed(h)<.1);
    p.resetVehicle(h,0,h.spec.cg+.2,0,0);p.control(h,{throttle:0,brake:0});run(p,2);assert.equal(h.grounded,h.vehicle.wheelInfos.length);
  }
});
