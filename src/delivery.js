import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const {clamp, damp, smoothstep}=THREE.MathUtils;
const {sin,cos,PI,abs}=Math;

// Wide penumbra and a narrower centre beneath the floating carton.
function softShadow(){
  const surface=document.createElement('canvas');
  surface.width=surface.height=128;
  const ctx=surface.getContext('2d');
  const radial=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,.58],[.36,.46],[.64,.23],[.82,.07],[1,0]])
    radial.addColorStop(r,'rgba(82,16,4,'+a+')');
  ctx.fillStyle=radial;
  ctx.fillRect(0,0,128,128);
  const map=new THREE.CanvasTexture(surface);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({map,depthWrite:false,transparent:true}));
}

export function initDelivery(){
  const section=document.getElementById('delivery');
  const link=section.querySelector('.dispatch-box');
  const canvas=link.querySelector('canvas');
  const paused=()=>document.body.classList.contains('paused');
  let visible=false,loading=false,unavailable=false,draw;
  let frame=0,last=0,time=0,cycle=0,following=0;
  let x=0,y=0,tx=0,ty=0,tilt=0,targetTilt=0;
  let yaw=0,pitch=0,targetYaw=0,targetPitch=0;
  let drag=null,suppressClick=false,releaseAt=0;
  const bound=x=>clamp(x,-1,1);

  async function createRenderer(){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
    if(!gl)throw new Error('WebGL2 unavailable');
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const embedded=window.__FOOD_MODEL_DATA__?.['delivery-box'];
    const {scene:carton}=embedded
      ?await loader.parseAsync(Uint8Array.from(atob(embedded),c=>c.charCodeAt(0)).buffer,'')
      :await loader.loadAsync('./assets/delivery-box.glb');
    const renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
    const scene=new THREE.Scene();
    // Match the vanishing points and seven visible corners of the original
    // 1047px artwork. Rotate around the physical centre of the closed box.
    const camera=new THREE.PerspectiveCamera(18.64683,1,2000,5100);
    camera.position.z=3351.105;
    const model=carton.children[0];
    const home=model.rotation.clone();
    carton.scale.setScalar(1000);
    const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    carton.traverse(child=>{
      if(!child.isMesh)return;
      if(child.material.map)child.material.map.anisotropy=anisotropy;
    });
    const skylight=new THREE.HemisphereLight(0xfffaf4,0xffdfd5,1.42);
    const key=new THREE.DirectionalLight(0xfffcf8,1.43);
    const fill=new THREE.DirectionalLight(0xfff7ed,.71);
    const edge=new THREE.DirectionalLight(0xffe7cd,.92);
    const shadow=softShadow();
    scene.add(carton,shadow,skylight,key,fill,edge);
    const resize=()=>{
      const size=Math.min(1620,Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio)));
      if(size>0)renderer.setSize(size,size,false);
      schedule();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
    canvas.addEventListener('webglcontextlost',()=>{
      unavailable=true;
      link.classList.remove('is-rendering');
    });
    canvas.addEventListener('webglcontextrestored',()=>{unavailable=false;schedule();});
    return ()=>{
      const drift=sin(1.16*time), lift=drift*7.4+following*7;
      // Slow presentation turn. Most of each cycle is spent on the branding.
      const u=(cycle%22)/22,turn=2*PI*smoothstep(u,.23,.94);
      const breathing=.047*sin(.76*time);
      const lean=.12*y+.081*tilt+breathing;
      const elevation=clamp(home.x+lean+pitch,-1.55,1.55);
      model.rotation.set(elevation,home.y+turn+yaw+.245*x+.14*sin(.55*time),
        home.z+.021*sin(.86*time)+.028*x,'XYZ');
      carton.position.set(-94.55+x*6,-37.08+lift-14*tilt,0);
      carton.scale.setScalar(1000*(1+.014*following));
      key.position.set(-4.8+2*x,5.75-1.5*y,5.37+1.35*sin(.53*time));
      fill.position.set(5,1.3,3.9);
      edge.position.set(3.3*sin(.64*time)+x,3.5,-4.5);
      shadow.position.set(-94.55,-382,-454);
      shadow.scale.set(754+57*cos(turn+yaw),124+lift*.75,1);
      shadow.material.opacity=.36-.006*lift;
      renderer.render(scene,camera);
      link.classList.add('is-rendering');
    };
  }

  function step(now){
    frame=0;
    if(!visible||!draw||unavailable||document.hidden)return;
    const dt=last?clamp((now-last)/1000,0,.067):0;
    last=now;
    if(!paused()){
      const holding=drag!==null||time<releaseAt;
      if(!holding){
        cycle+=dt*(1-following*.36);
        // The shortest way home after the visitor has inspected the package.
        targetYaw=Math.round(targetYaw/(2*PI))*2*PI;
        targetPitch=0;
      }
      time+=dt;
      x=damp(x,drag?0:tx,4.6,dt);
      y=damp(y,drag?0:ty,4.6,dt);
      following=damp(following,drag||tx||ty?1:0,5.3,dt);
      tilt=damp(tilt,targetTilt,5.7,dt);
      yaw=damp(yaw,targetYaw,drag?17:holding?8.2:2.6,dt);
      pitch=damp(pitch,targetPitch,drag?17:holding?8.2:2.8,dt);
    }
    draw();
    if(!paused())schedule();
  }
  function schedule(){
    if(!frame&&draw&&visible&&!unavailable&&!document.hidden)
      frame=requestAnimationFrame(step);
  }
  function onScroll(){
    if(!visible)return;
    const rect=section.getBoundingClientRect();
    targetTilt=bound((rect.top+rect.height/2-innerHeight/2)/innerHeight);
  }
  async function sync(){
    last=0;
    if(!visible||unavailable||loading||document.hidden)return;
    if(!draw){
      loading=true;
      try{draw=await createRenderer();}
      catch(error){
        unavailable=true;
        console.warn('Delivery box preview',error);
        link.classList.remove('is-rendering');
      }finally{loading=false;}
    }
    onScroll();
    schedule();
  }
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(!visible){
      time=cycle=yaw=pitch=targetPitch=targetYaw=releaseAt=following=0;
      x=y=tx=ty=tilt=0;
    }
    sync();
  },{rootMargin:'85px'}).observe(section);
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('scroll',onScroll,{passive:true});

  // The existing FAQ link remains a real link. Only a deliberate drag takes
  // over the pointer. Vertical touch scrolling stays native on the whole page.
  link.addEventListener('dragstart',event=>event.preventDefault());
  link.addEventListener('pointerdown',event=>{
    suppressClick=false;
    if(!draw||unavailable||paused()||event.button!==0||!event.isPrimary)return;
    const width=link.getBoundingClientRect().width;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,width,yaw,pitch};
    link.setPointerCapture(event.pointerId);
  });
  section.addEventListener('pointermove',event=>{
    if(!event.isPrimary||paused()||!draw||unavailable)return;
    if(drag&&drag.id===event.pointerId){
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!suppressClick&&Math.hypot(dx,dy)<6)return;
      suppressClick=true;
      link.classList.add('is-dragging');
      targetYaw=drag.yaw+1.48*PI*dx/drag.width;
      targetPitch=clamp(drag.pitch+1.9*dy/drag.width,-2.32,.89);
      return;
    }
    if(event.pointerType==='touch')return;
    const rect=link.getBoundingClientRect();
    tx=bound(1.8*(event.clientX-rect.left)/rect.width-.9);
    ty=bound(1.7*(event.clientY-rect.top)/rect.height-.85);
  });
  function release(event){
    if(!drag||event.pointerId!==drag.id)return;
    drag=null;
    link.classList.remove('is-dragging');
    if(suppressClick)releaseAt=time+2.45;
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])link.addEventListener(type,release);
  section.addEventListener('pointerleave',()=>{tx=ty=0;});
  link.addEventListener('click',event=>{
    if(suppressClick&&event.detail!==0)event.preventDefault();
    suppressClick=false;
  });
  link.addEventListener('keydown',event=>{
    if(!draw||unavailable||paused()||event.ctrlKey||event.metaKey||event.altKey)return;
    switch(event.key){
      case 'ArrowLeft':targetYaw-=PI/6;break;
      case 'ArrowRight':targetYaw+=PI/6;break;
      case 'ArrowUp':targetPitch=Math.max(-2.32,targetPitch-.27);break;
      case 'ArrowDown':targetPitch=Math.min(.89,targetPitch+.27);break;
      case 'Home':
        targetPitch=0;
        targetYaw=Math.round((yaw+PI*2*smoothstep((cycle%22)/22,.23,.94))/(PI*2))*PI*2;
        yaw+=PI*2*smoothstep((cycle%22)/22,.23,.94);
        cycle=0;
        break;
      default:return;
    }
    releaseAt=time+3.5;
    event.preventDefault();
  });
}
