// All motion here is in CSS pixels and seconds. Pointer events only move a
// target. Integrating once per display frame avoids timer-driven kicks and
// makes a trackpad and a high-frequency mouse feel the same.
export function createMotion(){
  return {x:0,y:0,vx:0,vy:0,lift:0,spin:0,omega:0};
}
export function createCursor(){
  return {x:0,y:0,tx:0,ty:0,vx:0,vy:0,presence:0,active:false};
}
export function aim(c,x,y){
  if(!c.active){
    c.x=x;c.y=y;c.vx=c.vy=0;c.presence=0;
  }
  c.active=true;c.tx=x;c.ty=y;
}
export function follow(c,dt){
  const a=1-Math.exp(-dt*14);
  const dx=(c.tx-c.x)*a,dy=(c.ty-c.y)*a;
  c.x+=dx;c.y+=dy;
  const ease=1-Math.exp(-dt*10);
  c.vx+=(dx/Math.max(dt,1e-6)-c.vx)*ease;
  c.vy+=(dy/Math.max(dt,1e-6)-c.vy)*ease;
  c.presence+=((c.active?1:0)-c.presence)*(1-Math.exp(-dt*(c.active?9:5)));
}
// A continuously varying pressure field bends the path around the cursor.
// Velocity contributes a little shear. No collision thresholds or snap-back.
export function drift(m,c,homeX,homeY,radius,dt,bias,weight=1){
  const x=homeX+m.x-c.x, y=homeY+m.y-c.y;
  const r2=x*x+y*y;
  const local=Math.max(0,1-r2/(radius*radius));
  const flow=local*local*c.presence;
  const speed=Math.hypot(c.vx,c.vy);
  const sweep=speed/(speed+radius*3.25);
  const ux=c.vx/(speed+1),uy=c.vy/(speed+1);
  const soft=radius*.145;
  const mag=1/Math.sqrt(r2+soft*soft);
  const nx=(x+soft*.24*Math.cos(bias))*mag;
  const ny=(y+soft*.24*Math.sin(bias))*mag;
  // Ease the pressure as a slice travels farther out or begins to catch up
  // with the pointer. This avoids carrying a slice along an entire swipe.
  const distance2=(m.x*m.x+m.y*m.y)/(radius*radius);
  const speed2=(m.vx*m.vx+m.vy*m.vy)/(radius*radius);
  const gain=flow*radius*weight*(30+38*sweep)/(1+.48*distance2*distance2+.047*speed2);
  const fx=(nx+.62*ux*sweep)*gain;
  const fy=(ny+.62*uy*sweep)*gain;
  // Slightly underdamped recovery. The destination is itself orbiting.
  m.vx+=(fx-10.8*m.x-5.55*m.vx)*dt;
  m.vy+=(fy-10.8*m.y-5.55*m.vy)*dt;
  m.x+=m.vx*dt;m.y+=m.vy*dt;
  const target=flow*(.24+.76*sweep);
  m.lift+=(target-m.lift)*(1-Math.exp(-dt*5));
  const torque=(nx*uy-ny*ux+.27*Math.sin(bias))*sweep*flow;
  m.omega+=(torque*8.5-m.omega*3.65)*dt;
  m.spin+=m.omega*dt;
}
