import * as T from './vendor/three.module.js';
import {makeRoadWheel} from './road-wheels.js';
import {vehicleSpec} from './vehicle-specs.js';
import {box,panel,line,ellipsoid,label,roundMesh,loftBody,sideBody,canopy,batch} from './model-geometry.js';

const ROADSTER=[[-2.30,.74,.52,.24,.03],[-2.14,.94,.54,.29,.08],[-1.40,1.02,.54,.29,.20],[-.72,.985,.51,.29,.13],[0,.915,.49,.28,.09],[.80,.96,.48,.27,.12],[1.40,1.0,.49,.265,.20],[1.95,.91,.44,.22,.10],[2.22,.77,.415,.16,.03],[2.30,.61,.42,.115,0]];
export function roadsterShell(material,detail=1){const mesh=loftBody(ROADSTER,material,{rows:detail?200:80,segments:detail?80:48,axles:[1.40,-1.40],radius:.424,axleHeight:.355,innerX:.70});mesh.userData.exteriorBody=true;return mesh;}
function materials(glass){
  const glazing=glass.clone();glazing.color.set(0x070f19);glazing.transparent=false;glazing.opacity=1;glazing.depthWrite=true;glazing.roughness=.065;glazing.metalness=.15;glazing.envMapIntensity=.95;glazing.clearcoat=.45;glazing.side=T.DoubleSide;glazing.userData.glazing=true;
  return {glass:glazing,dark:new T.MeshStandardMaterial({color:0x10171b,roughness:.55,metalness:.18}),rubber:new T.MeshStandardMaterial({color:0x080d11,roughness:.85}),metal:new T.MeshStandardMaterial({color:0xb1bec5,roughness:.20,metalness:.94}),white:new T.MeshStandardMaterial({color:0xd9edff,emissive:0xe8f5ff,emissiveIntensity:.7,roughness:.15}),red:new T.MeshPhysicalMaterial({color:0x9b1018,emissive:0xff1625,emissiveIntensity:.45,roughness:.16,clearcoat:1}),seat:new T.MeshStandardMaterial({color:0x303a40,roughness:.92})};
}
function wheelSet(group,kind,style='alloy'){
  const spec=vehicleSpec(kind),wheels=[];
  for(const z of spec.axles)for(const side of [-1,1]){const wheel=makeRoadWheel(spec.radius,spec.wheelWidth,style);wheel.position.set(side*spec.track/2,spec.radius,z);group.add(wheel);wheels.push(wheel);}
  return wheels;
}
function finish(group,kind,wheels,lamps){group.traverse(o=>{if(o.isMesh){o.castShadow=!o.material.transparent&&!o.userData.window;o.receiveShadow=true;}});return{group,kind,wheels,lamps,wheelMap:wheels.map((_,i)=>i)};}
function dash(group,m,width,height,z,driverX,detail=true){
  roundMesh(group,width,.18,.52,.06,m.dark,0,height,z);
  if(!detail)return;
  const screen=label(group,'00     DRIVE',.48,.21,driverX,height+.20,z-.23,'#0c1922','#9fdbed',true);screen.rotation.x=.12;
  const display=label(group,'SLOW ROADS',.33,.45,0,height+.07,z-.24,'#111e26','#bdcdd5',true);display.rotation.x=.12;
  const rim=new T.Mesh(new T.TorusGeometry(.17,.021,10,40),m.dark);rim.position.set(driverX,height+.18,z-.39);rim.rotation.x=-.18;group.add(rim);
  line(group,[[driverX-.14,height+.18,z-.39],[driverX,height+.14,z-.39],[driverX+.14,height+.18,z-.39]],.018,m.metal);
}
export function makeRoadster(body,glass,{detail=1,police=false}={}){
  const group=new T.Group(),paint=new T.Group(),trim=new T.Group(),structure=new T.Group(),cabin=new T.Group(),m=materials(glass),lamps=[];group.add(paint,trim,structure,cabin);
  paint.add(roadsterShell(body,detail));
  const glassSections=[[-1.54,.56,.84,.90],[-1.10,.68,.86,1.12],[-.55,.733,.855,1.27],[.02,.75,.825,1.275],[.53,.735,.79,1.13],[1.14,.675,.746,.79]];
  cabin.add(canopy(glassSections,m.glass));
  // A narrow painted perimeter surrounds one continuous curved greenhouse.
  for(const side of [-1,1]){
    const s=x=>side*x;
    line(structure,[[s(.56),.85,-1.54],[s(.69),.91,-1.04],[s(.744),.93,-.43],[s(.75),.87,.28],[s(.713),.80,.82],[s(.675),.75,1.14]],.025,body,true);
    line(structure,[[s(.64),1.15,-.92],[s(.60),1.26,-.46],[s(.60),1.27,-.03],[s(.65),1.19,.35],[s(.70),.98,.78],[s(.675),.75,1.14]],.024,body,true);
    line(trim,[[s(.742),.86,-.89],[s(.90),.67,-.91],[s(.928),.28,-.69],[s(.916),.235,.80],[s(.954),.57,1.03],[s(.84),.78,1.04]],.0035,m.rubber,true);
    line(trim,[[s(.916),.235,-.81],[s(.90),.21,0],[s(.93),.23,.83]],.034,m.dark,true);
    for(const z of [-1.40,1.40]){const liner=new T.Mesh(new T.CircleGeometry(.423,48,0,Math.PI),m.rubber);liner.rotation.y=side*Math.PI/2;liner.position.set(s(.705),.355,z);trim.add(liner);}
    line(trim,[[s(.943),.73,-.43],[s(.945),.73,-.23]],.012,m.dark);
    line(trim,[[s(.735),.87,.57],[s(1.00),.83,.63]],.019,m.dark);
    ellipsoid(paint,s(1.04),.846,.63,.15,.055,.17,body);ellipsoid(trim,s(1.13),.852,.61,.012,.040,.105,m.metal);
    const head=[[s(.54),.57,2.282],[s(.87),.655,2.105],[s(.91),.695,1.957],[s(.66),.65,2.142]];
    trim.add(panel(head,m.dark));line(trim,[[s(.56),.587,2.292],[s(.77),.63,2.183],[s(.875),.676,2.080]],.009,m.white,true);
    line(trim,[[s(.64),.625,2.205],[s(.81),.668,2.10],[s(.89),.69,2.01]],.0055,m.white,true);
    // Rear lamps wrap around the haunches instead of sitting on square boxes.
    const lamp=line(trim,[[s(.44),.748,-2.316],[s(.70),.751,-2.30],[s(.89),.78,-2.12]],.019,m.red,true);lamps.push(lamp);
    line(trim,[[s(.48),.700,-2.318],[s(.72),.704,-2.27],[s(.85),.732,-2.15]],.006,m.red,true);
    line(trim,[[s(.54),.33,2.327],[s(.77),.35,2.28],[s(.89),.40,2.19]],.018,m.dark,true);
    if(detail){
      line(trim,[[s(.46),.77,1.02],[s(.52),.738,1.42],[s(.51),.65,1.91],[s(.38),.57,2.22]],.003,m.rubber,true);
      const caliper=new T.Mesh(new T.CapsuleGeometry(.045,.10,3,8),m.red);for(const z of [-1.4,1.4]){const c=caliper.clone();c.position.set(s(.86),.38,z+.20);trim.add(c);}
      const seat=roundMesh(cabin,.46,.47,.17,.065,m.seat,s(.43),.76,-.48);seat.rotation.x=-.18;roundMesh(cabin,.27,.13,.14,.05,m.seat,s(.43),1.025,-.55);
    }
  }
  trim.add(panel([[-.70,.39,2.325],[.70,.39,2.325],[.57,.22,2.335],[-.57,.22,2.335]],m.dark));
  line(trim,[[-.83,.20,2.245],[0,.18,2.34],[.83,.20,2.245]],.035,m.dark,true);
  roundMesh(trim,1.63,.15,.095,.035,m.dark,0,.25,-2.25);
  for(let i=-3;i<=3;i++)box(trim,.014,.13,.20,m.dark,i*.20,.20,-2.27);
  line(paint,[[-.84,.85,-2.10],[0,.82,-2.23],[.84,.85,-2.10]],.026,body,true);
  if(detail){const badge=label(trim,'T',.085,.10,0,.67,2.02,null,'#e4ebec');badge.rotation.x=-Math.PI/2;label(trim,'T E S L A',.48,.075,0,.65,-2.319,null,'#e4ebec',true);label(trim,'ROADSTER',.43,.10,0,.43,-2.323,'#e2e5df','#253138',true);dash(cabin,m,1.48,.73,.68,-.40);}
  if(police){roundMesh(trim,1.1,.08,.30,.03,m.dark,0,1.32,-.25);}
  batch(paint,true);batch(structure);batch(trim);batch(cabin);
  const wheels=wheelSet(group,0,'sport');return finish(group,0,wheels,lamps);
}

