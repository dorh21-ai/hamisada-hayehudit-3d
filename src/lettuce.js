import * as THREE from 'three';

const {sin,cos,abs,pow,exp,PI} = Math;
const clamp = x => Math.max(0,Math.min(1,x));
const smooth = x => (x=clamp(x),x*x*(3-2*x));
const mix = (a,b,t) => a+(b-a)*t;

// The leaves share a vein pattern in their own curved UV space. A height
// field drives a tangent-space normal map so the fine ribs survive GLB export.
function leafMaps() {
  let seed=135539;
  function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  const n=320;
  const surface=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    return canvas.getContext('2d',{willReadFrequently:true});
  };
  const paint=surface(), relief=surface();
  const colors=paint.createImageData(n,n), normals=relief.createImageData(n,n);
  const noise=new Float32Array(128*128).map(()=>random()-.5);
  const sample=(x,y)=>noise[(x&127)+((y&127)<<7)];
  function field(x,y) {
    const i=Math.floor(x),j=Math.floor(y),fx=smooth(x-i),fy=smooth(y-j);
    return mix(mix(sample(i,j),sample(i+1,j),fx),mix(sample(i,j+1),sample(i+1,j+1),fx),fy);
  }
  const height=new Float32Array(n*n);
  // Draw branching capillaries into a separate temporary channel.
  relief.fillStyle='#000';relief.fillRect(0,0,n,n);
  relief.lineCap='round';relief.strokeStyle='#fff';
  function vein(x,y,cx,cy,ex,ey,width,alpha) {
    relief.lineWidth=width*n/384;
    relief.globalAlpha=alpha;
    relief.beginPath();relief.moveTo(x*n,y*n);
    relief.quadraticCurveTo(cx*n,cy*n,ex*n,ey*n);relief.stroke();
  }
  for(const side of [-1,1]){
    for(let i=0;i<10;i++){
      const y=.04+.088*i+random()*.044;
      const reach=side*(.445+random()*.052)*(1-.34*smooth((y-.63)/.27));
      const lift=.11+random()*.095;
      const cx=.5+reach*.40,cy=y+lift*.15;
      const ex=.5+reach,ey=y+lift;
      for(let j=1;j<=8;j++){
        const t=j/10+random()*.045;
        const a=(1-t)*(1-t),b=2*(1-t)*t;
        const x=.5*a+cx*b+ex*t*t,v=y*a+cy*b+ey*t*t;
        const tx=x+side*(.04+.075*random()),ty=v+(j%2?.094:-.024)*(.58+random()*.54);
        vein(x,v,x+(tx-x)*.8,v+.008,tx,ty,.65+random()*.7,.12+random()*.2);
        vein((x+tx)*.5,(v+ty)*.5,tx,ty-.02,tx+side*.055,ty+.04,.68,.10);
      }
      vein(.50,y,cx,cy,ex,ey,3.7-i*.19,.17);
      vein(.50,y,cx,cy,ex,ey,1.5-i*.08,.42);
    }
  }
  relief.globalAlpha=1;
  const veinMap=relief.getImageData(0,0,n,n).data;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x,t=y/(n-1),u=x/(n-1),v=abs(u*2-1);
    const large=field(u*6,t*9),mid=field(u*19,t*24),small=field(u*47,t*61);
    const fine=field(u*100,t*119);
    const edge=Math.max(v,smooth((t-.86)/.14));
    const rib=exp(-pow(v/(.021+.11*pow(1-t,2)),2))*(1-smooth((t-.68)/.31));
    const vein=veinMap[k*4]/255;
    const green=smooth(t*.95+.34*v+large*.16+mid*.06);
    const tint=large*42+mid*31+small*17+fine*10+(random()-.5)*9;
    const light=(rib*.64+vein*.61)*(1-.48*t);
    const lip=smooth((edge-.94)/.06);
    const p=k*4;
    colors.data[p]=mix(mix(157,89,green),225,light)+tint+lip*7;
    colors.data[p+1]=mix(mix(185,134,green),231,light)+tint*.85+lip*6;
    colors.data[p+2]=mix(mix(36,6,green),123,light)+tint*.49+lip*5;
    colors.data[p+3]=255;
    height[k]=large*3.1+mid*1.85+small*1.03+fine*.38+vein*1.35+rib*2.3;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x, p=k*4;
    const dx=height[k-(x>0?1:0)]-height[k+(x<n-1?1:0)];
    const dy=height[k+(y<n-1?n:0)]-height[k-(y>0?n:0)];
    const mag=127.5/Math.sqrt(dx*dx+dy*dy+1.28);
    normals.data[p]=127.5+dx*mag;normals.data[p+1]=127.5+dy*mag;
    normals.data[p+2]=127.5+mag;normals.data[p+3]=255;
  }
  paint.putImageData(colors,0,0);relief.putImageData(normals,0,0);
  const map=new THREE.CanvasTexture(paint.canvas);
  const normalMap=new THREE.CanvasTexture(relief.canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=normalMap.anisotropy=4;
  map.name='Butterhead lettuce • veins';
  normalMap.name='Butterhead lettuce • leaf texture';
  return {map,normalMap};
}

