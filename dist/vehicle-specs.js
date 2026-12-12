// Shared render/physics dimensions. Original game models, not factory CAD.
const vehicles=[
  {name:'TESLA ROADSTER',mass:1450,cg:.60,mount:-.035,radius:.355,wheelbase:2.80,track:1.82,rest:.28,accel:7.2,steer:.50,width:2.04,length:4.60,height:1.28,axles:[1.40,-1.40],wheelWidth:.275,
    chase:[2.55,6.5,11,.25],bonnet:[1.0,-1.65,30,.95],interior:[1.10,.12,30,1.04],showcase:[3.5,6.8,2.0,.55],headlamp:[2.32,.61]},
  {name:'MEGA DOUBLE-DECKER',mass:21000,cg:1.35,mount:-.48,radius:.51,wheelbase:9.70,track:2.40,rest:.42,accel:3.6,steer:.48,width:2.75,length:14.4,height:4.55,axles:[4.85,-3.35,-4.85],wheelWidth:.34,
    chase:[8.3,19.5,9,1.5],bonnet:[2.05,-7.35,35,2],interior:[1.85,-5.85,35,1.82],showcase:[11,16,5.7,2.0],headlamp:[7.31,.83]},
  {name:'SUR-RON LIGHT BEE X',mass:131,cg:.59,mount:-.125,radius:.3113,wheelbase:1.26,track:0,rest:.28,accel:7.5,steer:.43,width:.80,length:1.87,height:1.12,axles:[.63,-.63],wheelWidth:.085,
    chase:[2.9,6.7,10.5,.2],bonnet:[1.25,-1.5,30,1.1],interior:[1.3,.45,30,1.25],showcase:[1.7,2.7,1.05,.55],headlamp:[.75,1]},
  {name:'TESLA CYBERTRUCK',mass:3100,cg:.79,mount:-.045,radius:.44,wheelbase:3.635,track:1.772,rest:.37,accel:6.5,steer:.48,width:2.032,length:5.683,height:1.794,axles:[1.8175,-1.8175],wheelWidth:.31,
    chase:[3.6,8.7,12,.65],bonnet:[1.6,-2.0,35,1.5],interior:[1.52,-.20,35,1.48],showcase:[4.5,8.5,2.7,.85],headlamp:[2.72,.98]}
];
export const VEHICLE_NAMES=vehicles.map(v=>v.name);
export function vehicleSpec(kind=0){const v=vehicles[kind]||vehicles[0];return {...v,axles:[...v.axles]};}
