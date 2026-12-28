import assert from 'node:assert/strict';
import {
  AnimationMixer, Bone, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, Raycaster,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3,
} from 'three';
import { setMotionBounds } from '../src/components/forest/motionBounds.ts';
import { createPicker } from '../src/components/forest/picking.ts';
import { canopyOrder } from '../src/components/forest/canopy.ts';
import { relief, landform } from '../src/components/forest/terrain.ts';
import { patch } from '../src/components/forest/undergrowth.ts';
import { treeline } from '../src/components/forest/treeline.ts';
import { outcrop } from '../src/components/forest/outcrop.ts';
import { plot } from '../src/components/forest/composition.ts';

export function checkMotionBounds(asset, mesh) {
  setMotionBounds(mesh);
  const mixer = new AnimationMixer(asset.scene);
  const p = new Vector3();
  const count = mesh.geometry.attributes.position.count;
  // Check every vertex on small species. Stagger the samples on dense trees.
  const stride = Math.ceil(count / 1800);
  for (const clip of asset.animations) {
    mixer.clipAction(clip).play();
    for (let i=0;i<12;i++) {
      mixer.setTime(i*clip.duration/12);
      asset.scene.updateMatrixWorld(true);
      for (let j=i%stride;j<count;j+=stride) {
        mesh.getVertexPosition(j,p);
        assert(mesh.boundingSphere.containsPoint(p), clip.name+' outside culling bounds');
      }
    }
    mixer.stopAllAction();
  }
}

