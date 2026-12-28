import assert from 'node:assert/strict';
import { Group } from 'three';
import { install, opacity, pose, release } from '../src/components/forest/models.ts';
import { brushMap, grainMap, preparePaint } from '../src/components/forest/paintMaps.ts';

export async function checkPaint() {
  // Node has no browser Worker, so this also exercises the fallback bake.
  const ready = preparePaint();
  assert.equal(preparePaint(),ready);
  await ready;
  for (const [texture,size] of [[brushMap,512],[grainMap,256]]) {
    assert.equal(texture.image.data.length,size*size*4);
    assert(texture.image.data.some(x => x > 128));
    assert(texture.image.data.some(x => x < 128));
    assert(texture.generateMipmaps && texture.version > 0);
  }
}

export function checkActor(name, full, lite) {
  const figure = { id:'first', name, at:[0,0,0], size:1 };
  const create = () => ({ figure, root:new Group(), phase:.25, cutaway:{ value:0 } });
  const frost = { value:0 };
  const actor = create(), other = create();
  install(actor,full,frost,true);
  install(other,full,frost,true);
  const order = actor.orderCrown;
  assert.equal(!!order,name === 'Beech');
  const { rig, paint:{ material } } = actor;
  assert.notEqual(material,other.paint.material);
  assert.notEqual(rig,other.rig);
  let disposed = 0;
  material.addEventListener('dispose',() => disposed++);
  const draw = () => {
    actor.root.updateMatrixWorld(true);
    rig.update();
    return rig.boneTexture.version;
  };
  rig.computeBoneTexture();
  pose(actor,0,0,false);
  const rest = draw();
  const initial = rig.boneMatrices.slice();
  pose(actor,1,.05,false);
  assert.equal(draw(),rest,'A camera-only update must not upload the same pose');
  pose(actor,2,.05,true);
  assert.equal(draw(),rest+1);
  assert.notDeepEqual(rig.boneMatrices,initial);
  pose(actor,3,.05,false);
  pose(actor,4,.05,false); // Outside both frusta for one frame.
  assert.equal(draw(),rest+2,'A pending reset must survive culling');
  assert.deepEqual(rig.boneMatrices,initial);
  actor.figure = { ...figure, at:[2,0,3] };
  pose(actor,5,.05,false);
  assert.equal(draw(),rest+3);
  assert.notDeepEqual(rig.boneMatrices,initial);

  install(actor,lite,frost,true);
  if (order) assert(actor.orderCrown && actor.orderCrown !== order);
  assert.equal(rig.boneTexture,null);
  assert.notEqual(actor.rig,rig);
  assert.equal(actor.paint.material,material);
  assert.equal(disposed,0);
  actor.figure = { ...figure, ghost:true };
  opacity(actor,0);
  assert(material.transparent && !material.depthWrite);
  assert(!other.paint.material.transparent);
  actor.figure = figure;
  opacity(actor,0);
  assert(!material.transparent && material.depthWrite);
  release(actor);
  assert.equal(actor.orderCrown,undefined);
  release(other);
  assert.equal(disposed,1);
  assert.equal(actor.root.children.length,0);
}
