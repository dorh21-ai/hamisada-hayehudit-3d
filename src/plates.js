import * as THREE from 'three';
import {hitBroth} from './soupMotion.js';
import {animateBroth} from './broth.js';
import {loadGarnishes} from './garnish.js';
import {createMotion,drift} from './scatter.js';
import {anchor,confine,pivotRadius,sway,titleBox} from './composition.js';

const {clamp, damp, smoothstep}=THREE.MathUtils;
const {sin,cos,hypot}=Math;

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

// Slots keyed by the GLB ingredient order within the white word.
const salmonSlots={
  1:[.771,.21],2:[.094,.205],3:[.108,.87],4:[.448,.155],
  5:[.23,.273],6:[.931,.168],7:[.051,.472],8:[.947,.447],
  9:[.331,.121],10:[.931,.825],11:[.168,.528],12:[.814,.48]
};
const soupSlots={
  1:[.934,.441],2:[.086,.17],4:[.95,.607],5:[.034,.642],6:[.786,.215],
  7:[.194,.1],8:[.394,.164],9:[.143,.786],10:[.927,.845],11:[.073,.44],
  12:[.872,.131],13:[.048,.89],14:[.188,.362],15:[.282,.136]
};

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
  const elevation=pivot.rotation.x+(isSoup?.029:.023);
  const slots=isSoup?soupSlots:salmonSlots;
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
  scene.add(dish);
  for(const part of extras){
    part.motion=createMotion();
    part.bound=pivotRadius(part.mesh);
    scene.add(part.mesh);
  }
  let factor=1,zoom=1,W=0,H=0,centerX,centerY,pry=0,yaw=0,drag=null;
  let t=0,tapUntil=0;
  const soupHit=new THREE.Vector2();
  function overWater(px,py){
    return hitBroth(pivot.matrixWorld,(px-W/2)/factor,(H/2-py)/factor,soupHit);
  }
  function enter(){
    t=yaw=pry=tapUntil=0;
    drag=null;
    liquid?.reset();
    for(const a of extras){
      a.motion=createMotion();
      a.avoidX=a.avoidY=a.printLift=0;
    }
  }
  let box;
  const sauceAxis=new THREE.Vector3(0,1,0).applyEuler(new THREE.Euler(.518,0,.294,'ZXY'));
  function resize(rect,art){
    factor=art.width/1920;
    W=rect.width;H=rect.height;
    box=titleBox(isSoup?2:1,rect,art);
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
    for(const a of extras){
      [a.homeX,a.homeY]=anchor(box,...slots[a.order]);
      a.motion=createMotion();
      a.scale=(isSoup?.78:.82);
      a.size=a.bound*factor*a.scale;
      a.radius=a.size+clamp(item.width*factor*.145,38,120);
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
    tapUntil=0;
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
    // Return by the shortest route, even after several manual rotations.
    yaw=Math.atan2(sin(yaw),cos(yaw));
    drag=null;
  }
  function draw({dt,cursor,pointer,paused,offset,scroll}){
    const {x,y}=pointer;
    if(paused)dt=0;
    t+=dt;
    const flow=t-1.88*(1-Math.exp(-t/1.88));
    pry=damp(pry,drag?.dy||0,drag?13:4.6,dt);
    const lastYaw=yaw;
    yaw=damp(yaw,drag?.dx||0,drag?14:3.85,dt);
    key.position.set(-5+1.5*x,8-y,5+.62*sin(t*.61));
    kicker.position.set(2.7*sin(t*.47+1.53)+x*1.3,5,-1.6+.52*cos(t*.48)-y);
    scene.environmentRotation.y=.19*sin(.42*t)+.22*x;
    vapor?.(t,x);
    const bob=sin(t*1.05)*3;
    dish.position.set((centerX-W/2)/factor,(H/2-centerY)/factor+bob,0);
    dish.scale.setScalar(item.width*zoom*(1-scroll*.105));
    // Rotate around the actual axis of the plate. Pitch is independent of
    // yaw, so horizontal dragging never flips the food upside down.
    const pitch=elevation+pry+.005*sin(t*.83)-y*.016;
    pivot.rotation.set(pitch,yaw+x*.032,0,'XYZ');
    dish.rotation.z=x*.009;
    if(isSoup){
      trackPrint();
      const tap=t<tapUntil || (drag?.tap && drag.distance<8);
      const hover=!drag && !offset && cursor.active && overWater(cursor.tx,cursor.ty);
      liquid(t,dt,x,dt?(yaw-lastYaw)/dt:0,hover||tap?soupHit:null);
    }
    for(const wave of flags)wave(t,Math.min(1,hypot(cursor.vx,cursor.vy)/1250));

    // Local drift uses the same timing and pointer field as the schnitzel.
    const ease=smoothstep(flow,.3,2.75),n=Math.max(1,Math.ceil(dt*120));
    const diameter=item.width*zoom*factor;
    for(const a of extras){
      const {motion:m,radius}=a;
      const p=a.order*2.39996;
      const fx=a.homeX+sway(flow,p,diameter)*ease;
      const fy=a.homeY+sway(flow,p+1.6,diameter)*ease;
      if(!paused)for(let i=0;i<n;i++)drift(m,cursor,fx,fy,radius,dt/n,p,.83);
      a.sx=fx+m.x;a.sy=fy+m.y;
      a.depth=cos(flow*.53+p);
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
      const depth=538+26*a.depth+24*m.lift;
      const pad=a.size*1.01+1;
      const px=confine(a.sx+a.avoidX,box.left,box.right,pad);
      let py=confine(a.sy+a.avoidY,box.top,box.bottom,pad);
      // Give foreground ingredients room to pass above the flag. Follow
      // its projection through a drag, keeping the header as a hard limit.
      if(isSoup && a.homeY<centerY){
        const edge=Math.max(Math.min(printStart.x,printEnd.x)-px,
          px-Math.max(printStart.x,printEnd.x));
        const overlap=1-smoothstep(edge,pad*.66,pad+diameter*.088);
        const above=Math.min(printStart.y,printEnd.y)-diameter*.065-pad;
        const near=1-smoothstep(py-above,pad*2+diameter*.15,pad*2+diameter*.25);
        const lift=Math.max(0,py-above)*overlap*near;
        a.printLift=damp(a.printLift,lift,drag?18:11,dt);
        py-=Math.min(a.printLift,Math.max(0,py-box.top-pad));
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
      mesh.scale.setScalar(a.scale*(1+ease*(.005*a.depth+.003*m.lift)));
    }
    camera.position.x=-offset/factor;
  }
  return {scene,camera,draw,enter,resize,contains,grab,move,release};
}
