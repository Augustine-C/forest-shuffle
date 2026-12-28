import assert from 'node:assert/strict';
import { Color, InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { foliageCulling } from '../src/components/forest/foliage.ts';
import { patch } from '../src/components/forest/undergrowth.ts';

const mesh = new InstancedMesh(patch('fern',()=>.43), undefined, 25);
const culling = foliageCulling([mesh]);
const camera = new PerspectiveCamera(48,1,.035,90);
const vertices = mesh.geometry.attributes.position, p = new Vector3();
const matrix = new Matrix4(), tint = new Color();
const version = () => [mesh.instanceMatrix.version,mesh.instanceColor.version];
let edge = false;
for (const [count,shift] of [[25,0],[0,0],[9,1]]) {
  const layout = [];
  mesh.count = count;
  for (let i=0;i<count;i++) {
    mesh.setMatrixAt(i,matrix.makeRotationY(i).scale(p.setScalar(.7+i%3*.25))
      .setPosition((i%5-2)*3+shift,0,(Math.floor(i/5)-2)*3));
    mesh.setColorAt(i,tint.setRGB(i/count,1,shift));
    layout.push({ transform:mesh.getMatrixAt(i,new Matrix4()), color:mesh.getColorAt(i,new Color()) });
  }
  mesh.computeBoundingSphere();
  culling.capture();
  for (const height of [1,24,1]) for (let step=0;step<12;step++) {
    const angle = step*Math.PI/6;
    camera.position.set(5*Math.sin(angle),height,5*Math.cos(angle));
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    culling.update(camera);
    assert.equal(mesh.visible,mesh.count>0);
    if (height===24) assert.equal(mesh.count,count,'An overhead view should recover every patch');
    if (height===1 && count) assert(mesh.count<count,'Hidden patches must leave the draw list');
    let slot = 0;
    for (const {transform,color} of layout) {
      if (slot<mesh.count && mesh.getMatrixAt(slot,matrix).equals(transform)) {
        assert(mesh.getColorAt(slot++,tint).equals(color),'Tint changed after compaction');
        p.setFromMatrixPosition(transform).project(camera);
        if (Math.abs(p.x)>1 || Math.abs(p.y)>1) edge = true;
        continue;
      }
      // Check actual leaf tips, independently of the CPU bounding box test.
      for (let i=0;i<vertices.count;i++) {
        p.fromBufferAttribute(vertices,i).applyMatrix4(transform).project(camera);
        assert(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1,'A visible patch disappeared');
      }
    }
    assert.equal(slot,mesh.count,'Unexpected instance or unstable draw order');
    const before = version();
    culling.update(camera);
    assert.deepEqual(version(),before,'Repeated camera uploaded unchanged instances');
  }
}
assert(edge,'Keep patches when only the foliage crosses the screen edge');
mesh.dispose();
mesh.geometry.dispose();
mesh.material.dispose();
console.log('Checked foliage culling, tints and recovery across orbits and layout changes.');
