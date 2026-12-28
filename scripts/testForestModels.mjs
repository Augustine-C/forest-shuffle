import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { checkLandscape, checkMotionBounds, checkPicking } from '../client/test/forestGeometry.mjs';
import { checkActor, checkPaint } from '../client/test/forestActors.mjs';
import species from '../server/src/game/data/speciesData.json' with { type: 'json' };
import atelier from '../client/src/data/atelier.json' with { type: 'json' };
import flora from './forest/flora.json' with { type: 'json' };
import mammals from './forest/mammals.json' with { type: 'json' };
import wildlife from './forest/wildlife.json' with { type: 'json' };

// Exercise the same decoder as the game, including the compressed binary payload.
const requireClient = createRequire(new URL('../client/package.json', import.meta.url));
const { GLTFLoader } = requireClient('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = requireClient('three/addons/libs/meshopt_decoder.module.js');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const dir = new URL('../client/public/models/atelier/', import.meta.url);
const names = [...Object.keys(species), 'Sapling'].sort();
const files = names.flatMap(k => [k + '.glb', k + '.lite.glb']);
assert(!readdirSync(new URL('../', dir)).some(file => file.endsWith('.glb')), 'Unexpected legacy models');
// A checkout with LFS downloads disabled still contains the source pointers.
const sourceDir = new URL('../assets/atelier/', import.meta.url);
const sources = names.map(key => {
  const tree = key === 'Sapling' || species[key].type === 'Tree';
  return (tree ? 'trees/' : key in flora ? 'plants/' : 'animals/') + key + '.blend';
});
assert.deepEqual(readdirSync(sourceDir, { recursive: true }).filter(file => file.endsWith('.blend'))
  .map(file => file.replaceAll('\\', '/')).sort(), sources.sort());

assert.deepEqual(readdirSync(dir).filter(file => file.endsWith('.glb')).sort(), files.sort());
assert.deepEqual(Object.keys(atelier).sort(), names);
assert.deepEqual([flora, mammals, wildlife].flatMap(Object.keys).sort(), names);
for (const [group, original] of Object.entries({ flora, mammals, wildlife })) {
  const path = new URL('../client/src/guide/' + group + '.zh-CN.json', import.meta.url);
  const translated = JSON.parse(readFileSync(path, 'utf8'));
  assert.deepEqual(Object.keys(translated).sort(), Object.keys(original).sort());
  for (const [key, entry] of Object.entries(original)) {
    for (const field of ['design', 'arrival', 'idle']) {
      assert(entry[field]?.trim(), key + ' missing guide text for ' + field);
      assert(translated[key][field]?.trim(), key + ' missing Chinese text for ' + field);
    }
  }
}

const crownDir = new URL('../client/public/crowns/atelier/', import.meta.url);
assert(!readdirSync(new URL('../', crownDir)).some(file => file.endsWith('.png')), 'Unexpected legacy crowns');
const crowns = names.filter(k => atelier[k].perch).map(k => k+'.png');
assert.deepEqual(readdirSync(crownDir).filter(file => file.endsWith('.png')).sort(), crowns);
for (const file of crowns) {
  const key = file.slice(0, -4);
  for (const anchor of ['trunk','perch','batL','batR']) {
    assert.equal(atelier[key][anchor].length, 3);
    assert(atelier[key][anchor].every(Number.isFinite));
  }
  const png = readFileSync(new URL(file, crownDir));
  assert.equal(png.readUInt32BE(16), 256, file);
  assert.equal(png.readUInt32BE(20), 256, file);
  assert(png.length>4096, 'Empty overhead render '+file);
}

function checkRig(asset, mesh, key) {
  assert(mesh.isSkinnedMesh && asset.scene.getObjectByName(key), 'Missing skinned species node');
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map(bone => bone.name);
  assert(names.includes('body') && names.length > 1, 'Incomplete skeleton');
  const tags = species[key]?.tags ?? [];
  const material = key in flora ? 'Leaf' : key in mammals ? 'Coat' : tags.includes('Bird') ? 'Plumage' : 'Shell';
  assert.equal(mesh.material.name, material, 'Wrong surface for ' + key);
  // gltfpack normally drops UVs if the material has no external image.
  // These coordinates feed the browser's procedural surfaces instead.
  if (atelier[key].perch) {
    const uv = mesh.geometry.attributes.uv;
    assert(uv && uv.count === position.count, 'Surface coordinates missing for ' + key);
    let mapped = 0, wood = 0;
    for (let i=0;i<uv.count;i++) {
      const x = uv.getX(i), y = uv.getY(i);
      assert(Number.isFinite(x) && Number.isFinite(y), 'Invalid surface coordinates on ' + key);
      if (x>=2) wood++;
      else if (x>=0 && x<=1 && y>=0) mapped++;
    }
    // A collapsed UV island can cut a hole in the trunk or mark the
    // background of a leaf as wood. Check both levels of detail.
    const band = i => uv.getX(i) < 0 ? -1 : uv.getX(i) >= 1.5 ? 1 : 0;
    const indices = mesh.geometry.index.array;
    const profiles = new Set();
    const profile = i => Math.floor(uv.getY(i));
    for (let i=0; i<indices.length; i+=3) {
      const first = band(indices[i]);
      assert(first === band(indices[i+1]) && first === band(indices[i+2]), 'Mixed UV bands on ' + key);
      if (first === 0) {
        // Interpolating between different rows would cut a seam across the blade.
        const row = profile(indices[i]);
        assert(row === profile(indices[i+1]) && row === profile(indices[i+2]), 'Mixed leaf profiles on ' + key);
        profiles.add(row);
      }
    }
    if (key === 'Sapling') assert(profiles.size >= 4, 'Sapling leaves should vary');
    else assert.equal(profiles.size, 16, 'Lost leaf profile variation on ' + key);
    if (tags.includes('Tree')) assert(wood>100, 'Missing bark panel on ' + key);
    if (['Oak','Beech','Birch','Sycamore','HorseChestnut','Linden'].includes(key)) {
      assert(mapped>100, 'Missing leaf panel on ' + key);
    }
  }
  const joints = key in flora ? ['crown'] : key === 'Beehive' ? ['wingL', 'wingR'] : ['head'];
  if (key in mammals) joints.push('legFL', 'legFR', 'legBL', 'legBR', 'tail');
  if (tags.some(tag => ['Bird', 'Butterfly', 'Bat'].includes(tag))) joints.push('wingL', 'wingR');
  for (const joint of joints) assert(names.includes(joint), 'Missing joint ' + joint);
  assert.equal(skinIndex.count, position.count);
  assert.equal(skinWeight.count, position.count);
  for (let i = 0; i < position.count; i++) {
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const joint = skinIndex.getComponent(i, j);
      const weight = skinWeight.getComponent(i, j);
      assert(joint >= 0 && joint < names.length && weight >= 0, 'Invalid skin binding');
      total += weight;
    }
    assert(Math.abs(total - 1) < 0.01, 'Unweighted vertex');
  }

  assert.deepEqual(asset.animations.map(clip => clip.name).sort(), ['arrive', 'idle', 'react']);
  for (const clip of asset.animations) {
    assert(clip.validate() && Number.isFinite(clip.duration) && clip.duration > 0, clip.name);
    let moving = false;
    for (const track of clip.tracks) {
      assert(names.includes(track.name.split('.')[0]), 'Missing joint for ' + track.name);
      assert(track.values.every(Number.isFinite), 'Invalid transform in ' + clip.name);
      const size = track.getValueSize();
      moving ||= track.values.some((value, i) => Math.abs(value - track.values[i % size]) > 1e-5);
    }
    assert(moving, 'Static clip ' + clip.name);
  }
  const arrival = asset.animations.find(clip => clip.name === 'arrive');
  for (const joint of joints) {
    assert(arrival.tracks.some(t => t.name.startsWith(joint + '.')), 'No arrival motion on ' + joint);
  }
}

