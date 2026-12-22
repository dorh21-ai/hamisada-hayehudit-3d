import * as THREE from 'three';
import {hitBroth} from './soupMotion.js';
import {animateBroth} from './broth.js';
import {loadGarnishes} from './garnish.js';
import {createMotion,drift} from './scatter.js';

const {clamp, damp, smoothstep}=THREE.MathUtils;
const {sin,cos,abs,PI,hypot}=Math;

// Both printed sides share the same cloth motion. Work in real model units
// even when quantization has moved the position scale onto the mesh node.
function cloth(mesh) {
  const geo=mesh.geometry, tex=geo.getAttribute('uv');
  const xyz=geo.getAttribute('position');
  const rest=new Float32Array(xyz.count*3);
  const uv=new Float32Array(xyz.count*2);
  const reverse=mesh.name==='Flag_reverse';
  for(let i=0;i<xyz.count;i++){
    rest.set([xyz.getX(i),xyz.getY(i),xyz.getZ(i)],i*3);
    uv.set([reverse?1-tex.getX(i):tex.getX(i),tex.getY(i)],i*2);
  }
  const pos=new THREE.BufferAttribute(rest.slice(),3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  return (time,wind)=>{
    for(let i=0;i<xyz.count;i++){
      const u=uv[i*2],v=uv[i*2+1];
      const a=(1+wind*.46)*smoothstep(u,.04,.98);
      const phase=7.2*u-3.1*time+.57*v+.21*sin(1.4*time);
      const ripple=a*(sin(phase)*.011+sin(phase*1.74-.9*v)*.0028);
      pos.setXYZ(i, rest[i*3]-.0026*a*(1+.4*sin(phase-.6))/mesh.scale.x,
        rest[i*3+1]+a*.0042*cos(phase-.4)/mesh.scale.y,rest[i*3+2]+ripple/mesh.scale.z);
    }
    pos.needsUpdate=true;
  };
}

// The safe area follows the actual Hebrew type and navigation at each breakpoint.
// Start bending the path before it touches the limit to avoid a hard stop.
function limit(value,low,high,pad){
  const m=Math.min(pad,(high-low)*.48);
  if(m<=0)return (low+high)*.5;
  if(value<low+m)return low+m-m*Math.tanh((low+m-value)/m);
  if(value>high-m)return high-m+m*Math.tanh((value-high+m)/m);
  return value;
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

// Three translucent ribbons originate on the surface and follow the bowl's
// vertical axis. View-space expansion keeps their edges soft as the dish turns.
function steam(pivot){
  const time={value:0},wind={value:0};
  // Smooth drifting eddies, shared across all three plumes.
  const noise=new Uint8Array(64*64);
  let seed=812;
  for(let i=0;i<noise.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    noise[i]=seed>>>24;
  }
  const air=new THREE.DataTexture(noise,64,64,THREE.RedFormat);
  air.wrapS=air.wrapT=THREE.RepeatWrapping;
  air.minFilter=air.magFilter=THREE.LinearFilter;
  air.needsUpdate=true;
  const geometry=new THREE.PlaneGeometry(1,1,1,44);
  for(const [i,x,z] of [[0,-.132,.041],[1,.014,.145],[2,.107,-.055]]){
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{time,wind,air:{value:air},seed:{value:i*4.16}},
      vertexShader:`
        uniform float seed,time,wind;
        varying vec2 st;
        varying float density;
        void main(){
          st=uv;
          float h=uv.y;
          float phase=seed-time*1.24+h*5.8;
          vec4 p=modelViewMatrix*vec4(0.,h*(.322+.055*cos(seed)),0.,1.);
          float drift=h*(.052*sin(phase)+.021*cos(phase*1.63)+wind*.078);
          p.x+=length(modelViewMatrix[0].xyz)*(drift+position.x*(.109+.167*h));
          density=(.122+.053*sin(phase*.83)+.027*cos(phase*1.75))*smoothstep(.15,.68,abs(normalize(modelViewMatrix[1].xyz).y));
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 st;
        varying float density;
        uniform sampler2D air;
        uniform float seed,time;
        void main(){
          vec2 flow=vec2(st.x*.041,st.y*.10-time*.032)+seed;
          float curl=texture2D(air,flow).r-.5;
          float fine=texture2D(air,flow*2.74+vec2(curl*.016,.021*time)).r-.5;
          float x=2.*st.x-1.;
          float core=x+.53*curl+.14*fine;
          float veil=.52*exp(-6.3*core*core)+.48*exp(-24.*core*core);
          float opacity=veil*smoothstep(.01,.18,st.y)*(1.-smoothstep(.27,1.,st.y));
          opacity*=(1.-smoothstep(.77,.99,abs(x)))*(.95+.76*fine+.38*curl);
          gl_FragColor=vec4(1.,.965,.93,opacity*density);
        }`
    });
    const mist=new THREE.Mesh(geometry,material);
    mist.position.set(x,.144,z);
    mist.frustumCulled=false;
    pivot.add(mist);
  }
  return (t,x)=>{time.value=t;wind.value=x;};
}

