import * as THREE from './vendor/three.module.js';
export {makeCoupe} from './vehicle-models.js';

export const ART = {
  terrain: './assets/terrain-macro.jpg',
  grass: './assets/grass-color.jpg',
  grassNormal: './assets/grass-normal.jpg',
  asphalt: './assets/asphalt-color.jpg',
  asphaltNormal: './assets/asphalt-normal.jpg',
  asphaltRoughness: './assets/asphalt-roughness.jpg',
  bark: './assets/bark-color.jpg'
};
export const windTime={value:0};
export const terrainSnow={value:0};
const TAU=Math.PI*2;
const white=new THREE.Color(0xffffff);

export async function loadSurfaceTextures(maxAnisotropy){
  const loader=new THREE.TextureLoader();
  const result={};
  await Promise.all(Object.entries(ART).map(async([key,url])=>{
    const texture=await loader.loadAsync(url);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=Math.min(maxAnisotropy,8);
    if(!/Normal|Roughness/.test(key))texture.colorSpace=THREE.SRGBColorSpace;
    if(key.startsWith('asphalt'))texture.repeat.set(2.4,1.85);
    if(key==='bark')texture.repeat.set(2,4);
    result[key]=texture;
  }));
  return result;
}

export function makeTerrainMaterial(art){
  const material=new THREE.MeshStandardMaterial({map:art.grass,normalMap:art.grassNormal,normalScale:new THREE.Vector2(.55,.55),roughness:1,vertexColors:true,side:THREE.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTerrainMacro={value:art.terrain};
    shader.uniforms.uTerrainSnow=terrainSnow;
    shader.vertexShader='varying vec3 vTerrainWorld;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTerrainWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader='uniform sampler2D uTerrainMacro;\nuniform float uTerrainSnow;\nvarying vec3 vTerrainWorld;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 detail=texture2D(map,vMapUv).rgb;
      vec3 macro=texture2D(uTerrainMacro,vTerrainWorld.xz*.0068).rgb;
      vec3 macro2=texture2D(uTerrainMacro,vTerrainWorld.xz*.0043+vec2(.37,.19)).rgb;
      macro=mix(macro,macro2,.32);
      vec3 meadow=mix(detail*vec3(.87,1.03,.73),macro*vec3(.88,1.03,.78),.62)*1.42;
      float detailLuma=dot(detail,vec3(.2126,.7152,.0722));
      meadow=mix(meadow,vec3(.79,.85,.89)*( .88+detailLuma*.4),uTerrainSnow);
      diffuseColor.rgb*=meadow;
    `);
  };
  material.customProgramCacheKey=()=> 'meadow-material-3';
  return material;
}

export function addWind(material,amplitude=.02){
  material.onBeforeCompile=shader=>{
    shader.uniforms.uWindTime=windTime;
    shader.vertexShader='uniform float uWindTime;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=vec3(0.0);
      #ifdef USE_INSTANCING
        root=instanceMatrix[3].xyz;
      #endif
      float tip=pow(clamp(position.y,0.0,1.0),2.0);
      float gust=sin(root.x*.17+root.z*.071+uWindTime*1.3)+.35*sin(root.z*.8+uWindTime*2.8);
      transformed.x+=gust*tip*${amplitude.toFixed(4)};
      transformed.z+=cos(root.x*.12+uWindTime*.9)*tip*${(amplitude*.35).toFixed(4)};
    `);
  };
  material.customProgramCacheKey=()=>`wind-${amplitude}`;
  return material;
}