// Soft occlusion across overlapping folds, calculated only when creating
// the garnish. Vertex colours allow shadows to rotate with the food.
function occlude(positions,colors) {
  const size=96,spacing=175;
  const depth=new Float32Array(size*size);
  for(const [slopeX,slopeZ,opacity] of [[0,0,.41],[-.73,.43,.39],[.53,-.64,.22]]){
    depth.fill(-1);
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      const u=Math.round((x-(y-.073)*slopeX)*spacing+size*.5);
      const v=Math.round((z-(y-.073)*slopeZ)*spacing+size*.5);
      if(u>=0&&u<size&&v>=0&&v<size)depth[v*size+u]=Math.max(depth[v*size+u],y);
    }
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      const u=Math.round((x-(y-.073)*slopeX)*spacing+size*.5);
      const v=Math.round((z-(y-.073)*slopeZ)*spacing+size*.5);
      let darkness=0;
      for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
        if(u+a<0||u+a>=size||v+b<0||v+b>=size)continue;
        const dz=depth[(v+b)*size+u+a]-y;
        darkness+=smooth((dz-.008)/.018)*(3-abs(a))*(3-abs(b))/81;
      }
      const factor=1-opacity*darkness;
      colors[i]*=factor;colors[i+1]*=factor;colors[i+2]*=factor;
    }
  }
}

// Place a few beads of water on exposed parts of the leaf surface. The
// highlights and the darker bottom of each bead move with the plate.
function dew(geometry){
  const {position,normal,color}=geometry.attributes;
  const targets=[
    [-.025,.149,.0039],[.014,.136,.0024],[.056,.139,.0040],
    [.091,.104,.0032],[.114,.078,.0020],[.069,.066,.0034],
    [.074,.074,.0016],[.136,.026,.0022],[-.089,.069,.0024],
    [-.146,.047,.0032],[-.052,.118,.0024],[.036,.105,.0019]
  ];
  const point=new THREE.Vector3(),axis=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const transform=new THREE.Quaternion();
  const coords=[],normals=[],colors=[],indices=[];
  const sphere=new THREE.SphereGeometry(1,11,8),vertices=sphere.attributes.position;
  for(const [x,y,radius] of targets){
    let best=-1,score=-Infinity;
    for(let i=0;i<position.count;i++){
      const dx=position.getX(i)-x;
      if(abs(dx)>.012)continue;
      const dz=position.getZ(i),dy=position.getY(i)*.85-dz*.52-y;
      if(abs(dy)>.013)continue;
      const facing=normal.getY(i)*.52+normal.getZ(i)*.85;
      if(facing<.32||normal.getY(i)<-.13)continue;
      const priority=dz*.85+position.getY(i)*.52+facing*.008-84*(dx*dx+dy*dy);
      if(priority>score){score=priority;best=i;}
    }
    if(best<0)continue;
    const offset=coords.length/3;
    axis.fromBufferAttribute(normal,best).normalize();
    transform.setFromUnitVectors(up,axis);
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i);
      const rim=1-point.y*point.y;
      point.y=point.y*.82+.055;
      point.applyQuaternion(transform);
      coords.push(position.getX(best)+point.x*radius*.87,position.getY(best)+point.y*radius,position.getZ(best)+point.z*radius);
      point.normalize();
      normals.push(point.x,point.y,point.z);
      const light=clamp(-point.x*.39+point.y*.65+point.z*.65);
      const glint=pow(light,29);
      const tone=.078+.50*rim;
      colors.push(.19*tone+glint,.39*tone+glint,.012*tone+.82*glint);
    }
    for(const vertex of sphere.index.array)indices.push(offset+vertex);
  }
  sphere.dispose();
  const beads=new THREE.BufferGeometry();
  beads.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  beads.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  beads.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  beads.setIndex(indices);
  const water=new THREE.MeshStandardMaterial({roughness:.094,metalness:0,vertexColors:true,
    transparent:true,opacity:.71,depthWrite:false,envMapIntensity:1.37});
  const mesh=new THREE.Mesh(beads,water);
  mesh.name='Lettuce • dew';
  return mesh;
}

