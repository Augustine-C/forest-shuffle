import type { SkinnedMesh } from 'three';

// gltfpack supplies local extrema in the same quantized space as the skin.
// Keep a small envelope for wingbeats and head turns. Three tests it against
// the view and shadow cameras independently, without skinning on the CPU.
export function setMotionBounds(mesh: SkinnedMesh) {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  mesh.boundingSphere = mesh.geometry.boundingSphere!.clone();
  mesh.boundingSphere.radius *= 1.15;
}
