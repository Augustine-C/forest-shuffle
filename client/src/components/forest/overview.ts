import { heightOf, type Figure, type Position } from './composition.ts';

// The renderer centers the safe HUD rectangle using setViewOffset. Its width
// and height here are fractions of the entire canvas, before that offset.
export function fitOverview(
  figures: readonly Figure[], yaw: number, pitch: number, fov: number,
  aspect: number, widthFraction: number, heightFraction: number,
): { aim: Position; radius: number } {
  const fraction = (n: number) => Number.isFinite(n) ? Math.max(.01, Math.min(1, n)) : 1;
  const tangent = Math.tan((fov > 0 && fov < 180 ? fov : 48) * Math.PI / 360);
  const horizontal = tangent * (aspect > 0 && Number.isFinite(aspect) ? aspect : 1) * fraction(widthFraction);
  const vertical = tangent * fraction(heightFraction);
  if (!Number.isFinite(yaw)) yaw = 0;
  if (!Number.isFinite(pitch)) pitch = 1.05;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const down = Math.sin(pitch), forward = Math.cos(pitch);

  // A cylinder around each plot covers the widest full/lite crown (0.57
  // times the model scale) and leaves space around small shrubs and saplings.
  // A frustum side constrains eye depth >= point depth + lateral offset / slope.
  // Maximize this over a cylinder by projecting its radial and vertical spans.
  const sideSpan = Math.hypot(1 / horizontal, forward);
  const topSpan = Math.abs(forward - down / vertical);
  const bottomSpan = Math.abs(forward + down / vertical);
  let left = -Infinity, right = -Infinity, top = -Infinity, bottom = -Infinity;
  let near = -Infinity, far = Infinity;
  for (const tree of figures) {
    if (tree.slot) continue;
    const [x, y, z] = tree.at;
    const r = Math.max(2.6, tree.size * .59);
    const h = heightOf(tree) * .5;
    const across = c * x - s * z;
    const along = s * x + c * z;
    const depth = forward * along + down * (y + h);
    const up = forward * (y + h) - down * along;
    const side = depth + r * sideSpan + h * Math.abs(down);
    left = Math.max(left, side - across / horizontal);
    right = Math.max(right, side + across / horizontal);
    top = Math.max(top, depth + up / vertical + r * topSpan + h * Math.abs(down + forward / vertical));
    bottom = Math.max(bottom, depth - up / vertical + r * bottomSpan + h * Math.abs(down - forward / vertical));
    near = Math.max(near, depth);
    far = Math.min(far, depth);
  }
  if (near === -Infinity) return { aim: [0, 0, 0], radius: 10 };

  // Balance each opposing pair of planes. The tighter pair sets the minimum
  // eye distance. Convert the centered target back to world space for lookAt.
  const across = (right - left) * horizontal * .5;
  const up = (top - bottom) * vertical * .5;
  const depth = (near + far) * .5;
  const along = forward * depth - down * up;
  return {
    aim: [c * across + s * along, forward * up + down * depth, c * along - s * across],
    radius: Math.max(left + right, top + bottom) * .5 - depth,
  };
}
