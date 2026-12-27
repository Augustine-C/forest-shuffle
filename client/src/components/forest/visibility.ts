import { heightOf, type Figure } from './composition.ts';
import type { Actor } from './models';

type Point = { x: number; y: number; z: number };

// Fade a whole neighboring habitat as it enters the sightline. Use the
// finite segment so a tree behind the camera or subject doesn't pop out.
function coverage(tree: Figure, eye: Point, focus: Point) {
  const dx = eye.x - focus.x, dy = eye.y - focus.y, dz = eye.z - focus.z;
  const x = tree.at[0] - focus.x, y = tree.at[1] + heightOf(tree) * .46 - focus.y;
  const z = tree.at[2] - focus.z;
  const along = (x * dx + y * dy + z * dz) / Math.max(.0001, dx * dx + dy * dy + dz * dz);
  const t = Math.max(0, Math.min(1, along));
  const distance = Math.hypot(x - dx * t, y - dy * t, z - dz * t);
  const inner = tree.size * .43 + .32;
  const fade = Math.max(0, Math.min(1, (distance - inner) / (tree.size * .22)));
  return fade * fade * (3 - 2 * fade);
}

export function updateHabitats(
  visibility: Map<number, number>,
  actors: Iterable<Actor>,
  index: number, eye: Point, focus: Point, overview = false,
) {
  visibility.clear();
  for (const { figure, visual, root } of actors) {
    if (figure.slot || figure.treeIndex === undefined || !root.visible || !visual) continue;
    visibility.set(figure.treeIndex, overview || figure.treeIndex === index ? 1 : coverage(figure, eye, focus));
  }
}

export function figureVisibility(figure: Figure, visibility: Map<number, number>) {
  // An animal can finish loading before the branch that supports it.
  const alpha = figure.treeIndex === undefined ? 1 : visibility.get(figure.treeIndex) ?? 0;
  return figure.ghost ? alpha * .64 : alpha;
}
