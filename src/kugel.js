import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {sin,cos,sqrt,PI,abs,hypot,min,max,pow}=Math;
const tau=2*PI;
const clamp=a=>max(0,min(1,a));
const smooth=a=>{a=clamp(a);return a*a*(3-2*a)};
const v3=(...v)=>new THREE.Vector3(...v);
const srgb=(r,g,b)=>new THREE.Color().setRGB(r/255,g/255,b/255,THREE.SRGBColorSpace);

function randomSource(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// A cut through the pudding reveals lengths of egg noodle in every direction.
// Trace their cross-sections once, with an amber edge, a paler centre and
// cracked pepper. The same height field controls specular detail on the cut.
function noodleMaps(random){
  const n=384,count=n*n;
  const albedo=new Uint8Array(count*4), normal=new Uint8Array(count*4);
  const layer=new Float32Array(count),relief=new Float32Array(count),pasta=new Float32Array(count);
  const pepper=new Float32Array(count);
  function daub(x,y,r,id,color,grain){
    for(let i=Math.floor(y-r);i<=y+r;i++){
      const row=((i+n)%n)*n, yy=(y-i)*(y-i);
      for(let j=Math.floor(x-r);j<=x+r;j++){
        const d2=((x-j)*(x-j)+yy)/(r*r);
        if(d2>1)continue;
        const k=row+(j+n)%n,t=1-d2;
        if(grain){pepper[k]=max(pepper[k],min(1,t*1.9));continue}
        if(id+t<=layer[k])continue;
        layer[k]=id+t;
        const line=smooth(t*2.3);
        pasta[k]=(-.47+line*(.94+.35*t))*color;
        relief[k]=.69*sqrt(t)-.28*(1-line);
      }
    }
  }
  for(let i=1;i<1120;i++){
    let x=random()*n,y=random()*n,a=random()*tau;
    const curve=(random()-.5)*.42,length=1+Math.floor(30*random()**2);
    const width=3+random()*2.6, shade=.50+random()*.92;
    for(let j=0;j<length;j++){
      daub(x,y,width*(.92+.08*cos(j*.47)),i,shade,false);
      a+=curve+.063*sin(j*.46+i);x+=cos(a)*1.58;y+=sin(a)*1.58;
    }
  }
  for(let i=0;i<170;i++){
    const x=n*random(),y=n*random(),r=.65+2.17*random()**2;
    daub(x,y,r,0,0,true);daub(x+r*.5,y-r*.37,r*.64,0,0,true);
  }
  const sat=a=>min(255,max(0,a));
  for(let k=0;k<count;k++){
    const x=k%n,y=k/n|0;
    const p=pasta[k], speck=pepper[k];
    const l=sin(tau*(x+2*y)/n)+sin(tau*(3*x-y)/n)+.75*sin(tau*(7*y+4*x)/n);
    const noise=random()-.5;
    const f=1+.056*l+noise*.14;
    const tone=(1-speck*.91)*f;
    albedo[k*4]=sat((182+p*63)*tone+speck*12);
    albedo[k*4+1]=sat((86+p*70)*tone+speck*6);
    albedo[k*4+2]=sat((24+p*41)*tone+speck*4);
    albedo[k*4+3]=255;
    relief[k]+=noise*.32+.62*speck;
  }
  for(let k=0;k<count;k++){
    const u=k%n===n-1?k-n+1:k+1,v=k%n===0?k+n-1:k-1;
    const dx=relief[v]-relief[u],dy=relief[(k+count-n)%count]-relief[(k+n)%count];
    const length=127/sqrt(dx*dx+dy*dy+1);
    normal[k*4]=127+dx*length;normal[k*4+1]=127+dy*length;
    normal[k*4+2]=127+length;normal[k*4+3]=255;
  }
  function texture(bytes,colour){
    const tex=new THREE.DataTexture(bytes,n,n,THREE.RGBAFormat);
    if(colour)tex.colorSpace=THREE.SRGBColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;
    tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;
    return tex;
  }
  return {map:texture(albedo,true),normalMap:texture(normal,false)};
}

// The hot sugar darkens in contact with the pot. Model the rounded rim and
// the vertical cuts as separate surfaces, sharing the same boundary vertices.
function batch(){
  const pos=[],col=[],uv=[],idx=[];
  function point(x,y,z,r,g,b,u=0,v=0){
    pos.push(x,y,z);col.push(r,g,b);uv.push(u,v);
  }
  function strip(start,columns,rows,reverse=false,close=false){
    for(let row=0;row<rows;row++)for(let i=0;i<(close?columns:columns-1);i++){
      const a=start+row*columns+i,b=start+row*columns+(i+1)%columns;
      if(reverse)idx.push(a,b,a+columns,b,b+columns,a+columns);
      else idx.push(a,a+columns,b,b,a+columns,b+columns);
    }
  }
  function mesh(name,material){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    g.setIndex(idx);g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);
    m.name=name;m.castShadow=m.receiveShadow=true;
    return m;
  }
  function cap(a,b,c,reverse){
    if(reverse)idx.push(a,c,b);
    else idx.push(a,b,c);
  }
  return {point,strip,mesh,cap,get count(){return pos.length/3}};
}

