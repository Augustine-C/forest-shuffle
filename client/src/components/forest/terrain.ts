import { PlaneGeometry } from 'three';
import type { Position } from './composition';

function smooth(t: number) {
  const u = Math.min(1,Math.max(0,t));
  return u*u*(3-2*u);
}

// The same height field seats distant trees, understory and boulders. Keep
// enough level ground for the widest stance, shared slots and their shadows.
export function relief(plots: Position[]) {
  return (x: number, z: number) => {
    let nearest = 196;
    for (const point of plots) {
      const dx = point[0]-x, dz = point[2]-z;
      nearest = Math.min(nearest, dx*dx+dz*dz);
    }
    if (nearest <= 3.48**2) return 0;
    const d = Math.sqrt(nearest);
    const bank = smooth((d-3.48)/2.1);
    const ridge = .5+.26*Math.sin(.34*x+.14*z)+.24*Math.cos(.42*z-.17*x);
    const fold = .5+.26*Math.sin(1.06*x+.33*z)+.24*Math.cos(.8*z-.59*x);
    return bank*(.036+.23*ridge+.085*fold) + smooth((d-5)/8)*(.22+1.19*ridge);
  };
}

export type Elevation = ReturnType<typeof relief>;

// World-aligned grid with most samples between neighboring trees. The outer
// rings disappear into fog. Rebuild only when moving to a different grove.
export function landform(x: number, z: number, height: Elevation) {
  const axis = [0];
  for (let i=1;i<=64;i++) {
    const d = i<=28 ? i/3 : i<=46 ? 28/3+(i-28)*2/3 : 64/3+(i-46)*2.5;
    axis.push(d);
    axis.unshift(-d);
  }
  // Extend the painted floor beyond the old eye-level fog cutoff. Only the
  // outer skirt needs to grow for the high, wide camera.
  for (const d of [75, 90, 116, 156, 220, 320, 480, 720]) {
    axis.push(d);
    axis.unshift(-d);
  }
  const geometry = new PlaneGeometry(1,1,axis.length-1,axis.length-1);
  const vertex = geometry.getAttribute('position');
  let index = 0;
  for (const v of axis) for (const u of axis) {
    const a = Math.round(x)+u, b = Math.round(z)+v;
    vertex.setXYZ(index++,a,height(a,b)-.004,b);
  }
  geometry.computeVertexNormals();
  return geometry;
}
