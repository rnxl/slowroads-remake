const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

// Invert the same curved cross-section used to draw the road. Treating world
// Z as road distance puts the outside tires on an incorrect cross slope.
export function roadCoordinatesAt(x,z,shape){
  let s=z,lateral=0;
  for(let i=0;i<5;i++){const angle=shape.roadAngle(s);lateral=(shape.roadX(s)-x)/Math.cos(angle);s=z-Math.sin(angle)*lateral;}
  const angle=shape.roadAngle(s);lateral=(shape.roadX(s)-x)/Math.cos(angle);return {s,lateral};
}
export function roadCollisionHeight(x,z,shape){
  const c=roadCoordinatesAt(x,z,shape),edge=smooth(3.6,4.5,Math.abs(c.lateral));
  return shape.ground(c.s,c.lateral)+.027*(1-edge)-.008*edge;
}
export function updateRoadCollision(physics,center,shape){
  if(physics.roadCollisionCenter===center&&physics.statics.has('road:'+center+':0'))return;
  physics.roadCollisionCenter=center;
  for(const key of [...physics.statics.keys()])if((key.startsWith('land:')||key.startsWith('road:'))&&Math.abs(Number(key.split(':')[1])-center)>1)physics.removeStaticGroup(key);
  for(let tile=center-1;tile<=center+1;tile++){
    const maxZ=(tile+1)*160;
    if(!physics.statics.has('land:'+tile)){
      const minX=Math.floor((shape.roadX(tile*160)-128)/4)*4,heights=[];
      for(let i=0;i<=64;i++){const row=[];for(let j=0;j<=40;j++){const x=minX+i*4,z=maxZ-j*4,c=roadCoordinatesAt(x,z,shape);row.push(roadCollisionHeight(x,z,shape)-.5*(1-smooth(7,12,Math.abs(c.lateral))));}heights.push(row);}
      physics.addHeightfield('land:'+tile,minX,maxZ,heights,4);
    }
    // Short tiles keep the X sample count >= Z sample count, as required by
    // Cannon's heightfield ray bounds, while following the curve closely.
    for(let part=0;part<5;part++){
      const key=`road:${tile}:${part}`;if(physics.statics.has(key))continue;
      const start=tile*160+part*32,end=start+32,xs=[];for(let s=start;s<=end;s+=4)xs.push(shape.roadX(s));
      const minX=Math.floor(Math.min(...xs)-16),maxX=Math.max(minX+32,Math.ceil(Math.max(...xs)+16)),heights=[];
      for(let x=minX;x<=maxX;x++){const row=[];for(let j=0;j<=32;j++)row.push(roadCollisionHeight(x,end-j,shape));heights.push(row);}
      physics.addHeightfield(key,minX,end,heights,1);
    }
  }
}
