import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createMotion, createCursor, aim, follow, drift } from './scatter.js';

import { arrange } from './plating.js';
import { condensation,flagMotion,details,finishChicken } from './details.js';
import { menuItems,courseNav } from './courses.js';
import { loadPlate } from './plates.js';
import { initStory } from './story.js';
import { initMarket } from './market.js';
import { initDelivery } from './delivery.js';
import { initTail } from './tail.js';

const hero = document.querySelector('.hero');
const stage = document.getElementById('scene-stage');
const canvas = document.getElementById('food-canvas');
const motionButton = document.getElementById('motion-toggle');
const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('.header nav');

function setMenu(open) {
  nav.classList.toggle('open',open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'סגירת תפריט' : 'פתיחת תפריט');
  if (open) nav.querySelector('a').focus({preventScroll:true});
}
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', () => setMenu(false));
const header = menu.closest('.header');
for (const type of ['pointerdown', 'focusin']) {
  document.addEventListener(type, event => {
    if (nav.classList.contains('open') && !header.contains(event.target)) setMenu(false);
  });
}
header.querySelector('.header-actions').addEventListener('click', () => setMenu(false));

document.addEventListener('keydown', e=>{
  if(e.key==='Escape'&&nav.classList.contains('open')){
    menu.click();
    menu.focus({preventScroll:true});
  }
});

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduceMotion.matches || new URLSearchParams(location.search).has('still');
function syncMotionButton() {
  document.body.classList.toggle('paused',paused);
  motionButton.setAttribute('aria-pressed', String(paused));
  motionButton.setAttribute('aria-label', paused ? 'הפעלת האנימציה' : 'השהיית האנימציה');
  motionButton.querySelector('.motion-label').textContent = paused ? 'הפעלה' : 'השהייה';
}
syncMotionButton();
motionButton.addEventListener('click', () => {
  paused = !paused;
  forceFrame=true;
  syncMotionButton();
});
reduceMotion.addEventListener('change', (event) => {
  paused = event.matches;
  forceFrame=true;
  syncMotionButton();
});

// Each coordinate is measured in the source Figma hero (1920 × 905).
// The separate mobile composition keeps the dish large in portrait view.
const ingredients = [
  {kind:'plate', name:'צלחת השניצל', x:938, y:474, width:730, z:0, pose:[0,0,0], spin:0.13, mobile:[.50,.50,.76]},
  {kind:'carrot', name:'גזרון', x:385, y:335, width:160, z:.9, pose:[.18,-.23,-.85], spin:.48, mobile:[.13,.25,.23]},
  {kind:'tomato', name:'פרוסת עגבנייה', x:660, y:240, width:108, z:-.65, pose:[-.81,.14,-.65], spin:.62, mobile:[.36,.12,.17]},
  {kind:'lemon', name:'פלח לימון', x:595, y:381, width:188, z:.35, pose:[-.69,-.15,.40], spin:.43, mobile:[.24,.35,.26]},
  {kind:'potato-wedge', name:'בטטה צלויה', x:1054, y:291, width:137, z:-.1, pose:[-.82,1.27,.66], spin:.44, mobile:[.73,.18,.21]},
  {kind:'cucumber', name:'פרוסת מלפפון', x:1346, y:294, width:110, z:.10, pose:[-.68,-.75,-.1], spin:.6, mobile:[.86,.32,.18]},
  {kind:'pea', name:'אפונה', x:1480, y:351, width:37, z:1.0, pose:[.2,.1,0], spin:.4, mobile:[.92,.17,.055]},
  {kind:'pea', name:'אפונה', x:357, y:499, width:35, z:.15, pose:[.1,.2,0], spin:.37, mobile:[.06,.48,.054]},
  {kind:'potato-wedge', name:'בטטה צלויה', x:544, y:552, width:139, z:1.2, pose:[-.91,-1.05,-.58], spin:.5, mobile:[.13,.68,.20]},
  {kind:'cucumber', name:'פרוסת מלפפון', x:382, y:594, width:102, z:.5, pose:[.5,.3,2.3], spin:-.51, mobile:[.12,.83,.18]},
  {kind:'carrot', name:'גזרון', x:486, y:684, width:149, z:1.3, pose:[.15,.4,-2.0], spin:-.39, mobile:[.32,.91,.22]},
  {kind:'tomato', name:'פרוסת עגבנייה', x:1205, y:528, width:143, z:1.95, pose:[-1.05,.13,.52], spin:.49, mobile:[.81,.60,.22]},
  {kind:'carrot', name:'גזרון', x:1372, y:473, width:145, z:.45, pose:[.1,-.25,-.80], spin:-.37, mobile:[.89,.45,.21]},
  {kind:'lemon', name:'פלח לימון', x:1490, y:575, width:164, z:.2, pose:[.34,.3,2.48], spin:-.4, mobile:[.86,.72,.22]},
  {kind:'potato-half', name:'פרוסת בטטה צלויה', x:1356, y:687, width:143, z:1.35, pose:[-.65,.51,.47], spin:.52, mobile:[.69,.87,.23]},
  {kind:'pea', name:'אפונה', x:1511, y:588, width:30, z:1.0, pose:[.15,.1,.4], spin:.45, mobile:[.92,.81,.051]},
  {kind:'pea', name:'אפונה', x:1450, y:592, width:18, z:.8, pose:[0,.25,0], spin:.4, mobile:[.81,.79,.034]},
  {kind:'pea', name:'אפונה', x:1461, y:658, width:24, z:.55, pose:[.1,.1,0], spin:.35, mobile:[.49,.92,.04]},
];

