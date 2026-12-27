# Hand-painted forest rendering

Apply these guidelines to the game, practice forest and shared rendering code used by `client/src/guide/studio.ts`. Run commands from the repository root.

## From cards to views

- `ForestBoard.tsx` shares the current tree, view mode and camera bookmark between `ForestView` and `CardForest`. Preserve navigation across view changes and release the offscreen canvas. Keep `ForestMap` as the overhead navigator and `cardLayout.ts` responsible for wrapping and scaling the card table.
- `composition.ts` converts placed cards and previews into figures. Keep plot positions deterministic and figure IDs stable as the forest grows. Read `speciesIndex` for placed cards. Use `half` for previews, with left or top at index 0 and right or bottom at index 1. Support multiple residents in a legal shared slot.
- Resolve names through `keyOf` and position models using `client/src/data/atelier.json`. Apply host scale and yaw to attachment points and align the resident's contact point. Preserve readable sizes for small species. Check [Blender modeling](../../assets/blender.md) before changing the coordinate or rig contract.
- Keep hand, clearing, map, details and labels usable without shifting the camera unexpectedly. A preview must stay distinct from a committed play. Preserve the player's path back to card view on load or WebGL failure.

## Layout and scene updates

In [cardLayout.ts](../../../client/src/components/forest/cardLayout.ts), normal play balances columns by width so a changing payment prompt does not move the selected tree. Auto sizing keeps exposed cards large enough to tap and allows vertical scrolling. Overview tries every column count to fit the complete forest within the available width and height.

In 3D, **Map** or M opens the searchable map. **Overview** temporarily hides the dock and shows the entire 3D grove. Both controls require a planted tree and disappear while previewing a new tree. Gold numbers indicate eligible plots for a selected split card. Clicking a number, tree or resident returns to ground level without committing the preview. Escape or the overview toggle restores the previous viewpoint.

For 3D, follow the figures from [composition.ts](../../../client/src/components/forest/composition.ts) into the [renderer](renderer.md). Opening a panel should preserve actor identity and camera position. The standalone guide uses the same models with its own camera and controls. When WebGL or a model fails, the guide and gallery show a portrait from the species artwork alongside the error.

## Verify changes

Run `npm run test:forest`. Extend `scripts/testForestModels.mjs`, `client/test/forestGeometry.mjs` or `scripts/testForestView.mjs` for regressions. Browser checks complement these assertions.

1. Open `/?practice=1` on desktop and a phone-sized touch viewport. The hand starts hidden. Use `H` to toggle practice controls without moving the camera. Check ground, floor, whole tree, canopy, close-ups, height, zoom and a full rotation through foreground trees.
2. Check selection and placement in a crowded forest, including shared slots and tiny species. Use `M` to visit another tree. Test both visible buttons, a full orbit in Overview, zoom and reset, then a return to the same split-card selection. Switch to cards and back, and verify recovery after a failed model load.
3. Open `/guide.html#RedFox` or the changed key. Compare angles, arrival, idle and reaction with the game. Check reduced motion and winter lighting where applicable.
4. For performance work, compare equivalent production builds at the same viewport, pixel ratio, scene and camera. Record draw calls, submitted triangles and frame or interaction timings. Identify emulation separately from real devices. See [rendering measurements](../../assets/reviews/README.md).
