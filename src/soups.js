import * as THREE from 'three';

// Plate space: one unit is the diameter of the saucer. All of the food,
// including the flying ingredients, is made from the same little recipes.
const {cos,sin,pow,abs,sqrt,PI,hypot}=Math, tau=2*PI;
const sat=x=>Math.min(1,Math.max(0,x));
const smooth=x=>(x=sat(x),x*x*(3-2*x));
const rounded=(x,n)=>Math.sign(x)*pow(abs(x),n);
const palette=new Map();
function tone(hex){
  if(!palette.has(hex))palette.set(hex,new THREE.Color(hex));
  return palette.get(hex);
}
const mix=(a,b,t)=>tone(a).clone().lerp(tone(b),sat(t));
function random(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// Each batch shares one material and draw call. Rings share the seam so
// the specular reflection stays continuous around the food and the bowl.
class Batch{
  constructor(){
    this.p=[];this.c=[];this.uv=[];this.index=[];
    this.point=new THREE.Vector3();
    this.transform=new THREE.Matrix4();
  }
  place(x=0,y=0,z=0,rx=0,ry=0,rz=0){
    this.transform.makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);
  }
  grid(n,m,sample,closed=true){
    const base=this.p.length/3,stride=closed?n:n+1;
    for(let j=0;j<=m;j++)for(let i=0;i<stride;i++){
      const [x,y,z,t,light=1,s,v]=sample(i/n,j/m);
      const q=this.point.set(x,y,z).applyMatrix4(this.transform);
      this.p.push(q.x,q.y,q.z);
      const col=typeof t==='number'?tone(t):t;
      this.c.push(light*col.r,light*col.g,light*col.b);
      this.uv.push(s??q.x*4+q.y*2.06+q.z*.65,v??q.z*4.91-q.y*2.7-q.x*1.04);
      if(j<m&&i<n){
        const a=base+j*stride+i,b=base+j*stride+(i+1)%stride;
        this.index.push(a,b,a+stride,b,b+stride,a+stride);
      }
    }
  }
  finish(name,material){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;
    return mesh;
  }
}

// Tiny ridges in the cooked surfaces catch the moving lights. Reuse the
// surface over all the ingredients and vary its strength per material.
let micro;
function finish(batch,name,roughness,strength=.105,coat=.16){
  if(!micro){
    const n=128,rng=random(911);
    const noise=Float32Array.from({length:n*n},()=>rng()-.5);
    const field=(i,j)=>noise[(i&127)+((j&127)<<7)];
    const a=new Uint8Array(n*n*4);
    for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++){
      const x=field(i-1,j)-field(i+1,j),y=field(i,j-1)-field(i,j+1);
      const s=127/sqrt(1+x*x+y*y);
      a[k++]=128+x*s;a[k++]=128+y*s;a[k++]=128+s;a[k++]=255;
    }
    micro=new THREE.DataTexture(a,n,n);
    micro.wrapS=micro.wrapT=THREE.RepeatWrapping;
    micro.minFilter=THREE.LinearMipmapLinearFilter;
    micro.magFilter=THREE.LinearFilter;
    micro.generateMipmaps=true;micro.needsUpdate=true;
  }
  return batch.finish(name,new THREE.MeshPhysicalMaterial({
    vertexColors:true,roughness,envMapIntensity:.55,clearcoat:coat,clearcoatRoughness:.21,
    normalMap:micro,normalScale:new THREE.Vector2(strength,strength),side:THREE.DoubleSide
  }));
}
function porcelain(){
  const bowl=new Batch();
  // The foot ring, the flared wall and the rolled lip are a continuous
  // surface. Low parts pick up colour from the saucer and the tabletop.
  const rings=[
    [0,-.208,0xc9ae98],[.144,-.210,0xc9ae98],[.160,-.22,0xb58c6e],
    [.176,-.22,0xbd9780],[.181,-.216,0xe4cbbb],[.182,-.203,0xe8d3c3],
    [.207,-.198,0xeedfd4],[.248,-.185,0xf2e6dd],[.284,-.166,0xfff4e8],
    [.318,-.143,0xfff9f1],[.349,-.114,0xfffcf6],[.377,-.080,0xfff9ef],
    [.401,-.044,0xfffcf6],[.418,-.014,0xfff8ef],[.431,.001,0xfff6ee],
    [.436,.005,0xe8dccc],[.437,.010,0xf8ece1],[.434,.014,0xfff9ef],
    [.428,.015,0xfffffc],[.421,.014,0xfffdf6],[.415,.009,0xf9ece3],
    [.404,-.005,0xe6cbb0],[.388,-.032,0xd7ae85],[.350,-.088,0xddbb98],
    [.297,-.133,0xfff3da],[.19,-.178,0xfff3da],[0,-.178,0xfff3da]
  ];
  bowl.grid(112,rings.length-1,(u,v)=>{
    const [r,y,col]=rings[Math.round(v*(rings.length-1))];
    return [r*sin(tau*u),y,r*cos(tau*u),col];
  });
  return bowl.finish('Glazed porcelain soup bowl',new THREE.MeshPhysicalMaterial({
    vertexColors:true,roughness:.26,envMapIntensity:.63,clearcoat:.5,clearcoatRoughness:.17
  }));
}

