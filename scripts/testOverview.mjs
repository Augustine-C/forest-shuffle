import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { compose, heightOf } from '../client/src/components/forest/composition.ts';
import { fitOverview, overviewLight } from '../client/src/components/forest/overview.ts';
import { forestBookmarks } from '../client/src/components/forest/useForestBookmarks.ts';

const requireClient = createRequire(new URL('../client/package.json', import.meta.url));
const { PerspectiveCamera } = requireClient('three/src/cameras/PerspectiveCamera.js');
const { Vector3 } = requireClient('three/src/math/Vector3.js');
const oak = cardId => ({
  cardId, orientation: 'Tree', species: [{ name: 'Oak', speciesData: { tags: [] } }],
});
const plots = Array.from({ length: 100 }, (_, i) => ({ tree: oak(i), isSapling: i % 7 === 3 }));

function checkFit(figures, [w, h, x, y, width, height], yaw, pitch) {
  const camera = new PerspectiveCamera(48, w / h, .035, 1000);
  const { aim, radius } = fitOverview(figures, yaw, pitch, camera.fov, w / h, width / w, height / h);
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(radius).add(new Vector3(...aim));
  camera.lookAt(...aim);
  camera.setViewOffset(w, h, (w - width) / 2 - x, (h - height) / 2 - y, w, h);
  camera.updateMatrixWorld();
  const point = new Vector3();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const tree of figures) {
    const r = Math.max(2.6, tree.size * .57);
    for (const level of [0, heightOf(tree)]) {
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        point.set(tree.at[0] + r * Math.sin(a), tree.at[1] + level, tree.at[2] + r * Math.cos(a)).project(camera);
        assert(Math.abs(point.z) < 1, 'Tree clipped by camera');
        const px = (1 + point.x) * w / 2, py = (1 - point.y) * h / 2;
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);
      }
    }
  }
  assert(minX >= x - .001 && maxX <= x + width + .001, 'Tree crossed a side of the safe viewport');
  assert(minY >= y - .001 && maxY <= y + height + .001, 'Tree behind header or dock');
  assert(Math.max((maxX - minX) / width, (maxY - minY) / height) > .93, 'Excessive margin around forest');
}

for (const count of [1, 5, 19, 37, 100]) {
  const figures = compose(plots.slice(0, count), 0, undefined, undefined, undefined, count === 5);
  const { center, extent } = overviewLight(figures);
  for (const tree of figures) {
    const radius = Math.hypot(tree.at[0]-center[0], tree.at[2]-center[2]) + tree.size*.59;
    assert(Math.hypot(radius,Math.max(center[1],heightOf(tree)-center[1])) < extent,
      'Full crown and roots must fit inside the fixed overview shadow camera');
  }
  for (const viewport of [
    [1440, 900, 20, 134, 1340, 530],
    [390, 844, 8, 154, 374, 434],
    [320, 568, 10, 143, 300, 176],
    [844, 390, 16, 86, 414, 294],
  ]) {
    for (const yaw of [0, .61, Math.PI, -1.92]) {
      for (const pitch of [.7, 1.05, 1.4]) checkFit(figures, viewport, yaw, pitch);
    }
  }
}

// Include a tree being planted, but keep the fit stable as residents arrive.
const preview = compose(plots.slice(0, 3), 0, oak(4));
assert(preview.at(-1).ghost);
checkFit(preview, [390, 844, 8, 154, 374, 434], 0, 1.05);
const fit = figures => fitOverview(figures, 0, 1.05, 48, 1, .9, .66);
const resident = { ...preview[0], slot: 'right', at: [80, 0, 0] };
assert.deepEqual(fit([...preview, resident]), fit(preview));
assert.deepEqual(overviewLight([...preview,resident].reverse()),overviewLight(preview));
assert.notDeepEqual(overviewLight(preview),overviewLight(preview.slice(0,-1)));
assert.deepEqual(overviewLight([]),{ center:[0,0,0], extent:8 });
for (const figures of [[], [resident], preview]) {
  const { aim, radius } = fitOverview(figures, NaN, Infinity, 0, 0, 0, 0);
  assert(aim.every(Number.isFinite) && Number.isFinite(radius) && radius > 0);
}
console.log('Verified 3D overview fit with rotated desktop, narrow and side-dock cameras.');

// The renderer stores its lens on canvas disposal, after the board has already
// remembered the tree and mode. A second seat must not replace that ref.
const bookmarks = forestBookmarks('OAKS', 'Holly');
const camera = { current: undefined };
bookmarks('Holly').remember({ tree: 2, mode: 'tree', camera });
bookmarks('Pine').remember({ tree: 0, mode: 'roots', camera: { current: undefined } });
camera.current = { index: 2, mode: 'tree', yaw: .4, pitch: .15, radius: 7, aspect: 1.6 };
assert.deepEqual(bookmarks('Holly').saved, { tree: 2, mode: 'tree', camera });
assert.equal(bookmarks('Pine').saved.camera.current, undefined);
assert.equal(forestBookmarks('FIRS', 'Holly')('Holly').saved, undefined);
assert.equal(forestBookmarks('OAKS', 'Pine')('Holly').saved, undefined);
assert.equal(bookmarks(undefined), undefined);