export function makeCybertruck(body,glass,{detail=1}={}){
  const group=new T.Group(),paint=new T.Group(),trim=new T.Group(),cabin=new T.Group(),m=materials(glass),lamps=[],spec=vehicleSpec(3);group.add(paint,trim,cabin);
  const shell=sideBody({rear:-2.987,front:2.696,bottom:.28,width:2.016,axles:spec.axles,radius:.54,axleHeight:.44,upper:[[2.696,1.015],[1.46,1.13],[.20,1.79],[-1.13,1.625],[-2.987,1.14]],bevel:.008},body);
  const positions=shell.geometry.attributes.position;for(let i=0;i<positions.count;i++){const y=positions.getY(i);if(y>1.13)positions.setX(i,positions.getX(i)*(1-.20*(y-1.13)));}shell.geometry.computeVertexNormals();paint.add(shell);
  const wx=y=>1.008*(1-.20*Math.max(0,y-1.13))+.012;
  cabin.add(panel([[-1.00,1.18,1.49],[1.00,1.18,1.49],[.87,1.825,.195],[-.87,1.825,.195]],m.glass));
  cabin.add(panel([[-.87,1.825,.195],[.87,1.825,.195],[.91,1.655,-1.13],[-.91,1.655,-1.13]],m.glass));
  trim.add(panel([[-.81,1.61,-1.18],[.81,1.61,-1.18],[.83,1.17,-2.90],[-.83,1.17,-2.90]],m.dark));
  for(const side of [-1,1]){
    const s=x=>side*x;
    cabin.add(panel([[s(wx(1.19)),1.19,1.35],[s(wx(1.735)),1.735,.18],[s(wx(1.59)),1.59,-.94],[s(wx(1.185)),1.185,-1.00]],m.glass));
    line(trim,[[s(wx(1.185)),1.185,-.18],[s(wx(1.70)),1.70,-.10]],.022,m.dark);
    for(const z of [-1.08,-.15,1.36])line(trim,[[s(1.019),.36,z],[s(1.02),1.13,z]],.0035,m.dark);
    for(const z of [-.66,.80])box(trim,.018,.012,.25,m.dark,s(1.023),1.10,z);
    for(const axle of spec.axles)line(trim,[[s(1.04),.34,axle-.59],[s(1.07),.91,axle-.39],[s(1.07),.99,axle+.36],[s(1.04),.34,axle+.59]],.060,m.dark);
    line(trim,[[s(1.02),.29,-2.88],[s(1.02),.27,2.57]],.064,m.dark);
    const mirror=panel([[s(1.03),1.17,.93],[s(1.22),1.23,1.00],[s(1.19),1.10,.73]],m.dark);trim.add(mirror);
    box(trim,.38,.065,.032,m.white,s(.72),.60,2.735);
    box(trim,.16,.045,.025,m.red,s(.91),.43,-3.008);
  }
  box(trim,1.97,.043,.024,m.white,0,1.012,2.724);box(trim,1.98,.10,.045,m.dark,0,.39,2.72);
  const tail=box(trim,1.97,.052,.026,m.red,0,1.13,-3.005);lamps.push(tail);
  box(trim,1.96,.14,.16,m.dark,0,.32,-3.00);box(trim,.24,.18,.18,m.dark,0,.22,-3.04);
  if(detail){
    for(let z=-1.23;z>-2.84;z-=.085){const y=1.61+(z+1.18)*.256;box(trim,1.61,.012,.019,m.rubber,0,y+.009,z);}
    label(trim,'CYBERTRUCK',.55,.085,0,.83,-3.011,null,'#48525a',true);label(trim,'CYBER',.45,.11,0,.57,-3.017,'#dadcd4','#20272a',true);
    dash(cabin,m,1.78,1.04,.96,-.43);for(const side of [-1,1])roundMesh(cabin,.47,.63,.19,.07,m.seat,side*.46,1.0,-.27);
  }
  batch(paint,true);batch(trim);batch(cabin);return finish(group,3,wheelSet(group,3,'truck'),lamps);
}

