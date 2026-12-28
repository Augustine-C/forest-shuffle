// Run with Node 24. An optional argument selects another directory of full and lite GLBs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import atelier from '../src/data/atelier.json' with { type:'json' };

const directory = process.argv[2] ?? resolve(import.meta.dirname,'../public/models/atelier');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const scale = 256, width = scale*2, pitch = 1.05;

// Orthographic, centered on (0,.5,0). Shift by half a pixel to sample centers
// at integer coordinates. Count both windings, before depth tests or shader discard.
function project(vertices, leaves, yaw) {
  const x = new Float64Array(vertices.length);
  const y = new Float64Array(vertices.length);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const up = Math.cos(pitch), forward = Math.sin(pitch);
  for (let i=0;i<vertices.length;i++) {
    const p = vertices[i];
    x[i] = scale*(cos*p.x-sin*p.z) + width/2-.5;
    y[i] = scale*(up*(p.y-.5)-forward*(sin*p.x+cos*p.z)) + width/2-.5;
    assert(x[i]>=0 && x[i]<width && y[i]>=0 && y[i]<width,'Tree outside the sampling grid');
  }

  const mask = new Uint8Array(width*width);
  let samples = 0, covered = 0;
  for (let i=0;i<leaves.length;i+=3) {
    const a = leaves[i], b = leaves[i+1], c = leaves[i+2];
    const dx = x[b]-x[a], dy = y[b]-y[a], ex = x[c]-x[a], ey = y[c]-y[a];
    const det = dx*ey-ex*dy;
    if (Math.abs(det)<2e-8) continue;
    const left = Math.ceil(Math.min(x[a],x[b],x[c])), right = Math.floor(Math.max(x[a],x[b],x[c]));
    const top = Math.ceil(Math.min(y[a],y[b],y[c])), bottom = Math.floor(Math.max(y[a],y[b],y[c]));
    for (let row=top;row<=bottom;row++) for (let col=left;col<=right;col++) {
      const u = ((col-x[a])*ey-(row-y[a])*ex)/det;
      const v = ((row-y[a])*dx-(col-x[a])*dy)/det;
      if (u<0 || v<0 || u+v>1) continue;
      samples++;
      const pixel = row*width+col;
      if (!mask[pixel]) covered++;
      mask[pixel] = 1;
    }
  }
  return { samples, covered };
}

async function measure(file, lite) {
  const data = readFileSync(resolve(directory,file));
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  scene.updateMatrixWorld(true);
  const meshes = scene.getObjectsByProperty('isMesh',true);
  assert(meshes.length===1 && meshes[0].isSkinnedMesh,file+' must have one skinned mesh');
  const [mesh] = meshes;
  const { position, uv } = mesh.geometry.attributes;
  const indices = mesh.geometry.index.array;
  const leaves = [];
  // Match the mapped band in paint.ts. Bark and unmapped crown interiors stay out.
  const leaf = i => uv.getX(i)>=0 && uv.getX(i)<1.5;
  for (let i=0;i<indices.length;i+=3) {
    const a = indices[i], b = indices[i+1], c = indices[i+2];
    assert(leaf(a)===leaf(b) && leaf(a)===leaf(c),file+' has mixed leaf UVs');
    if (leaf(a)) leaves.push(a,b,c);
  }
  const result = { triangles:indices.length/3, leaves:leaves.length/3, samples:0, covered:0 };
  if (lite) {
    const vertices = Array.from({ length:position.count },(_,i) =>
      mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
    for (let i=0;i<4;i++) {
      const view = project(vertices,leaves,i*Math.PI/2);
      result.samples += view.samples;
      result.covered += view.covered;
    }
    assert(result.covered>0,file+' has no projected leaves');
  }
  return result;
}

const rows = [];
for (const [key,info] of Object.entries(atelier)) {
  if (!info.perch) continue;
  rows.push({ key, full:await measure(key+'.glb',false), lite:await measure(key+'.lite.glb',true) });
}
// Pool counts across trees before dividing, so a sapling and a mature beech
// contribute in proportion to the number of pixels their foliage covers.
const total = tier => Object.fromEntries(Object.keys(rows[0][tier]).map(field =>
  [field,rows.reduce((sum,row)=>sum+row[tier][field],0)]));
rows.push({ key:'Total', full:total('full'), lite:total('lite') });
const share = tier => (100*tier.leaves/tier.triangles).toFixed(1)+'%';
console.log('Lite bind pose, 4 orthographic views, pitch 1.05 rad, 256 px/unit. No depth test or shader discard.');
console.log('Potential layers = total leaf triangle samples / total covered pixels across views.');
console.table(rows.map(({key,full,lite}) => ({
  key, full:full.triangles, fullLeaves:full.leaves, fullShare:share(full),
  lite:lite.triangles, liteLeaves:lite.leaves, liteShare:share(lite),
  samples:lite.samples, covered:lite.covered, layers:(lite.samples/lite.covered).toFixed(2),
})));
