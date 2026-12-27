# Hand-painted forest rendering

Apply these guidelines to the game, practice forest and shared rendering code used by `client/src/guide/studio.ts`. Run commands from the repository root.

## From cards to views

- `ForestBoard.tsx` shares the current tree, view mode and camera bookmark between `ForestView` and `CardForest`. Preserve navigation across view changes and release the offscreen canvas. Keep `ForestMap` as the overhead navigator and `cardLayout.ts` responsible for wrapping and scaling the card table.
- `composition.ts` converts placed cards and previews into figures. Keep plot positions deterministic and figure IDs stable as the forest grows. Read `speciesIndex` for placed cards. Use `half` for previews, with left or top at index 0 and right or bottom at index 1. Support multiple residents in a legal shared slot.
- Resolve names through `keyOf` and position models using `client/src/data/atelier.json`. Apply host scale and yaw to attachment points and align the resident's contact point. Preserve readable sizes for small species. Check [Blender modeling](../../../../scripts/forest/AGENTS.md) before changing the coordinate or rig contract.
- Keep hand, clearing, map, details and labels usable without shifting the camera unexpectedly. A preview must stay distinct from a committed play. Preserve the player's path back to card view on load or WebGL failure.

## Visibility and picking

- `visibility.ts` fades an intervening tree and all its residents together along the camera-to-focus segment. Protect the active plot and keep early-loading animals hidden until their support is visible. Check branches and attached residents throughout a full orbit.
- Keep picking consistent with visibility, preview status and close-up cutaway depth. `picking.ts` caches geometry bounds, transforms rays for rigid bone batches and handles blended joints separately. Preserve the nearest visible hit and the animated culling bounds in `motionBounds.ts`.
- Avoid rebuilding the scene, reskinning every triangle or reloading models when opening a description. Measure repeated clicks and hover on a populated forest if this path changes. Keep drag, pinch, click and double-tap distinct.

## Rendering cost and lifecycle

- `Scene.tsx` loads `renderer.ts` lazily. Reuse actors across updates, ignore stale asynchronous loads and invalidate frames on visible changes. Respect suspension and reduced motion. On abort, cancel frames, detach listeners and observers, and release per-view GPU resources.
- `models.ts` caches Meshopt-decoded GLBs by URL. Clone skeletons and isolate mutable materials and animation state. Keep shared geometry alive when releasing one actor. Check both the game and field guide after changing `paint.ts` or model loading.
- Use full models on the active desktop plot and lite models for nearby plots and mobile play. Preserve mobile pixel-ratio and shadow limits and the desktop-only `lens.ts` pass. Follow [asset management](../../../../assets/AGENTS.md) for distributed models and map crowns.
- Keep `terrain.ts` as the common height field for ground, rocks and plants. Maintain level plot centers and clear sightlines to small animals. Use seeded placement and instance batches in `landscape.ts` and `woodland.ts`. Update bounds after changing instances and include understory and canopies in distant culling.

## Verify changes

Run `npm run test:forest`. Extend `scripts/testForestModels.mjs`, `client/test/forestGeometry.mjs` or `scripts/testForestView.mjs` for regressions. Browser checks complement these assertions.

1. Open `/?practice=1` on desktop and a phone-sized touch viewport. Use `H` to toggle practice controls. Check ground, floor, whole tree, canopy, close-ups, height, zoom and a full rotation through foreground trees.
2. Check selection and placement in a crowded forest, including shared slots and tiny species. Use `M` to visit another tree. Switch to cards and back, and verify recovery after a failed model load.
3. Open `/guide.html#RedFox` or the changed key. Compare angles, arrival, idle and reaction with the game. Check reduced motion and winter lighting where applicable.
4. For performance work, compare equivalent production builds at the same viewport, pixel ratio, scene and camera. Record draw calls, submitted triangles and frame or interaction timings. Identify emulation separately from real devices. See [rendering measurements](../../../../docs/forest-rendering.md).