const pieces=[
  {x:-.023,z:.153,r:.395,start:3.215,end:4.742,y:-.215,h:.154},
  {x:.011,z:.317,r:.431,start:-1.578,end:-.505,y:-.215,h:.155},
  {x:.228,z:.08,r:.465,start:2.944,end:4.145,y:-.064,h:.161}
];

function inside(s,x,z){
  x-=s.x;z-=s.z;
  return min(s.r-hypot(x,z),cos(s.start)*z-sin(s.start)*x,sin(s.end)*x-cos(s.end)*z);
}
function lightAt(s,x,y,z){
  if(s===pieces[2])return .57+.43*smooth((y-s.y)/.043);
  if(s.loose)return .76+.24*smooth((y-s.y)/.04);
  const d=inside(pieces[2],x+.009,z-.007);
  const under=.76*smooth((d+.045)/.063)*smooth((y+.19)/.115);
  const seam=1-.61*smooth((.068-abs(x))/.058);
  return (1-under)*seam*(.50+.50*smooth((y-s.y)/.035));
}
function crown(s,x,z){
  return s.y+s.h+.008*smooth(inside(s,x,z)/.065)
    +.0031*sin(43*x+13*z)*sin(54*z-20*x)+.0023*cos(193*z+71*x)*sin(134*x);
}

