import {
  AnimationMixer, BackSide, DoubleSide, Group, LoopOnce, Mesh, MeshStandardMaterial, SkinnedMesh,
  type Object3D, type AnimationClip, type AnimationAction
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createPicker } from './picking';
import { setMotionBounds } from './motionBounds';
import { paintSurface } from './paint';
import { keyOf, type Figure } from './composition';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<{scene: Group; animations: AnimationClip[]}>>();
export function model(name: string, lite: boolean) {
  const key = keyOf(name);
  const url = '/models/atelier/' + key + (lite ? '.lite' : '') + '.glb';
  let result = cache.get(url);
  if (!result) {
    result = loader.loadAsync(url).then(asset => {
      asset.scene.traverse(part => {
        if (!(part instanceof Mesh)) return;
        if (part instanceof SkinnedMesh) setMotionBounds(part);
        const mat: MeshStandardMaterial = part.material;
        mat.side = DoubleSide;
        mat.shadowSide = mat.name.startsWith('Coat') ? BackSide : DoubleSide;
        part.castShadow = true;
        part.receiveShadow = true;
        paintSurface(mat,key);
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
  pick?: ReturnType<typeof createPicker>;
  mixer?: AnimationMixer;
  actions?: Record<string,AnimationAction>;
  start?: number;
  reaction?: number;
  loaded?: string;
  requested?: string;
  phase: number;
  active?: string;
  alpha: number;
  cutaway: { value: number };
}

export function release(actor: Actor) {
  actor.mixer?.stopAllAction();
  actor.visual?.traverse(part => {
    if (part instanceof SkinnedMesh) part.skeleton.dispose();
    if (part instanceof Mesh) part.material.dispose();
  });
  actor.visual?.removeFromParent();
  actor.visual = undefined;
  actor.pick = undefined;
  actor.mixer = undefined;
  actor.actions = undefined;
  actor.active = undefined;
}

export function install(actor: Actor, asset: Awaited<ReturnType<typeof model>>, frost: { value: number }, interactive: boolean) {
  release(actor);
  const visual = clone(asset.scene);
  visual.traverse(part => {
    if (!(part instanceof Mesh)) return;
    if (interactive && part instanceof SkinnedMesh) actor.pick = createPicker(part);
    const original = part.material;
    part.material = original.clone();
    // Per-actor uniforms must never leak into the cached guide model.
    paintSurface(part.material, keyOf(actor.figure.name), frost, actor.cutaway);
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
    material.transparent = !!actor.figure.ghost;
    material.opacity = alpha;
    material.depthWrite = !material.transparent;
    material.emissive.set(actor.figure.ghost ? '#764d0a' : '#000000');
  });
}

export function pose(actor: Actor, now: number, dt: number, moving: boolean) {
  const { root, figure: f, actions, phase } = actor;
  root.position.set(...f.at);
  root.rotation.set(0,f.angle ?? 0,0);
  root.scale.setScalar(f.size);
  if (!actions) return;
  if (!moving || f.ghost) {
    // A paused arrival must not strand a tree at seedling scale or a bird
    // halfway through its approach when the player leaves the active tree.
    if (actor.active) {
      actor.mixer?.stopAllAction();
      actor.active = undefined;
    }
    actor.start = actor.reaction = undefined;
    return;
  }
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
    } else action.time = phase;
    action.play();
    actor.active = state;
  }
  // Anchor the gait to the root path even when rendering stalls while a
  // neighbouring model loads. The idle cycle keeps its independent phase.
  if (action && state !== 'idle') action.time = state === 'arrive' ? elapsed : now-actor.reaction!;
  actor.mixer?.update(state === 'idle' ? dt : 0);
  if (t < 1 && f.arrival !== 'grow') {
    const remaining = (1-t)**2;
    const side = f.slot === 'right' ? 1 : -1;
    const step = Math.abs(Math.sin(t*Math.PI*2));
    const ease = (1-t)*(1-t)*(1+2*t);
    if (f.arrival === 'land') {
      root.position.y += remaining*1.42 + .14*Math.sin(t*Math.PI*2)*(1-t);
      root.position.z += remaining*1.05;
      root.position.x += side*remaining*.92;
      root.rotation.z = Math.sin(t*Math.PI*2)*.17;
    } else if (f.arrival === 'climb' || f.arrival === 'emerge') {
      root.position.y -= remaining*(f.arrival === 'climb' ? Math.min(f.at[1],1.16) : f.size*.74);
    } else {
      const hop = f.arrival === 'hop';
      const arc = t*2 % 1;
      const travel = f.ground ? .22 : Math.min(1.15, f.size*.9);
      root.position.x += ease*side*travel;
      root.position.y += hop ? .33*(1-.5*t)*4*arc*(1-arc) : .044*(1-t)*step;
      if (hop) root.rotation.z += side*Math.sin(t*Math.PI*4)*.14*(1-t);
    }
    // The rig takes the step. Avoid scaling a full-sized animal out of a dot.
    const enter = Math.min(1,t*5);
    root.scale.multiplyScalar(.82+.18*enter*(2-enter));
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
