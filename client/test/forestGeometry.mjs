import assert from 'node:assert/strict';
import { AnimationMixer, Vector3 } from 'three';
import { setMotionBounds } from '../src/components/forest/motionBounds.ts';
import { relief, landform } from '../src/components/forest/terrain.ts';
import { patch } from '../src/components/forest/undergrowth.ts';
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

export function checkLandscape() {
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
