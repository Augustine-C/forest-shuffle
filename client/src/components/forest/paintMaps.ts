import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { bakePaint, brushSize, grainSize } from './brush.ts';

function tile(size: number) {
  const texture = new DataTexture(null,size,size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

export const brushMap = tile(brushSize);
export const grainMap = tile(grainSize);

async function pixels() {
  try {
    const worker = new Worker(new URL('./paint.worker.ts', import.meta.url), { type:'module' });
    let timer: number;
    return await new Promise<ReturnType<typeof bakePaint>>((resolve,reject) => {
      worker.onmessage = event => resolve(event.data);
      worker.onerror = event => {
        event.preventDefault();
        reject(event);
      };
      worker.onmessageerror = reject;
      timer = window.setTimeout(reject,3000);
    }).finally(() => {
      clearTimeout(timer);
      worker.terminate();
    });
  } catch {
    // Some embedded browsers and content policies block module workers.
    return bakePaint();
  }
}

// Share one bake across overlapping views, including Strict Mode remounts.
// The texture objects can be bound to shaders while the worker is running.
let ready: Promise<void> | undefined;
export function preparePaint() {
  return ready ??= pixels().then(({ brush, grain }) => {
    brushMap.image.data = brush;
    grainMap.image.data = grain;
    brushMap.needsUpdate = grainMap.needsUpdate = true;
  });
}
