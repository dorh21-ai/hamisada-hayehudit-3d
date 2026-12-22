import * as THREE from 'three';
import {loadGarnishes} from './garnish.js';
import {createMotion,drift} from './scatter.js';

const {clamp, damp, smoothstep}=THREE.MathUtils;
const {sin,cos,abs}=Math;

// The source photographs are registered to the front orthographic projection
// of each mesh. Keep the camera within the photographed side of the dishes.
function cloth(mesh,key) {
  const attr=mesh.geometry.getAttribute('position');
  // GLB can interleave normals and UVs with positions in a shared vertex buffer.
  const rest=new Float32Array(attr.count*3);
  const uv=[];
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i);
    rest.set([x,y,attr.getZ(i)],i*3);
    const u=key==='salmon'?((x-.057)*.975-(y-.307)*.216)/.19:(i%33)/32;
    const v=key==='salmon'?(-.22*(x-.057)-.975*(y-.307))/.109:Math.floor(i/33)/6;
    uv.push([clamp(u,0,1),v]);
  }
  return (time,wind)=>{
    for(let i=0;i<uv.length;i++){
      const [u,v]=uv[i];
      const wave=7.2*u-3.1*time+.58*v+.23*sin(1.4*time);
      const a=(1+wind*.5)*smoothstep(u,.09,1);
      const ripple=a*(sin(wave)*.012+sin(wave*1.74-.9*v)*.002);
      attr.setXYZ(i,rest[3*i]-.0033*a*(1+.5*sin(wave-.6)),
        rest[3*i+1]+a*.0049*cos(wave-.4),rest[3*i+2]+ripple);
    }
    attr.needsUpdate=true;
  };
}

function castShadow(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  const paint=ctx.createRadialGradient(128,128,0,128,128,128);
  for(const [at,a] of [[0,.54],[.55,.43],[.71,.31],[.80,.15],[.91,.036],[1,0]])
    paint.addColorStop(at,'rgba(35,16,5,'+a+')');
  ctx.fillStyle=paint;
  ctx.fillRect(0,0,256,256);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  shadow.renderOrder=-1;
  return shadow;
}

export async function loadPlate(item,loader){
  const [{scene:dish},extras]=await Promise.all([
    loader.loadAsync('./assets/'+item.file),loadGarnishes(item.id)
  ]);
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-960,960,453,-453,1,5000);
  camera.position.z=2400;
  let wave;
  dish.traverse(m=>{
    if(!m.isMesh)return;
    m.material.toneMapped=false;
    if(m.material.map)m.material.map.anisotropy=4;
    if(/flag|pennant/i.test(m.name))wave=cloth(m,item.id);
  });
  const shadow=castShadow();
  scene.add(shadow,dish);
  for(const part of extras) {
    part.motion=createMotion();
    scene.add(part.mesh);
  }
  let factor=1,zoom=1,W=0,H=0,centerX,centerY,pry=0,yaw=0,drag=null;
  const isSoup=item.id==='soup';
  function resize(rect,art){
    factor=art.width/1920;
    W=rect.width;H=rect.height;
    const phone=(1-smoothstep(W,500,880));
    zoom=1+.135*phone;
    camera.right=W*.5/factor;
    camera.left=-camera.right;
    camera.top=H*.5/factor;
    camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    const cx=art.left-rect.left+art.width/2,cy=art.top-rect.top+art.height/2;
    centerX=cx+(item.center[0]-960)*(1-phone*.68)*factor;
    centerY=cy+(item.center[1]-453)*factor;
    const wide=Math.min(1.05,(W/factor-110)/1100);
    const tall=Math.min(1.35,H/(art.height*.94));
    for(const a of extras){
      const inBowl=isSoup&&a.order===3;
      a.homeX=inBowl?centerX+(a.x-item.center[0])*factor*zoom:cx+(a.x-960)*(1+phone*(wide-1))*factor;
      a.homeY=inBowl?centerY+(a.y-item.center[1])*factor*zoom:cy+(a.y-453)*(1+phone*(tall-1))*factor;
      a.motion=createMotion();
      a.radius=Math.max(a.width,a.height)*factor*.47+clamp(W*.082,50,155);
    }
  }
  function contains(x,y){
    return ((x-centerX)/(item.width*.43*factor*zoom))**2+
      ((y-centerY-34*factor)/(item.width*.325*factor*zoom))**2<1;
  }
  function grab(x,y){if(contains(x,y))drag={x,y,dx:0,dy:0};return !!drag}
  function move(x,y){if(drag){drag.dx=(x-drag.x)/factor;drag.dy=(y-drag.y)/factor}}
  function release(){drag=null}
  function draw({time,dt,cursor,pointer,paused,offset}){
    const t=time;
    const x=pointer.x,y=pointer.y;
    const targetX=clamp((drag?.dy||0)*.001,-.092,.092);
    const targetY=clamp((drag?.dx||0)*.00135,-.155,.155);
    pry=damp(pry,targetX,8,dt);yaw=damp(yaw,targetY,8,dt);
    const bob=sin(t*1.05)*6;
    dish.position.set((centerX-W/2)/factor,(H/2-centerY)/factor+bob,0);
    dish.scale.setScalar(item.width*zoom);
    dish.rotation.set(clamp(.021*sin(t*.89)-y*.044+pry,-.112,.112),
      clamp(.041*sin(t*.68)+x*.083+yaw,-.182,.182),.012*sin(t*.83)+x*.018);
    shadow.scale.set(898*zoom,(isSoup?390:429)*zoom,1);
    shadow.position.set(dish.position.x-7,dish.position.y-(isSoup?134:139)*zoom,-600);
    shadow.material.opacity=.96-bob*.012;
    wave?.(t,Math.min(1,Math.hypot(cursor.vx,cursor.vy)/1250));
    const n=Math.max(1,Math.ceil(dt*120));
    for(const a of extras){
      const {mesh,motion:m,radius}=a;
      const p=a.order*2.39996;
      const ease=smoothstep(t,0,1.25);
      const dx=(sin(t*.73+p)*13+x*10*cos(p))*ease;
      const dy=(cos(t*.87+p)*12+y*9*sin(p))*ease;
      const fx=a.homeX+dx*factor,fy=a.homeY+dy*factor;
      if(!paused)for(let i=0;i<n;i++)drift(m,cursor,fx,fy,radius,dt/n,p,.78);
      const sx=fx+m.x,sy=fy+m.y;
      mesh.position.set((sx-W/2)/factor,(H/2-sy)/factor,515+8*a.order+26*sin(t*.85+p));
      mesh.rotation.set(ease*(.17*cos(t*.83+p)+.34*m.y/radius),
        ease*(.26*sin(t*.67+p)+.42*m.x/radius+.19*sin(m.spin)),
        ease*(.13*sin(t*.62+p)+m.spin-.25*m.x/radius));
      mesh.scale.setScalar(1+ease*(.007*cos(t*1.23+p)+.009*m.lift));
    }
    camera.position.x=-offset/factor;
  }
  return {scene,camera,draw,resize,contains,grab,move,release};
}