export function createLettuce(withDew=true) {
  const group=new THREE.Group();
  group.name='Fresh leaf lettuce';
  const positions=[],colors=[],uv=[],indices=[];
  // A petiole at the base and a rounded blade unfolded from an elliptical
  // disk. The ruffled edge has more length than the centre of the leaf.
  // Each perimeter folds along its own tangent as a result.
  // Root X,Z, tip X,Z, width, tip height, central bow, twist, lightness.
  const leaves=[
    // Lower course follows the rim of the plate.
    [ .023, .020, .185, .057, .133,.011,.017, .06,.79],
    [ .026, .031, .135, .116, .116,.011,.019,-.14,.89],
    [ .007, .037,-.147, .075, .111,.009,.019,-.26,.82],
    [ .017, .031, .170,-.074, .132,.030,.027,-.16,.73],
    [-.012, .045,-.185,-.025, .141,.038,.017, .32,.86],
    // A back fan of larger cupped blades.
    [-.032, .043,-.140,-.097, .120,.084,.012, .29,.82],
    [-.010, .013,-.020,-.142, .136,.145,.012,-.14,.84],
    [ .018, .039, .099,-.126, .145,.113,.015, .24,.91],
    [ .043, .021, .166,-.047, .128,.079,.009,-.31,.98],
    // Shorter inner leaves fold over the base of the back leaves.
    [-.023, .059,-.104,-.046, .110,.089,.025,-.24,.91],
    [ .005, .032,-.022,-.050, .108,.127,.023, .62,.97],
    [ .018, .047, .028,-.035, .096,.112,.019,-.53,.96],
    [ .048, .048, .136, .054, .112,.026,.037, .27,1.13],
    [ .030, .060, .078, .013, .100,.089,.016,-.45,1.16],
    [-.003, .026,-.032, .127, .116,.039,.036,-.12,.98],
    [ .016, .031, .043, .103, .086,.063,.042, .22,1.04],
    [-.012, .045,-.015, .024, .079,.091,.011,-.39,1.09],
    [ .052, .047, .117, .098, .098,.009,.048, .17,.86],
    [-.002, .020,-.080, .088, .109,.078,.030,-.12,.89],
    [ .010, .041, .088, .085, .099,.064,.035, .20,1.12],
    // Cupped outer leaves lie against the plate under the high rear fan.
    [-.014, .009,-.128,-.100, .113,.009,.006,-.08,.76],
    [-.029, .022,-.059,-.126, .130,.006,.010, .11,.86],
    [ .006, .025, .032,-.121, .137,.005,.008,-.09,.78],
    [ .020, .018, .113,-.089, .116,.013,.012, .12,.88]
  ];
  leaves.forEach(([rx,rz,tx,tz,width,rise,arch,roll,tint],id)=>{
    const base=positions.length/3;
    const phase=id*2.39996+.69;
    const len=Math.hypot(tx-rx,tz-rz),dx=(tx-rx)/len,dz=(tz-rz)/len;
    const skirt=id<5||id>=20;
    const rings=skirt?11:15,steps=skirt?140:208;
    const ix=(i,j)=>i===0?base:base+1+(i-1)*steps+j%steps;
    const n=(id===6||id===7?13:9)+id%3;
    const size=width/.127;
    const curlSign=id%3===1?-1:1;
    for(let k=0;k<=steps*rings;k++){
      const j=k===0?0:(k-1)%steps;
      const i=k===0?0:1+Math.floor((k-1)/steps);
      const angle=2*PI*j/steps;
      const phaseA=n*angle+phase+1.18*sin(3*angle+phase)+.29*cos(5*angle-phase);
      const groove=sin(phaseA), minor=sin(2*phaseA+phase+.71*cos(angle*4));
      const fullness=.042*groove+.018*minor+.077*sin(3*angle-phase);
      const notch=pow(clamp(.5-.5*groove),2);
      // The rim turns up, then back into the blade. Alternate the direction
      // of the curl along its length so it picks up narrow bands of light.
      const rollAngle=1.97-1.25*groove+.67*sin(phase+3*angle);
      const at=sin(angle),ac=cos(angle);
      const grow=smooth((at+.9)/.82);
      const tangent=-.40/n*cos(phaseA)+.004*sin(2*phaseA+phase);
      {
        const f=i/rings;
        const q=1.45*f-.45*f*f;
        const lip=clamp((q-.755)/.245);
        const arc=rollAngle*lip;
        const fringe=pow(q,3)*grow;
        const bend=.138*grow*(lip-sin(arc)/rollAngle);
        const radius=q+fringe*(fullness-.022*notch)-bend;
        const turn=tangent*fringe;
        const u=radius*ac-at*turn;
        const t=.5+.5*(radius*at+ac*turn);
        const rib=.0033*(1-smooth((t-.32)/.60))*exp(-u*u*78);
        const side=width*.51*u*(.44+.69*smooth(t*1.36));
        const pleat=sin(phaseA+.6+q)*.012+sin(2*phaseA+phase+.55*q)*.003;
        const margin=.245*width*.54*grow*(1-cos(arc))/rollAngle*curlSign;
        const waviness=.0032*sin(15*u+phase+6*t)*sin(17*t-3*u+phase)*smooth(2*t);
        const cup=size*(.020*u*u+rib+waviness*1.28+margin+fringe*pleat+.006*groove*q*q*grow);
        const twist=roll*(t+.38)+.205*cos(5*t+phase);
        const cross=side*sin(twist)+cup*cos(twist);
        const span=side*cos(twist)-cup*sin(twist)+.009*cos(phase+6*t)*sin(PI*t);
        const sag=arch*sin(PI*t);
        const tilt=Math.atan2(rise+arch*PI*cos(PI*t),len);
        const along=t*len-cross*sin(tilt);
        const y=.005+t*rise+sag+cross*cos(tilt);
        positions.push(rx+dx*along-dz*span,Math.max(.001,y),rz+dz*along+dx*span);
        uv.push(.5+(id%2?-.49:.49)*ac*q, .5-.49*at*q);
        const ridge=(.32*smooth((q-.65)/.35)+1.01*smooth((q-.94)/.06))*grow;
        const shade=(.46+.54*smooth(t*1.68))*(1+.16*groove*q+.16*minor*fringe)*tint;
        colors.push(shade*(.95+.15*cos(phase)+ridge*1.68),shade*(1+.88*ridge),shade*(.86+.18*sin(phase)+ridge*.23));
        if(i>0){
          indices.push(ix(i-1,j),ix(i,j),ix(i,j+1));
          if(i>1)indices.push(ix(i-1,j),ix(i,j+1),ix(i-1,j+1));
        }
      }
    }
  });
  // Fit the salad to a consistent footprint in plate coordinates.
  const geometry=new THREE.BufferGeometry();
  const bounds=new THREE.Box3().setFromArray(positions);
  const center=bounds.getCenter(new THREE.Vector3());
  const size=bounds.getSize(new THREE.Vector3());
  const lemonRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(.54,-.17,-.455,'ZXY'));
  const local=lemonRotation.clone().invert(),pt=new THREE.Vector3();
  for(let i=0;i<positions.length;i+=3){
    positions[i]=(positions[i]-center.x)*.39/size.x;
    positions[i+1]=(positions[i+1]-bounds.min.y)*.16/size.y;
    positions[i+2]=(positions[i+2]-center.z)*.25/size.z-.011;
    // Fold the low tips behind the chicken, with the larger leaves above.
    const pressure=smooth((positions[i+2]-.001)/.086)*smooth((.119-positions[i+1])/.057);
    positions[i+2]-=pressure*.045;
    positions[i+1]+=pressure*.012;
    // The soft leaves are pressed against the underside of the fruit.
    // Work in slice space, then return to the local garnish coordinates.
    pt.set(positions[i]*1.46+.034,positions[i+1]*1.19-.104,positions[i+2]*1.2-.129).applyQuaternion(local);
    const edge=Math.max(-pt.z-.050,Math.hypot(pt.x-.002,pt.z+.049)-.107);
    if(edge<.027&&pt.y>-.005){
      const bend=smooth((.027-edge)/.027);
      pt.y=mix(pt.y,-.005,bend);
      pt.applyQuaternion(lemonRotation);
      positions[i]=(pt.x-.034)/1.46;
      positions[i+1]=(pt.y+.104)/1.19;
      positions[i+2]=(pt.z+.129)/1.2;
    }
  }
  occlude(positions,colors);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({
    ...leafMaps(),vertexColors:true,side:THREE.DoubleSide,roughness:.44,metalness:0,
    normalScale:new THREE.Vector2(.69,.69),envMapIntensity:.49,
    emissive:0x334503,emissiveIntensity:.23
  });
  material.name='Lettuce • fresh tender leaves';
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Lettuce • folded blades';
  mesh.castShadow=true;mesh.receiveShadow=true;
  group.add(mesh);
  if(withDew)group.add(dew(geometry));
  return group;
}

