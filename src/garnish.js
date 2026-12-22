import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = {
  salmon: './assets/garnish-salmon.glb',
  soup: './assets/garnish-soup.glb'
};

// The two atlases are embedded in their respective GLBs. The meshes share
// a material, and each keeps its own pivot at the visible ingredient center.
export async function loadGarnishes(key) {
  if (!Object.hasOwn(files, key)) throw new RangeError('Unknown garnish set: ' + key);
  const { scene } = await loader.loadAsync(files[key]);
  return [...scene.children].map(piece => {
    const { order, kind, x, y, width, height } = piece.userData;
    const mesh = new Group();
    mesh.name = piece.name;
    // Keep the quantization transforms on the child. The outer group is free
    // for the slider's hover, float and spin without changing the rest pose.
    mesh.add(piece);
    piece.traverse(child => {
      if (!child.isMesh) return;
      child.material.toneMapped = false;
      if (child.material.map) child.material.map.anisotropy = 4;
    });
    return { mesh, order, kind, x, y, width, height };
  }).sort((a, b) => a.order - b.order);
}