// Folded tubes are used for the noodles, onion, herbs and individual
// chicken fibres. Their centres are sampled in increasing path order.
function strand(batch,steps,center,radius,col,sides=5){
  const samples=Array.from({length:steps+1},(_,i)=>new THREE.Vector3(...center(i/steps)));
  const tangent=new THREE.Vector3(),axis=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const second=new THREE.Vector3();
  batch.grid(sides,steps,(u,v)=>{
    const j=Math.round(v*steps),q=samples[j];
    if(!u){
      tangent.subVectors(samples[Math.min(steps,j+1)],samples[Math.max(j-1,0)]).normalize();
      axis.crossVectors(tangent,up).normalize();
      second.crossVectors(tangent,axis).normalize();
    }
    const r=radius*(.09+.91*pow(sin(PI*v),.32)),a=cos(tau*u)*r,b=sin(tau*u)*r;
    return [q.x+axis.x*a+second.x*b,q.y+axis.y*a+second.y*b,q.z+axis.z*a+second.z*b,col,.8+.19*sin(PI*v)];
  });
}

function bean(b,shade,detail=false){
  b.grid(detail?40:11,detail?22:7,(u,v)=>{
    const a=tau*u,l=(v-.5)*PI,x=sin(l);
    const r=cos(l)*(1+.11*x);
    const z=r*cos(a),h=-r*sin(a);
    const seam=smooth((z-.71)/.25)*smooth((.48-abs(x))/.14);
    return [x*.028,(h*.0155),.0182*(z-.43*x*x-.13*seam),shade,
      (.77+.24*(1-x*x)+.055*sin(7*a+9*v))*(1-.56*seam)];
  });
  if(detail)strand(b,14,t=>[(t-.5)*.018,.0003*sin(t*6),.0158-.0022*pow(2*t-1,2)],.00105,0xd49b58,8);
}

function egg(b,half,detail=false){
  const n=detail?64:36;
  b.grid(n,half?13:21,(u,v)=>{
    const a=tau*u,phi=(v*(half?.5:1)-.5)*PI;
    const x=sin(a)*cos(phi),y=sin(phi),z=cos(a)*cos(phi)*(1-.134*x);
    return [.119*x,.087*y*(1-.134*x),.087*z,
      mix(0x78310e,0xcc7634,.66+.20*sin(13*z+3*x)*cos(8*x)+.06*sin(x*67+z*72)),
      .83-.18*x+.07*cos(y*12+z*18)];
  });
  if(!half)return;
  // A thin brown rim surrounds the tea-stained white and the yellow,
  // slightly crumbly yolk. The two rings have independent profiles.
  b.grid(n,11,(u,v)=>{
    const r=1-v,x=sin(u*tau)*r,z=cos(u*tau)*r*(1-.134*x);
    return [.119*x,.0007*sin(8*x+5*z)*sin(12*z)*v,.087*z,
      mix(0x97491d,0xffdfa1,smooth(v*8)),.93+.07*sin(15*x)*cos(12*z)];
  });
  b.grid(n,detail?19:10,(u,v)=>{
    const a=tau*u,r=(1-v)*(1+.024*sin(11*a)+.021*cos(7*a));
    const x=r*sin(a),z=r*cos(a),noise=sin(48*x)*sin(51*z+sin(x*19))*cos(40*x+25*z);
    return [-.013+.051*x,-.001+.007*smooth(13*v)+.005*v+noise*.0018,.047*z,
      mix(0xb4590c,0xff9f09,smooth(8*v)),.94+.16*noise+.065*sin(27*x+33*z)];
  });
}

