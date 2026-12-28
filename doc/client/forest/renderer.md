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
- The camera follows the available screen rectangle. The overview shadow camera follows the plot bounds, so orbiting and zooming reuse its depth map. Changing the layout, installing a model, moving the light or hiding a caster invalidates that map. Keep arrivals and reactions at frame rate. Slow idle movement refreshes shadows at about 30 Hz on a 60 Hz display.

## Rendering cost and lifecycle

- `Scene.tsx` loads `renderer.ts` lazily. Reuse actors across updates, ignore stale asynchronous loads and invalidate frames on visible changes. Respect suspension and reduced motion. On abort, cancel frames, detach listeners and observers, and release per-view GPU resources.
- `models.ts` caches Meshopt-decoded GLBs by URL. Clone skeletons and isolate mutable materials and animation state. Keep shared geometry alive when releasing one actor. Check both the game and field guide after changing `paint.ts` or model loading.
- Use full models on the active desktop plot and lite models for nearby plots and mobile play. Preserve mobile pixel-ratio and shadow limits and the desktop-only `lens.ts` pass. Follow [asset management](../../assets/README.md) for distributed models and map crowns.
- Keep `terrain.ts` as the common height field for ground, rocks and plants. Maintain level plot centers and clear sightlines to small animals. Use seeded placement and instance batches in `landscape.ts` and `woodland.ts`. Update bounds after changing instances and include understory and canopies in distant culling.
- [Foliage culling](../../../client/src/components/forest/foliage.ts) snapshots the complete seeded grass layout after placement. Compact matrices and colors together on camera updates. Only cull non-casters this way because offscreen rocks and models can still cast visible shadows. Keep the brush texture and distant branches deterministic.
- A change in available slots can update the HTML labels without a new 3D frame. Keep the geometry comparison in `sameLayout` current when adding figure properties. Read badge sizes before writing transforms. Empty plots and reduced-motion scenes wake on input or content changes, including a return from the map.

## Materials and lighting

Blender supplies the silhouettes, UVs and vertex colors. The game and field guide share surface brushwork in `paint.ts`. Check both paths after upgrading Three.js, including the single-joint shortcut in the skinning shader. The game draws the sky at the far plane after opaque scenery. On desktop `lens.ts` multisamples the scene and adds contact shading and depth of field. Mobile uses smaller shadows, skips this pass and multisamples the canvas directly.

Use the [view checks](README.md#verify-changes) to reproduce camera, picking and performance issues. Compare against the [recorded measurement method](../../assets/reviews/README.md) using the same scene and device settings.

## Measure a build

After `npm run build`, run `node client/test/forestPerformance.mjs` from the root. The [probe](../../../client/test/forestPerformance.mjs) serves the local production build over loopback. It uses installed Chrome on macOS and Playwright Chromium elsewhere. Pass an absolute path to a previous client build to report the baseline without enforcing the new cache checks.

The probe rotates the five-tree practice scene for 54 steps per camera in reduced motion at device pixel ratio 1. It reports mean triangles and draw calls per input, shadow draws, extra draws after stopping and frame interval percentiles in milliseconds. Record the reported GPU. Frame intervals include display scheduling, and the touch viewport still runs on the same computer. Verify animation, placement and winter separately.
