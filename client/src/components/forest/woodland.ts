import { Vector3, Color, Group, InstancedMesh, Matrix4 } from 'three';
import { treeline } from './treeline';
import { paintedGrove } from './paint';
import { seed } from './landscape';
import { plot, type Figure } from './composition';

// Permanent world coordinates keep gaps in the tree line consistent across camera moves.
export function woodland() {
  const group = new Group();
  const ink = paintedGrove();
  const batches = Array.from({length:4},(_,i) => new InstancedMesh(treeline(i),ink,160));
  group.add(...batches);
  const matrix = new Matrix4();
  let plots: Figure[] = [], lastIndex = 0, lastGap = 0;
  function update(radius:number) {
    const gap = Math.max(10.7, Math.ceil(radius)+1.7);
    if (gap!==lastGap) layout(plots,lastIndex,gap);
  }
  function layout(figures: Figure[], index: number, gap=lastGap) {
    plots = figures;
    lastIndex = index;
    lastGap = gap;
    const center = figures.find(f=>f.treeIndex===index && !f.slot)?.at ?? plot(index);
    const occupied = figures.filter(f => !f.slot).map(f=>f.at);
    for(const m of batches) m.count = 0;
    const u = Math.round(center[0]/3.5), v = Math.round(center[2]/3.5);
    for(let i=u-10;i<=u+10;i++) for(let j=v-10;j<=v+10;j++) {
      const random = seed((i+70)*342313 ^ (j+119)*47101);
      const jitter = 3.18;
      const x = i*3.5+random()*jitter, z = j*3.5+random()*jitter;
      const r = Math.hypot(x-center[0],z-center[2]);
      if (r>35 || r<gap || occupied.some(p=>Math.hypot(p[0]-x,p[2]-z)<5.4)) continue;
      const batch = batches[Math.floor(random()*4)];
      const size = 5.3+random()*5.1;
      matrix.makeRotationY(random()*6.28).scale(new Vector3(size,size*(.95+random()*.46),size))
        .setPosition(x,-.18,z);
      batch.setMatrixAt(batch.count,matrix);
      batch.setColorAt(batch.count++,new Color().setHSL(.16+random()*.13,.25,.46+random()*.28));
    }
    for(const m of batches) {
      m.frustumCulled = false;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  return {group,layout,update,dispose(){
    for (const batch of batches) {
      batch.geometry.dispose();
      batch.dispose();
    }
    ink.dispose();
  }};
}
