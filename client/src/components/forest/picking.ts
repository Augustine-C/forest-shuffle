import { Box3, Matrix4, Ray, Sphere, Vector3, type BufferGeometry, type SkinnedMesh } from 'three';

// Each batch records the original index range [start,end) and the two
// corners of its bind-pose box. One outer box covers 16 consecutive batches.
const batchSize = 32 * 3;
const stride = 8;
const groupSize = 16 * stride;

interface BoneBatches {
  groups: Box3[];
  ranges: number[];
}

interface PickIndex {
  rigid: Map<number, BoneBatches>;
  joints: number[];
}

const cache = new WeakMap<BufferGeometry, PickIndex>();

// GLBs are indexed in spatially coherent runs. Keep their original topology
// and share the bind-pose bounds across every instance of a species.
function buildIndex(geometry: BufferGeometry): PickIndex {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const indices = geometry.index!.array;
  const rigid = new Map<number, BoneBatches>();
  const joints: number[] = [];
  const point = new Vector3(), box = new Box3();
  // Read each vertex's normalized weight once, even when many faces share
  // it. A negative entry always takes the fully skinned path.
  const bones = new Int32Array(position.count);
  for (let i = 0; i < bones.length; i++) bones[i] = skinWeight.getX(i) === 1 ? skinIndex.getX(i) : -1;
  const seen = new Uint32Array(position.count);
  let start = 0;
  while (start < indices.length) {
    const bone = bones[indices[start]];
    if (bone < 0 || bone !== bones[indices[start+1]] || bone !== bones[indices[start+2]]) {
      joints.push(start);
      start += 3;
      continue;
    }
    const limit = Math.min(indices.length, start + batchSize);
    let end = start + 3;
    while (end < limit && bones[indices[end]] === bone &&
        bones[indices[end+1]] === bone && bones[indices[end+2]] === bone) end += 3;
    box.makeEmpty();
    for (let i = start; i < end; i++) {
      const vertex = indices[i];
      // The exclusive end is unique to this batch and never zero.
      if (seen[vertex] === end) continue;
      seen[vertex] = end;
      box.expandByPoint(point.fromBufferAttribute(position, vertex));
    }
    let batches = rigid.get(bone);
    if (!batches) {
      batches = { groups: [], ranges: [] };
      rigid.set(bone, batches);
    }
    const { groups, ranges } = batches;
    if (ranges.length % groupSize === 0) groups.push(new Box3());
    groups[groups.length - 1].union(box);
    ranges.push(start, end, box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z);
    start = end;
  }
  return { rigid, joints };
}

export function createPicker(mesh: SkinnedMesh) {
  const { geometry, skeleton } = mesh;
  const index = cache.get(geometry) ?? buildIndex(geometry);
  cache.set(geometry, index);
  const indices = geometry.index!.array;
  const position = geometry.attributes.position;
  const sphere = new Sphere(), localRay = new Ray(), bounds = new Box3();
  const transform = new Matrix4(), inverse = new Matrix4();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), point = new Vector3();

  // Test the same double-sided triangles as the material. Return only the
  // nearest visible distance, without computing UVs, normals or a hit list.
  return (ray: Ray, near: number) => {
    if (mesh.boundingSphere && !ray.intersectsSphere(sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld))) {
      return Infinity;
    }
    let nearest = Infinity;
    for (const [bone, { groups, ranges }] of index.rigid) {
      // In attached skins the mesh world matrix cancels bindMatrixInverse.
      // Moving one ray into bone space avoids reskinning every triangle.
      transform.multiplyMatrices(skeleton.bones[bone].matrixWorld, skeleton.boneInverses[bone]).multiply(mesh.bindMatrix);
      localRay.copy(ray).applyMatrix4(inverse.copy(transform).invert());
      for (let group = 0; group < groups.length; group++) {
        if (!localRay.intersectsBox(groups[group])) continue;
        const limit = Math.min(ranges.length, (group + 1) * groupSize);
        for (let k = group * groupSize; k < limit; k += stride) {
          bounds.min.fromArray(ranges, k + 2);
          bounds.max.fromArray(ranges, k + 5);
          if (!localRay.intersectsBox(bounds)) continue;
          for (let i = ranges[k]; i < ranges[k + 1]; i += 3) {
            a.fromBufferAttribute(position, indices[i]);
            b.fromBufferAttribute(position, indices[i + 1]);
            c.fromBufferAttribute(position, indices[i + 2]);
            if (!localRay.intersectTriangle(a, b, c, false, point)) continue;
            const distance = point.applyMatrix4(transform).distanceTo(ray.origin);
            if (distance >= near && distance < nearest) nearest = distance;
          }
        }
      }
    }
    // Faces spanning multiple bones really do deform at the joints.
    if (index.joints.length) {
      localRay.copy(ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      for (const i of index.joints) {
        mesh.getVertexPosition(indices[i], a);
        mesh.getVertexPosition(indices[i + 1], b);
        mesh.getVertexPosition(indices[i + 2], c);
        if (!localRay.intersectTriangle(a, b, c, false, point)) continue;
        const distance = point.applyMatrix4(mesh.matrixWorld).distanceTo(ray.origin);
        if (distance >= near && distance < nearest) nearest = distance;
      }
    }
    return nearest;
  };
}
