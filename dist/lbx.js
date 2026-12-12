import * as T from './vendor/three.module.js';

// Original, dimensioned recreation of the classic 19/19-inch Light Bee X.
// Coordinates are metres, +Z forward. Wheelbase 1.26 m; seat 0.83 m.
export function makeLBX(accent='#e8eae4'){
  const group=new T.Group(),wheels=[],lamps=[];
  const black=new T.MeshStandardMaterial({color:0x111617,roughness:.48,metalness:.55});
  const plastic=new T.MeshStandardMaterial({color:0x15191b,roughness:.72});
  const metal=new T.MeshStandardMaterial({color:0xaab0b3,metalness:.9,roughness:.25});
  const gold=new T.MeshStandardMaterial({color:0xc5a269,metalness:.85,roughness:.24});
  const rubber=new T.MeshStandardMaterial({color:0x101214,roughness:.97});
  const paint=new T.MeshStandardMaterial({color:accent,metalness:.45,roughness:.3});
  function add(g,m,parent=group){const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
  function box(w,h,d,m,x,y,z,rx=0){const o=add(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.x=rx;return o;}
  function rod(a,b,r,m,parent=group,r2=r){a=new T.Vector3(...a);b=new T.Vector3(...b);const o=add(new T.CylinderGeometry(r2,r,a.distanceTo(b),12),m,parent);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());return o;}
  function disc(r,width,m,x,y,z,parent=group){const o=add(new T.CylinderGeometry(r,r,width,40),m,parent);o.rotation.z=Math.PI/2;o.position.set(x,y,z);return o;}
  // Forged perimeter frame: open triangles remain visible around the battery.
  for(const side of [-1,1]){
    const x=side*.105;
    const plate=new T.Shape();plate.moveTo(-.24,.31);plate.lineTo(.30,.75);plate.lineTo(.25,.80);plate.lineTo(-.10,.82);plate.lineTo(-.21,.75);plate.lineTo(.13,.74);plate.lineTo(-.30,.37);plate.closePath();
    const plateGeometry=new T.ExtrudeGeometry(plate,{depth:.035,bevelEnabled:true,bevelSize:.005,bevelThickness:.005,bevelSegments:2,steps:1});
    // Shape (z,y) is extruded across X, making the flat forged side spar.
    const matrix=new T.Matrix4().set(0,0,1,x-.0175,0,1,0,0,1,0,0,0,0,0,0,1);plateGeometry.applyMatrix4(matrix);const faces=[];for(let i=0;i<plateGeometry.attributes.position.count;i+=3)faces.push(i,i+2,i+1);plateGeometry.setIndex(faces);add(plateGeometry,black);
    rod([x,.80,-.17],[x,.35,-.24],.020,black);
    rod([x,.77,-.12],[x,.79,-.58],.018,black);
    rod([x,.50,-.22],[x,.78,-.52],.018,black);
    // Braced rear swing arm, chain adjusters, foot pegs.
    rod([x,.36,-.19],[side*.075,.3113,-.63],.025,black);
    rod([x,.45,-.27],[side*.075,.3113,-.63],.016,black);
    box(.045,.035,.10,metal,side*.095,.3113,-.61);
    box(.015,.022,.22,paint,side*.13,.365,-.43,-.08);
    rod([x,.32,-.25],[side*.23,.32,-.25],.016,metal);
    box(.075,.018,.055,black,side*.22,.325,-.25);
    for(let i=0;i<4;i++)box(.009,.012,.05,metal,side*(.19+i*.012),.34,-.25);
  }
  box(.19,.40,.29,plastic,0,.568,.025,-.28);
  box(.20,.035,.29,black,0,.778,-.034,-.10);
  box(.12,.02,.09,metal,0,.794,-.02);
  box(.23,.065,.53,rubber,0,.822,-.32,-.03);
  box(.18,.028,.44,plastic,0,.79,-.62,-.15);
  box(.18,.025,.40,plastic,0,.665,.65,.07);
  box(.11,.24,.075,black,0,.54,.255,-.28);
  for(let i=0;i<9;i++)box(.13,.009,.08,metal,0,.43+i*.021,.25,-.28);
  disc(.11,.22,black,0,.34,-.14);disc(.071,.231,metal,0,.34,-.14);
  disc(.065,.01,gold,.126,.34,-.14);
  // Rear coil-over, linkage and a gold O-ring chain on the left side.
  rod([0,.42,-.27],[0,.72,-.19],.024,metal);
  const helix=[];for(let i=0;i<=180;i++){const t=i/180,a=t*Math.PI*20;helix.push(new T.Vector3(Math.cos(a)*.041,.445+t*.245,-.265+t*.065+Math.sin(a)*.041));}
  add(new T.TubeGeometry(new T.CatmullRomCurve3(helix),180,.008,6,false),gold);
  rod([-.11,.34,-.14],[-.11,.399,-.63],.0045,gold);rod([-.11,.299,-.14],[-.11,.229,-.63],.0045,gold);
  // Inverted telescopic fork, triple clamps and handlebar.
  for(const side of [-1,1]){
    rod([side*.072,.3113,.63],[side*.072,.75,.42],.018,metal);
    rod([side*.072,.57,.51],[side*.072,.96,.325],.026,gold);
    box(.040,.20,.035,plastic,side*.072,.435,.578,-.42);
    box(.04,.025,.12,black,side*.072,.97,.33);
    rod([side*.06,1.00,.31],[side*.26,1.045,.31],.013,black);
    rod([side*.26,1.045,.31],[side*.39,1.035,.27],.018,rubber);
    rod([side*.26,1.025,.36],[side*.385,1.02,.33],.007,metal);
    disc(.015,.012,metal,side*.082,.78,.41);
  }
  rod([-.09,.90,.35],[.09,.90,.35],.018,black);
  rod([-.09,.96,.325],[.09,.96,.325],.018,black);
  box(.09,.035,.065,black,0,1.03,.32,-.4);
  box(.065,.005,.04,new T.MeshBasicMaterial({color:0x91c5b1}),0,1.05,.325,-.4);
  box(.17,.12,.065,plastic,0,.89,.412,-.3);
  box(.125,.055,.012,new T.MeshStandardMaterial({color:0xd6e8dd,emissive:0xabbfb0,emissiveIntensity:.6}),0,.9,.453,-.3);
  const tail=box(.09,.025,.025,new T.MeshStandardMaterial({color:0xb22021,emissive:0xf32020,emissiveIntensity:.5}),0,.79,-.81);lamps.push(tail);
  const hose=[new T.Vector3(-.3,1.04,.33),new T.Vector3(-.13,.85,.46),new T.Vector3(-.11,.56,.61),new T.Vector3(-.085,.32,.63)];
  add(new T.TubeGeometry(new T.CatmullRomCurve3(hose),24,.003,5,false),rubber);
  for(const z of [.63,-.63]){
    const wheel=new T.Group();group.add(wheel);wheel.position.set(0,.3113,z);wheels.push(wheel);
    const tire=add(new T.TorusGeometry(.273,.0383,10,64),rubber,wheel);tire.rotation.y=Math.PI/2;
    const rim=add(new T.TorusGeometry(.236,.008,6,64),black,wheel);rim.rotation.y=Math.PI/2;
    disc(.03,.13,metal,0,0,0,wheel);
    for(let i=0;i<32;i++){const a=i/32*Math.PI*2;rod([i%2?.038:-.038,Math.sin(a+.16)*.03,Math.cos(a+.16)*.03],[0,Math.sin(a)*.233,Math.cos(a)*.233],.0016,metal,wheel);}
    for(let i=0;i<40;i++)for(const side of [-1,0,1]){const a=i/40*Math.PI*2+side*.025,o=add(new T.BoxGeometry(.024,.020,.025),rubber,wheel);o.position.set(side*.026,Math.cos(a)*.302,Math.sin(a)*.302);o.rotation.x=a;}
    const rotor=add(new T.RingGeometry(.065,.102,48),metal,wheel);rotor.rotation.y=Math.PI/2;rotor.position.x=-.055;
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;const hole=add(new T.CircleGeometry(.004,6),black,wheel);hole.rotation.y=Math.PI/2;hole.position.set(-.056,Math.sin(a)*.085,Math.cos(a)*.085);}
    box(.036,.065,.035,black,-.075,.355,z+.07);
    if(z<0){const sprocket=add(new T.RingGeometry(.037,.081,40),gold,wheel);sprocket.rotation.y=Math.PI/2;sprocket.position.x=.065;}
    // Batch the small wheel detail by material; dynamic wheel stays one transform.
    batch(wheel);
  }
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const c=canvas.getContext('2d');c.clearRect(0,0,512,128);c.fillStyle='#eee';c.font='italic bold 69px sans-serif';c.fillText('SUR-RON',6,72);c.fillStyle='#da9e46';c.font='26px sans-serif';c.fillText('LIGHT BEE X',8,111);const decal=new T.CanvasTexture(canvas);decal.colorSpace=T.SRGBColorSpace;
  for(const side of [-1,1]){const o=add(new T.PlaneGeometry(.28,.07),new T.MeshStandardMaterial({map:decal,transparent:true,depthWrite:false,roughness:.5}));o.rotation.y=side*Math.PI/2;o.position.set(side*.108,.63,.06);}
  batch(group,new Set(wheels));
  group.userData.model='Classic Sur-Ron Light Bee X recreation';group.userData.dimensions={wheelbase:1.26,seatHeight:.83,wheelDiameter:.6226,handlebarWidth:.78};
  return {group,wheels,lamps,paint};
}

function batch(group,exclude=new Set()){
  const batches=new Map();
  for(const o of [...group.children]){if(!o.isMesh||exclude.has(o))continue;o.updateMatrix();const indexed=o.geometry.clone().applyMatrix4(o.matrix),g=indexed.index?indexed.toNonIndexed():indexed;if(g!==indexed)indexed.dispose();let b=batches.get(o.material);if(!b){b={p:[],n:[],uv:[]};batches.set(o.material,b);}for(const x of g.attributes.position.array)b.p.push(x);for(const x of g.attributes.normal.array)b.n.push(x);if(g.attributes.uv)for(const x of g.attributes.uv.array)b.uv.push(x);g.dispose();o.geometry.dispose();group.remove(o);}
  for(const [material,b]of batches){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));if(b.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));const mesh=new T.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}
}
