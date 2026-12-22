import * as THREE from 'three';

// The visible seams of the packaging define the lid and both folded sides.
// Store each corner once so the three faces always share their edges. XY and
// UV are in the source artwork's coordinate system, Z is depth towards us.
function cartonGeometry() {
  const vertices = [
    [306, 281, -204], [801, 477, 22], [588, 738, 325], [67, 503, 99],
    [778, 613, -89], [575, 877, 214], [72, 642, -12]
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(
    vertices.flatMap(([x,y,z]) => [x-434, 578-y, z-55]), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
    vertices.flatMap(([x,y]) => [x/1047, 1-y/1047]), 2));
  geometry.setIndex([0,3,2, 0,2,1, 3,6,5, 3,5,2, 2,5,4, 2,4,1]);
  return geometry;
}

export function initDelivery() {
  const section = document.querySelector('#delivery');
  const link = section.querySelector('.dispatch-box');
  const image = link.querySelector('img');
  const canvas = link.querySelector('canvas');
  const paused = () => document.body.classList.contains('paused');
  let visible = false, draw, busy = false, unavailable = false;
  let frame = 0, last = 0, x = 0, y = 0, targetX = 0, targetY = 0;
  let tilt = 0, targetTilt = 0;
  const clamp = v => Math.min(1, Math.max(-1, v));

  function createRenderer() {
    const gl = canvas.getContext('webgl2', { alpha:true, antialias:true });
    if (!gl) return;
    const renderer = new THREE.WebGLRenderer({canvas, context:gl, alpha:true, antialias:true});
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    const carton = new THREE.Mesh(cartonGeometry(),
      new THREE.MeshBasicMaterial({map:texture, transparent:true, side:THREE.DoubleSide}));
    const scene = new THREE.Scene();
    scene.add(carton);
    const camera = new THREE.OrthographicCamera(-434, 613, 578, -469, 1, 3000);
    camera.position.z = 1500;
    const resize = () => {
      const size = Math.min(1640, Math.round(canvas.clientWidth * devicePixelRatio));
      if (size > 0) renderer.setSize(size, size, false);
      schedule();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
    canvas.addEventListener('webglcontextlost', () => {
      unavailable = true;
      link.classList.remove('is-rendering');
    });
    canvas.addEventListener('webglcontextrestored', () => {unavailable = false; schedule();});
    return () => {
      carton.rotation.set(.09*y + .085*tilt, .134*x, -.026*x);
      carton.position.y = -12*tilt;
      renderer.render(scene,camera);
      link.classList.add('is-rendering');
    };
  }

  function step(now) {
    frame = 0;
    if (!visible || paused() || !draw || unavailable) return;
    const dt = Math.min(64, now-last || 16);
    last = now;
    const k = 1 - Math.exp(-dt/138);
    x += (targetX - x)*k;
    y += (targetY - y)*k;
    tilt += (targetTilt - tilt)*k;
    draw();
    if (Math.abs(x-targetX)+Math.abs(y-targetY)+Math.abs(tilt-targetTilt) > .001) schedule();
  }
  function schedule() {
    if (!frame && draw && visible && !paused() && !unavailable) frame = requestAnimationFrame(step);
  }
  function onScroll() {
    if (!visible || paused()) return;
    const rect = section.getBoundingClientRect();
    targetTilt = clamp((rect.top + rect.height/2 - innerHeight/2) / innerHeight);
    schedule();
  }
  async function sync() {
    if (paused()) link.classList.remove('is-rendering');
    if (!visible || paused() || unavailable || busy) return;
    if (!draw) {
      busy = true;
      try {
        await image.decode();
        draw = createRenderer();
        unavailable = !draw;
      } catch { unavailable = true; }
      finally { busy = false; }
    }
    onScroll();
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, {rootMargin:'120px'}).observe(section);
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
  section.addEventListener('pointermove', e => {
    if (paused() || e.pointerType === 'touch') return;
    const b = link.getBoundingClientRect();
    targetX = clamp((e.clientX - b.left)/b.width*1.65-.825);
    targetY = clamp((e.clientY - b.top)/b.height*1.65-.825);
    schedule();
  });
  section.addEventListener('pointerleave', () => {targetX = targetY = 0; schedule();});
  window.addEventListener('scroll', onScroll, {passive:true});
}
