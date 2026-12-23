import * as THREE from 'three';
const {sin,cos,abs,min,max,hypot,PI}=Math;
const {damp,clamp,smoothstep}=THREE.MathUtils;
const vec=()=>new THREE.Vector3();
const rng=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);

// Pick points on the actual textured surface in the parent coordinate system,
// undoing the quantized GLTF node scales before attaching physical details.
function surface(root,test,accept,count,seed){
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert();
  const out=[],random=rng(seed);
  root.traverse(o=>{
    if(!o.isMesh||!test(o)||out.length>=count)return;
    const m=inv.clone().multiply(o.matrixWorld),nm=new THREE.Matrix3().getNormalMatrix(m);
    const {position:p,normal:n}=o.geometry.attributes;
    if(!n)return;
    for(let j=0;j<count*60 && out.length<count;j++){
      const i=Math.floor(random()*p.count);
      const pos=vec().fromBufferAttribute(p,i).applyMatrix4(m);
      const N=vec().fromBufferAttribute(n,i).applyMatrix3(nm).normalize();
      if(accept(pos,N))out.push({pos,N});
    }
  });
  return out;
}
export function condensation(root,seed){
  // root is a Group whose child still has the imported GLTF scale.
  const unit=1/root.scale.x,r=rng(seed+14);
  const pts=surface(root,()=>true,(_,N)=>N.lengthSq()>.98,54,seed);
  if(!pts.length)return;
  const water=new THREE.MeshPhysicalMaterial({color:0xf7ffff,metalness:0,transparent:true,opacity:.40,
    roughness:.086,clearcoat:1,clearcoatRoughness:.045,envMapIntensity:1.8,depthWrite:false});
  const drops=new THREE.InstancedMesh(new THREE.SphereGeometry(1,9,7),water,pts.length);
  drops.name='Dew beads on sliced vegetables';
  const temp=new THREE.Object3D();
  pts.forEach(({pos,N},i)=>{
    const size=unit*(.005+.019*r()**2);
    temp.position.copy(pos).addScaledVector(N,-size*.11);
    temp.scale.set(size*(.76+.31*r()),size,size*.73);
    temp.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),N);
    temp.updateMatrix(); drops.setMatrixAt(i,temp.matrix);
  });
  root.add(drops);
}

