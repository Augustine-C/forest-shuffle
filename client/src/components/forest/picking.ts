import { Box3, Matrix4, Ray, Sphere, Vector3, type BufferGeometry, type SkinnedMesh } from 'three';

interface Batch {
  start: number;
  end: number;
  bounds: Box3;
}

interface PickIndex {
  rigid: Map<number, Batch[]>;
  joints: number[];
}

const cache = new WeakMap<BufferGeometry, PickIndex>();

// GLBs are indexed in spatially coherent runs. Keep their original topology
// and share the bind-pose bounds across every instance of a species.
function buildIndex(geometry: BufferGeometry): PickIndex {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const indices = geometry.index!.array;
  const rigid = new Map<number, Batch[]>();
  const joints: number[] = [];
  const point = new Vector3();
  let batch: Batch | undefined;
  let previous = -1;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const bone = skinIndex.getX(a);
    if (bone !== skinIndex.getX(b) || bone !== skinIndex.getX(c) ||
        skinWeight.getX(a) !== 1 || skinWeight.getX(b) !== 1 || skinWeight.getX(c) !== 1) {
      joints.push(i);
      continue;
    }
    if (!batch || previous !== bone || batch.end !== i || i - batch.start >= 48 * 3) {
      batch = { start: i, end: i, bounds: new Box3() };
      if (!rigid.has(bone)) rigid.set(bone, []);
      rigid.get(bone)!.push(batch);
      previous = bone;
    }
    batch.end += 3;
    for (let j = i; j < i + 3; j++) batch.bounds.expandByPoint(point.fromBufferAttribute(position, indices[j]));
  }
  return { rigid, joints };
}

export function createPicker(mesh: SkinnedMesh) {
  const { geometry, skeleton } = mesh;
  const index = cache.get(geometry) ?? buildIndex(geometry);
  cache.set(geometry, index);
  const indices = geometry.index!.array;
  const position = geometry.attributes.position;
  const sphere = new Sphere(), localRay = new Ray();
  const transform = new Matrix4(), inverse = new Matrix4();
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), point = new Vector3();

  // Test the same double-sided triangles as the material. Return only the
  // nearest visible distance, without computing UVs, normals or a hit list.
  return (ray: Ray, near: number) => {
    if (mesh.boundingSphere && !ray.intersectsSphere(sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld))) {
      return Infinity;
    }
    let nearest = Infinity;
    for (const [bone, batches] of index.rigid) {
      // In attached skins the mesh world matrix cancels bindMatrixInverse.
      // Moving one ray into bone space avoids reskinning every triangle.
      transform.multiplyMatrices(skeleton.bones[bone].matrixWorld, skeleton.boneInverses[bone]).multiply(mesh.bindMatrix);
      localRay.copy(ray).applyMatrix4(inverse.copy(transform).invert());
      for (const batch of batches) {
        if (!localRay.intersectsBox(batch.bounds)) continue;
        for (let i = batch.start; i < batch.end; i += 3) {
          a.fromBufferAttribute(position, indices[i]);
          b.fromBufferAttribute(position, indices[i + 1]);
          c.fromBufferAttribute(position, indices[i + 2]);
          if (!localRay.intersectTriangle(a, b, c, false, point)) continue;
          const distance = point.applyMatrix4(transform).distanceTo(ray.origin);
          if (distance >= near && distance < nearest) nearest = distance;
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