const assetKinds = ['cutlet','cucumber','tomato','citrus','potato-wedge','potato-half'];
// Align the actual textured surface toward the initial camera. The generated
// meshes have distinct authored axes, measured from their geometry and UVs.
const authoredOrientation = {
  plate:[.552,0,0],
  cucumber:[-.21,-.31,.04],
  tomato:[-.26,.28,-.04],
  lemon:[1.26,0,0],
  'potato-wedge':[-.25,.05,.18],
  'potato-half':[-.26,.26,-.06],
  carrot:[0,0,0],
  pea:[0,0,0],
};
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
const particles = [];
const clock = new THREE.Clock();
let renderer, scene, camera, world, shadow;
let visible = true, loaded = false, elapsed = 0, scrollAmount = 0, scrollTarget = 0;
let stageRect = null, isMobile = false;
let compositionBlend=1,platePixels=0,forceFrame=true;
let widthWorld = 19.2, heightWorld = 9.05;
let pointer = new THREE.Vector2(), pointerTarget = new THREE.Vector2();
let hovering = null, dragging = null, lastDrag = null;
const cursor=createCursor();
const projected=new THREE.Vector3();
let lighting,flagWave,activeCourse=0,movingPlate=null,transition=null;
const art=hero.querySelector('.hero-art');
const weight={pea:1.28,carrot:.95,lemon:.8,tomato:.99,cucumber:1.06,'potato-wedge':.68,'potato-half':.59};
let introductory=true;
let slowFrames=0,fastFrames=0,idealRatio=1;
function staticPreview(i){
  window.__restaurantReady=false;
  stage.classList.remove('ready');
  stage.querySelectorAll('.course-poster').forEach((poster,j)=>{
    poster.hidden=i!==j+1;
    if(!poster.hidden&&!poster.hasAttribute('src'))poster.src=poster.dataset.src;
  });
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (1664525 * value + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function textureFromCanvas(size, paint, colorSpace = THREE.SRGBColorSpace) {
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  paint(surface.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = colorSpace;
  texture.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() || 4);
  return texture;
}

function produceSkin(baseColor, secondColor, seed, speckle) {
  const random = seededRandom(seed);
  const map = textureFromCanvas(384, (ctx, size) => {
    const gradient = ctx.createLinearGradient(0,0,size,0);
    gradient.addColorStop(0, baseColor);
    gradient.addColorStop(.48, secondColor);
    gradient.addColorStop(1, baseColor);
    ctx.fillStyle=gradient; ctx.fillRect(0,0,size,size);
    for(let i=0;i<9000;i++){
      const x=random()*size, y=random()*size, radius=.25+random()*1.4;
      ctx.fillStyle = random()>.53 ? 'rgba(255,255,210,.055)' : 'rgba(98,42,6,.035)';
      ctx.beginPath();ctx.ellipse(x,y,radius,radius*1.5,0,0,Math.PI*2);ctx.fill();
    }
    if(speckle){
      for(let i=0;i<100;i++){
        ctx.strokeStyle='rgba(139,67,15,.135)';
        const x=random()*size, y=random()*size;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+2+random()*5,y+.6);ctx.stroke();
      }
    }
  });
  const bump = textureFromCanvas(256, (ctx, size) => {
    ctx.fillStyle='#888';ctx.fillRect(0,0,size,size);
    const image=ctx.getImageData(0,0,size,size);
    for(let i=0;i<image.data.length;i+=4){const v=109+random()*36;image.data[i]=image.data[i+1]=image.data[i+2]=v;}
    ctx.putImageData(image,0,0);
  }, THREE.NoColorSpace);
  return {map,bump};
}

function createCarrot() {
  const profile = [
    [0,-.59],[.055,-.585],[.104,-.56],[.14,-.515],[.164,-.46],
    [.18,-.38],[.2,-.27],[.22,-.15],[.235,-.01],[.244,.12],
    [.247,.23],[.246,.32],[.236,.4],[.208,.47],[.17,.52],
    [.12,.56],[.065,.58],[0,.585],
  ].map(([r,y])=>new THREE.Vector2(r,y));
  const geometry = new THREE.LatheGeometry(profile,64);
  const position = geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const angle=Math.atan2(z,x);
    const wobble=1+.016*Math.sin(angle*4+y*11)+.01*Math.sin(angle*9-y*21);
    position.setXYZ(i,x*wobble+.029*Math.sin(y*3),y,z*wobble);
  }
  geometry.computeVertexNormals();
  const {map,bump}=produceSkin('#f56a04','#ff810a',51,true);
  const material=new THREE.MeshPhysicalMaterial({map,bumpMap:bump,bumpScale:.009,roughness:.26,metalness:0,clearcoat:.62,clearcoatRoughness:.15,envMapIntensity:.72});
  return new THREE.Mesh(geometry,material);
}

function createPea() {
  const geometry = new THREE.SphereGeometry(.5,32,20);
  const position=geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const factor=1+.023*Math.sin(x*9+y*8)+.016*Math.cos(z*10-y*8);
    position.setXYZ(i,x*factor*.93,y*factor,z*factor*.95);
  }
  geometry.computeVertexNormals();
  const {map,bump}=produceSkin('#71a30a','#8ab712',29,false);
  const material=new THREE.MeshPhysicalMaterial({map,bumpMap:bump,bumpScale:.004,roughness:.32,metalness:0,clearcoat:.32,clearcoatRoughness:.23,envMapIntensity:.69});
  return new THREE.Mesh(geometry,material);
}