// A view-dependent reflection on the high points of the fried breading.
export function finishChicken(root){
  const pts=surface(root,o=>/Chicken_schnitzel/i.test(o.name),
    (p,n)=>n.y>.47&&p.y>-.162&&p.z>-.08&&p.z<.289,490,352);
  if(!pts.length)return;
  const positions=[],directions=[];
  pts.forEach(({pos,N})=>{
    positions.push(...pos.addScaledVector(N,.003).toArray());
    directions.push(...N.toArray());
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(directions,3));
  const sparkle=new THREE.Points(g,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying float shine;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 v=normalize(-p.xyz), n=normalize(normalMatrix*normal);
        vec3 h=normalize(v+normalize(vec3(-.72,.8,.6)));
        shine=pow(max(dot(h,n),0.),62.)*.83;
        gl_Position=projectionMatrix*p;
        gl_PointSize=1.6+3.4*shine;
      }`,
    fragmentShader:`varying float shine;
      void main(){vec2 q=gl_PointCoord-.5;gl_FragColor=vec4(1.,.88,.52,shine*exp(-14.*dot(q,q)));}`
  }));
  sparkle.name='Reflected oil highlights';root.add(sparkle);
}

export function flagMotion(banner){
  const g=banner.geometry, pos=g.attributes.position,base=pos.array.slice();
  let gust=0;
  return (t,dt,cursor)=>{
    gust=damp(gust,clamp(cursor.vx*.0008+cursor.vy*.0002,-1,1)*cursor.presence,5,dt);
    const wind=.007+.004*sin(t*1.39)+abs(gust)*.017;
    for(let i=0;i<pos.count;i++){
      const x=base[i*3],y=base[i*3+1],u=(x+.125)*4,angle=u*5.6+y*5-t*3.43;
      const b=sin(angle)*wind+sin(angle*1.9+t*.88)*.0026+.017*gust;
      pos.setXYZ(i,x-u*u*wind*.3,y+u*u*(.003*sin(angle*.72)+gust*.008),base[i*3+2]+u*b);
    }
    pos.needsUpdate=true;g.computeVertexNormals();
  };
}

function kettle(){
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.FrontSide,
    uniforms:{t:{value:0},opacity:{value:0},wind:{value:0},aim:{value:new THREE.Vector2(3,3)},touch:{value:0}},
    vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
    uniform float t,opacity,wind,touch;
    uniform vec2 aim;
    float rand(vec2 p){ vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
    float noise(vec2 p){
      vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);
      return mix(mix(rand(p),rand(p+vec2(1,0)),f.x),mix(rand(p+vec2(0,1)),rand(p+1.),f.x),f.y);
    }
    void main(){
      vec2 d=v-aim;
      float local=touch*exp(-dot(d,d)*12.);
      vec2 q=v-vec2(wind*v.y*v.y,0.)-d*local*.84;
      float y=q.y, plume=0.;
      float haze=noise(vec2(7.*q.x,y*4.6-t*.52));
      for(int j=0;j<4;j++){
        float i=float(j),phase=t*(.84+.16*i)+i*5.7;
        float w=.015+.049*y+.015*haze;
        float x=q.x-(.255+i*.159)-(.036+.087*y)*sin(7.2*y-phase)-.105*(haze-.49);
        float cloud=noise(vec2(9.*q.x+i,y*6.-t*.74));
        plume+=exp(-x*x/(w*w))*cloud*cloud;
      }
      float fall=smoothstep(.0,.19,v.y)*(1.-smoothstep(.3,.98,v.y))*smoothstep(.0,.08,v.x)*(1.-smoothstep(.92,1.,v.x));
      gl_FragColor=vec4(1.,.978,.89,opacity*plume*fall*(1.-local*.95));
    }`
  });
  const sheet=new THREE.Mesh(new THREE.PlaneGeometry(.72,.63),m);
  sheet.renderOrder=3;
  return sheet;
}
function crumbs(){
  const bread=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:.69}),42);
  bread.frustumCulled=false;
  const tmp=new THREE.Object3D(),r=rng(4197);
  const pool=Array.from({length:bread.count},(_,i)=>{
    bread.setColorAt(i,new THREE.Color().setHSL(.059+r()*.054,.86,.37+r()*.24));
    return {p:vec(),v:vec(),t:0,size:.003+r()*.006};
  });
  let idx=0,wait=0;
  function update(dt,c,px,pSize,visible){
    wait-=dt;
    const x=(c.x-px.x)/pSize,y=(c.y-px.y)/pSize;
    const speed=hypot(c.vx,c.vy)/pSize;
    if(visible&&wait<=0&&speed>1.04&&c.presence>.35&&hypot(x,(y-.13)*1.48)<.423){
      const spread=min(1.4,speed*.42);
      wait=.13;
      for(let j=0;j<7;j++){
        const flake=pool[(idx++)%pool.length];
        flake.p.set(x,.04-y,.30+r()*.05);
        flake.v.set(c.vx/pSize*.21+(r()-.5)*spread,.4+r()*.50-c.vy/pSize*.17,r()*.72-.16);
        flake.t=.62+r()*.37;
      }
    }
    let any=false;
    pool.forEach((f,i)=>{
      f.t-=dt;
      if(f.t<=0){tmp.scale.setScalar(0);}
      else{
        f.v.y-=2.75*dt;f.p.addScaledVector(f.v,dt);
        tmp.position.copy(f.p);tmp.rotation.set(i+f.t*9,f.t*14,i-f.t*5);
        const a=f.size*smoothstep(f.t,0,.29);
        tmp.scale.set(1.33*a,a*.76,a);
        any=true;
      }
      tmp.updateMatrix();bread.setMatrixAt(i,tmp.matrix);
    });
    bread.visible=any&&visible;
    if(any)bread.instanceMatrix.needsUpdate=true;
  }
  return {bread,update};
}