export function makeMegaBus(body,glass){
  const group=new T.Group(),paint=new T.Group(),trim=new T.Group(),cabin=new T.Group(),m=materials(glass),spec=vehicleSpec(1),lamps=[];group.add(paint,trim,cabin);
  paint.add(sideBody({rear:-7.13,front:7.13,bottom:.28,width:2.51,axles:spec.axles,radius:.64,axleHeight:.51,upper:[[7.13,4.27],[6.98,4.42],[-6.98,4.42],[-7.13,4.27]],bevel:.11},body));
  // Two distinct decks, curved corners and a full-width front glazing stack.
  for(const [y,h]of [[1.91,1.02],[3.54,1.18]]){
    roundMesh(cabin,2.77,h,14.12,.12,m.glass,0,y,0);
    for(const z of [-7.262,7.262]){const front=roundMesh(cabin,2.42,h,.046,.02,m.glass,0,y,z);front.userData.window=true;}
  }
  for(const side of [-1,1]){
    const s=x=>side*x;
    for(let z=-6.9;z<7.0;z+=1.38)for(const y of [1.91,3.54])box(paint,.045,1.25,.065,body,s(1.405),y,z);
    box(trim,.055,.13,13.95,m.dark,s(1.35),2.66,0);box(trim,.06,.08,13.94,m.metal,s(1.35),1.23,0);
    line(trim,[[s(1.35),.35,-6.97],[s(1.35),.35,6.97]],.055,m.dark);
    box(trim,.16,.51,.38,m.dark,s(1.51),2.1,6.48);line(trim,[[s(1.29),2.32,6.61],[s(1.51),2.32,6.48]],.035,m.metal);
    for(const y of [.67,.87,1.06]){
      const head=roundMesh(trim,.24,.105,.045,.025,y===1.06?m.red:m.white,s(1.10),y,7.30);
      if(y===1.06)head.material=m.white;
      const rear=roundMesh(trim,.18,.11,.045,.025,m.red,s(1.15),y,-7.30);lamps.push(rear);
    }
    for(let z=-6.8;z<7;z+=2.7)box(trim,.025,.035,.13,m.white,s(1.37),.76,z);
    for(const z of [-5.9,-1.8,2.0])line(trim,[[s(1.37),.40,z],[s(1.37),1.22,z]],.008,m.dark);
  }
  label(trim,'MEGA  ·  DOUBLE DECKER',2.5,.22,0,.82,-7.294,'#15232c','#c4d2d7',true);
  // Passenger doors, handrails and repeated seats reinforce the bus's scale.
  for(const z of [5.9,-.6]){
    box(trim,.042,2.11,1.14,m.dark,1.364,1.39,z);
    for(const dz of [-.28,.28]){const door=panel([[1.39,.58,z+dz-.24],[1.39,2.24,z+dz-.24],[1.39,2.24,z+dz+.24],[1.39,.58,z+dz+.24]],m.glass);door.userData.window=true;cabin.add(door);}
    line(trim,[[1.40,.60,z],[1.40,2.26,z]],.015,m.metal);
  }
  roundMesh(trim,2.47,.22,.13,.055,m.dark,0,.38,7.28);roundMesh(trim,2.47,.22,.13,.055,m.dark,0,.38,-7.28);
  label(trim,'24  HILLS EXPRESS',2.24,.31,0,2.60,7.292,'#081715','#e4ba4f');
  label(trim,'24',.56,.31,0,2.60,-7.294,'#081715','#e4ba4f',true);
  label(trim,'BIG BUS',.48,.11,0,.65,7.309,'#e6e9df','#22303b');
  for(const z of [-4.9,-2.0,1.3])roundMesh(trim,1.80,.18,1.6,.08,m.dark,0,4.56,z);
  for(let z=-6;z<4.3;z+=.78)for(const side of [-1,1])for(const y of [1.28,2.97])roundMesh(cabin,.42,.61,.16,.05,m.seat,side*.84,y,z);
  dash(cabin,m,2.25,1.26,6.35,-.70);
  line(trim,[[-1.13,1.41,7.309],[-.12,1.65,7.309]],.016,m.dark);line(trim,[[.13,1.41,7.309],[1.15,1.65,7.309]],.016,m.dark);
  batch(paint,true);batch(trim);batch(cabin);return finish(group,1,wheelSet(group,1),lamps);
}
