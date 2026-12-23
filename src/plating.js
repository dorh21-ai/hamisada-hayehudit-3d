import * as THREE from 'three';
import {createLettuce} from './lettuce.js';

// The entire meal is assembled in plate space. +Y is up, +Z faces the
// diner, and one unit is the diameter of the porcelain.
export function arrange(cutlet,citrus) {
  const food=new THREE.Group();
  food.name='Hand-breaded schnitzel, salad and lemon';
  for(const node of [...cutlet.children])food.add(node);
  const salad=createLettuce();
  salad.position.set(.14,-.213,-.194);
  salad.scale.set(1.46,1.19,1.2);
  food.add(salad);
  const lemon=citrus.clone(true);
  lemon.name='Fresh sliced lemon • plate';
  lemon.scale.set(.211,.32,.211);
  lemon.rotation.set(.54,-.17,-.455,'ZXY');
  lemon.position.set(.106,-.109,-.065);
  food.add(lemon);
  food.updateMatrixWorld(true);
  shadeFood(food);
  // A few loose flakes just outside the crust give the porcelain a
  // contact scale without applying any breading to citrus or greens.
  const crumbs=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({color:0xc97b27,roughness:.79}),31);
  const temp=new THREE.Object3D();
  const rng=THREE.MathUtils.seededRandom;
  rng(3981);
  for(let i=0;i<31;i++){
    const theta=[-.90,.81,.31,-1.45,1.48][i%5]+(rng()-.5)*.32;
    const rad=.348+rng()*.071;
    const size=.00125+.00225*rng();
    temp.position.set(rad*Math.sin(theta),-.212+(rad-.34)*.149+size*.45,rad*Math.cos(theta));
    temp.rotation.set(.3,rng()*6,.17);temp.scale.set(size*1.35,size*.8,size);
    temp.updateMatrix();crumbs.setMatrixAt(i,temp.matrix);
  }
  crumbs.name='Loose crumbs on porcelain';food.add(crumbs);
  return food;
}

// Static shadows between portions. Project the geometry from a small
// hemisphere of directions. Only other objects affect each sample, so the
// cutlet's fine baked relief keeps its own highlights. The result moves with
// the plate and exports with it, with no extra render pass during playback.
function shadeFood(food){
  const meshes=[];
  const p=new THREE.Vector3();
  food.children.forEach((part,id)=>part.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const pos=mesh.geometry.attributes.position;
    const xyz=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).toArray(xyz,i*3);
    }
    meshes.push({id,mesh,xyz,shade:new Float32Array(pos.count)});
  }));
  const n=152,depth=new Float32Array(n*n),owner=new Uint8Array(n*n);
  for(const [a,b] of [[0,0],[-.66,.22],[.35,.52],[.57,-.29],[-.4,-.59],[-.92,.71]]){
    depth.fill(-1);
    for(const {id,xyz} of meshes){
      for(let j=0;j<xyz.length;j+=3){
        const h=xyz[j+1]+.22;
        const x=Math.floor((xyz[j]-h*a)*118+n/2);
        const y=Math.floor((xyz[j+2]-h*b)*118+n/2);
        if(x<1||x>=n-1||y<1||y>=n-1)continue;
        const k=x+y*n;
        if(h>depth[k]){depth[k]=h;owner[k]=id;}
      }
    }
    for(const {id,xyz,shade} of meshes){
      for(let j=0,i=0;j<xyz.length;j+=3,i++){
        const h=xyz[j+1]+.22;
        const x=Math.floor((xyz[j]-h*a)*118+n/2);
        const y=Math.floor((xyz[j+2]-h*b)*118+n/2);
        if(x<1||x>=n-1||y<1||y>=n-1)continue;
        const k=x+y*n;
        let covered=0;
        for(let v=k-n;v<=k+n;v+=n)for(let u=v-1;u<=v+1;u++){
          const gap=depth[u]-h;
          if(owner[u]!==id&&gap>.001)covered+=Math.min(1,gap*110)/(1+gap*3);
        }
        shade[i]+=covered/54;
      }
    }
  }
  for(const {mesh,shade} of meshes){
    const src=mesh.geometry.attributes.color;
    // The cutlet's vertex colour includes baked grey shading. Lift only
    // its darkest creases, retaining the pigment on crumbs and sesame.
    const baked=/chicken[_ ]schnitzel/i.test(mesh.name) && src;
    const color=new THREE.BufferAttribute(new Float32Array(shade.length*3),3);
    for(let i=0;i<shade.length;i++){
      const ao=1-.30*shade[i];
      const lift=baked ? .28*(1-src.getX(i))**2:0;
      color.setXYZ(i,((src?.getX(i)??1)+lift)*ao,((src?.getY(i)??1)+lift)*ao,((src?.getZ(i)??1)+lift)*ao);
    }
    // Keep the source UVs, indices and textures for each portion.
    const geometry=new THREE.BufferGeometry();
    for(const [key,attr] of Object.entries(mesh.geometry.attributes))geometry.setAttribute(key,attr);
    geometry.setIndex(mesh.geometry.index);geometry.setAttribute('color',color);
    mesh.geometry=geometry;
    mesh.material=mesh.material.clone();
    mesh.material.vertexColors=true;
  }
}

