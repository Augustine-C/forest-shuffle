import {
  AnimationMixer, BackSide, DoubleSide, Group, LoopOnce, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh,
  type Object3D, type AnimationClip, type AnimationAction
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createPicker } from './picking.ts';
import { canopyOrder } from './canopy.ts';
import { setMotionBounds } from './motionBounds.ts';
import { paintSurface } from './paint.ts';
import { keyOf, type Figure } from './composition.ts';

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

// Three asks every visible skeleton for a palette every frame, even with
// its mixer stopped. Leave the flag set until a camera or shadow pass
// actually draws the rig, since it may be outside both frusta for a while.
class ActorRig extends Skeleton {
  dirty = true;

  override update() {
    if (!this.dirty) return;
    super.update();
    this.dirty = false;
  }
}

export interface Actor {
  root: Group;
  figure: Figure;
  visual?: Object3D;
  rig?: ActorRig;
  paint?: { key: string; material: MeshStandardMaterial };
  resting?: Figure;
  pick?: ReturnType<typeof createPicker>;
  orderCrown?: ReturnType<typeof canopyOrder>;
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

function detach(actor: Actor) {
  actor.mixer?.stopAllAction();
  actor.rig?.dispose();
  actor.rig = undefined;
  actor.resting = undefined;
  actor.visual?.removeFromParent();
  actor.visual = undefined;
  actor.pick = undefined;
  actor.orderCrown = undefined;
  actor.mixer = undefined;
  actor.actions = undefined;
  actor.active = undefined;
}

export function release(actor: Actor) {
  detach(actor);
  actor.paint?.material.dispose();
  actor.paint = undefined;
}

export function install(actor: Actor, asset: Awaited<ReturnType<typeof model>>, frost: { value: number }, interactive: boolean) {
  const key = keyOf(actor.figure.name);
  // Each tier has one rig with the same painted material. Retaining it
  // across a tier change also keeps its linked WebGL program alive.
  if (actor.paint?.key === key) detach(actor);
  else release(actor);
  const visual = clone(asset.scene);
  visual.traverse(part => {
    if (!(part instanceof SkinnedMesh)) return;
    const { bones, boneInverses } = part.skeleton;
    part.skeleton = actor.rig = new ActorRig(bones,boneInverses);
    if (interactive) actor.pick = createPicker(part);
    if (interactive && !actor.figure.slot && part.material.name === 'Leaf') actor.orderCrown = canopyOrder(part);
    if (!actor.paint) {
      // Per-actor uniforms must never leak into the cached guide model.
      const material: MeshStandardMaterial = part.material.clone();
      paintSurface(material,key,frost,actor.cutaway);
      actor.paint = { key, material };
    }
    part.material = actor.paint.material;
  });
  actor.visual = visual;
  actor.root.add(visual);
  const mixer = new AnimationMixer(visual);
  actor.mixer = mixer;
  actor.actions = Object.fromEntries(asset.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  actor.alpha = -1;
}

export function opacity(actor: Actor, alpha: number) {
  if (!actor.paint) return;
  const { material } = actor.paint;
  const ghost = !!actor.figure.ghost;
  if (actor.alpha === alpha && material.transparent === ghost) return;
  actor.alpha = alpha;
  if (material.transparent !== ghost) material.needsUpdate = true;
  material.transparent = ghost;
  material.opacity = alpha;
  material.depthWrite = !ghost;
  material.emissive.set(ghost ? '#764d0a' : '#000000');
}

export function pose(actor: Actor, now: number, dt: number, moving: boolean) {
  const { root, figure: f, actions, phase } = actor;
  const resting = !moving || f.ghost;
  if (resting && actor.resting === f) {
    actor.start = actor.reaction = undefined;
    return;
  }
  actor.resting = resting ? f : undefined;
  if (actor.rig) actor.rig.dirty = true;
  root.position.set(...f.at);
  root.rotation.set(0,f.angle ?? 0,0);
  root.scale.setScalar(f.size);
  if (!actions) return;
  if (resting) {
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
