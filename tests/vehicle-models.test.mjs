import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {coupeShell} from '../dist/vehicle-models.js';

test('curved coupe body has outward surfaces and clear wheel arches at both detail levels',()=>{
  for(const detail of [0,1]){
    const body=coupeShell(new T.MeshStandardMaterial(),detail);body.updateMatrixWorld(true);
    for(const side of [-1,1])for(const z of [-1.34,1.34]){
      const ray=new T.Raycaster(new T.Vector3(side*2,.60,z),new T.Vector3(-side,0,0),0,1.27);assert.equal(ray.intersectObject(body).length,0);
    }
    for(const side of [-1,1]){
      const ray=new T.Raycaster(new T.Vector3(side*2,.65,0),new T.Vector3(-side,0,0),0,1.27);assert.ok(ray.intersectObject(body).length>0);
    }
    const p=body.geometry.attributes.position,n=body.geometry.attributes.normal;
    for(let i=0;i<p.count;i++){assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.00001);}
    body.geometry.dispose();body.material.dispose();
  }
});
