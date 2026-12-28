import { Box3, Color, Frustum, Group, InstancedMesh, Matrix4, Vector3, type Camera } from 'three';
import { treeline } from './treeline';
import { canopyOrder } from './canopy';
import { paintedGrove } from './paint';
import { seed } from './seed';
import { plot, type Figure } from './composition';
import type { Elevation } from './terrain';

interface Tree {
  distance: number;
  bounds: Box3;
  matrix: Matrix4;
  tint: Color;
}

// Each variant still costs one draw call. Compact only the visible trees
// into its instance buffer, using the complete canopy and understory bounds.
export function woodland(height: Elevation) {
  const group = new Group();
  const aerial = { value: 0 };
  const ink = paintedGrove(aerial);
  const batches = Array.from({length:4},(_,i) => {
    const geometry = treeline(i);
    geometry.computeBoundingBox();
    const mesh = new InstancedMesh(geometry,ink,160);
    // Fill gaps behind opaque gameplay models before the far-plane sky.
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, geometry, orderCrown:canopyOrder(mesh), trees: [] as Tree[], visible: [] as Tree[] };
  });
  const frustum = new Frustum(), projection = new Matrix4();
  let placement = '';
  function update(radius:number, camera: Camera, flight: number, pitch: number) {
    aerial.value = flight;
    // At altitude the approach to the lens is clear. Keep the outer woodland
    // framing the playable glade even when the eye is far above the ground.
    const gap = Math.max(10.7, Math.ceil(radius*(1-flight)+11*flight)+1.7);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const {mesh,trees,visible,orderCrown} of batches) {
      orderCrown(pitch);
      let changed = false, n = 0;
      for (const tree of trees) {
        if (tree.distance<gap || !frustum.intersectsBox(tree.bounds)) continue;
        if (visible[n] !== tree) {
          visible[n] = tree;
          mesh.setMatrixAt(n,tree.matrix);
          mesh.setColorAt(n,tree.tint);
          changed = true;
        }
        n++;
      }
      visible.length = mesh.count = n;
      if (!changed) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  function layout(figures: Figure[], index: number) {
    const occupied = figures.filter(f => !f.slot && f.treeIndex!==undefined).map(f=>f.at);
    const center = occupied[index] ?? plot(index);
    const key = index+'|'+occupied.join('|');
    if (key === placement) return;
    placement = key;
    for(const batch of batches) batch.trees.length = 0;
    const u = Math.round(center[0]/3.5), v = Math.round(center[2]/3.5);
    for(let i=u-10;i<=u+10;i++) for(let j=v-10;j<=v+10;j++) {
      const random = seed((i+70)*342313 ^ (j+119)*47101);
      const x = i*3.5+random()*3.18, z = j*3.5+random()*3.18;
      const r = Math.hypot(x-center[0],z-center[2]);
      if (r>35 || r<10.7 || occupied.some(p=>Math.hypot(p[0]-x,p[2]-z)<5.4)) continue;
      const {mesh,trees} = batches[Math.floor(random()*4)];
      const size = 5.3+random()*5.1;
      const matrix = new Matrix4().makeRotationY(random()*6.28).scale(new Vector3(size,size*(.95+random()*.46),size))
        .setPosition(x,height(x,z)-.23,z);
      const tint = new Color().setHSL(.16+random()*.13,.25,.46+random()*.28);
      const bounds = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix);
      trees.push({matrix,tint,bounds,distance:r});
    }
  }
  return {group,layout,update,dispose(){
    for (const {mesh,geometry} of batches) {
      geometry.dispose();
      mesh.dispose();
    }
    ink.dispose();
  }};
}
