import {
  AnimationMixer, DirectionalLight, HemisphereLight, LoopOnce, Mesh, OrthographicCamera,
  PCFShadowMap, PlaneGeometry, Scene, ShadowMaterial, WebGLRenderer, type Group
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { model } from '../components/forest/models';
import { heightOf } from '../components/forest/composition';

export const views = ['Portrait', 'Front', 'Side', 'Back', 'Above'] as const;
export type View = typeof views[number];

export function studio(canvas: HTMLCanvasElement, onDrag: () => void) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 12);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minZoom = .6;
  orbit.maxZoom = 4;
  orbit.addEventListener('start', onDrag);
  let frame = 0;
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous = 0;
  let mixer: AnimationMixer | undefined;
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw(time: number) {
    frame = 0;
    if (playing && mixer) {
      mixer.update(Math.min(.06, (time - previous) / 1000));
      invalidate();
    }
    previous = time;
    renderer.render(scene, camera);
  }
  orbit.addEventListener('change', invalidate);

  const sun = new DirectionalLight(0xffebc9, 3.24);
  sun.position.set(3.6, 4, 1.95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, far: 9 });
  sun.shadow.normalBias = .0011;
  sun.shadow.bias = -.00009;
  sun.shadow.radius = 2.6;
  const rim = new DirectionalLight(0xffe8ba, 2.28);
  rim.position.set(-2, 2, -3);
  const plane = new Mesh(new PlaneGeometry(5, 5), new ShadowMaterial({ opacity: .25 }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -.009;
  plane.receiveShadow = true;
  scene.add(sun, rim, plane, new HemisphereLight(0xe2ecff, 0xb9ac89, 1.47));

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const unit = .676 / Math.min(width, height);
    camera.right = unit * width;
    camera.left = -camera.right;
    camera.top = unit * height;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let painted = true;
  let current = '';
  let subject: Group | undefined;
  let request = 0;

  function view(angle: View) {
    const spread = /Butterfly|Phoebus|Beauty|Tortoiseshell|Emperor|Fritillary|Aquila|Gypaetus|Corvus|CommonPipistrelle/.test(current);
    const portrait = spread ? [3, 2.6, .6] : current.endsWith('Owl') ? [3.2, .94, 1.6] : [1.68, 1.13, 3.2];
    const angles = { Portrait: portrait, Front: [3, .1, 0], Side: [0, .1, 3], Back: [-3, .1, 0], Above: [.001, 3, 0] };
    const [x,y,z] = angles[angle];
    camera.position.set(x,y,z).add(orbit.target);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    orbit.update();
    invalidate();
  }

  function clear() {
    mixer?.stopAllAction();
    if (subject) scene.remove(subject);
    subject = undefined;
    mixer = undefined;
  }

  async function show(name: string, usePaint: boolean) {
    const id = ++request;
    const sameSubject = name === current;
    painted = usePaint;
    sun.position.set(painted ? -3.6 : 3.6, 4, 1.95);
    rim.position.set(painted ? 2 : -2, 2, -3);
    current = name;
    clear();
    invalidate();
    const asset = await model(name, false, usePaint);
    if (id !== request) return;
    subject = asset.scene;
    const y = heightOf({ name, painted, id: name, at: [0,0,0], size: 1 }) / 2;
    camera.position.y += y-orbit.target.y;
    orbit.target.set(0, y, 0);
    if (!sameSubject) view('Portrait');
    else orbit.update();
    scene.add(subject);
    invalidate();
    const animator = new AnimationMixer(subject);
    mixer = animator;
    const idle = asset.animations.find(clip => clip.name === 'idle');
    if (idle) {
      animator.addEventListener('finished', () => {
        animator.stopAllAction();
        animator.clipAction(idle).reset().play();
      });
      animator.clipAction(idle).play();
    }
  }

  return {
    show, view,
    play(enabled: boolean) { playing = enabled; invalidate(); },
    async preview(name: 'arrive' | 'react') {
      const asset = await model(current, false, painted);
      const clip = asset.animations.find(item => item.name === name);
      if (!clip || !mixer || subject !== asset.scene) return;
      mixer.stopAllAction();
      mixer.clipAction(clip).reset().setLoop(LoopOnce, 1).play();
    },
    dispose() {
      request++;
      cancelAnimationFrame(frame);
      clear();
      observer.disconnect();
      orbit.dispose();
      plane.geometry.dispose();
      plane.material.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    }
  };
}
