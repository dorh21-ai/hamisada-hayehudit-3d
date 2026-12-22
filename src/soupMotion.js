import { Vector2 } from 'three';

// Local X/Z in the photo-scale coordinates of the broth mesh. The camera is
// orthographic, so the projected water plane has an exact 2 x 2 inverse.
export const soupUnits=1168;
export function hitBroth(matrix,worldX,worldY,hit){
  const m=matrix.elements;
  const det=m[0]*m[9]-m[8]*m[1];
  if(Math.abs(det)<1e-7 || m[6]<=0)return false;
  const dx=(worldX-m[12])*soupUnits-167*m[4];
  const dy=(worldY-m[13])*soupUnits-167*m[5];
  const x=(dx*m[9]-dy*m[8])/det+6;
  const z=(dy*m[0]-dx*m[1])/det-92;
  // Reject the band of water hidden by the near rim, especially at low pitch.
  if(Math.hypot(x,z)>332 || Math.hypot(x+50*m[2]/m[6],z+50*m[10]/m[6])>344)return false;
  hit.set(x,z);
  return true;
}

function floater(x,z,radius) {
  const home=new Vector2(x,z);
  return {home,pos:home.clone(),velocity:new Vector2(),radius};
}

function spring(body,target,frequency,maxSpeed,h){
  const {pos,velocity:v}=body;
  const damp=1.84*frequency;
  v.x+=h*((target.x-pos.x)*frequency*frequency-damp*v.x);
  v.y+=h*((target.y-pos.y)*frequency*frequency-damp*v.y);
  v.clampLength(0,maxSpeed);
  pos.addScaledVector(v,h);
}

// Clip only the outward part of the velocity so the dumpling can slide
// along the rim or around the pick instead of bouncing or stopping dead.
function confine({pos,velocity:v,radius}){
  const r=pos.length(),edge=326-radius;
  if(r>edge){
    pos.multiplyScalar(edge/r);
    v.addScaledVector(pos,-Math.max(0,v.dot(pos))/(edge*edge));
  }
  // The gap behind the pick is too narrow for the ball. Use a smooth
  // tangent parabola across it so nothing wedges between wood and porcelain.
  const dx=pos.x-23.36,gap=radius+9;
  const front=-203+gap-dx*dx/(2*gap);
  if(pos.y<front){
    pos.y=front;
    const slope=dx/gap;
    const inward=Math.min(0,v.x*slope+v.y)/(1+slope*slope);
    v.x-=inward*slope; v.y-=inward;
  }
}

function separate(a,b,weight){
  const dx=a.pos.x-b.pos.x,dz=a.pos.y-b.pos.y;
  const dist=Math.hypot(dx,dz), overlap=a.radius+b.radius-dist;
  if(overlap<=0)return;
  const x=dist?dx/dist:0,z=dist?dz/dist:1;
  const impulse=Math.max(0,(b.velocity.x-a.velocity.x)*x+(b.velocity.y-a.velocity.y)*z);
  a.pos.x+=weight*x*overlap; a.pos.y+=weight*z*overlap;
  b.pos.x-=(1-weight)*x*overlap; b.pos.y-=(1-weight)*z*overlap;
  a.velocity.x+=weight*x*impulse; a.velocity.y+=weight*z*impulse;
  b.velocity.x-=(1-weight)*x*impulse; b.velocity.y-=(1-weight)*z*impulse;
}

export function createSoupMotion(){
  const ball=floater(248,85,61);
  const sprig=floater(-168,55,88),leaf=floater(-176,-75,43);
  const bodies=[ball,sprig,leaf];
  const target=new Vector2();
  function reset(){
    for(const body of bodies){
      body.pos.copy(body.home);
      body.velocity.set(0,0);
    }
  }
  function step(dt,hit){
    if(dt<=0)return;
    target.copy(hit||ball.home).clampLength(0,264);
    target.y=Math.max(target.y,-133-(target.x-23.36)**2/140);
    const n=Math.ceil(dt*120),h=dt/n;
    for(let i=0;i<n;i++){
      spring(ball,target,hit?9:3.7,hit?725:390,h);
      spring(sprig,sprig.home,3,310,h);
      spring(leaf,leaf.home,3.4,350,h);
      // The lighter leaves move aside when a current reaches them. The
      // two clusters can drift separately but cannot pass through the pick.
      for(let j=0;j<4;j++){
        separate(ball,sprig,.22);
        separate(ball,leaf,.14);
        separate(sprig,leaf,.38);
        for(const body of bodies)confine(body);
      }
    }
  }
  return {ball,sprig,leaf,step,reset};
}
