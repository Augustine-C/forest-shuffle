import { Vector3, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial } from 'three';
import { naturalLight } from './surfaces';
import { loader } from './models';
import { seed } from './landscape';
import { plot, type Figure } from './composition';

const trees = ['SilverFir','Birch','Beech','DouglasFir'];
function loadGrove() {
  return Promise.all(trees.map(async name => {
    const asset = await loader.loadAsync('/models/'+name+'.grove.glb');
    const mesh = asset.scene.getObjectByProperty('isMesh',true) as Mesh;
    mesh.updateWorldMatrix(true,false);
    return mesh.geometry.applyMatrix4(mesh.matrixWorld);
  }));
}
let grove: ReturnType<typeof loadGrove> | undefined;

// Permanent world coordinates keep gaps in the tree line consistent across camera moves.
export async function woodland() {
  grove ??= loadGrove().catch(error => { grove = undefined; throw error; });
  const geometry = await grove;
  const group = new Group();
  const material = new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
  naturalLight(material);
  const batches = geometry.map(g => new InstancedMesh(g,material,160));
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
    const center = plot(index);
    const occupied = figures.filter(f => !f.slot).map(f=>f.at);
    for(const m of batches) m.count = 0;
    const u = Math.round(center[0]/3.5), v = Math.round(center[2]/3.5);
    for(let i=u-10;i<=u+10;i++) for(let j=v-10;j<=v+10;j++) {
      const random = seed((i+70)*342313 ^ (j+119)*47101);
      const x = i*3.5+random()*2, z = j*3.5+random()*2;
      const r = Math.hypot(x-center[0],z-center[2]);
      if (r>35 || r<gap || occupied.some(p=>Math.hypot(p[0]-x,p[2]-z)<5.4)) continue;
      const batch = batches[Math.floor(random()*4)];
      const size = 5.2+random()*6.6;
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
    for(const m of batches) m.dispose();
    material.dispose();
  }};
}
