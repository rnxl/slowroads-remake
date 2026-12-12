import * as T from './vendor/three.module.js';

const cache=new Map();
const rubber=new T.MeshStandardMaterial({color:0x171b1e,roughness:.93});
const inner=new T.MeshStandardMaterial({color:0x242b2e,roughness:.65,metalness:.35});
const alloy=new T.MeshStandardMaterial({color:0xa0a8aa,roughness:.28,metalness:.88});
const graphite=new T.MeshStandardMaterial({color:0x46515a,roughness:.24,metalness:.9});
for(const m of [rubber,inner,alloy,graphite])m.userData.shared=true;
function merge(parts){
  const p=[],n=[];
  for(const part of parts){const g=part.index?part.toNonIndexed():part;for(const v of g.attributes.position.array)p.push(v);for(const v of g.attributes.normal.array)n.push(v);if(g!==part)g.dispose();part.dispose();}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.computeBoundingBox();g.computeBoundingSphere();g.userData.shared=true;return g;
}
const ring=(r,t,x)=>new T.TorusGeometry(r,t,6,48).rotateY(Math.PI/2).translate(x,0,0);
const cylinder=(r,w,x=0,open=false)=>new T.CylinderGeometry(r,r,w,32,1,open).rotateZ(Math.PI/2).translate(x,0,0);

export function makeRoadWheel(radius=.35,width=.24,style='alloy'){
  const key=`${radius}:${width}:${style}`;let geometry=cache.get(key);
  if(!geometry){
    const r=radius,w=width,rim=style==='sport'?.75:.64;
    const profile=[[rim-.04,-.5],[rim+.06,-.5],[.92,-.45],[.985,-.32],[1,-.20],[1,.20],[.985,.32],[.92,.45],[rim+.06,.5],[rim-.04,.5]].map(([a,b])=>new T.Vector2(a*r,b*w));
    const tire=new T.LatheGeometry(profile,48).rotateZ(Math.PI/2);tire.computeBoundingBox();tire.computeBoundingSphere();tire.userData.shared=true;
    const darkParts=[cylinder(r*(rim-.005),w*.8,0,true),ring(r*.995,.0025,-w*.18),ring(r*.995,.0025,w*.18)],metalParts=[cylinder(r*.14,w*.92)];
    for(const side of [-1,1]){
      metalParts.push(ring(r*rim,r*.025,side*w*.43));
      metalParts.push(new T.RingGeometry(r*.23,r*.47,32).rotateY(Math.PI/2).translate(side*w*.15,0,0));
      const spokes=style==='sport'?10:6;
      for(let i=0;i<spokes;i++){
        const a=i/spokes*Math.PI*2;
        metalParts.push(new T.BoxGeometry(w*.11,r*(style==='sport'?.040:style==='truck'?.24:.085),r*(rim-.13)).rotateX(a).translate(side*w*.40,-Math.sin(a)*r*(rim*.53),Math.cos(a)*r*(rim*.53)));
        metalParts.push(cylinder(r*.018,w*.08,side*w*.47).translate(0,Math.sin(a)*r*.105,Math.cos(a)*r*.105));
      }
    }
    geometry=[tire,merge(darkParts),merge(metalParts)];cache.set(key,geometry);
  }
  const wheel=new T.Group();
  geometry.forEach((g,i)=>{const mesh=new T.Mesh(g,[rubber,inner,style==='alloy'?alloy:graphite][i]);mesh.castShadow=mesh.receiveShadow=true;wheel.add(mesh);});
  wheel.userData={radius,width,axleAxis:'X'};return wheel;
}

// Side-profile wheel openings keep body panels from covering the tires/rims.
export function makeWheelArchBody({width,length,bottom,top,wheelbase,radius,axleHeight,bevel=0},material){
  const s=new T.Shape(),arch=radius+.07,cy=axleHeight,offset=Math.asin(Math.max(-.95,Math.min(.95,(cy-bottom)/arch))),edge=Math.sqrt(arch*arch-(cy-bottom)*(cy-bottom));
  s.moveTo(-length/2,bottom);
  for(const axle of [-wheelbase/2,wheelbase/2]){s.lineTo(axle-edge,bottom);s.absarc(axle,cy,arch,Math.PI+offset,-offset,true);}
  s.lineTo(length/2,bottom);s.lineTo(length/2,top-.12);s.quadraticCurveTo(length/2,top,length/2-.12,top);s.lineTo(-length/2+.12,top);s.quadraticCurveTo(-length/2,top,-length/2,top-.12);s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:width,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:20,steps:1});
  g.applyMatrix4(new T.Matrix4().set(0,0,1,-width/2,0,1,0,0,1,0,0,0,0,0,0,1));
  const indices=[];for(let i=0;i<g.attributes.position.count;i+=3)indices.push(i,i+2,i+1);g.setIndex(indices);
  const mesh=new T.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
