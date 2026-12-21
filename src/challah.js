import * as T from 'three';

const {sin,cos,sqrt,max,min,abs,PI,exp}=Math;
const V=T.Vector3, TAU=2*PI;
const clamp=x=>max(0,min(x,1));
const ease=x=>(x=clamp(x),x*x*(3-2*x));
const join=(a,b,w)=>max(a,b)+.25*w*clamp(1-abs(a-b)/w)**2;
function randomStream(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

// A continuous outer skin over three intertwined, proofed dough strands.
// Each station intersects a ring of rays with the ellipsoids swept along
// each strand. The two closest dough surfaces determine the pale split
// between glossy crowns. The UV seam stays underneath the bread.
function dough(){
  const strands=[[],[],[]],rings=212,steps=120,stride=steps+1;
  for(let j=0;j<3;j++){
    for(let i=0;i<=92;i++){
      const s=i/46-1,x=.344*s;
      const tuck=1-ease((abs(s)-.65)/.35),expand=1-.19*s*s;
      const p=PI*1.22*s+.06*sin(s*6.1)+j*TAU/3+.39;
      const roll=sin(p);
      const r=(.128+.005*sin(p*2+1.4*j)+.003*sin(7*p))*(.64+.36*tuck)*expand;
      const z=.141*roll*expand*tuck;
      const y=(.047-.057*roll*roll+.083*sin(2*p)+.006*cos(p*3))*expand*tuck;
      strands[j].push({x,y,z,r2:r*r,rx:.086-.011*tuck});
    }
  }
  const n=(rings+1)*stride;
  const xyz=new Float32Array(n*3),color=new Float32Array(n*3),uv=new Float32Array(n*2);
  const index=[],ridge=new Float32Array(n);
  const amber=new T.Color(),brown=new T.Color(0x91320b),pale=new T.Color(0xffb748);
  const honey=new T.Color(0xdb6811),split=new T.Color(0xffe5ab);
  for(let i=0;i<=rings;i++){
    const u=i/rings,x=.86*(u-.5),body=max(0,1-(abs(x)/.406)**4)**.43;
    const sections=strands.map(points=>{
      const cuts=[];
      for(const {x:x0,y,z,r2,rx} of points){
        const dx=(x-x0)/rx;
        if(abs(dx)<1)cuts.push({y,z,c:r2*(1-dx*dx)-y*y-z*z});
      }
      return cuts;
    });
    for(let j=0;j<=steps;j++){
      const a=(j/steps-.5)*TAU,cy=cos(a),sz=sin(a);
      let first=0,second=0;
      for(const cuts of sections){
        let hit=0;
        for(let k=0;k<cuts.length;k++){
          const q=cuts[k],b=cy*q.y+sz*q.z,d=b*b+q.c;
          if(d>0)hit=max(hit,b+sqrt(d));
        }
        if(hit>first){second=first;first=hit;}
        else if(hit>second)second=hit;
      }
      const base=body/sqrt((cy/(cy>0?.12:.181))**2+(sz/.195)**2);
      let radius=join(base,join(first,second,.018),.019);
      if(i===0||i===rings)radius=.0001;
      const grain=.32*sin(x*39+sin(3*a)+3*a)+.32*cos(7*a+x*81)+.2*sin(19*a+x*95)
                  +.11*cos(27*a+x*244)+.055*sin(38*a+x*517);
      radius*=1+.025*grain;
      const z=sz*radius*1.033;
      const floor=-.221+max(0,Math.hypot(x,z)-.17)*.053;
      const y=join(-.072+cy*radius,floor,.019);
      const id=i*stride+j, gap=first-second;
      const edge=exp(-gap*33)*ease(second/.128)*ease((.43-abs(x))/.084);
      const toast=clamp((y+.158)*3.44+.037*sin(x*53+7*a)+.09*grain);
      const splitAmount=edge*(.82+grain*.14)+.08*(.5+grain);
      amber.copy(pale).lerp(honey,ease(toast*1.48)).lerp(brown,ease((toast-.62)/.43));
      amber.lerp(split,splitAmount);
      // Occlusion is strongest at the join and where the loaf meets the plate.
      amber.multiplyScalar((1-.64*edge**3)*(.46+.54*ease((y+.218)/.067))*(1.09+.23*grain));
      amber.toArray(color,id*3);
      xyz.set([x,y,z],id*3);uv.set([u,j/steps],id*2);ridge[id]=edge;
      if(i<rings&&j<steps)index.push(id,id+1,id+stride,id+1,id+stride+1,id+stride);
    }
  }
  // Short relaxation on the skin removes sampling ripples from the sweep.
  for(let pass=0;pass<2;pass++){
    const src=xyz.slice();
    for(let i=1;i<rings;i++)for(let j=0;j<=steps;j++){
      const k=(i*stride+j)*3;
      for(let m=k+1;m<=k+2;m++){
        xyz[m]=.48*src[m]+.13*(src[m+3*stride]+src[m-3*stride]+src[m+(j===0?3*(steps-1):-3)]+src[m+(j===steps?-3*(steps-1):3)]);
      }
    }
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.BufferAttribute(xyz,3));
  shape.setAttribute('color',new T.BufferAttribute(color,3));
  shape.setAttribute('uv',new T.BufferAttribute(uv,2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return {shape,ridge};
}

function image(pixels,n,srgb=false){
  const tex=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
  if(srgb)tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;tex.needsUpdate=true;return tex;
}

// A continuous grain over the whole loaf with faint blisters in the glaze.
// The grain and pore normals share a height field. Seed shadows are stamped
// here just once, so they travel with the surface in the orbiting scene.
function crust(shadows,rand){
  const n=512,bytes=n*n*4,albedo=new Uint8Array(bytes),normals=new Uint8Array(bytes);
  const field=new Float32Array(n*n),shade=new Float32Array(n*n).fill(1);
  for(const [u,v,r] of shadows){
    const sx=n*u+.52,sy=n*v+.67,spread=1/(r*r*4.7);
    for(let y=max(0,Math.floor(sy)-5);y<min(n,sy+5);y++)for(let x=max(0,Math.floor(sx)-6);x<min(n,sx+6);x++){
      shade[x+n*y]*=1-.69*exp(-((x-sx)**2*.74+(y-sy)**2*1.42)*spread);
    }
  }
  const noise=new Float32Array(65536).map(()=>rand()-.5);
  const value=(x,y)=>noise[(x&255)+((y&255)<<8)];
  const f=(x,y)=>{
    const a=Math.floor(x),b=Math.floor(y),t=ease(x-a),s=ease(y-b);
    return ((1-t)*value(a,b)+t*value(a+1,b))*(1-s)+((1-t)*value(a,b+1)+t*value(a+1,b+1))*s;
  };
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=x+n*y,b=i*4;
    const line=y+.22*x+3*sin(x*.09+y*.043);
    const coarse=f(.034*x,.041*y),mid=f(.115*x,.144*y),fine=f(.22*x,.45*line),grit=rand()-.5;
    const pore=rand()<.018?rand():0;
    field[i]=coarse*1.47+mid*.82+fine*.46+grit*.19-pore*.69;
    const light=(.936+coarse*.089+mid*.105+fine*.105+grit*.115-pore*.19)*shade[i];
    albedo[b]=255*clamp(light+.044);albedo[b+1]=255*clamp(light);
    albedo[b+2]=255*clamp(light-.04);albedo[b+3]=255;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=x+n*y,b=i*4;
    const dx=field[i-(x?1:0)]-field[i+(x<n-1?1:0)];
    const dy=field[i-(y?n:0)]-field[i+(y<n-1?n:0)];
    const l=127.5/sqrt(1+dx*dx+dy*dy);
    normals[b]=128+dx*l;normals[b+1]=128+dy*l;normals[b+2]=127+l;normals[b+3]=255;
  }
  const glaze=new T.MeshPhysicalMaterial({
    vertexColors:true,map:image(albedo,n,true),normalMap:image(normals,n),
    normalScale:new T.Vector2(.64,.63),roughness:.385,clearcoat:.23,
    clearcoatRoughness:.31,envMapIntensity:.59
  });
  glaze.name='Challah • toasted egg wash';
  return glaze;
}

function kernel(fine){
  const geo=new T.SphereGeometry(1,fine?25:7,fine?16:5),p=geo.attributes.position;
  const rgb=[],c=new T.Color();
  for(let k=0;k<p.count;k++){
    const x=p.getX(k),y=p.getY(k),z=p.getZ(k),w=1-.32*y;
    const crease=exp(-x*x*72)*(1-y*y);
    p.setXYZ(k,x*w*.512+.085*y*y,y,z*w*.26*(1-.23*crease)+.048*y*y);
    const light=(.84+.13*abs(z)+.055*y-.13*crease);
    c.setRGB(light,light*(.78+.09*y),light*(.414+.10*y)).toArray(rgb,k*3);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
  return geo;
}

function scatterSeeds(shape,ridge,rand){
  const {position,normal,uv}=shape.attributes;
  const point=new V(),up=new V(0,0,1),axis=new V(),seed=new T.Object3D(),samples=[];
  const geo=kernel(false);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.535,envMapIntensity:.53});
  const seeds=new T.InstancedMesh(geo,material,730);
  seeds.name='Challah • toasted sesame';
  const shadows=[],tone=new T.Color();
  for(let i=0;i<3600&&samples.length<673;i++){
    const j=Math.floor(rand()*position.count);
    point.fromBufferAttribute(position,j);axis.fromBufferAttribute(normal,j);
    if(point.y<-.118||axis.y<.055||ridge[j]>.47)continue;
    if(rand()>.35+.63*axis.y+.18*sin(39*point.x+19*point.z))continue;
    const r=.00565+.0024*rand();
    if(samples.some(s=>s.distanceToSquared(point)<.000100))continue;
    const idx=samples.length;
    samples.push(point.clone());
    seed.position.copy(point).addScaledVector(axis,.00084);
    seed.quaternion.setFromUnitVectors(up,axis);seed.rotateZ(TAU*rand());seed.rotateX(.17*(rand()-.5));
    seed.scale.set(r*(.87+.27*rand()),r,r);seed.updateMatrix();
    seeds.setMatrixAt(idx,seed.matrix);
    const toast=rand()**3;
    tone.setRGB(1-.24*toast,1-.47*toast,1-.66*toast);
    seeds.setColorAt(idx,tone);
    shadows.push([uv.getX(j),uv.getY(j),r/.007]);
  }
  let i=samples.length;
  // A few loose sesame seeds on the porcelain at both ends of the loaf.
  for(let k=0;k<25;k++){
    const a=[.91,1.76,-.73,-1.62][k%4]+.41*(rand()-.5);
    const r=.349+.073*rand(),x=.982*r*cos(a),z=.924*r*sin(a);
    const rad=Math.hypot(x,z/.96);
    if(abs(x)<.34&&abs(z)<.258)continue;
    seed.position.set(x,-.220+max(0,rad-.17)*.047+max(0,rad-.34)*.108+.0009,z);
    seed.rotation.set(-PI/2,0,rand()*TAU);
    seed.scale.setScalar(.0056+rand()*.0022);seed.updateMatrix();
    seeds.setMatrixAt(i,seed.matrix);seeds.setColorAt(i++,tone.setRGB(.76,.57,.41));
  }
  seeds.count=i;
  return {seeds,shadows};
}

// The hovering sesame kernels use the same tapered seed profile with
// a finer central groove and a few different stages of toasting.
function sesameSpray(){
  const seeds=new T.InstancedMesh(kernel(true),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.45,envMapIntensity:.72
  }),5);
  const m=new T.Object3D(),tint=new T.Color();
  const kernels=[
    [-1.19,.38,-.43,.54,.29,.71,.85,0xffe9bf], [.27,.28,.51,.04,-.20,-.41,.99,0xfff7e6],
    [1.26,-.74,-.24,-.38,.21,-1.3,.74,0xe7ab61], [-.81,-1.14,.35,.33,.13,1.05,.71,0xffdc9a],
    [1.34,1.29,-.13,.03,.46,.57,.55,0xffe7ac]
  ];
  kernels.forEach(([x,y,z,a,b,c,s,t],i)=>{
    m.position.set(x,y,z);m.rotation.set(a,b,c);m.scale.setScalar(s);m.updateMatrix();
    seeds.setMatrixAt(i,m.matrix);seeds.setColorAt(i,tint.setHex(t));
  });
  seeds.name='A handful of sesame';return seeds;
}

