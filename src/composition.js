import { Matrix4, Sphere, Vector3 } from 'three';

// Measure once at the origin, before attaching to a dish. A bounding
// sphere centred on the pivot covers every rotation, including instanced
// details such as the water droplets on the cucumber and tomato slices.
export function pivotRadius(root){
  root.updateMatrixWorld(true);
  const point=new Vector3(),matrix=new Matrix4(),sphere=new Sphere();
  let radiusSq=0;
  root.traverse(child=>{
    if(!child.isMesh)return;
    const {geometry,matrixWorld}=child;
    if(child.isInstancedMesh){
      if(!geometry.boundingSphere)geometry.computeBoundingSphere();
      for(let i=0;i<child.count;i++){
        child.getMatrixAt(i,matrix);
        sphere.copy(geometry.boundingSphere).applyMatrix4(matrix.premultiply(matrixWorld));
        radiusSq=Math.max(radiusSq,(sphere.center.length()+sphere.radius)**2);
      }
    }else{
      const points=geometry.attributes.position;
      for(let i=0;i<points.count;i++){
        point.fromBufferAttribute(points,i).applyMatrix4(matrixWorld);
        radiusSq=Math.max(radiusSq,point.lengthSq());
      }
    }
  });
  return Math.sqrt(radiusSq);
}

// The three white SVGs are all 387 units high. Read the responsive CSS
// offsets even for the two slides currently hidden by the navigation.
const widths=[1177,972,883];
function pixels(css,span){
  return parseFloat(css)*(css.endsWith('%')?span/100:1);
}

export function titleBox(index,stage,art){
  const style=getComputedStyle(document.querySelector('.headline[data-title="'+index+'"]'));
  const w=pixels(style.width,art.width);
  const x=art.left-stage.left+pixels(style.left,art.width);
  const y=art.top-stage.top+pixels(style.top,art.height);
  // Allow for the 6 px title parallax. Intersect with the stage on phones.
  const left=Math.max(0,x+6),right=Math.min(stage.width,x+w-6);
  const top=Math.max(0,y),bottom=Math.min(stage.height,y+w*387/widths[index]);
  return {left,right,top,bottom,width:right-left,height:bottom-top};
}

// The rest coordinates belong to the desktop artwork. On small screens the
// word changes size relative to the plate, so map into the live word bounds.
export function anchor(box,x,y){
  return [box.left+x*box.width,box.top+y*box.height];
}

// Continuous velocity at the start of the margin, with a soft approach to
// the edge even during a fast swipe. Include the radius of the rotating mesh.
export function confine(value,low,high,radius){
  low+=radius;high-=radius;
  const m=Math.min((high-low)*.48,radius*.55);
  if(high<=low)return (low+high)*.5;
  if(m===0)return Math.max(low,Math.min(high,value));
  if(value<low+m)return low+m-m*Math.tanh((low+m-value)/m);
  if(value>high-m)return high-m+m*Math.tanh((value-high+m)/m);
  return value;
}

// Small, staggered loops around each ingredient's own slot.
export function sway(t,phase,span){
  return span*(.012*Math.sin(t*.76+phase)+.007*Math.sin(t*.49+phase*2.15));
}