async function checkModel(key, variant) {
  const file = key + variant + '.glb';
  try {
    const blob = readFileSync(new URL(file, dir));
    assert.equal(blob.toString('ascii', 0, 4), 'glTF');
    assert.equal(blob.readUInt32LE(4), 2);
    assert.equal(blob.readUInt32LE(8), blob.length);
    const asset = await loader.parseAsync(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.length), '');
    asset.scene.updateMatrixWorld(true);
    const meshes = [];
    asset.scene.traverse(node => { if (node.isMesh) meshes.push(node); });
    assert.equal(meshes.length, 1, 'Expected one painted mesh');
    const [mesh] = meshes;
    const { index, attributes } = mesh.geometry;
    const { position, normal, color } = attributes;
    assert(position.count && position.itemSize === 3);
    assert.equal(color.count, position.count);
    assert.equal(normal.count, position.count);
    assert(index?.count > 0 && index.count % 3 === 0, 'Missing triangles');
    assert(index.array.every(i => i < position.count), 'Vertex index out of bounds');

    checkRig(asset, mesh, key);
    // computeBoundingBox evaluates bind matrices as well as quantized positions.
    mesh.computeBoundingBox();
    const bounds = mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    for (const axis of ['x', 'y', 'z']) {
      const extent = bounds.max[axis] - bounds.min[axis];
      assert(Number.isFinite(extent) && extent > 0, 'Invalid extent on ' + axis);
    }
    // Allow the simplifier's configured positional error for each level of detail.
    const tolerance = variant === '.lite' ? 0.03 : 0.001;
    assert(Math.abs(bounds.min.y) < tolerance, 'Base is off the ground');
    assert(Math.abs(bounds.max.y - atelier[key].height) < tolerance, 'Height differs from habitat metadata');
    checkMotionBounds(asset, mesh);
    await checkPicking(asset, mesh, !!atelier[key].perch);
    return { triangles:index.count / 3, asset };
  } catch (error) {
    throw new Error(file + ' failed validation', { cause: error });
  }
}

await checkLandscape();
await checkPaint();
let full = 0, lite = 0;
for (const key of names) {
  const main = await checkModel(key, '');
  const mobile = await checkModel(key, '.lite');
  assert(mobile.triangles < main.triangles, key + ' lightweight mesh was not simplified');
  assert.deepEqual(mobile.asset.parser.json.materials, main.asset.parser.json.materials, key + ' material differs by tier');
  if (key === 'RedFox' || key === 'Beech') checkActor(key, main.asset, mobile.asset);
  full += main.triangles;
  lite += mobile.triangles;
}
console.log(`Decoded ${files.length} GLBs for ${names.length} guide entries. ${full} full and ${lite} lightweight triangles.`);

for (const animal of Object.keys(mammals)) {
  const feet = atelier[animal].feet;
  assert.equal(feet.length, animal === 'RedSquirrel' ? 2 : 4, animal + ' paw or hoof contacts');
  assert.equal(new Set(feet.map(p => p.join(','))).size, feet.length);
  assert(feet.every(([x, y, z]) => Number.isFinite(x) && y === 0 && Number.isFinite(z)));
}