// A single geometry for each airborne ingredient keeps the entire ear
// of wheat to one draw call, including the very slender awns.
function batch(name,material,draw){
  const xyz=[],index=[],rgb=[],p=new V(),col=new T.Color(),tint=new T.Color(),vert=new T.Color();
  const add=(shape,transform,hex)=>{
    const start=xyz.length/3,{position,color}=shape.attributes;
    tint.setHex(hex);
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(transform).toArray(xyz,3*(i+start));
      col.copy(tint);
      if(color)col.multiply(vert.fromBufferAttribute(color,i));
      col.toArray(rgb,3*(i+start));
    }
    if(shape.index)for(const j of shape.index.array)index.push(start+j);
    else for(let j=0;j<position.count;j++)index.push(start+j);
  };
  draw(add);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(index);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);
  mesh.name=name;return mesh;
}

function wheat(rand){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.53,envMapIntensity:.58});
  return batch('Wheat • ripe ear',mat,add=>{
    const grain=new T.SphereGeometry(1,10,8);
    const pos=grain.attributes.position,rgb=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),w=1-.45*y-.16*y*y;
      const flute=exp(-x*x*44)*(1-y*y);
      pos.setXYZ(i,x*w,y,z*w*(1-.32*flute));
      const l=(.84+.16*y-.26*flute+.093*cos(x*18));
      rgb.push(l,l*(.88+.11*y),l*(.76+.16*y));
    }
    grain.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    const up=new V(0,1,0),part=new T.Object3D(),shaft=new T.CylinderGeometry(.75,1,1,9);
    const awn=new T.CylinderGeometry(.095,1,1,5);
    const branch=(a,b,r,shape,hex)=>{
      part.position.lerpVectors(a,b,.5);
      part.scale.set(r,a.distanceTo(b),r);
      part.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());part.updateMatrix();
      add(shape,part.matrix,hex);
    };
    const path=y=>new V(.09*(y+.24)**2,y,.021*sin(5*y));
    for(let i=0;i<10;i++)branch(path(-.55+i*.083),path(-.55+(i+1)*.083),.013,shaft,0xd99d35);
    for(let i=0;i<10;i++){
      const y=i*.050-.198,t=i/9,factor=1.04-.24*t*t;
      for(let k=0;k<3;k++){
        const a=k*TAU/3+.37*i,dx=cos(a),dz=sin(a);
        const r=.042*factor;
        const base=path(y);
        const tip=path(y+.139*factor).add(new V(dx*r*1.89,0,dz*r*1.89));
        branch(base,tip,r,grain,[0xefac3c,0xffcd65,0xe7a338,0xf9c257][(i+k)%4]);
        const hi=path(tip.y+(.107+.07*rand())*factor).add(new V(dx*r*3.5,0,dz*r*3.5));
        branch(tip,hi,.0043,awn,0xffcb67);
        const neck=base.clone().lerp(tip,.84).add(new V(dx*r*.68,.008,dz*r*.68));
        branch(base.clone().add(new V(dx*r*.64,0,dz*r*.64)),neck,.007,grain,0xffdd82);
      }
    }
    grain.dispose();shaft.dispose();awn.dispose();
  });
}