// Project the food onto the ceramic in the same local coordinates as the
// GLB. Baking two shadow widths once keeps them attached as the dish tilts.
function plateGlaze(food){
  const silhouette=document.createElement('canvas');
  const dim=512;
  silhouette.width=silhouette.height=dim;
  const ctx=silhouette.getContext('2d');
  ctx.fillStyle='#301808';
  const vertex=new THREE.Vector3();
  food.updateWorldMatrix(true,true);
  if(food.userData.bowl){
    const base=ctx.createRadialGradient(256,256,79,256,256,182);
    base.addColorStop(0,'#2f1309');
    base.addColorStop(.24,'rgba(56,26,12,.69)');
    base.addColorStop(.63,'rgba(67,32,10,.16)');
    base.addColorStop(1,'rgba(55,27,10,0)');
    ctx.fillStyle=base;ctx.fillRect(0,0,dim,dim);
  }else food.traverse(mesh=>{
    if(!mesh.isMesh || mesh.isInstancedMesh || /breadcrumb|lemon/i.test(mesh.name))return;
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i+=2){
      vertex.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      if(/lettuce/i.test(mesh.name)&&vertex.y>-.122)continue;
      ctx.fillRect((.5+vertex.x/1.04)*dim-3,(.5+vertex.z/1.04)*dim-3,6,6);
    }
  });
  return textureFromCanvas(dim,(g,size)=>{
    const glaze=g.createRadialGradient(256,256,40,256,256,256);
    glaze.addColorStop(0,'#decdc3');glaze.addColorStop(.74,'#e7d9cf');
    glaze.addColorStop(.88,'#eee2d9');glaze.addColorStop(.957,'#e9dbd0');
    glaze.addColorStop(.98,'#fffcf9');glaze.addColorStop(1,'#ebd9cb');
    g.fillStyle=glaze;g.fillRect(0,0,size,size);
    g.globalAlpha=.42;g.filter='blur(12px)';g.drawImage(silhouette,6,-3);
    g.globalAlpha=.56;g.filter='blur(4px)';g.drawImage(silhouette,1,-1);
  });
}

async function createServingDish(food) {
  // The lathed porcelain, food, and double-sided flag share a local origin.
  const service=new THREE.Group();
  service.name='Ceramic serving plate and branded flag';
  service.add(food);
  const plateProfile=[
    [0,-.263],[.19,-.263],[.235,-.261],[.246,-.251],[.279,-.248],
    [.34,-.242],[.395,-.236],[.445,-.230],[.483,-.222],[.500,-.203],
    [.505,-.182],[.502,-.174],[.493,-.169],[.481,-.172],[.466,-.181],
    [.440,-.194],[.405,-.205],[.340,-.213],[.17,-.221],[0,-.221],
  ].map(([radius,y])=>new THREE.Vector2(radius,y));
  const plateGeometry=new THREE.LatheGeometry(plateProfile,160);
  plateGeometry.scale(1,1,.96);
  // The lathe already averages normals across the join of the ring.
  const {position:surface,uv:plateUV}=plateGeometry.attributes;
  for(let i=0;i<surface.count;i++){
    const top=i%plateProfile.length>=9;
    plateUV.setXY(i,top?.5+surface.getX(i)/1.04:0,top?.5-surface.getZ(i)/1.04:0);
  }
  const ceramic=new THREE.MeshPhysicalMaterial({
    map:plateGlaze(food),roughness:.29,metalness:0,clearcoat:.54,clearcoatRoughness:.24,envMapIntensity:.56,
  });
  const dish=new THREE.Mesh(plateGeometry,ceramic);
  dish.name='Ceramic plate';service.add(dish);

  const flag=new THREE.Group();
  flag.name='Original restaurant logo flag';
  flag.position.set(-.205,0,-.014);
  flag.rotation.y=.14;
  const wood=new THREE.MeshPhysicalMaterial({color:0xf5be66,roughness:.49,metalness:0,envMapIntensity:.66,emissive:0x512408,emissiveIntensity:.34});
  const skewer=new THREE.Mesh(new THREE.CylinderGeometry(.0077,.0066,.48,32),wood);
  skewer.position.y=.043;
  flag.add(skewer);
  const finial=new THREE.Mesh(new THREE.SphereGeometry(.017,32,20),wood);
  finial.position.y=.287;
  flag.add(finial);
  const logo=document.querySelector('.logo img');
  await logo.decode();
  const brandMap=textureFromCanvas(1024,(ctx,size)=>{
    const gradient=ctx.createLinearGradient(0,0,size,size);
    gradient.addColorStop(0,'#eb4a12');
    gradient.addColorStop(.55,'#ef4a0b');
    gradient.addColorStop(1,'#ce320b');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,size,size);
    // Source logo is the actual Figma asset. Its transparent outer margin
    // is trimmed so the lettering stays clear on both sides of the flag.
    ctx.drawImage(logo,39,0,416,106,80,333,864,358);
  });
  const flagPaper=new THREE.MeshPhysicalMaterial({map:brandMap,roughness:.61,metalness:0,envMapIntensity:.76,emissiveMap:brandMap,emissive:0xffc89d,emissiveIntensity:.29});
  const edge=new THREE.MeshStandardMaterial({color:0xd83d0b,roughness:.7});
  const flagGeometry=new THREE.BoxGeometry(.25,.155,.0034,24,12,1);
  const position=flagGeometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    position.setZ(i,z+.016*(x+.143)*Math.sin((x+.121)*27+y*5));
  }
  flagGeometry.computeVertexNormals();
  const banner=new THREE.Mesh(flagGeometry,[edge,edge,edge,edge,flagPaper,flagPaper]);
  banner.name='Two-sided logo flag';
  flagWave=flagMotion(banner);
  banner.position.set(.131,.185,0);
  flag.add(banner);
  service.add(flag);
  return service;
}

