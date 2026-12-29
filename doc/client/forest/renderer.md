# WebGL scene and performance

[Scene.tsx](../../../client/src/components/forest/Scene.tsx) owns the canvas. [renderer.ts](../../../client/src/components/forest/renderer.ts) reconciles actors by figure ID in `setFigures`. A change of plot may replace the model tier without changing the figure. A late response must still match the requested model before it is attached.

## Visibility and picking

- `visibility.ts` fades an intervening tree and all its residents together along the camera-to-focus segment. Protect the active plot and keep early-loading animals hidden until their support is visible. Check branches and attached residents throughout a full orbit.
- Keep picking consistent with visibility, preview status and close-up cutaway depth. `picking.ts` caches two levels of bounds over contiguous rigid triangles and transforms each ray once per bone. Triangles with mixed influences still use the current animated vertices. Preserve the nearest visible hit and the animated culling bounds in `motionBounds.ts`.
- Avoid rebuilding the scene, reskinning every triangle or reloading models when opening a description. Measure repeated clicks and hover on a populated forest if this path changes. Keep drag, pinch, click and double-tap distinct.

## 3D overview

- `View.overview` is temporary and keeps the ground camera bookmark. [The framing helper](../../../client/src/components/forest/overview.ts) fits cylinders around the plots to the perspective frustum. Use the measured marker rectangle for the safe area. Refit after rotation and resize, and keep manual zoom relative to the fit.
- Load distant plots at the lite tier and bypass foreground fading while high up. Keep unloaded hosts and their residents hidden together. Extend the floor, depth range and shadow coverage with the camera, keeping the lens depth uniforms in sync. Release distant actors after descending.
- A stationary overview stops requesting frames. Wake it on new input, model completion and layout changes. Check [projection tests](../../../scripts/testOverview.mjs) and [browser navigation](../../../client/e2e/overview.spec.ts) when changing this path.
- The camera follows the available screen rectangle. The overview shadow camera follows the plot bounds, so orbiting and zooming reuse its depth map. Changing the layout, installing a model, moving the light or hiding a caster invalidates that map. Keep arrivals and reactions at frame rate. Slow idle movement refreshes shadows at about 30 Hz on a 60 Hz display.

## Rendering cost and lifecycle

- `Scene.tsx` loads `renderer.ts` lazily. Mount the controls during preparation so the camera can measure them. Keep targets hidden until projected, and show the loading notice until the first frame. Respect suspension and reduced motion. On abort, cancel frames, detach listeners and observers, and release per-view GPU resources.
- `models.ts` caches Meshopt-decoded GLBs by URL. Each actor owns its material and reuses it across full and lite rigs of the same species. Both tiers must have one skinned mesh and matching materials. Dispose of the old rig on replacement and keep shared geometry alive.
- A resting rig reuses its bone texture until the figure or pose changes. Only clear its dirty flag when Three updates the skeleton, since the rig might be culled for several frames. Keep the final update when an animation stops. Foot contacts follow placement, visibility, arrivals and reactions. Idle bone motion leaves the contact positions fixed.
- Use full models on the active desktop plot and lite models for nearby plots and mobile play. Preserve mobile pixel-ratio and shadow limits and the desktop-only `lens.ts` pass. Follow [asset management](../../assets/README.md) for distributed models and map crowns.
- [Canopy draw order and GPU measurements](canopy.md) cover the extra index buffer used for elevated views. Keep the original indices for picking, ground views and translucent previews. Test both tree tiers and the instanced woodland before changing the pitch thresholds.
- Keep `terrain.ts` as the common height field for ground, rocks and plants. Maintain level plot centers and clear sightlines to small animals. Use seeded placement and instance batches in `landscape.ts` and `woodland.ts`. Update bounds after changing instances and include understory and canopies in distant culling.
- [Foliage culling](../../../client/src/components/forest/foliage.ts) snapshots the complete seeded grass layout after placement. Compact matrices and colors together on camera updates. Only cull non-casters this way because offscreen rocks and models can still cast visible shadows. Keep the brush texture and distant branches deterministic.
- A change in available slots can update the HTML labels without a new 3D frame. Keep the geometry comparison in `sameLayout` current when adding figure properties. Read badge sizes before writing transforms. Empty plots and reduced-motion scenes wake on input or content changes, including a return from the map.

## Materials and lighting

Blender supplies the silhouettes, UVs and vertex colors. The game and field guide share surface brushwork in `paint.ts`. Both await `preparePaint()` from [paintMaps.ts](../../../client/src/components/forest/paintMaps.ts). One worker bakes the two deterministic textures while models load. If the worker fails or times out, the same functions run locally. Check both views after changing the brushwork or upgrading Three.js.

Keep species differences such as leaf margins and coat strokes in uniforms when they can share a shader. The game precompiles the first scene against its actual color target. On desktop `lens.ts` multisamples the scene and adds contact shading and depth of field. Mobile uses smaller shadows, skips this pass and multisamples the canvas directly. Keep the single-joint skinning shortcut and the sky pass after opaque scenery.

Use the [view checks](README.md#verify-changes) to reproduce camera, picking and performance issues. Compare against the [recorded measurement method](../../assets/reviews/README.md) using the same scene and device settings.

## Measure a build

After `npm run build`, run `node client/test/forestPerformance.mjs` from the root. The [probe](../../../client/test/forestPerformance.mjs) serves the local production build over loopback. It uses installed Chrome on macOS and Playwright Chromium elsewhere. Pass an absolute path to a previous client build to report the baseline without enforcing the new cache checks.

The probe rotates the five-tree practice scene for 54 steps per camera in reduced motion at device pixel ratio 1. It reports mean triangles, draws, shadow draws and bone uploads per input, extra draws after stopping and frame interval percentiles in milliseconds. It then restores motion and alternates between two trees eight times. The first bone upload time is relative to navigation. The last six switches check for redundant program links.

Record the reported GPU. Frame intervals include display scheduling, and the touch viewport still runs on the same computer. Verify placement, winter, animation transitions and worker fallback separately.

## Watching a placement

[Game](../../../client/src/components/Game.tsx) follows the author of the current public action, even when the active seat already changed. [follow.ts](../../../client/src/components/forest/follow.ts) temporarily hides queued placements from the displayed forest only. A paid card waits for the last payment flight before the model enters. It resolves the one-based tree number, public card ID and side against that forest. Saplings use their public tree ID. The card view highlights the destination and leaves manual close-ups and searches alone.

In 3D, the placement sequence arms the existing arrival rig even if the scene has just mounted. The renderer waits for the supporting tree, frames the landing and uses the ordinary habitat fade and close-up depth cutaway. The marker keeps the plot and side readable while the model loads. A map, manual inspection or overview keeps navigation under player control. An inactive scene, an old snapshot or reduced motion cannot start a new replay. The card animation and the skip control work independently of WebGL readiness.
