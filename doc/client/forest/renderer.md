# WebGL scene and performance

[Scene.tsx](../../../client/src/components/forest/Scene.tsx) owns the canvas. [renderer.ts](../../../client/src/components/forest/renderer.ts) reconciles actors by figure ID in `setFigures`. A change of plot may replace the model tier without changing the figure. A late response must still match the requested model before it is attached.

## Visibility and picking

- `visibility.ts` fades an intervening tree and all its residents together along the camera-to-focus segment. Protect the active plot and keep early-loading animals hidden until their support is visible. Check branches and attached residents throughout a full orbit.
- Keep picking consistent with visibility, preview status and close-up cutaway depth. `picking.ts` caches geometry bounds, transforms rays for rigid bone batches and handles blended joints separately. Preserve the nearest visible hit and the animated culling bounds in `motionBounds.ts`.
- Avoid rebuilding the scene, reskinning every triangle or reloading models when opening a description. Measure repeated clicks and hover on a populated forest if this path changes. Keep drag, pinch, click and double-tap distinct.

## 3D overview

- `View.overview` is temporary and keeps the ground camera bookmark. [The framing helper](../../../client/src/components/forest/overview.ts) fits cylinders around the plots to the perspective frustum. Use the measured marker rectangle for the safe area. Refit after rotation and resize, and keep manual zoom relative to the fit.
- Load distant plots at the lite tier and bypass foreground fading while high up. Keep unloaded hosts and their residents hidden together. Extend the floor, depth range and shadow coverage with the camera, keeping the lens depth uniforms in sync. Release distant actors after descending.
- A stationary overview stops requesting frames. Wake it on new input, model completion and layout changes. Check [projection tests](../../../scripts/testOverview.mjs) and [browser navigation](../../../client/e2e/overview.spec.ts) when changing this path.

## Rendering cost and lifecycle

- `Scene.tsx` loads `renderer.ts` lazily. Reuse actors across updates, ignore stale asynchronous loads and invalidate frames on visible changes. Respect suspension and reduced motion. On abort, cancel frames, detach listeners and observers, and release per-view GPU resources.
- `models.ts` caches Meshopt-decoded GLBs by URL. Clone skeletons and isolate mutable materials and animation state. Keep shared geometry alive when releasing one actor. Check both the game and field guide after changing `paint.ts` or model loading.
- Use full models on the active desktop plot and lite models for nearby plots and mobile play. Preserve mobile pixel-ratio and shadow limits and the desktop-only `lens.ts` pass. Follow [asset management](../../assets/README.md) for distributed models and map crowns.
- Keep `terrain.ts` as the common height field for ground, rocks and plants. Maintain level plot centers and clear sightlines to small animals. Use seeded placement and instance batches in `landscape.ts` and `woodland.ts`. Update bounds after changing instances and include understory and canopies in distant culling.

## Materials and lighting

Blender supplies the silhouettes, UVs and vertex colors. The game and field guide share surface brushwork in `paint.ts`. The game adds terrain, atmospheric lighting and fog. On desktop `lens.ts` adds contact shading and depth of field. Mobile uses smaller shadows and skips this pass.

Use the [view checks](README.md#verify-changes) to reproduce camera, picking and performance issues. Compare against the [recorded measurement method](../../assets/reviews/README.md) using the same scene and device settings.