function carrot(b,detail=false){
  const profile=[[0,-1],[.49,-1],[.68,-1.02],[.75,-1],[.94,-1],[.99,-.9],[1,-.66],[1,.76],
    [.985,.94],[.94,1],[.86,.99],[.75,.97],[.63,.99],[.58,.95],[.55,.962],[.50,.98],[.4,.96],[.30,.94],[.1,.93],[0,.93]];
  b.grid(detail?72:30,profile.length-1,(u,v)=>{
    const a=tau*u,[r,h]=profile[Math.round(v*(profile.length-1))];
    const rr=r*(.064+.0016*sin(6*a)+.0014*cos(3*a)+.0007*sin(19*a));
    const edge=smooth((r-.91)/.08),vein=sin(23*a+r*3)+sin(39*a-r*4);
    const t=mix(0xff6204,0xff9e14,.14+smooth((.65-r)/.13)*.54+.15*vein*r);
    t.lerp(tone(0xc34106),edge*.75);
    return [rr*sin(a),.021*h+.0009*r*sin(a*5+3*r),rr*cos(a)*.924,t,
      .98+.08*cos(a*11)*r+.06*sin(73*r+sin(9*a))+.045*vein*r];
  });
}

// A cut cooked root or a braised chunk has irregular sides and darker
// edges. Parsley and pepper speckles break up the larger golden surfaces.
function piece(b,kind,rx,ry,rz,seed,detail=false){
  const meat=kind==='beef',puff=kind==='crouton',chicken=kind==='chicken';
  const exponent=puff?.50:meat?.56:chicken?.68:.61;
  const n=detail?(puff?29:50):puff?10:meat?38:chicken?13:23;
  const m=detail?(puff?17:32):puff?6:meat?21:chicken?9:14;
  const skin=[];
  b.grid(n,m,(u,v)=>{
    const theta=(v-.5)*PI,a=tau*u;
    const x=rounded(sin(a)*cos(theta),exponent);
    const y=rounded(sin(theta),exponent);
    const z=rounded(cos(a)*cos(theta),exponent);
    const wide=sin(5*x+seed+3*z)*cos(4*z-3*y+seed);
    const texture=sin(13*x+6*y+5*z)*cos(13*z+3*y+seed)+.45*sin(22*y-25*x+6*z+seed);
    const fibers=sin(34*z+15*y+2*x+seed)*cos(20*y+z*11);
    const d=1+(puff?.045:.092)*wide+(meat||chicken?.07:.031)*texture+(meat||chicken?.078:.010)*fibers;
    const toast=sat((abs(x*y)+abs(z*y)+abs(x*z))*.58+.18*wide+.13*texture);
    const col=meat?mix(0x9c4722,0x3c1307,.19+.74*toast-.17*fibers):
      puff?mix(0xffda32,0xe57d08,toast*.66+.14*wide):
      chicken?mix(0xffe6b9,0xd68139,toast*.59+.116*texture):
      mix(0xffb22e,0x9c3608,.07+.88*toast+.12*texture);
    const px=rx*(x*d+.13*y),py=ry*(y*d+.07*x),pz=rz*(z*d-.12*x);
    if(kind==='potato'&&v>.73&&v<.99)skin.push([px,py,pz]);
    const grain=meat?sin(z*23+wide*2.6+seed+3*x+y*10):0;
    return [px,py,pz,col,.97+.09*texture+.08*wide+(meat?.22:.10)*fibers+.23*grain];
  });
  if(skin.length){
    const rng=random(971+seed*201);
    for(let i=0;i<(detail?37:13);i++){
      const [x,y,z]=skin[Math.floor(rng()*skin.length)];
      const a=rng()*tau,r=.00065+rng()*.0013;
      strand(b,4,t=>[x+sin(a)*r*(t-.5)*3,y-.0017+.0023*sin(PI*t),z+cos(a)*r*(t-.5)*3],r,i%4?0x753004:0x4e5b08,4);
    }
  }
}