function normalize(object) {
  object.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(object);
  const center=bounds.getCenter(new THREE.Vector3());
  const dimensions=bounds.getSize(new THREE.Vector3());
  const scale=1/Math.max(dimensions.x,dimensions.y,dimensions.z);
  const centered=new THREE.Group();
  object.position.sub(center);
  centered.add(object);
  centered.scale.setScalar(scale);
  centered.userData.dimensions=dimensions.toArray();
  return centered;
}

async function assemblePlate(){
  const citrus=cache.get('citrus');
  const cutlet=cache.get('cutlet');
  const wedge=citrus.clone(true);
  wedge.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const mat=mesh.material=mesh.material.clone();
    mat.toneMapped=false;
    mat.color.setRGB(.795,1.065,.595);
    mat.roughness=.45;
    mat.envMapIntensity=.395;
  });
  cache.set('lemon',normalize(wedge));
  const dish=await createServingDish(arrange(cutlet,citrus));
  finishChicken(dish);
  cache.set('plate',normalize(dish));
}

async function loadModel(kind) {
  let asset;
  const encoded=window.__FOOD_MODEL_DATA__?.[kind];
  if(encoded){
    const buffer=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer;
    asset=await gltfLoader.parseAsync(buffer,'');
  } else {
    asset=await gltfLoader.loadAsync('./assets/'+kind+'.glb?menu=7');
  }
  asset.scene.traverse(child=>{
    if(!child.isMesh)return;
    child.castShadow=true;
    child.receiveShadow=true;
    for(const material of (Array.isArray(child.material)?child.material:[child.material])){
      if(!material)continue;
      material.envMapIntensity=kind==='cutlet'?.34:kind==='citrus'?.47:.59;
      if(kind.startsWith('potato')){
        material.color.multiply(new THREE.Color(1,.95,.81));
        material.envMapIntensity=.69;
      }
      if(kind==='cutlet'||kind==='citrus'){
        material.toneMapped=false;
        if(kind==='citrus')material.color.setRGB(.87,.895,.828);
        if(kind==='cutlet'){
          material.color.setRGB(.83,.631,.40);
          material.emissive.setRGB(.086,.017,.001);
          material.emissiveMap=material.map;
          if(/sesame/i.test(child.name))material.color.setRGB(1,.97,.86);
          if(/fibres/i.test(child.name)){
            material.color.setRGB(.97,.93,.86);material.emissive.setRGB(.062,.045,.035);
            material.side=THREE.DoubleSide;
          }else if(/crumb|schnitzel/i.test(child.name))material.roughness=.55;
        }
      }
      for(const map of [material.map,material.normalMap]){
        if(map)map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
      }
      if(material.roughness<.1)material.roughness=.24;
    }
  });
  const model=(kind==='cutlet'||kind==='citrus')?asset.scene:normalize(asset.scene);
  if(kind==='cucumber'||kind==='tomato')condensation(model,kind==='tomato'?771:982);
  cache.set(kind,model);
  return model;
}

function makeShadow() {
  const shadowMap=textureFromCanvas(256,(ctx,size)=>{
    const fog=ctx.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
    fog.addColorStop(0,'rgba(60,16,9,.48)');
    fog.addColorStop(.37,'rgba(60,16,9,.32)');
    fog.addColorStop(1,'rgba(60,16,9,0)');
    ctx.fillStyle=fog;ctx.fillRect(0,0,size,size);
  });
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
  mesh.renderOrder=-1;
  scene.add(mesh);
  return mesh;
}

function setupScene() {
  renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  idealRatio=Math.min(Math.max(window.devicePixelRatio||1,1.24),innerWidth<=600?1.65:1.85);
  renderer.setPixelRatio(idealRatio);
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=.83;
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(35,1,.1,100);
  camera.position.set(0,0,24);
  camera.lookAt(0,0,0);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const room=new RoomEnvironment();
  scene.environment=pmrem.fromScene(room,.04).texture;
  scene.environmentIntensity=.72;
  room.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xfffaf6,0xb27254,.48));
  const key=new THREE.DirectionalLight(0xfff8ed,1.43);
  key.position.set(-8,9,7);
  scene.add(key);
  const fill=new THREE.DirectionalLight(0xf5fcff,.39);
  fill.position.set(6,4,7);
  scene.add(fill);
  const rim=new THREE.DirectionalLight(0xffd28f,.76);
  rim.position.set(2,6,-8);
  scene.add(rim);
  world=new THREE.Group();
  world.name='Jewish Restaurant | Floating food';
  scene.add(world);
  shadow=makeShadow();
}