export async function loadPlate(item,loader,environment){
  const [{scene:dish},extras]=await Promise.all([
    loader.loadAsync('./assets/'+item.file),loadGarnishes(item.id)
  ]);
  const scene=new THREE.Scene();
  scene.environment=environment;
  const isSoup=item.id==='soup';
  const hemi=new THREE.HemisphereLight(0xfffbf9,0xffe0bf,1.04);
  const key=new THREE.DirectionalLight(0xfff7ec,isSoup?1.13:1.02);
  key.position.set(-5,8,5);
  const fill=new THREE.DirectionalLight(0xfff9f6,.44);fill.position.set(5,3,5);
  const rim=new THREE.DirectionalLight(0xffecdd,isSoup?.81:.69);rim.position.set(3,5,-5);
  scene.add(hemi,key,fill,rim);
  scene.environmentIntensity=isSoup?.265:.235;
  // A soft glancing source, reflected along the rim and in the moving broth.
  const kicker=new THREE.DirectionalLight(0xfffbf4,isSoup?.05:.095);
  scene.add(kicker);
  const camera=new THREE.OrthographicCamera(-960,960,453,-453,1,5000);
  camera.position.z=2400;
  const pivot=dish.children[0];
  const elevation=pivot.rotation.x;
  const flags=[];
  const liquid=isSoup?animateBroth(pivot):null;
  dish.traverse(m=>{
    if(!m.isMesh)return;
    m.material.toneMapped=false;
    if(m.material.map)m.material.map.anisotropy=4;
    if(isSoup && m.name==='Porcelain_bowl'){
      m.material.color.setRGB(.953,.954,.968);
      m.material.roughness=.39;
    }
    if(/^Flag_/.test(m.name)){
      m.material.emissiveMap=m.material.map;
      m.material.emissive.setRGB(.21,.195,.19);
      if(isSoup)m.material.emissive.multiplyScalar(1.47);
      flags.push(cloth(m));
    }
  });
  const vapor=isSoup?steam(pivot):null;
  // Endpoints of the printed strip in the bowl's local coordinates.
  const printStart=new THREE.Vector3(), printEnd=new THREE.Vector3();
  function trackPrint(){
    pivot.updateWorldMatrix(true,false);
    for(const p of [printStart,printEnd]){
      if(p===printStart)p.set(51,412,-104);
      else p.set(268,351,-87);
      p.divideScalar(1168).applyMatrix4(pivot.matrixWorld);
      p.set(W*.5+p.x*factor,H*.5-p.y*factor,p.z);
    }
  }
  const shadow=castShadow();
  const contact=shadow.clone();
  contact.material=shadow.material.clone();
  scene.add(shadow,contact,dish);
  for(const part of extras){
    part.motion=createMotion();
    scene.add(part.mesh);
  }
  let factor=1,zoom=1,W=0,H=0,centerX,centerY,pry=0,yaw=0,drag=null;
  let t=0,spin=0,coast=0,tapUntil=0;
  const soupHit=new THREE.Vector2();
  function overWater(px,py){
    return hitBroth(pivot.matrixWorld,(px-W/2)/factor,(H/2-py)/factor,soupHit);
  }
  function enter(){
    t=spin=coast=yaw=pry=tapUntil=0;
    liquid?.reset();
    for(const a of extras){
      a.motion=createMotion();
      a.avoidX=a.avoidY=a.printLift=0;
    }
  }
  let margins=[];
  // Alternate outward and inward paths within each cluster in the artwork.
  const reverseOrbits=isSoup?[1,4,5,7,10,11,13]:[1,2,4,5,6,7,10];
  const sauceAxis=new THREE.Vector3(0,1,0).applyEuler(new THREE.Euler(.518,0,.294,'ZXY'));
  function resize(rect,art,obstacles){
    factor=art.width/1920;
    W=rect.width;H=rect.height;
    margins=obstacles.filter(b=>b.width>0&&b.bottom>rect.top&&b.top<rect.bottom)
      .map(b=>({l:b.left-rect.left,r:b.right-rect.left,t:b.top-rect.top,b:b.bottom-rect.top}));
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
      a.homeX=cx+(a.x-960)*(1+phone*(wide-1))*factor;
      a.homeY=cy+(a.y-453)*(1+phone*(tall-1))*factor;
      const lane=(.304+.055*(.5+.5*sin(a.order*4.23)))*W;
      a.orbit=Math.max(lane,Math.abs(a.homeX-W/2)*1.018,item.width*zoom*factor*.51);
      const angle=Math.asin((a.homeX-W/2)/a.orbit);
      // Start behind the plate only on the outside lanes. Each crossover
      // takes place off to the side where there is room for the full mesh.
      const behind=(a.order%3===0||a.order===7)&&a.order!==9&&abs(a.homeX-centerX)>item.width*factor*.39;
      a.phase=behind?PI-angle:angle;
      a.rate=(.117+.063*(.5+.5*sin(a.order*1.35)))*(reverseOrbits.includes(a.order)?-1:1);
      a.motion=createMotion();
      a.size=Math.max(a.width,a.height)*factor*.48;
      a.radius=a.size+clamp(W*.082,50,155);
      a.avoidX=a.avoidY=a.printLift=0;
    }
  }
  function contains(x,y,touch=false){
    const r=item.width*.425*factor*zoom*(touch?.68:1);
    return ((x-centerX)/r)**2+((y-centerY-35*factor)/(.69*r))**2<1;
  }
  function grab(x,y,touch){
    const tap=isSoup && touch && overWater(x,y);
    if(!tap && !contains(x,y,touch))return false;
    coast=tapUntil=0;
    drag={x,y,dx:yaw,dy:pry,speed:touch?.021:.012,tap,distance:0};
    return true;
  }
  function move(x,y){
    if(!drag)return;
    drag.distance+=hypot(x-drag.x,y-drag.y);
    drag.dx+=(x-drag.x)*drag.speed;
    drag.dy=clamp(drag.dy+(y-drag.y)*.009,-.28,.81);
    drag.x=x;drag.y=y;
  }
  function release(pointerUp){
    if(!drag)return;
    if(pointerUp && drag.tap && drag.distance<8)tapUntil=t+.92;
    // Only the residual speed is damped. Preserve the user's viewing angle.
    coast=clamp((drag.dx-yaw)*6.8,-3.8,3.8);
    drag=null;
  }
  function draw({dt,cursor,pointer,paused,offset,scroll}){
    const {x,y}=pointer;
    if(paused)dt=0;
    t+=dt;
    const flow=t-1.88*(1-Math.exp(-t/1.88));
    pry=damp(pry,drag?.dy||0,drag?13:4.6,dt);
    if(drag)yaw=damp(yaw,drag.dx,14,dt);
    else{
      const friction=Math.exp(-6.8*dt);
      yaw+=coast*(1-friction)/6.8;
      coast*=friction;
      // Ease away from the opening composition and slow slightly as the
      // flag faces the viewer on either side of a complete revolution.
      spin+=dt*.32*(1-Math.exp(-t/1.82))*(1-.27*cos(2*(yaw+spin)));
    }
    key.position.set(-5+1.5*x,8-y,5+.62*sin(t*.61));
    kicker.position.set(2.7*sin(t*.47+1.53)+x*1.3,5,-1.6+.52*cos(t*.48)-y);
    scene.environmentRotation.y=.19*sin(.42*t)+.22*x;
    vapor?.(t,x);
    const bob=sin(t*1.05)*6;
    dish.position.set((centerX-W/2)/factor,(H/2-centerY)/factor+bob,0);
    dish.scale.setScalar(item.width*zoom*(1-scroll*.105));
    // Rotate around the actual axis of the plate. Pitch is independent of
    // yaw, so horizontal dragging never flips the food upside down.
    const pitch=elevation+pry+.031*sin(t*.83)-y*.074;
    pivot.rotation.set(pitch,yaw+spin+x*.075,0,'XYZ');
    dish.rotation.z=.021*sin(t*.67)+x*.024;
    if(isSoup){
      trackPrint();
      const tap=t<tapUntil || (drag?.tap && drag.distance<8);
      const hover=!drag && !offset && cursor.active && overWater(cursor.tx,cursor.ty);
      liquid(t,dt,x,drag?(drag.dx-yaw)*14:coast,hover||tap?soupHit:null);
    }
    shadow.scale.set(898*zoom,(isSoup?390:429)*zoom*clamp(sin(pitch)/.615,.69,1.38),1);
    shadow.position.set(dish.position.x-7,dish.position.y-(isSoup?134:139)*zoom,-640);
    shadow.material.opacity=(.76-bob*.009)*(1-scroll);
    contact.scale.set(670*zoom,134*zoom,1);
    contact.position.set(dish.position.x-5,dish.position.y-(isSoup?242:248)*zoom-bob*.65,-634);
    contact.material.opacity=(.59-bob*.013)*(1-scroll);
    for(const wave of flags)wave(t,Math.min(1,hypot(cursor.vx,cursor.vy)/1250));

    // The same swept cursor field and orbit timing as the schnitzel.
    const ease=smoothstep(flow,.3,2.75),n=Math.max(1,Math.ceil(dt*120));
    const diameter=item.width*zoom*factor;
    for(const a of extras){
      const {motion:m,radius}=a;
      const p=a.order*2.39996,angle=a.phase+flow*a.rate;
      const arc=cos(angle);
      const sway=sin(flow*.76+p)*.7+(arc-cos(a.phase))*.5+sin(flow*.44+2.15*p)*.53;
      const fx=W*.5+sin(angle)*a.orbit*(1+scroll*.2);
      let fy=a.homeY+H*.048*sway*ease+scroll*Math.sign(a.homeY-H*.48)*H*.13;
      const nx=(fx-centerX)/(.51*diameter),ny=(fy-centerY)/(.34*diameter);
      const bank=Math.max(0,1-nx*nx-.72*ny*ny)*ease*smoothstep(arc,-.32,.32);
      fy+=Math.sign(a.homeY-H*.57)*bank*diameter*.24;
      if(!paused)for(let i=0;i<n;i++)drift(m,cursor,fx,fy,radius,dt/n,p,.83);
      a.sx=fx+m.x;a.sy=fy+m.y;
      a.depth=arc;
      a.pushX=a.pushY=0;
    }
    for(let i=0;i<extras.length;i++)for(let j=i+1;j<extras.length;j++){
      const a=extras[i],b=extras[j],dx=a.sx-b.sx,dy=a.sy-b.sy;
      const gap=(a.size+b.size)*1.01,d=hypot(dx,dy);
      if(d>=gap)continue;
      const f=(gap-d)*.56*ease/Math.sqrt(d*d+.035*gap*gap);
      const py=(dy+.19*gap*Math.sign(a.homeY-b.homeY))*f;
      a.pushX+=dx*f;b.pushX-=dx*f;
      a.pushY+=py;b.pushY-=py;
    }
    for(const a of extras){
      const {mesh,motion:m,radius}=a;
      const p=a.order*2.39996;
      a.avoidX=damp(a.avoidX,a.pushX,7.5,dt);
      a.avoidY=damp(a.avoidY,a.pushY,7.5,dt);
      const front=a.depth;
      const depth=562*Math.tanh(front*4.3);
      const pad=a.size*1.04+2;
      const px=limit(a.sx+a.avoidX,pad,W-pad,.043*W);
      let top=0,bottom=H;
      for(const b of margins){
        const cover=1-smoothstep(Math.max(b.l-px,px-b.r),pad*.67,pad+W*.055);
        if(b.b<H/2)top=Math.max(top,(b.b+4)*cover);
        else bottom=Math.min(bottom,H-(H-b.t+4)*cover);
      }
      let py=limit(a.sy+a.avoidY,top+pad,bottom-pad,H*.053);
      // Give foreground ingredients room to pass above the flag. Follow
      // its projection through a drag, keeping the header as a hard limit.
      if(isSoup && a.homeY<centerY){
        const edge=Math.max(Math.min(printStart.x,printEnd.x)-px,
          px-Math.max(printStart.x,printEnd.x));
        const overlap=1-smoothstep(edge,pad*.66,pad+diameter*.088);
        const above=Math.min(printStart.y,printEnd.y)-diameter*.065-pad;
        const near=1-smoothstep(py-above,pad*2+diameter*.15,pad*2+diameter*.25);
        const lift=Math.max(0,py-above)*overlap*near*smoothstep(front,.16,.48);
        a.printLift=damp(a.printLift,lift,drag?18:11,dt);
        py-=Math.min(a.printLift,Math.max(0,py-top-pad));
      }
      // On phones the orbit is as wide as the plate. Route a crossing
      // above or below the rim while it goes from in front to behind.
      const rx=abs(px-centerX)/(.46*diameter+pad);
      if(rx<1){
        const gap=(.32*diameter+pad)*Math.sqrt(1-rx*rx);
        const side=Math.sign(a.homeY-centerY);
        const pass=(1-smoothstep(abs(front),.06,.36))*ease;
        py+=side*Math.max(0,gap-side*(py-centerY))*pass;
      }
      mesh.position.set((px-W/2)/factor,(H/2-py)/factor,depth+3*a.order);
      const rate=a.kind==='teriyaki'?.16:a.kind==='lemon'?.275:a.kind==='parsley'?.21:.38;
      const rotation=flow*(rate+.065*cos(p))*(a.order%2?1:-1);
      const twist=ease*(rotation+.44*m.x/radius+.19*sin(m.spin));
      if(a.kind==='teriyaki'){
        // Spin around the cup's tilted vertical so the sauce stays visible.
        mesh.rotation.set(.138*ease*sin(flow*.7),0,.19*ease*sin(flow*.44)-.09*m.x/radius);
        mesh.rotateOnAxis(sauceAxis,twist);
      }else{
        mesh.rotation.set(ease*(.29*cos(flow*.66+p)+.34*m.y/radius),twist,
          ease*(.32*sin(flow*.51+p)+m.spin-.25*m.x/radius));
      }
      mesh.scale.setScalar(1+ease*(.009*(1+a.depth)+.002*m.lift));
    }
    camera.position.x=-offset/factor;
  }
  return {scene,camera,draw,enter,resize,contains,grab,move,release};
}