function parsley(b,size=1,detail=false){
  // Each of the three leaflets fans out into three independently curled
  // lobes with pointed edges. Their central ribs follow the folded blades.
  const s=.1*size;
  strand(b,9,t=>[s*.06*sin(4*t),.085*s*t,s*(.77-.86*t)],s*.033,0x71a322);
  for(let side=-1;side<=1;side++){
    const bend=side*1.08,l=side?.57:.70;
    const stem=t=>[s*.42*t*sin(bend),s*(.079+.095*t+.057*sin(3*t)),s*(.075-.42*t*cos(bend))];
    strand(b,7,stem,s*.024,0x699921);
    const [x,y,z]=stem(1);
    for(let k=-1;k<=1;k++){
      const angle=bend+k*.655;
      const length=s*l*(k?.74:1);
      const point=(f,t)=>{
        const teeth=pow(.5+.5*sin(29*t+f+side),2);
        const w=.354*length*pow(sin(t*PI),.76)*(.86+.62*t)*(.83+.2*teeth);
        const d=t*length*(1-.058*f*f)+.042*length*teeth*f*f;
        const h=length*(.14*f*f+.055*sin(19*t+2*f+angle)*f+.047*cos(11*f+3*t)*t-
          (.29-.17*sin(angle*3.7))*t*t+.135*sin(t*4+angle*.3)+.25*t);
        return [x+f*w*cos(angle)+d*sin(angle),y+h,z+f*w*sin(angle)-d*cos(angle)];
      };
      b.grid(detail?12:6,detail?29:12,(u,t)=>{
        const f=u*2-1;
        return [...point(f,t),mix(0x235a0e,0x81ad22,.14+.38*t+.16*sin(f*8+t*17)+.097*cos(49*t+11*f)),
          .85+.18*sin(7*t+angle)+.21*abs(f)+.16*cos(angle*3)];
      },false);
      strand(b,detail?13:6,t=>point(0,t*.92),s*(detail?.008:.012),0x88ae38,4);
    }
  }
}