function wedge(s,dough,tops,random){
  const {x,z,r,start:a,end:b}=s;
  const corners=[],step=s.loose?.006:.010;
  let length=0;
  const add=(dx,dz,crust)=>{
    const prev=corners[corners.length-1];
    if(prev)length+=hypot(prev.x-x-dx,prev.z-z-dz);
    corners.push({x:x+dx,z:z+dz,d:length,crust});
  };
  const fillet=s.loose?.009:.017,corner=fillet/r;
  const ax=cos(a),az=sin(a),bx=cos(b),bz=sin(b);
  function turn(x1,z1,x2,z2,x3,z3,start,end){
    for(let i=0;i<5;i++){
      const f=i/5,l=1-f;
      add(l*l*x1+2*l*f*x2+f*f*x3,l*l*z1+2*l*f*z2+f*f*z3,start+(end-start)*f);
    }
  }
  const N=Math.ceil((r-2*fillet)/step),M=Math.ceil(r*(b-a-2*corner)/step);
  for(let i=0;i<N;i++){
    const m=fillet+(r-2*fillet)*i/N;
    add(m*ax,m*az,0);
  }
  turn((r-fillet)*ax,(r-fillet)*az,r*ax,r*az,r*cos(a+corner),r*sin(a+corner),0,1);
  for(let i=0;i<M;i++){
    const t=a+corner+(b-a-2*corner)*i/M;
    add(r*cos(t),r*sin(t),1);
  }
  turn(r*cos(b-corner),r*sin(b-corner),r*bx,r*bz,(r-fillet)*bx,(r-fillet)*bz,1,0);
  for(let i=N;i>0;i--){
    const m=fillet+(r-2*fillet)*i/N;
    add(m*bx,m*bz,0);
  }
  turn(fillet*bx,fillet*bz,0,0,fillet*ax,fillet*az,0,0);
  add(fillet*ax,fillet*az,0);
  const cols=corners.length,cx=x+.61*r*cos((a+b)*.5),cz=z+.61*r*sin((a+b)*.5);
  const u0=random(),v0=random(),rings=s.loose?9:19,base=dough.count;
  function wall(pt,t){
    const end=smooth((abs(t-.5)-.42)/.08);
    const creases=.003*sin(72*pt.x+13*t)*cos(53*pt.z+5*t)+.0027*sin(211*pt.z+179*pt.x+15*t);
    const k=(creases-.011*end)/hypot(cx-pt.x,cz-pt.z);
    const px=pt.x+(pt.x-cx)*k,pz=pt.z+(pt.z-cz)*k;
    return [px,s.y+(crown(s,px,pz)-s.y)*t,pz];
  }
  for(let j=0;j<=rings;j++)for(const pt of corners){
    const t=j/rings,[px,py,pz]=wall(pt,t);
    const scorch=.07*sin(68*px+97*pz+13*t)+.04*sin(537*px+47*t);
    const dark=max(pt.crust,smooth((abs(t-.48)-.368+scorch*.41)/.111));
    const ao=lightAt(s,px,py,pz)*(1+scorch);
    dough.point(px,py,pz,ao*(1.20-.71*dark),ao*(1.17-.90*dark),ao*(.98-.79*dark),
      u0+pt.d*2.45,v0+(py-s.y)*2.45);
  }
  dough.strip(base,cols,rings);
  for(const top of [true,false]){
    const rows=top?(s.loose?7:19):1,first=dough.count;
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      for(const pt of corners){
        const [xx,,zz]=wall(pt,top?1:0);
        const px=xx+(cx-xx)*t,pz=zz+(cz-zz)*t,py=top?crown(s,px,pz):s.y;
        const fleck=sin(43*px+33*pz)+.53*sin(93*pz-51*px)+.36*cos(193*px+175*pz);
        const ao=lightAt(s,px,py,pz)*(.91+.23*fleck)*(.66+.34*smooth(t*7));
        dough.point(px,py,pz,ao*.77,ao*.52,ao*.35,u0+px*2.51,v0+pz*2.51);
      }
    }
    dough.strip(first,cols,rows,!top);
  }
  // Portions of the topmost layer of noodles stand proud of the crust.
  const loops=s.loose?29:176;
  for(let i=0;i<loops;i++){
    const angle=a+(b-a)*random(),radius=r*sqrt(random())*.97;
    let px=x+cos(angle)*radius,pz=z+sin(angle)*radius,dir=tau*random();
    const bend=(random()-.5)*.91,steps=4+(random()*8|0),width=.0026+random()*.0025;
    const curl=random()**4,colour=srgb(239,144,45).lerp(srgb(99,32,5),random()**.83);
    const points=[];
    for(let j=0;j<=steps;j++){
      if(inside(s,px,pz)<.003)break;
      const height=crown(s,px,pz)+.009*curl*pow(j/steps,3)+sin(j*.9+i)*.0019;
      points.push(v3(px,height,pz));
      dir+=bend+.25*cos(j*.7+i);
      px+=cos(dir)*.007;pz+=sin(dir)*.007;
    }
    if(points.length<3)continue;
    strand(tops,points,width,width*.88,5,colour,0,s);
  }
}

// Parallel-transport frame keeps the noodle's broad side continuous through
// curves. The narrow cross-section of the uncooked ribbon has a rolled edge.
function strand(buf,path,width,height,cols,colour,twist,s){
  const base=buf.count,u=v3(0,0,1),v=v3(),tangent=v3();
  if(s)u.set(0,1,0);
  const n=path.length-1;
  for(let j=0;j<=n;j++){
    const p=path[j],t=j/n;
    tangent.subVectors(path[min(n,j+1)],path[max(0,j-1)]).normalize();
    v.crossVectors(tangent,u).normalize();u.crossVectors(v,tangent).normalize();
    const end=s ? .36+.64*smooth(min(t,1-t)*6) : .92+.08*smooth(min(t,1-t)*12);
    const spin=twist*(.87*sin(t*6.1)+t*.76);
    const exposure=s?lightAt(s,p.x,p.y,p.z):.93+.08*sin(t*28);
    for(let k=0;k<cols;k++){
      const a=k*tau/cols;
      const du=cos(a)*height*end,dv=sin(a)*width*end*(1+.048*cos(33*t));
      const b=cos(spin)*du-sin(spin)*dv,c=sin(spin)*du+cos(spin)*dv;
      const shade=exposure*(s ? .66+.34*cos(a) : 1-.24*abs(sin(a))**9);
      buf.point(p.x+u.x*b+v.x*c,p.y+u.y*b+v.y*c,p.z+u.z*b+v.z*c,colour.r*shade,colour.g*shade,colour.b*shade);
    }
  }
  buf.strip(base,cols,n,true,true);
  for(const j of [0,n]){
    const edge=base+j*cols;
    for(let k=1;k<cols-1;k++)buf.cap(edge,edge+k,edge+k+1,j===0);
  }
}

