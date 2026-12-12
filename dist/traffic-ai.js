import {policeEligible,shouldStartPursuit,CITY_BLOCK as B} from './driving-physics.js';
export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function drivingInput(position,yaw,speed,target,targetSpeed=18){
  const dx=target.x-position.x,dz=target.z-position.z,error=wrapAngle(Math.atan2(dx,dz)-yaw);
  const wanted=targetSpeed*Math.max(.18,1-Math.abs(error)*.65);
  return {steer:Math.max(-1,Math.min(1,-error*2.4)),throttle:Math.max(0,Math.min(1,(wanted-speed)*.65)),brake:Math.max(0,Math.min(1,(speed-wanted)*.3)),handbrake:false,boost:false};
}
export function roadAt(p){const x=Math.round(p.x/B)*B,z=Math.round(p.z/B)*B;return Math.abs(p.x-x)<=Math.abs(p.z-z)?{axis:'z',line:x}:{axis:'x',line:z};}
export function chaseWaypoint(p,target){
  const a=roadAt(p),b=roadAt(target);
  if(a.axis===b.axis&&a.line===b.line)return {x:target.x,z:target.z};
  let points;
  if(a.axis==='z'){
    const cross=b.axis==='x'?b.line:Math.round(target.z/B)*B;
    points=[{x:a.line,z:cross},{x:b.axis==='z'?b.line:target.x,z:cross},target];
  }else{
    const cross=b.axis==='z'?b.line:Math.round(target.x/B)*B;
    points=[{x:cross,z:a.line},{x:cross,z:b.axis==='x'?b.line:target.z},target];
  }
  return points.find(v=>Math.hypot(v.x-p.x,v.z-p.z)>11)||target;
}
export class PursuitRules{
  constructor(){this.reset();}
  reset(){this.state='standby';this.escape=0;this.arrest=0;this.cooldown=0;this.starts=0;}
  clear(){this.state='standby';this.escape=0;this.arrest=0;}
  update(dt,{speed,limit,enabled=true,nearest=Infinity}){
    this.cooldown=Math.max(0,this.cooldown-dt);
    if(!policeEligible(limit,enabled)){this.clear();return this.state;}
    if((this.state==='standby'||this.state==='escaped')&&!this.cooldown&&shouldStartPursuit(speed,limit,enabled)){this.state='chasing';this.starts++;this.escape=0;this.arrest=0;}
    if(this.state==='chasing'){
      this.escape=nearest>210?this.escape+dt:0;
      this.arrest=nearest<6&&speed<12?this.arrest+dt:Math.max(0,this.arrest-dt*2);
      if(this.escape>=12){this.state='escaped';this.cooldown=8;}
      if(this.arrest>=3)this.state='busted';
    }
    return this.state;
  }
}