function setupIngredients() {
  cache.set('carrot',normalize(createCarrot()));
  cache.set('pea',normalize(createPea()));
  ingredients.forEach((spec,index)=>{
    const source=cache.get(spec.kind);
    if(!source)throw new Error('Missing model '+spec.kind);
    const group=new THREE.Group();
    group.name=spec.name+' '+(index+1);
    const object=source.clone(true);
    object.rotation.set(...authoredOrientation[spec.kind]);
    group.add(object);
    world.add(group);
    particles.push({spec,group,object,base:new THREE.Vector3(),baseScale:1,phase:index*1.71,twist:0,targetTwist:0,kick:0,dragX:0,dragY:0,targetDragX:0,targetDragY:0,
      index,motion:createMotion(),screenX:0,screenY:0,radius:0});
  });
}

function pixelPosition(x,y,z){
  const factor=(camera.position.z-z)/camera.position.z;
  return new THREE.Vector3((x-.5)*widthWorld*factor,(.5-y)*heightWorld*factor,z);
}

function sizeRatio(s,desktop=1){
  if(s.kind==='plate')return 1;
  const size={pea:1,lemon:1.07,carrot:1.16,tomato:1.105,cucumber:1.13,
    'potato-half':1.04,'potato-wedge':.95}[s.kind];
  return s.width/730*size*THREE.MathUtils.lerp(.86,1,desktop);
}

function layout() {
  if(!renderer)return;
  stageRect=stage.getBoundingClientRect();
  if(stageRect.width===0||stageRect.height===0)return;
  const area=art.getBoundingClientRect();
  const obstacles=Array.from(hero.querySelectorAll('.header,.stamp,.description,.tagline,.kosher,.courses'),
    el=>el.getBoundingClientRect());
  for(const plate of plates)plate?.resize?.(stageRect,area,obstacles);
  isMobile=stageRect.width<=600;
  const aspect=stageRect.width/stageRect.height;
  forceFrame=true;
  compositionBlend=THREE.MathUtils.smoothstep(stageRect.width,500,1030);
  widthWorld=THREE.MathUtils.lerp(9.8,19.2,compositionBlend);
  heightWorld=widthWorld/aspect;
  camera.aspect=aspect;
  camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(heightWorld/2/camera.position.z));
  camera.updateProjectionMatrix();
  renderer.setSize(stageRect.width,stageRect.height,false);
  const w=stageRect.width,h=stageRect.height;
  // Cap the dish against available height as well as width, especially in
  // landscape. Mid-sized screens use the full stage instead of a phone crop.
  const compact=compositionBlend;
  const tablet=THREE.MathUtils.smoothstep(w,505,925);
  const wide=THREE.MathUtils.smoothstep(aspect,1,1.75);
  const plateWidth=THREE.MathUtils.lerp(.777,THREE.MathUtils.lerp(.528,.388,wide),tablet);
  platePixels=Math.min(w*plateWidth,h*THREE.MathUtils.lerp(.675,.797,compact));
  cursor.active=false;cursor.presence=0;
  for(const item of particles){
    const s=item.spec;
    const isPlate=s.kind==='plate';
    const x=isPlate?THREE.MathUtils.lerp(.50,.488,compact):THREE.MathUtils.lerp(.5+(s.mobile[0]-.5)*.967,s.x/1920,compact);
    const y=isPlate?THREE.MathUtils.lerp(.485,.512,compact):THREE.MathUtils.lerp(.05+s.mobile[1]*.90,s.y/905,compact);
    const ratio=sizeRatio(s,compact);
    const width=platePixels*ratio/w*widthWorld;
    const depth=isMobile?s.z*.45:s.z;
    item.base.copy(pixelPosition(x,y,depth));
    item.baseScale=width*(camera.position.z-depth)/camera.position.z;
    item.radius=platePixels*ratio*.5;
    item.extraSize??=1;
    item.massResponse??=weight[s.kind]||1;
    item.motion=createMotion();
    // Set each ellipse through the original composition, opening into
    // counter-rotating flights above, behind and in front of the plate.
    const i=item.index,r=w*(.307+.082*(.5+.5*Math.sin(i*4.23)));
    item.pathRadius=Math.max(r,Math.abs(x-.5)*w*1.012);
    const theta=Math.asin((x-.5)*w/item.pathRadius);
    const near=[1,3,5,7,8,9,11,14,15,16].includes(i);
    item.pathAngle=near?theta:Math.PI-theta;
    item.rate=(.138+.077*(.5+.5*Math.sin(i*1.35)))*(s.kind==='pea'?1.22:1)*([3,6,8,9,14,16].includes(i)?-1:1);
    item.homeY=y*h;
    item.flowRadius=item.radius*.75+clamp(Math.min(w,h)*.151,56,178);
    item.depthRange=THREE.MathUtils.lerp(3.35,5.3,compact)*(.91+.09*Math.sin(i*1.86));
    item.waveHeight=Math.min(h*.057,w*.09);
    item.relaxX=0;item.relaxY=0;
    item.drawnX=item.drawnY=null;
  }
  const plate=particles[0];
  if(plate){
    const gap=plate.baseScale*.486;
    shadow.position.set(plate.base.x,plate.base.y-gap,-.2);
    shadow.scale.set(plate.baseScale*.92,plate.baseScale*.118,1);
  }
}

const clamp=THREE.MathUtils.clamp;
const damp=THREE.MathUtils.damp;

function trackIngredients() {
  for(const item of particles){
    item.group.getWorldPosition(projected).project(camera);
    item.screenX=(projected.x+1)*stageRect.width*.5;
    item.screenY=(1-projected.y)*stageRect.height*.5;
  }
}