// A full group of shared vertices, then a partial group split by a blended
// face. All three of its first bone indices are identical despite the motion.
{
  const geometry = new BufferGeometry();
  const triangles = [[-4, 0], [0, 0], [1, 0], [2, -2]];
  const positions = triangles.flatMap(([x, z]) => [x - .5, 0, z, x + .5, 0, z, x, 1, z]);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(Array(12).fill([0, 1, 0, 0]).flat(), 4));
  const weights = triangles.flatMap(([x]) => Array(3).fill(x === 1 ? [.5, .5, 0, 0] : [1, 0, 0, 0]).flat());
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex([...Array(512).fill([0, 1, 2]).flat(), 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const mesh = new SkinnedMesh(geometry);
  const root = new Bone(), joint = new Bone();
  root.add(joint);
  mesh.add(root);
  mesh.bind(new Skeleton([root, joint]));
  const pick = createPicker(mesh);
  const at = (x, near = 0) => pick(new Raycaster(new Vector3(x, .25, 2), new Vector3(0, 0, -1)).ray, near);
  joint.position.x = 2;
  mesh.updateMatrixWorld(true);
  assert.equal(at(-4), 2);
  assert.equal(at(0), 2);
  assert.equal(at(1), Infinity);
  assert.equal(at(2), 2);
  assert.equal(at(2, 2.01), 4);
  joint.position.x = 4;
  mesh.updateMatrixWorld(true);
  assert.equal(at(2), 4);
  assert.equal(at(3), 2);
  mesh.skeleton.dispose();
  mesh.material.dispose();
  geometry.dispose();
}

// Encode each directed triangle without losing duplicates or winding.
function faces(geometry) {
  const n = geometry.attributes.position.count;
  assert(Number.isSafeInteger(n**3));
  const at = i => geometry.index?.array[i] ?? i;
  const count = geometry.index?.count ?? n;
  const keys = new Float64Array(count/3);
  for (let i=0;i<count;i+=3) keys[i/3] = (at(i)*n + at(i+1))*n + at(i+2);
  return keys;
}

async function checkCanopy(mesh) {
  const original = mesh.geometry;
  assert.equal(original.groups.length,0);
  assert.deepEqual(original.morphAttributes,{});
  const before = faces(original);
  const update = canopyOrder(mesh);
  update(1.05);
  assert.equal(mesh.geometry,original,'Retain the source while the index is pending');
  await new Promise(resolve => setTimeout(resolve,0));
  update(.35);
  assert.equal(mesh.geometry,original);
  update(.51);
  const top = mesh.geometry;
  assert.notEqual(top,original);
  for (const [key,attr] of Object.entries(original.attributes)) assert.equal(top.attributes[key],attr);
  const size = original.index ? 128*3 : 3;
  const height = start => {
    let sum = 0;
    for (let i=start;i<start+size;i++) sum += top.attributes.position.getY(top.index.getX(i));
    return sum/size;
  };
  assert(height(0)>height(top.index.count-size),'Draw higher clusters before lower clusters');
  assert.deepEqual(faces(original),before);
  const after = faces(top);
  assert.notDeepEqual(after,before);
  assert.deepEqual(after.sort(),before.sort());
  update(.35);
  assert.equal(mesh.geometry,top);
  update(.18);
  assert.equal(mesh.geometry,original);
  canopyOrder(mesh)(1.05);
  assert.equal(mesh.geometry,top,'Reuse the prepared index');
  return update;
}

// Compare against the full animated mesh, including hits behind the portrait
// cutaway and triangles connecting different bones. Run on both model tiers.
export async function checkPicking(asset, mesh, tree) {
  const pick = createPicker(mesh);
  const update = tree && await checkCanopy(mesh);
  const mixer = new AnimationMixer(asset.scene);
  const clip = asset.animations.find(c => c.name === 'react');
  mixer.clipAction(clip).play();
  mixer.setTime(clip.duration * .37);
  asset.scene.position.set(2, .3, -4);
  asset.scene.rotation.y = .72;
  asset.scene.scale.setScalar(2.4);
  asset.scene.updateMatrixWorld(true);
  mesh.material.side = DoubleSide;
  mesh.boundingBox = null; // The rest-pose box isn't valid after animating.
  const { index, attributes: { skinIndex } } = mesh.geometry;
  const bone = i => skinIndex.getX(index.getX(i));
  let face = 0;
  while (face < index.count && bone(face) === bone(face + 1) && bone(face) === bone(face + 2)) face += 3;
  if (face === index.count) face = Math.floor(index.count / 6) * 3;
  const center = new Vector3(), vertex = new Vector3();
  for (let j = 0; j < 3; j++) center.add(mesh.getVertexPosition(index.getX(face + j), vertex));
  center.divideScalar(3).applyMatrix4(mesh.matrixWorld);
  const direction = new Vector3(.29, -.17, -1).normalize();
  const raycaster = new Raycaster(center.clone().addScaledVector(direction, -6), direction);
  const hits = raycaster.intersectObject(mesh, false);
  assert(hits.length, 'Expected to hit the animated mesh');
  for (const near of [0, hits[0].distance + .0001]) {
    const expected = hits.find(hit => hit.distance >= near)?.distance ?? Infinity;
    const actual = pick(raycaster.ray, near);
    assert(actual === expected || Math.abs(actual - expected) < 1e-6, 'Picking disagrees with the animated mesh');
  }
  raycaster.ray.direction.negate();
  assert.equal(pick(raycaster.ray, 0), Infinity);
  if (tree) update(0);
}

export async function checkLandscape() {
  for (let variant=0;variant<4;variant++) {
    const shape = treeline(variant);
    const { position, normal, margin, color } = shape.attributes;
    assert(position.count/3 < 1800, 'Keep distant silhouettes within their instancing budget');
    assert.equal(position.count,margin.count);
    assert.equal(position.count,color.count);
    assert(normal.array.every(Number.isFinite));
    const repeat = treeline(variant);
    assert.deepEqual(position.array,repeat.attributes.position.array);
    repeat.dispose();
    // The forked trunk, high crown and low understory must all survive.
    assert.equal(margin.array.filter(v=>v < 0).length,264*3);
    shape.computeBoundingBox();
    assert(shape.boundingBox.min.y < -.05 && shape.boundingBox.max.y > .8);
    const mesh = new Mesh(shape);
    await checkCanopy(mesh);
    let disposed = 0;
    mesh.geometry.addEventListener('dispose',() => disposed++);
    shape.dispose();
    assert.equal(disposed,1);
    mesh.material.dispose();
  }
  const plots = Array.from({length:19},(_,i)=>plot(i,true));
  const height = relief(plots);
  for (const [x,,z] of plots) {
    for (let j=0;j<16;j++) {
      assert.equal(height(x+3.4*Math.cos(j),z+3.4*Math.sin(j)),0,'Uneven footing');
    }
  }
  assert(height(33,-41) > .3);
  const ground = landform(0,0,height);
  const positions = ground.attributes.position;
  for (let i=0;i<positions.count;i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    assert(Math.abs(positions.getY(i)+.004-height(x,z)) < 1e-5);
  }
  const shapes = [ground];
  for (const kind of ['rock','mound','pond']) shapes.push(outcrop(kind,()=>.56));
  for (const kind of ['fern','meadow','litter']) shapes.push(patch(kind,()=>.36));
  for (const shape of shapes) {
    const n = shape.attributes.position.count;
    assert(shape.index.array.every(i=>i<n));
    for (const attr of Object.values(shape.attributes)) {
      assert.equal(attr.count,n);
      assert(attr.array.every(Number.isFinite));
    }
    shape.dispose();
  }
  console.log('Verified terrain, planting geometry and level habitat footprints.');
}
