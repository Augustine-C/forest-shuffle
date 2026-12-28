import { Box3, Frustum, Matrix4, type BufferAttribute, type Camera, type InstancedMesh } from 'three';

// The grass batches receive shadows but never cast them. Keep the full seeded
// layout on the CPU and submit only patches that can appear in the camera.
export function foliageCulling(meshes: InstancedMesh[]) {
  const frustum = new Frustum(), matrix = new Matrix4();
  const batches = meshes.map(mesh => {
    mesh.geometry.computeBoundingBox();
    const bounds: Box3[] = [];
    const matrices = mesh.instanceMatrix.clone();
    let colors: BufferAttribute | undefined;
    const source = new Uint16Array(matrices.count);
    let total = 0;
    function capture() {
      total = mesh.count;
      matrices.copyArray(mesh.instanceMatrix.array);
      if (mesh.instanceColor) {
        colors ??= mesh.instanceColor.clone();
        colors.copyArray(mesh.instanceColor.array);
      }
      for (let i=0;i<total;i++) {
        source[i] = i;
        mesh.getMatrixAt(i,matrix);
        bounds[i] ??= new Box3();
        bounds[i].copy(mesh.geometry.boundingBox!).applyMatrix4(matrix);
      }
    }
    function update() {
      let changed = false, n = 0;
      for (let i=0;i<total;i++) {
        if (!frustum.intersectsBox(bounds[i])) continue;
        if (source[n] !== i) {
          source[n] = i;
          mesh.instanceMatrix.copyAt(n,matrices,i);
          if (colors) mesh.instanceColor!.copyAt(n,colors,i);
          changed = true;
        }
        n++;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      // The bounding sphere of the complete layout encloses every subset.
      if (changed) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    return { capture, update };
  });
  return {
    capture() {
      for (const batch of batches) batch.capture();
    },
    update(camera: Camera) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for (const batch of batches) batch.update();
    }
  };
}