export function makeSky(){
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{top:{value:new THREE.Color(0x6c9cd1)},bottom:{value:new THREE.Color(0xd9ddd4)},sunColor:{value:new THREE.Color(0xffefd0)},sunDirection:{value:new THREE.Vector3(-.55,.48,.65)},night:{value:0},cloudCover:{value:.48},time:windTime},
    vertexShader:'varying vec3 vDirection;void main(){vDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`
      varying vec3 vDirection;
      uniform vec3 top,bottom,sunColor,sunDirection;
      uniform float night,cloudCover,time;
      float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      float fbm(vec2 p){float f=0.,a=.5;for(int i=0;i<5;i++){f+=noise(p)*a;p=mat2(.8,.6,-.6,.8)*p*2.03+13.2;a*=.5;}return f;}
      void main(){
        vec3 d=normalize(vDirection),sd=normalize(sunDirection);
        float h=max(0.,d.y),sunDot=max(0.,dot(d,sd));
        vec3 color=mix(bottom,top,pow(h,.48));
        color+=sunColor*pow(sunDot,10.)*.14*(1.-night);
        vec2 p=d.xz/max(.08,d.y)*.48+vec2(time*.0015,0.);
        float field=fbm(p*1.7+fbm(p*.8));
        float cloud=smoothstep(.65-cloudCover*.22,.77-cloudCover*.18,field);
        cloud*=smoothstep(.035,.14,h)*(1.-smoothstep(.75,1.,h));
        vec3 cloudColor=mix(bottom*.66,vec3(1.1,1.09,1.04),smoothstep(.4,.8,field));
        cloudColor=mix(cloudColor,bottom*.44,night);
        color=mix(color,cloudColor,cloud*(1.-night*.65));
        float disc=smoothstep(.99972,.9999,sunDot);
        color+=sunColor*(disc*7.+pow(sunDot,750.)*.7)*(1.-night)*(1.-cloud*.85);
        float stars=step(.9991,hash(floor(d.xz/max(.06,d.y)*800.)))*smoothstep(.08,.4,d.y);
        color+=stars*night*.8;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  material.toneMapped=false;
  return new THREE.Mesh(new THREE.SphereGeometry(4200,32,20),material);
}

const environments=new Map();
export function updateEnvironment(renderer,scene,sky,key){
  if(!environments.has(key)){
    const environmentScene=new THREE.Scene();
    const dome=new THREE.Mesh(new THREE.SphereGeometry(80,24,16),sky.material);
    environmentScene.add(dome);
    const night=sky.material.uniforms.night.value;
    const floor=new THREE.Mesh(new THREE.CircleGeometry(500,32),new THREE.MeshBasicMaterial({color:night?0x111820:0x505343}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-10;environmentScene.add(floor);
    // A reflection-only horizon supplies the broad dark/bright shapes that
    // reveal curved glass and clearcoat, without six extra scene renders/frame.
    const horizonMaterial=new THREE.MeshBasicMaterial({color:night?0x111821:0x26392b}),horizon=new THREE.Group();
    for(let i=0;i<36;i++){
      const a=i/36*TAU,height=9+Math.sin(i*2.7)*4+Math.cos(i*.7)*3;
      const tree=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),horizonMaterial);tree.position.set(Math.cos(a)*58,height*.3-6,Math.sin(a)*58);tree.scale.set(8,height,8);horizon.add(tree);
    }
    environmentScene.add(horizon);
    const pmrem=new THREE.PMREMGenerator(renderer);
    const target=pmrem.fromScene(environmentScene,.08,.1,150);
    environments.set(key,target);
    pmrem.dispose();dome.geometry.dispose();floor.geometry.dispose();floor.material.dispose();horizon.traverse(o=>o.geometry?.dispose());horizonMaterial.dispose();
    if(environments.size>8){const first=environments.keys().next().value;const old=environments.get(first);environments.delete(first);old.dispose();}
  }
  scene.environment=environments.get(key).texture;
  scene.environmentIntensity=.72;
}

function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function joinGeometry(parts){
  const positions=[],normals=[],uvs=[],colors=[];
  for(const part of parts){const geometry=part.index?part.toNonIndexed():part;const p=geometry.attributes.position,n=geometry.attributes.normal,u=geometry.attributes.uv,c=geometry.attributes.color;
    for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n?n.getX(i):0,n?n.getY(i):1,n?n.getZ(i):0);uvs.push(u?u.getX(i):0,u?u.getY(i):0);colors.push(c?c.getX(i):1,c?c.getY(i):1,c?c.getZ(i):1);}
    if(geometry!==part)geometry.dispose();part.dispose();
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeBoundingSphere();return g;
}
function colorGeometry(g,color){const c=new THREE.Color(color),colors=[];for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b);g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return g;}
function cylinderBetween(a,b,r1,r2){const v=b.clone().sub(a);const g=new THREE.CylinderGeometry(r2,r1,v.length(),6);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize()));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);return g;}