function peppercorns(random){
  const grains=[];
  const spice=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56,envMapIntensity:.56});
  for(const [cx,cy,cz,r] of [[-.20,.11,.04,.28],[.22,-.12,.09,.23],[.204,.226,-.029,.15]]){
    const g=new THREE.IcosahedronGeometry(r,7),attr=g.attributes.position,colors=[];
    const c=srgb(92,63,40),p=v3(),phase=random()*tau;
    for(let j=0;j<attr.count;j++){
      p.fromBufferAttribute(attr,j).normalize();
      const {x,y,z}=p;
      const fold=abs(sin(8*x+6*z+phase+sin(y*10))+sin(13*y+7*z)+.5*cos(22*x+11*z));
      const raised=smooth(fold*.94);
      const pit=smooth((y-.87)*8);
      const size=1+.047*cos(7*x-3*z)-.08*(1-raised)-.13*pit+.02*sin(21*z+9*x);
      const shade=(.18+.82*raised)*(1+.31*sin(17*x+8*y)+.19*cos(33*y))+.7*pit;
      attr.setXYZ(j,r*x*size,r*y*size*.93,r*z*size);
      colors.push(c.r*shade,c.g*shade,c.b*shade);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.6,phase,-.47)));
    grains.push(g.translate(cx,cy,cz));
  }
  const cluster=new THREE.Mesh(mergeGeometries(grains),spice);
  cluster.name='Cracked black pepper';
  return cluster;
}

export function makeKugel(){
  const random=randomSource(12437);
  const cut=new THREE.MeshStandardMaterial({...noodleMaps(random),normalScale:new THREE.Vector2(.59,.59),
    vertexColors:true,roughness:.43,envMapIntensity:.48});
  const shell=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.34,envMapIntensity:.62});
  function portion(slices,name){
    const group=new THREE.Group(),dough=batch(),tops=batch();
    group.name=name;
    for(const s of slices)wedge(s,dough,tops,random);
    if(slices===pieces){
      for(let i=0;i<23;i++){
        const a=random()*tau,r=.364+.065*random();
        const x=r*cos(a),z=r*sin(a);
        if(pieces.some(s=>inside(s,x,z)>-.024))continue;
        const y=-.212+(r-.34)*.129;
        const p=[v3(x,y,z),v3(x+.003,y+.002,z+.003),v3(x+.003+.011*random(),y,z+.005)];
        strand(tops,p,.0027,.0029,5,srgb(158,70,11),0,pieces[0]);
      }
    }
    group.add(dough.mesh('Caramelized noodle sections',cut),tops.mesh('Crisped strands',shell));
    return group;
  }
  const food=portion(pieces,'Jerusalem kugel');
  const crumb=portion([{x:.052,z:.042,start:2.94,end:4.37,r:.13,h:.085,y:-.043,loose:true}],'Kugel bite');
  const pepper=peppercorns(random);
  const path=[],dough=batch();
  for(let i=0;i<=66;i++){
    const t=i/66;
    path.push(v3(.14*(2*t-1)+.258*sin(tau*t*1.23-.5),.445-.89*t+.067*sin(tau*t*1.7+.7),
      .155*sin(tau*t*1.41+.15)));
  }
  strand(dough,path,.088,.016,14,srgb(249,187,80),1.36);
  const ribbon=dough.mesh('Golden egg noodle',new THREE.MeshStandardMaterial({vertexColors:true,roughness:.39,envMapIntensity:.63}));
  return {food,extras:[ribbon,pepper,crumb]};
}