// The underlayer shows through the stock between the solid pieces.
// The colour of the submerged vegetables is washed in amber. Tiny
// circles along the meniscus catch the light like droplets of chicken fat.
function stockMap(stew){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  const n=512;canvas.width=canvas.height=n;
  const c=canvas.getContext('2d'),rng=random(stew?213:450);
  const g=c.createRadialGradient(n*.445,n*.38,n*.085,n*.50,n*.50,n*.51);
  g.addColorStop(0,stew?'#98451a':'#ffbf35');
  g.addColorStop(.76,stew?'#752706':'#efa118');
  g.addColorStop(.95,stew?'#813716':'#db7e09');
  g.addColorStop(1,stew?'#572108':'#944206');
  c.fillStyle=g;c.fillRect(0,0,n,n);
  c.lineCap='round';
  if(!stew)for(let i=0;i<65;i++){
    const x=rng()*n,y=rng()*n;
    c.strokeStyle=i%4?'rgba(255,236,151,.28)':'rgba(187,63,8,.13)';
    c.lineWidth=4+rng()*14;c.beginPath();c.moveTo(x,y);
    c.bezierCurveTo(x-90,y+42,x-33,y+69,x+51,y+66);c.stroke();
  }
  for(let i=0;i<(stew?1200:370);i++){
    const x=rng()*n,y=rng()*n;
    c.fillStyle=stew?(i%2?'#54110485':'#e6913d93'):(i%2?'#73411a70':'#64800a85');
    c.beginPath();c.ellipse(x,y,rng()*6+.5,rng()*(stew?4:2)+.6,rng()*PI,0,tau);c.fill();
  }
  if(!stew)for(let i=0;i<530;i++){
    const a=tau*rng(),r=(i<200?.895+.091*rng():sqrt(rng()))*.5*n;
    const x=.5*n+r*cos(a),y=.5*n+r*sin(a),w=.41+5.6*pow(rng(),3);
    c.strokeStyle='rgba(140,61,3,.48)';c.lineWidth=.85;
    c.beginPath();c.arc(x,y,w,0,tau);c.stroke();
    c.fillStyle='rgba(255,216,93,.41)';c.fill();
    c.strokeStyle='rgba(255,253,217,.82)';c.lineWidth=Math.min(1.54,w);
    c.beginPath();c.arc(x,y,w*.8,3.08,4.7);c.stroke();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.name=stew?'Roasted onion gravy':'Saffron-coloured chicken broth';
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}
function height(x,z,stew){
  if(!stew)return -.0053+.0005*cos(79*x+27*z)*cos(55*z);
  const ridge=sat(1-(x*x+z*z)/.161);
  return -.005+ridge*(.069+.011*sin(25*x-13*z)*cos(37*z)+.006*sin(66*z+40*x));
}
function stock(stew){
  const b=new Batch();
  b.grid(100,26,(u,v)=>{
    const r=(1-v)*.41,x=r*sin(tau*u),z=r*cos(tau*u);
    const y=height(x,z,stew)+.0033*smooth((r-.39)/.016);
    return [x,y,z,0xffffff,.97+.03*cos(x*71+sin(z*23)),.5+x/.82,.5-z/.82];
  });
  return b.finish(stew?'Onion and barley gravy':'Golden chicken broth',
    new THREE.MeshPhysicalMaterial({map:stockMap(stew),vertexColors:true,roughness:stew?.39:.215,
      clearcoat:stew?.18:.44,clearcoatRoughness:.13,envMapIntensity:stew?.49:.42}));
}

// Shadows are baked once. Sample the height above each point in eight
// directions, making a contact shadow even between individual grains.
function contact(meshes){
  const dim=134,h=new Float32Array(dim*dim).fill(-.15),k=(dim-2)/.88;
  const cell=(x,z)=>(Math.round(x*k)+dim/2)+(Math.round(z*k)+dim/2)*dim;
  const dirs=[1,dim,dim+1,dim-1,-1,-dim,1-dim,-dim-1];
  for(const mesh of meshes){
    const p=mesh.geometry.attributes.position.array;
    for(let i=0;i<p.length;i+=3){
      const j=cell(p[i],p[i+2]);
      if(p[i+1]>h[j])h[j]=p[i+1];
    }
  }
  const depth=h.slice();
  for(let j=dim+1;j<h.length-dim-1;j++){
    let v=h[j];
    for(const d of dirs)v=Math.max(v,h[j+d]-.004);
    depth[j]=v;
  }
  for(const mesh of meshes){
    const {color,position}=mesh.geometry.attributes,p=position.array;
    for(let i=0;i<p.length;i+=3){
      const j=cell(p[i],p[i+2]),y=p[i+1];
      let occ=0;
      for(const d of dirs){
        const l=depth[j+d]-y-.004;
        const m=depth[j+3*d]-y-.009;
        const far=depth[j+6*d]-y-.021;
        occ+=.51*sat(l*56)+.34*sat(m*28)+.15*sat(far*18||0);
      }
      const ao=1-.094*occ;
      color.array[i]*=ao;color.array[i+1]*=ao*ao**.14;color.array[i+2]*=ao*ao**.25;
    }
  }
}
function assemble(stew,layers,extras){
  const food=new THREE.Group();
  food.name=stew?'חמין של שבת':'מרק עוף';
  food.userData.bowl=true;
  const broth=stock(stew);
  contact([broth,...layers]);
  food.add(porcelain(),broth,...layers);
  return {food,extras};
}

function float(name,shape,pitch,yaw,roll,roughness,grit,coat){
  const b=new Batch();
  b.place(0,0,0,pitch,yaw,roll);
  shape(b);
  const m=finish(b,name,roughness,grit,coat);
  m.geometry.center();
  return m;
}

export function makeCholent(){
  const rng=random(14231),cuts=new Batch(),beans=new Batch(),grains=new Batch(),greens=new Batch();
  // Brown eggs, potato wedges and brisket nestle into a bed of barley.
  cuts.place(-.157,.108,-.087,.58,-.32,.12);egg(cuts,true);
  cuts.place(.179,.061,-.168,-.16,.59,.13);egg(cuts,false);
  const chunks=[
    // x y z, three radii, tilt and yaw
    [-.028,.047,-.258,.089,.067,.064,.19,-.36],
    [-.233,.041, .101,.074,.061,.071,-.26,.22],
    [ .145,.051, .146,.093,.071,.073,.39,.82],
    [ .293,.029,-.008,.058,.047,.066,-.16,-.84],
    [-.100,.027, .265,.049,.034,.046,.23,.95],
    [ .039,.085,-.026,.088,.075,.076,.28,-.63],
    [-.060,.065, .124,.076,.054,.063,-.23,.48],
    [ .217,.048, .011,.052,.043,.065,-.01,-.48],
    [-.278,.028,-.106,.060,.047,.065,.1,.79],
    [ .014,.019, .291,.067,.044,.044,.04,-.27]
  ];
  chunks.forEach(([x,y,z,rx,ry,rz,pitch,yaw],i)=>{
    cuts.place(x,y,z,pitch,yaw,rng()*.56-.28);
    piece(cuts,i<5?'potato':'beef',rx,ry,rz,rng()*100);
  });
  const blocked=([x,z])=>chunks.some(([cx,,cz,rx,,rz])=>((x-cx)/rx)**2+((z-cz)/rz)**2<.79)||
    ((x+.157)/.117)**2+((z+.087)/.085)**2<.98||((x-.179)/.117)**2+((z+.168)/.085)**2<.80;
  const spots=[],colors=[0x68200a,0xa03b14,0x892507,0x70130a,0xb34b13,0xca6f32,0x873214,0xe19043];
  for(let i=0;i<1450&&spots.length<123;i++){
    const a=tau*rng(),r=sqrt(rng())*.374,x=r*sin(a),z=r*cos(a);
    if(blocked([x,z])||spots.some(([sx,sz])=>(x-sx)**2+(z-sz)**2<.00143))continue;
    spots.push([x,z]);
    beans.place(x,height(x,z,true)+.008+rng()*.006,z,rng()*tau,rng()*tau,rng()*.8-.4);
    bean(beans,colors[Math.floor(colors.length*rng())]);
  }
  for(let i=0;i<330;i++){
    const a=tau*rng(),r=sqrt(rng())*.392,x=r*sin(a),z=r*cos(a),y=height(x,z,true);
    if(blocked([x,z]))continue;
    grains.place(x,y+.003+rng()*.008,z,rng()*.98,rng()*tau,rng()*.31);
    const hue=[0xbf5d26,0xe89842,0x953714,0xffaf50][i%4];
    if(i%5)grains.grid(7,4,(u,v)=>[.012*sin(PI*(v-.5)),.006*sin(tau*u)*sin(PI*v),.006*cos(tau*u)*sin(PI*v),hue]);
    else strand(grains,7,t=>[(t-.5)*.056,.002*sin(7*t),.018*sin(t*4)],.004,hue);
  }
  greens.place(.041,.158,-.013,.03,-.55,-.011);parsley(greens,.77);
  return assemble(true,[
    finish(cuts,'Braised brisket, tea eggs and potato',.42,.19,.19),
    finish(beans,'Slow cooked beans',.29,.052,.24),
    finish(grains,'Pearl barley and onion',.38,.13,.15),
    finish(greens,'Parsley tips',.46,.11,.07)
  ],[
    float('שעועית',b=>bean(b,0x9c2b14,true),.04,.14,-.38,.26,.047,.27),
    float('תפוח אדמה',b=>piece(b,'potato',.092,.061,.075,.72,true),.81,-.41,.16,.42,.24,.21),
    float('ביצה חומה',b=>egg(b,true,true),1.12,-.22,.25,.40,.11,.15)
  ]);
}

export function makeSoup(){
  const rng=random(45833),roots=new Batch(),noodles=new Batch(),meat=new Batch(),
    greens=new Batch(),puffs=new Batch(),droplets=new Batch();
  // Short curled noodles break the surface at different depths.
  for(let i=0;i<22;i++){
    const a=rng()*tau,r=sqrt(rng())*.269;
    noodles.place(sin(a)*r,-.007+rng()*.007,r*cos(a),0,rng()*tau,0);
    strand(noodles,21,t=>[.080*cos(t*5.2)+.024*t,.009*sin(t*9.82+i*.72),.042*sin(t*5.2)+.014*sin(11*t)],
      .0033+rng()*.0032,i%3?0xffdf83:0xefad33,6);
  }
  // Broad strips and fine fibres of poached chicken breast.
  for(const [x,z,angle] of [[-.159,-.074,-.24],[.151,.031,.71],[-.005,.207,.38]]){
    meat.place(x,.001,z,.055,angle,.069);
    piece(meat,'chicken',.073,.025,.043,rng()*8);
    for(let i=0;i<10;i++){
      const f=i/9-.5,seed=rng()*tau,rx=.048+rng()*.032;
      const across=f*.11,along=(rng()-.5)*.051;
      meat.place(x+across*sin(angle)+along*cos(angle),.023-f*f*.079+rng()*.008,
        z+across*cos(angle)-along*sin(angle),rng()-.5,angle+.4*rng()-.2,.56*(rng()-.5));
      piece(meat,'chicken',rx,.008+rng()*.009,.01+rng()*.006,seed);
      strand(meat,10,t=>[(t*2-1)*rx,.011*sin(t*PI),.003*sin(6*t+seed)],.0019,0xffecc2,4);
    }
  }
  for(const [x,z,rx,rz] of [
    [-.222,.120,.24,.12],[-.128,.137,-.37,.03],[.080,-.212,.40,-.08],
    [.239,.141,.16,.23],[.287,-.099,-.14,-.48],[-.175,-.245,.2,-.03]]){
    roots.place(x,.004,z,rx,rng()*1.56,rz);
    carrot(roots);
  }
  // Curved leek slices and pieces of celery.
  for(const [x,z] of [[-.082,-.231],[.129,.203],[-.296,-.037],[.225,-.192],[-.119,.27],[.285,.034]]){
    roots.place(x,.0008,z,.21,rng()*tau,.026);
    for(let j=0;j<4;j++){
      const r=.029+j*.0063;
      strand(roots,14,t=>[r*sin(t*4.3),.003+j*.003,r*cos(t*4.3)],.0065,j%2?0x9db423:0xc6c93a,6);
    }
  }
  for(const [a,b] of [[-.073,.047],[.100,-.106],[.187,.276],[-.27,-.185],[.311,.005]]){
    for(let i=0;i<6;i++){
      const theta=i*2.4,r=.017*sqrt(i);
      puffs.place(a+r*cos(theta),.005+rng()*.011,b+r*sin(theta),rng()*.73,rng()*tau,rng()*.65);
      piece(puffs,'crouton',.015,.012,.014,i);
    }
  }
  greens.place(-.014,.039,-.049,.025,-.70,.024);parsley(greens,1.25);
  greens.place(.166,.024,.145,-.061,.93,.062);parsley(greens,.69);
  greens.place(-.264,.024,.051,-.025,1.96,.031);parsley(greens,.53);
  for(let i=0;i<120;i++){
    const a=tau*rng(),r=sqrt(rng())*.382,x=r*sin(a),z=r*cos(a);
    greens.place(x,-.004,z,.04,tau*rng());
    strand(greens,4,t=>[.015*t,.003*sin(t*PI),.002*sin(6*t)],.0025,i%3?0x567013:0x344703,4);
  }
  // A few actual bubbles pick up travelling highlights in the broth.
  for(let i=0;i<65;i++){
    const a=tau*rng(),r=(i%2?.378+rng()*.019:.38*sqrt(rng()));
    const rad=.002+rng()**2*.006;
    droplets.place(r*cos(a),-.0055,r*sin(a));
    droplets.grid(8,3,(u,v)=>[rad*sin(tau*u)*cos(v*PI*.5),.44*rad*sin(v*PI*.5),rad*cos(tau*u)*cos(v*PI*.5),0xffc338]);
  }
  const cluster=new Batch();
  for(const [x,y,z,a] of [[0,.013,.017,.27],[-.017,-.012,-.003,.56],[.018,-.011,0,-.32]]){
    cluster.place(x,y,z,.72+a,.26,a);
    piece(cluster,'crouton',.016,.013,.015,a*13,true);
  }
  return assemble(false,[
    finish(noodles,'Egg noodles',.33,.06,.16),
    finish(roots,'Carrot, leek and celery',.33,.075,.19),
    finish(meat,'Poached chicken breast',.48,.21,.09),
    finish(greens,'Fresh parsley',.42,.13,.07),
    finish(puffs,'Soup croutons',.43,.22,.07),
    finish(droplets,'Olive gold oil beads',.17,.023,.51)
  ],[
    float('פרוסת גזר',b=>carrot(b,true),1.03,-.10,.08,.32,.096,.19),
    finish(cluster,'שקדי מרק',.43,.24,.08),
    float('פטרוזיליה',b=>parsley(b,1,true),1.26,.09,.31,.47,.139,.035)
  ]);
}