export function makeForestGeometry(){
  const random=rng(571343),pinePositions=[],pineUvs=[],pineColors=[];
  const addCard=(points,color)=>{for(const i of [0,1,2,0,2,3]){pinePositions.push(...points[i]);pineColors.push(color.r,color.g,color.b);}pineUvs.push(0,0,1,0,1,1,0,0,1,1,0,1);};
  for(let tier=0;tier<17;tier++){
    const y=.18+tier*.047,r=(1-y)*.46;
    for(let branch=0;branch<7;branch++){
      const angle=branch/7*TAU+tier*1.43+random()*.3,length=r*(.78+random()*.35),dx=Math.cos(angle),dz=Math.sin(angle),w=length*.32;
      const color=new THREE.Color(0xffffff).multiplyScalar(.65+y*.42+random()*.12);
      const root=[dx*.025,y+.035,dz*.025],tip=[dx*length,y-.028,dz*length];
      addCard([[root[0]-dz*w*.3,root[1],root[2]+dx*w*.3],[root[0]+dz*w*.3,root[1],root[2]-dx*w*.3],[tip[0]+dz*w,tip[1],tip[2]-dx*w],[tip[0]-dz*w,tip[1],tip[2]+dx*w]],color);
      addCard([[root[0],root[1]+w*.2,root[2]],[root[0],root[1]-w*.2,root[2]],[tip[0],tip[1]-w*.5,tip[2]],[tip[0],tip[1]+w*.5,tip[2]]],color);
    }
  }
  const pine=new THREE.BufferGeometry();pine.setAttribute('position',new THREE.Float32BufferAttribute(pinePositions,3));pine.setAttribute('uv',new THREE.Float32BufferAttribute(pineUvs,2));pine.setAttribute('color',new THREE.Float32BufferAttribute(pineColors,3));pine.computeVertexNormals();pine.computeBoundingSphere();
  const trunk=new THREE.CylinderGeometry(.005,.023,1,7);trunk.translate(0,.5,0);
  const crowns=[],branches=[trunk.clone()];
  for(let i=0;i<24;i++){
    const a=random()*TAU,r=Math.sqrt(random())*.24,y=.49+random()*.37,center=new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
    // Overlapping leaf clusters make an irregular, light-permeable crown.
    // Opaque spheres/cones read as plastic at the roadside.
    for(let card=0;card<12;card++){
      const g=new THREE.PlaneGeometry(.17+random()*.10,.16+random()*.10);g.rotateX((random()-.5)*2.2);g.rotateY(random()*TAU);g.rotateZ((random()-.5)*1.3);
      g.translate(center.x+(random()-.5)*.21,center.y+(random()-.5)*.20,center.z+(random()-.5)*.21);colorGeometry(g,new THREE.Color(0xffffff).multiplyScalar(.67+y*.36+random()*.19));crowns.push(g);
    }
    if(i%3===0)branches.push(cylinderBetween(new THREE.Vector3(0,.25,0),center,.009,.003));
  }
  return{pine,pineTrunk:trunk,leaf:joinGeometry(crowns),leafTrunk:joinGeometry(branches)};
}

export function makeFoliageTexture(kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d'),random=rng(kind==='needles'?323:727);
  if(kind==='needles'){
    c.strokeStyle='#aaa795';c.lineWidth=3;c.beginPath();c.moveTo(128,245);c.quadraticCurveTo(115,120,128,10);c.stroke();
    for(let i=0;i<1100;i++){const y=18+random()*220,x=128+(random()-.5)*Math.sin(y/250*Math.PI)*155;const light=150+random()*100;c.strokeStyle=`rgb(${light},${light},${light})`;c.lineWidth=.8+random()*1.2;c.beginPath();c.moveTo(128+(random()-.5)*12,y+18);c.lineTo(x,y-14-random()*12);c.stroke();}
  }else{
    for(let i=0;i<170;i++){const x=random()*256,y=random()*256,l=170+random()*85;c.fillStyle=`rgb(${l},${l},${l})`;c.beginPath();c.ellipse(x,y,5+random()*6,2+random()*4,random()*TAU,0,TAU);c.fill();}
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}

export function makeGrassGeometry(){
  const pos=[],col=[],uv=[],random=rng(8931),base=new THREE.Color(0x697b40),tip=new THREE.Color(0xb2bc74),color=new THREE.Color();
  for(let blade=0;blade<5;blade++){
    const angle=random()*TAU,dx=Math.cos(angle),dz=Math.sin(angle),height=.55+random()*.35,bend=.07+random()*.15,offsetX=(random()-.5)*.14,offsetZ=(random()-.5)*.14;
    for(let segment=0;segment<2;segment++){
      const t=segment/2,t2=(segment+1)/2;
      const point=(v,side)=>{const width=(1-v)*.012;return[offsetX+dx*bend*v*v-dz*width*side,height*v,offsetZ+dz*bend*v*v+dx*width*side];};
      const points=[point(t,-1),point(t,1),point(t2,1),point(t2,-1)];
      for(const i of [0,1,2,0,2,3]){pos.push(...points[i]);color.copy(base).lerp(tip,i<2?t:t2);col.push(color.r,color.g,color.b);}uv.push(0,t,1,t,1,t2,0,t,1,t2,0,t2);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();g.computeBoundingSphere();return g;
}

export function makeRailGeometry(length){
  const shape=new THREE.Shape();const profile=[[-.06,-.14],[.025,-.09],[-.025,-.025],[.025,.04],[-.06,.12],[-.04,.14],[.055,.04],[.005,-.025],[.055,-.09],[-.04,-.16]];
  profile.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth:length,bevelEnabled:false,steps:1});g.translate(0,0,-length/2);return g;
}