function nearestIngredient(clientX,clientY) {
  if(!loaded||!stageRect)return null;
  let best=null,bestScore=Infinity;
  for(const item of particles){
    const px=stageRect.left+item.screenX,py=stageRect.top+item.screenY;
    const radius=Math.max(16,item.radius*item.extraSize);
    const distance=Math.hypot(clientX-px,clientY-py)/radius;
    const score=distance+(item.spec.kind==='plate'?.65:0);
    if(distance<1&&score<bestScore){
      best=item;bestScore=score;
    }
  }
  return best;
}

function pointAt(event){
  if(!loaded||paused||!visible||!event.isPrimary)return;
  aim(cursor,event.clientX-stageRect.left,event.clientY-stageRect.top);
}

function onPointerMove(event) {
  if(!stageRect||!event.isPrimary)return;
  pointerTarget.set(clamp((event.clientX-stageRect.left)/stageRect.width*2-1,-1,1),clamp((event.clientY-stageRect.top)/stageRect.height*2-1,-1,1));
  pointAt(event);
  if(activeCourse){
    const x=event.clientX-stageRect.left,y=event.clientY-stageRect.top;
    if(movingPlate)movingPlate.move(x,y);
    canvas.style.cursor=movingPlate?'grabbing':plates[activeCourse]?.contains(x,y)?'grab':'';
    return;
  }
  if(dragging&&lastDrag){
    dragging.targetDragY+=(event.clientX-lastDrag.x)*.012;
    dragging.targetDragX+=(event.clientY-lastDrag.y)*.009;
    if(dragging.index===0)dragging.targetDragX=clamp(dragging.targetDragX,-.28,.81);
    lastDrag.set(event.clientX,event.clientY);
    return;
  }
  hovering=nearestIngredient(event.clientX,event.clientY);
  canvas.style.cursor=hovering?.spec.kind==='plate'?'grab':'';
}
function onPointerDown(event) {
  if(!event.isPrimary||!loaded||event.button!==0)return;
  if(!stageRect||transition)return;
  const touch=event.pointerType!=='mouse';
  if(touch){
    pointAt(event);
    if(!activeCourse)return;
  }
  if(activeCourse){
    const plate=plates[activeCourse];
    if(!paused&&plate?.grab(event.clientX-stageRect.left,event.clientY-stageRect.top,touch)){
      event.stopPropagation();
      movingPlate=plate;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor='grabbing';
    }
    return;
  }
  dragging=nearestIngredient(event.clientX,event.clientY);
  if(!dragging)return;
  lastDrag=new THREE.Vector2(event.clientX,event.clientY);
  dragging.kick=.035;
  canvas.setPointerCapture(event.pointerId);
  canvas.style.cursor='grabbing';
}
function onPointerUp(event){
  if(movingPlate){
    movingPlate.release(event.type==='pointerup');
    movingPlate=null;
    if(event.pointerId!=null&&canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    canvas.style.cursor='';
  }
  if(dragging){
    const released=dragging;
    dragging=null;lastDrag=null;
    if(event.pointerId!=null&&canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    released.targetDragX=0;
    released.targetDragY=0;
    released.dragY=THREE.MathUtils.euclideanModulo(released.dragY+Math.PI,2*Math.PI)-Math.PI;
    released.targetTwist+=released.spec.kind==='plate'?0:.18;
    canvas.style.cursor='grab';
  }
  if(event.pointerType==='touch'||event.type==='blur'||event.type==='pointercancel')clearCursor();
}
canvas.addEventListener('pointermove',onPointerMove);
canvas.addEventListener('pointerdown',onPointerDown);
canvas.addEventListener('pointerup',onPointerUp);
canvas.addEventListener('pointercancel',onPointerUp);
canvas.addEventListener('lostpointercapture',onPointerUp);
function clearCursor(){
  cursor.active=false;
  if(!dragging){pointerTarget.set(0,0);hovering=null;canvas.style.cursor='';}
}
canvas.addEventListener('pointerleave',clearCursor);
window.addEventListener('blur',onPointerUp);

function onScroll() {
  clearCursor();
  const bounds=hero.getBoundingClientRect();
  scrollTarget=clamp(-bounds.top/(bounds.height*.7),0,1);
  forceFrame=true;
  if(stageRect)stageRect=stage.getBoundingClientRect();
}
window.addEventListener('scroll',onScroll,{passive:true});

// Local passage through the cursor field. Substeps are bounded and do not
// depend on how often the operating system dispatches pointer events.
function advanceFlow(dt){
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
  for(let j=0;j<steps;j++){
    follow(cursor,h);
    for(const item of particles){
      if(item.index===0||item===dragging||item.omitted)continue;
      const m=item.motion;
      const bx=item.screenX-item.drawnX,by=item.screenY-item.drawnY;
      drift(m,cursor,bx,by,item.flowRadius,h,item.phase,item.massResponse);
    }
  }
}

// Use screen coordinates for the paths. Depth controls the physical size
// of each piece without stretching its orbit on tall screens.
function positionFlights(t,dt,w,h){
  const fade=THREE.MathUtils.smoothstep(t,.30,2.75);
  const cx=particles[0].base.x*w/widthWorld;
  const cy=-particles[0].base.y*h/heightWorld+platePixels*.09;
  for(let i=1;i<particles.length;i++){
    const item=particles[i],m=item.motion,p=item.phase;
    const theta=item.pathAngle+t*item.rate;
    const arc=Math.cos(theta),start=Math.cos(item.pathAngle);
    const sway=.70*Math.sin(t*.76+p)+.50*(arc-start)+.53*Math.sin(t*.44+p*2.15);
    const z=arc*item.depthRange+scrollAmount*.44+m.lift*1.32;
    item.sx=Math.sin(theta)*item.pathRadius*(1+scrollAmount*.20)+m.x;
    item.sy=item.homeY-h*.5+item.waveHeight*sway*fade+m.y+scrollAmount*Math.sign(item.homeY-h*.48)*h*.13;
    item.depth=z;
    // Counteract perspective with the camera factor below. Over the entire
    // orbit, including a pointer pass, the size gain stays within two percent.
    item.visualScale=1+(.009*(1+arc)+.002*clamp(m.lift,0,1))*fade;
    item.pushX=0;item.pushY=0;
    // Bank the close passes over the rim, leaving the schnitzel visible.
    const x=(item.sx-cx)/(.50*platePixels),y=(item.sy-cy)/(.292*platePixels);
    const influence=fade*THREE.MathUtils.smoothstep(z,-.4,2.6)*Math.max(0,1-x*x-.75*y*y);
    const side=Math.sign(item.homeY-h*.59)||1;
    item.sy+=side*platePixels*.207*influence;
    item.sx+=x*platePixels*.044*influence;
  }
  for(let i=1;i<particles.length;i++)for(let j=i+1;j<particles.length;j++){
    const a=particles[i],b=particles[j];
    if(a.omitted||b.omitted)continue;
    const x=a.sx-b.sx,y=a.sy-b.sy;
    const d=Math.hypot(x,y),gap=(a.radius*a.extraSize*a.visualScale+b.radius*b.extraSize*b.visualScale)*1.09;
    if(d>=gap)continue;
    const f=(gap-d)*.52*fade/Math.sqrt(d*d+.035*gap*gap);
    const dy=(y+.18*gap*Math.sign(a.homeY-b.homeY))*f;
    a.pushX+=x*f;b.pushX-=x*f;
    a.pushY+=dy;b.pushY-=dy;
  }
  for(let i=1;i<particles.length;i++){
    const a=particles[i];
    a.relaxX=damp(a.relaxX,a.pushX,7.5,dt);
    a.relaxY=damp(a.relaxY,a.pushY,7.5,dt);
    const r=a.radius*a.visualScale*a.extraSize;
    const wide=THREE.MathUtils.smoothstep(w,600,820);
    const margin=THREE.MathUtils.smoothstep(Math.abs(a.sx)/w,.196,.32)*wide;
    const kosher=THREE.MathUtils.smoothstep(a.sx/w,.267,.345)*wide;
    const stamp=THREE.MathUtils.smoothstep(-a.sx/w,.30,.38)*wide;
    const yMax=h*(.482-.174*margin)-r*.87-h*(1-wide)*.01-kosher*(.055*h+.052*w);
    const yMin=h*(-.475+.142*wide)+r*.83+stamp*(.046*h+.078*w);
    const limit=(x,max)=>x-7*Math.log1p(Math.exp((x-max)/7));
    a.sy=-limit(-limit(a.sy+a.relaxY,yMax),-yMin);
    a.sx+=a.relaxX;
  }
}


function drawSchnitzel(dt,offset){
  const enter=introductory?1-THREE.MathUtils.smoothstep(elapsed,0,1.45):0;
  world.rotation.y=pointer.x*.052;
  world.rotation.x=-pointer.y*.041;
  const w=stageRect.width,h=stageRect.height,px=widthWorld/w;
  const t=elapsed-1.88*(1-Math.exp(-elapsed/1.88));
  flagWave?.(elapsed,dt,cursor);
  positionFlights(t,dt,w,h);
  for(const item of particles){
    const s=item.spec,p=item.phase,m=item.motion;
    item.twist=damp(item.twist,item.targetTwist,4,dt);
    item.dragX=damp(item.dragX,item.targetDragX,7,dt);
    item.dragY=damp(item.dragY,item.targetDragY,7,dt);
    if(!item.index){
      const bob=Math.sin(elapsed*1.03)*.013*item.baseScale;
      const sweep=t*.209;
      const yaw=sweep-.46*Math.sin(sweep)+pointer.x*.22-enter*.72;
      item.group.position.set(item.base.x,item.base.y+bob-scrollAmount*.4-enter*.051*item.baseScale,scrollAmount*-.8);
      item.group.rotation.set(item.dragX+.022*Math.sin(elapsed*.83)-pointer.y*.043,item.dragY,.027*Math.sin(elapsed*.64)+pointer.x*.034);
      item.object.rotation.set(.552+.11*enter,yaw,0);
      item.object.scale.setScalar(1/1.01);
      item.group.scale.setScalar(item.baseScale*(1-scrollAmount*.105-enter*.019));
      shadow.material.opacity=Math.max(0,.71-scrollAmount*.71-bob*.44);
      continue;
    }
    const z=item.depth;
    const factor=(24-z)/24;
    item.drawnX=m.x;item.drawnY=m.y;
    const launch=1-enter*(.32+.14*Math.cos(p));
    item.group.position.set(item.sx*px*factor*launch,-item.sy*px*factor*launch,z);
    const tumble=Math.sin(.59*t+p)*THREE.MathUtils.smoothstep(t,0,2);
    const bank=m.x/item.flowRadius,pitch=m.y/item.flowRadius;
    const phase=t*s.spin*.83;
    const spinning=s.kind==='tomato'||s.kind==='cucumber'
      ?phase-.16*Math.sin(2*phase)
      :s.kind==='lemon'?phase-.225*Math.sin(2*phase):t*s.spin*.9;
    item.group.rotation.set(s.pose[0]*.45+tumble*.31+item.dragX+pitch*.39,
      s.pose[1]*.35+spinning+item.twist+item.dragY+m.spin+enter*1.3*Math.cos(p),
      s.pose[2]+Math.sin(t*.45+p)*.52*THREE.MathUtils.smoothstep(t,0,2)-bank*.34+enter*.89);
    item.group.scale.setScalar(item.radius*2*px*factor*item.visualScale*(1-scrollAmount*.16)*(1-enter*.018));
  }
  trackIngredients();
  lighting?.frame(renderer,particles,elapsed,dt,cursor,w,h,0,1-enter*.018,paused);
  if(offset)camera.setViewOffset(w,h,-offset,0,w,h);
  renderer.render(scene,camera);
  if(offset)camera.clearViewOffset();
}

function renderSlide(index,dt,offset){
  if(!index){drawSchnitzel(dt,offset);return;}
  const plate=plates[index];
  plate.draw({dt,cursor,pointer,paused,offset,scroll:scrollAmount});
  renderer.render(plate.scene,plate.camera);
}

function animate(){
  requestAnimationFrame(animate);
  const seconds=clock.getDelta(),dt=Math.min(seconds,.067);
  if(!visible||!loaded||!ready(activeCourse)||!stageRect)return;
  if(paused&&!forceFrame&&!transition&&!dragging&&
    !particles.some(a=>Math.abs(a.dragX-a.targetDragX)+Math.abs(a.dragY-a.targetDragY)+Math.abs(a.twist-a.targetTwist)>.0001))return;
  forceFrame=false;
  if(!paused){
    slowFrames=seconds>.044?slowFrames+1:Math.max(0,slowFrames-1);
    fastFrames=seconds<.019?fastFrames+1:0;
    const density=renderer.getPixelRatio(),floor=stageRect.width<620?1.04:.92;
    if(slowFrames>=16&&density>floor){
      renderer.setPixelRatio(Math.max(floor,density-.22));slowFrames=0;
    }else if(fastFrames>200&&density<idealRatio){
      renderer.setPixelRatio(Math.min(idealRatio,density+.14));fastFrames=0;
    }
    if(activeCourse===0&&particles[1].drawnX!=null)advanceFlow(dt);
    else follow(cursor,dt);
    elapsed+=dt;
  }
  if(!paused)pointer.lerp(pointerTarget,1-Math.exp(-3.7*dt));
  scrollAmount=paused?0:damp(scrollAmount,scrollTarget,7,dt);
  if(paused||activeCourse!==0)introductory=false;
  hero.style.setProperty('--title-pan',(-pointer.x*6)+'px');
  let shift=0;
  renderer.clear();
  if(transition){
    const progress=paused?1:clamp((performance.now()-transition.start)/740,0,1);
    const ease=progress*progress*progress*(10+progress*(6*progress-15));
    const travel=stageRect.width*transition.dir;
    if(progress<1){
      renderSlide(transition.from,dt,travel*ease);
      renderer.clearDepth();
      shift=travel*(ease-1);
    }else{
      transition=null;
      stage.classList.remove('sliding');
    }
  }
  renderSlide(activeCourse,dt,shift);
  if(!stage.classList.contains('ready'))stage.classList.add('ready');
  window.__restaurantReady=true;
}

const plates=[],pending=[];
const ready=i=>!!plates[i];
async function prepare(i){
  if(!loaded)return;
  if(pending[i])return pending[i];
  pending[i]=(async()=>{
    if(i===0){
      await Promise.all(assetKinds.map(loadModel));
      await assemblePlate();
      setupIngredients();
      lighting=details(scene,stage);
      lighting.receive(particles[0].object);
      plates[0]={scene,camera};
    }else{
      plates[i]=await loadPlate(menuItems[i],gltfLoader,scene.environment);
    }
    layout();
    if(activeCourse===i)forceFrame=true;
  })().catch(err=>{
    console.error('3D '+menuItems[i].id,err);
    pending[i]=null;
    if(activeCourse===i)staticPreview(i);
  });
  return pending[i];
}

function choose(i,previous,dir,animateChange){
  if(dragging||movingPlate)onPointerUp({});
  clearCursor();
  activeCourse=i;
  plates[i]?.enter?.();
  forceFrame=true;
  transition=animateChange&&ready(previous)&&ready(i)?{from:previous,dir,start:performance.now()}:null;
  stage.classList.toggle('sliding',!!transition);
  if(!ready(i)){
    staticPreview(i);
    if(loaded)prepare(i);
  }else{
    stage.querySelectorAll('.course-poster').forEach(p=>p.hidden=true);
  }
}

async function init(){
  courseNav(hero,choose,()=>paused);
  try{
    setupScene();
    renderer.autoClear=false;
    loaded=true;
    layout();
    new ResizeObserver(layout).observe(stage);
    new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;},{rootMargin:'150px'}).observe(hero);
    animate();
    await prepare(activeCourse);
    // A deep link to a particular plate starts with its own model. Fetch
    // neighbours afterwards so the first render never waits for the menu.
    for (const i of [1,2,0]) {
      if (!visible || paused || navigator.connection?.saveData) break;
      if (!pending[i]) await prepare(i);
    }
  }catch(error){
    console.error('3D scene:',error);
    loaded=false;
    staticPreview(activeCourse);

    window.__restaurantError=String(error);
  }
}
init();
initStory();
initMarket();
initDelivery();
initTail();
