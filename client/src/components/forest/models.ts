import {
  AnimationMixer, BackSide, DoubleSide, Group, LoopOnce, Mesh, MeshStandardMaterial, SkinnedMesh,
  type Object3D, type AnimationClip, type AnimationAction
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { paintSurface } from './paint';
import { finishSurface } from './surfaces';
import { keyOf, type Figure } from './composition';

export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<{scene: Group; animations: AnimationClip[]}>>();
export function model(name: string, lite: boolean, painted = false) {
  const key = keyOf(name);
  const url = '/models/' + (painted ? 'atelier/' : '') + key + (lite ? '.lite' : '') + '.glb';
  let result = cache.get(url);
  if (!result) {
    result = loader.loadAsync(url).then(asset => {
      asset.scene.traverse(part => {
        if (!(part instanceof Mesh)) return;
        const mat: MeshStandardMaterial = part.material;
        mat.side = DoubleSide;
        mat.shadowSide = mat.name.startsWith('Coat') ? BackSide : DoubleSide;
        part.castShadow = true;
        part.receiveShadow = true;
        if (painted) paintSurface(mat,key);
        else finishSurface(mat,key);
        if (key==='PurpleEmperor' || key==='VioletCarpenterBee') {
          mat.metalness = .24;
          mat.roughness = .32;
        }
      });
      return asset;
    }).catch(error => { cache.delete(url); throw error; });
    cache.set(url,result);
  }
  return result;
}

export interface Actor {
  root: Group;
  figure: Figure;
  visual?: Object3D;
  mixer?: AnimationMixer;
  actions?: Record<string,AnimationAction>;
  start?: number;
  reaction?: number;
  loaded?: string;
  requested?: string;
  phase: number;
  active?: string;
  alpha: number;
}

export function release(actor: Actor) {
  actor.mixer?.stopAllAction();
  actor.visual?.traverse(part => {
    if (part instanceof SkinnedMesh) part.skeleton.dispose();
    if (part instanceof Mesh) part.material.dispose();
  });
  actor.visual?.removeFromParent();
  actor.visual = undefined;
  actor.mixer = undefined;
  actor.actions = undefined;
  actor.active = undefined;
}

export function install(actor: Actor, asset: Awaited<ReturnType<typeof model>>) {
  release(actor);
  const visual = clone(asset.scene);
  visual.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const original = part.material;
    part.material = original.clone();
    part.material.onBeforeCompile = original.onBeforeCompile;
    part.material.customProgramCacheKey = original.customProgramCacheKey;
    part.frustumCulled = false;
  });
  actor.visual = visual;
  actor.root.add(visual);
  const mixer = new AnimationMixer(visual);
  actor.mixer = mixer;
  actor.actions = Object.fromEntries(asset.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  actor.alpha = -1;
}

export function opacity(actor: Actor, alpha: number) {
  if (actor.alpha === alpha) return;
  actor.alpha = alpha;
  actor.visual?.traverse(obj => {
    if (!(obj instanceof Mesh)) return;
    const material: MeshStandardMaterial = obj.material;
    material.transparent = alpha < 1;
    material.opacity = alpha;
    material.depthWrite = alpha >= 1;
    material.emissive.set(actor.figure.ghost ? '#764d0a' : '#000000');
  });
}

export function pose(actor: Actor, now: number, dt: number, moving: boolean) {
  const { root, figure: f, actions, phase } = actor;
  root.position.set(...f.at);
  root.rotation.set(0,f.angle ?? 0,0);
  root.scale.setScalar(f.size);
  if (!actions || !moving || f.ghost) return;
  const elapsed = actor.start === undefined ? 10 : now-actor.start;
  const reacting = actor.reaction !== undefined && now>=actor.reaction && now-actor.reaction < 1.54;
  const t = Math.min(1,elapsed/1.5);
  const state = t < 1 ? 'arrive' : reacting ? 'react' : 'idle';
  const action = actions[state];
  if (action && actor.active !== state) {
    actor.mixer?.stopAllAction();
    action.reset();
    if (state !== 'idle') {
      action.setLoop(LoopOnce,1);
      action.clampWhenFinished = true;
      action.time = state === 'arrive' ? elapsed : now-actor.reaction!;
    } else action.time = phase;
    action.play();
    actor.active = state;
  }
  actor.mixer?.update(dt);
  if (t < 1 && f.arrival !== 'grow') {
    const remaining = (1-t)**2;
    const side = f.slot === 'right' ? 1 : -1;
    const step = Math.abs(Math.sin(t*Math.PI*2));
    if (f.arrival === 'land') {
      root.position.y += remaining*1.42;
      root.position.z += remaining*1.05;
      root.position.x += side*remaining*.92;
      root.rotation.z = Math.sin(t*Math.PI*2)*.17;
    } else if (f.arrival === 'climb' || f.arrival === 'emerge') {
      root.position.y -= remaining*(f.arrival === 'climb' ? Math.min(f.at[1],1.16) : f.size*.74);
    } else {
      root.position.x += (1-t)*side*(f.ground ? .22 : 1.15);
      root.position.y += (f.arrival === 'hop' ? .33 : .047)*step;
    }
    root.scale.multiplyScalar(Math.min(1,.14+t*5));
  }
  if (f.floating && t>=1) {
    root.position.y += Math.sin(now*2.67+phase)*.061;
    root.position.x += Math.sin(now*1.6+phase)*.085;
  }
  if (reacting && f.ground==='pond' && f.name==='CommonToad') {
    root.position.y+=Math.abs(Math.sin((now-actor.reaction!)*4.08))*.11;
  }
  if (reacting && f.slot && state === 'react') {
    const gesture = Math.sin((now-actor.reaction!)*2.04);
    const sign = f.slot==='right' ? 1 : -1;
    root.rotation.y -= gesture*sign*.19;
    if (['EuropeanHare','RoeDeer','RedDeer'].includes(f.name)) root.position.x += sign*gesture*.22;
    if (['Squeaker','SqueakerEdge','WildBoarFemale'].includes(f.name)) root.position.x -= sign*gesture*.21;
    if (f.floating) root.position.y -= gesture*(f.name==='Gnat'?.34:.21);
  }
}