export function details(scene,stage){
  const steam=kettle(),flakes=crumbs();
  scene.add(steam,flakes.bread);
  const soft=document.createElement('canvas');
  soft.setAttribute('aria-hidden','true');
  soft.className='cast';stage.prepend(soft);
  const ctx=soft.getContext('2d');
  // Composite the closest moving pieces with a shallow, feathered circle
  // of confusion. Falloff is driven by signed distance from the focal plane.
  const lenses=Array.from({length:4},()=>{
    const lens=document.createElement('div');
    lens.className='soft-focus';lens.hidden=true;stage.appendChild(lens);
    lens.style.width=lens.style.height='160px';
    lens.style.backdropFilter=lens.style.webkitBackdropFilter='blur(1.5px)';
    return lens;
  });
  const cast=Array.from({length:5},()=>new THREE.Vector4(-4,-4,0,0));
  const viewport=new THREE.Vector2();
  const attached=new WeakSet();
  // Analytic soft occlusion for the nearest pieces, projected on the glazed
  // porcelain and food, clipped by the depth of the receiving fragment.
  function receive(root){
    root.traverse(o=>{
      if(!o.isMesh)return;
      for(const mat of Array.isArray(o.material)?o.material:[o.material]){
        if(!mat.isMeshStandardMaterial||attached.has(mat))continue;
        attached.add(mat);
        const old=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
        mat.onBeforeCompile=shader=>{
          old(shader);
          shader.uniforms.casters={value:cast};shader.uniforms.port={value:viewport};
          shader.fragmentShader='uniform vec4 casters[5]; uniform vec2 port;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 frag=gl_FragCoord.xy/port.y;
            float shadowWeight=1.;
            for(int k=0;k<5;k++){
              vec4 oc=casters[k];
              vec2 q=(frag-oc.xy)/max(.001,oc.z);
              float inFront=smoothstep(.12,1.83,oc.w+vViewPosition.z);
              shadowWeight*=1.-.055*inFront*(1.-smoothstep(.08,1.70,dot(q,q)));
            }
            shadowWeight=max(shadowWeight,.88);
            outgoingLight*=vec3(shadowWeight,shadowWeight*.97+.03,shadowWeight*.96+.04);
            #include <opaque_fragment>`);
        };
        mat.customProgramCacheKey=()=>key+' meal shadows';
        mat.needsUpdate=true;
      }
    });
  }
  const center=new THREE.Vector2();
  function frame(renderer,particles,t,dt,c,W,H,dish,amplitude,rest){
    const plate=particles[0],w=plate.radius*2;
    center.set(plate.screenX,plate.screenY);
    const scale=plate.group.scale.x;
    renderer.getDrawingBufferSize(viewport);
    if(soft.width!==Math.round(W*.44)||soft.height!==Math.round(H*.44)){
      soft.width=Math.round(W*.44);soft.height=Math.round(H*.44);
    }
    ctx.setTransform(soft.width/W,0,0,soft.height/H,0,0);
    ctx.clearRect(0,0,W,H);
    const near=[],focus=[];
    for(const a of particles){
      if(a===plate||!a.group.visible||a.depth<-.18&&Math.hypot((a.screenX-center.x)/(w*.48),(a.screenY-center.y)/(w*.30))<1.08)continue;
      const r=a.radius*a.visualScale*amplitude*(a.extraSize||1);
      if(r<1)continue;
      const x=a.screenX+r*.27,y=a.screenY+r*.49;
      if(!rest&&a.motion.lift>.025&&r>14)focus.push(a);
      const grad=ctx.createRadialGradient(x,y,0,x,y,r*1.25);
      grad.addColorStop(0,'rgba(55,13,3,.055)');grad.addColorStop(.45,'rgba(55,13,3,.023)');grad.addColorStop(1,'rgba(57,15,4,0)');
      ctx.fillStyle=grad;ctx.fillRect(x-r*1.3,y-r*1.3,r*2.6,r*2.6);
      if(a.depth>-.4&&abs(x-center.x)<w*.6+r&&abs(y-center.y)<w*.44+r)
        near.push({x,y,r,z:a.depth});
    }
    focus.sort((a,b)=>b.depth-a.depth);
    lenses.forEach((lens,i)=>{
      const a=focus[i];
      lens.hidden=!a;
      if(!a)return;
      const r=a.radius*a.visualScale*amplitude*(a.extraSize||1);
      lens.style.opacity=String(smoothstep(a.motion.lift,.025,.58)*.48);
      lens.style.transform='translate3d('+(a.screenX-80)+'px,'+(a.screenY-80)+'px,0) scale('+r/56+')';
    });
    near.sort((a,b)=>b.r-a.r);
    for(let j=0;j<5;j++){
      const p=near[j];
      if(!p)cast[j].set(-10,-10,0,0);
      else cast[j].set(p.x/H,1-p.y/H,p.r/H,p.z-24);
    }
    const u=steam.material.uniforms;
    u.t.value=t;
    u.wind.value=damp(u.wind.value,clamp(c.vx/w*.15,-.38,.38)*c.presence,3.8,dt);
    u.touch.value=c.presence;
    u.aim.value.set(.5+(c.x-center.x)/(.72*w),.5-(c.y-center.y)/(.63*w)-.35);
    u.opacity.value=[.38,.62,.66,.28,.15][dish]*amplitude;
    steam.visible=!rest&&amplitude>.01;
    steam.position.copy(plate.group.position);
    steam.position.y+=scale*(dish===1||dish===2?.24:.156);
    steam.position.z+=scale*.205;
    steam.scale.setScalar(scale);
    flakes.bread.position.copy(plate.group.position);flakes.bread.scale.setScalar(scale);
    flakes.update(dt,c,center,w,!rest&&dish===0&&amplitude>.85);
  }
  return {frame,receive};
}