function salt(rand){
  const mat=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.38,envMapIntensity:1.02,
    clearcoat:.21,clearcoatRoughness:.13});
  return batch('Salt • flakes',mat,add=>{
    const piece=new T.Object3D();
    for(const [x,y,z,r,a,b,c] of [[-.32,.16,-.07,.61,.4,-.19,.39],[.29,-.13,.13,.45,.21,.7,-.37],
        [.38,.37,-.19,.23,.54,.36,.8],[-.36,-.41,.22,.17,.18,.46,-.52],[-.69,-.25,-.03,.104,.41,.24,.15]]){
      const chunk=new T.BoxGeometry(1,1,1,4,4,4).toNonIndexed(),p=chunk.attributes.position;
      const rgb=[];
      for(let i=0;i<p.count;i++){
        const u=p.getX(i),v=p.getY(i),w=p.getZ(i),s=sin(19*u+51*v+15*w);
        const cut=1-.29*(u*u+v*v+w*w-.25)-.086*s-.16*ease((u-.17)/.28)*ease((v-.2)/.2);
        p.setXYZ(i,(u+.106*v)*cut,(v+.08*w)*cut,w*cut);
        const l=.78+.21*s+.075*rand();
        rgb.push(l*.933,l*.982,l*1.05);
      }
      chunk.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      piece.position.set(x,y,z);piece.rotation.set(a,b,c);piece.scale.set(r*1.06,r*.83,r*.59);
      piece.updateMatrix();add(chunk,piece.matrix,0xfffaf1);chunk.dispose();
    }
  });
}

export function makeChallah(){
  const rand=randomStream(410729),food=new T.Group();
  const {shape,ridge}=dough();
  const {seeds,shadows}=scatterSeeds(shape,ridge,rand);
  const bread=new T.Mesh(shape,crust(shadows,rand));
  bread.name='Challah • three-strand plait';
  food.name='Challah with sesame';food.rotation.y=.22;
  bread.castShadow=bread.receiveShadow=true;
  food.add(bread,seeds);
  return {food,extras:[sesameSpray(),wheat(rand),salt(rand)]};
}
