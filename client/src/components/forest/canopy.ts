import { BufferAttribute, BufferGeometry, type Mesh } from 'three';

interface Canopy {
  geometry?: BufferGeometry;
}

const overhead = new WeakMap<BufferGeometry, Canopy>();

// Keep nearby triangles together on the indexed GLBs. The distant grove
// already has independent flat-shaded faces with no shared vertices.
function crownFirst(source: BufferGeometry): BufferGeometry {
  const position = source.getAttribute('position');
  const indices = source.index?.array;
  const count = indices?.length ?? position.count;
  const stride = indices ? 128*3 : 3;
  const blocks: { start:number; end:number; height:number }[] = [];
  for (let start=0;start<count;start+=stride) {
    const end = Math.min(start+stride,count);
    let height = 0;
    for (let i=start;i<end;i++) height += position.getY(indices ? indices[i] : i);
    blocks.push({ start, end, height:height/(end-start) });
  }
  blocks.sort((a,b)=>b.height-a.height);

  const order = position.count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let next = 0;
  for (const { start, end } of blocks) {
    if (indices) order.set(indices.subarray(start,end),next);
    else for (let i=start;i<end;i++) order[next+i-start] = i;
    next += end-start;
  }

  // Only the index buffer differs. The original is still used by the
  // picker, guide, previews and other actors at ground level.
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(order,1));
  for (const [name,attribute] of Object.entries(source.attributes)) geometry.setAttribute(name,attribute);
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  return geometry;
}

// Share one job per decoded model, including while it is pending. Never
// hold up an orbit or wake a stationary view just to change the draw order.
function prepare(source: BufferGeometry): Canopy {
  const cached = overhead.get(source);
  if (cached) return cached;
  const entry: Canopy = {};
  overhead.set(source,entry);
  const build = () => { entry.geometry = crownFirst(source); };
  const idle = typeof requestIdleCallback === 'function';
  const job = idle ? requestIdleCallback(build) : setTimeout(build,0);
  function dispose() {
    source.removeEventListener('dispose',dispose);
    overhead.delete(source);
    if (entry.geometry) entry.geometry.dispose();
    else if (idle) cancelIdleCallback(job);
    else clearTimeout(job);
  }
  source.addEventListener('dispose',dispose);
  return entry;
}

export function canopyOrder(mesh: Mesh) {
  const original = mesh.geometry;
  const top = prepare(original);
  // Looking up into the crown reverses the useful order. Leave a dead
  // band between the two angles so small camera motions don't toggle it.
  return (pitch: number) => {
    if (pitch >= .4 && top.geometry) mesh.geometry = top.geometry;
    else if (pitch <= .3) mesh.geometry = original;
  };
}
