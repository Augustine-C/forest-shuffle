# Hand-painted forest rendering

Apply these guidelines to the game, practice forest and shared rendering code used by `client/src/guide/studio.ts`. Run commands from the repository root.

## From cards to views

- `ForestBoard.tsx` shares the current tree, view mode and camera bookmark between `ForestView` and `CardForest`. Preserve navigation across view changes and release the offscreen canvas. Keep `ForestMap` as the overhead navigator and `cardLayout.ts` responsible for wrapping and scaling the card table.
- `composition.ts` converts placed cards and previews into figures. Keep plot positions deterministic and figure IDs stable as the forest grows. Read `speciesIndex` for placed cards. Use `half` for previews, with left or top at index 0 and right or bottom at index 1. Support multiple residents in a legal shared slot.
- Resolve names through `keyOf` and position models using `client/src/data/atelier.json`. Apply host scale and yaw to attachment points and align the resident's contact point. Preserve readable sizes for small species. Check [Blender modeling](../../assets/blender.md) before changing the coordinate or rig contract.
- Keep hand, clearing, map, details and labels usable without shifting the camera unexpectedly. A preview must stay distinct from a committed play. Preserve the player's path back to card view on load or WebGL failure.

## Returning from another forest

[useForestBookmarks](../../../client/src/components/forest/useForestBookmarks.ts) keeps each seat's tree, camera mode and lens in memory for the current room and viewer. Switching forests releases the previous canvas. Its renderer saves the camera through the same ref the board remembered. The returned scene restores the lens when the tree, mode and aspect ratio still match. If the screen rotated, it frames the saved tree again at the new aspect ratio.

## Layout and scene updates

In [cardLayout.ts](../../../client/src/components/forest/cardLayout.ts), normal play balances columns by width so a changing payment prompt does not move the selected tree. Auto sizing keeps exposed cards large enough to tap and allows vertical scrolling. Overview tries every column count to fit the complete forest within the available width and height.

In 3D, **Map** or M opens the searchable map. **Overview** fits the grove above the measured hand and [plot strip](../../../client/src/components/forest/OverviewPlots.tsx). Short landscape screens move the dock to the right. A number or tree heading returns to ground level. With a split card selected, tapping a model brings that plot into the strip. Escape closes the current dialog before leaving overview.

Each plot shows its four directions and physical vacancy count. The count opens the full list, including shared positions. Gold spots use the same `available` callback as ground and card views, including legal stacking and practice replacements. `onPlace` updates the [turn draft](../turns.md#draft-and-submit) or plays immediately in practice. Payment and confirmation stay in the dock. The planting preview adds a separate plot without changing committed totals. Practice uses its own plant button. The map stays unavailable during planting.

## Arrange a hand between turns

While another seat plays, drag a hand card onto another card or focus it and press Shift with the left or right arrow. Tap, click or hold to read a card. A drag that starts while waiting remains a local reorder even when the turn changes before release. Escape cancels a drag.

[Hand order](../../../client/src/components/forest/useHandOrder.ts) keeps physical card IDs for the local room and seat while the game is open. The dock and hand inspector resolve this order against the latest hand. Removed cards disappear and newly drawn cards follow the retained cards. Rearranging never sends an action, changes the server order or creates a draft.

## Drag a hand card

[Card](../../../client/src/components/Card.tsx) captures the primary pointer on playable hand cards. Moving more than 9 CSS pixels starts [a drag](../../../client/src/components/forest/usePlayDrag.tsx) and cancels inspection. A stationary hold still opens details. Native image drag remains disabled. Tap and keyboard placement are independent alternatives.

The [overlay](../../../client/src/components/forest/DragOverlay.tsx) tracks the pointer outside the scene. Enabled gold targets expose their direction in `data-drop` and the zero-based plot in `data-tree` on the target or its parent. Edge scrolling moves the card table vertically and the overview strip horizontally. Trees use a separate planting area. Hit-test again on release because the camera or scroll position can change during the gesture.

A drag previews legal directions without changing the [turn draft](../turns.md#draft-and-submit). Recheck the card and position on release. A valid drop updates the current tree so leaving overview or switching views keeps the destination in sight. In a game the player still pays and confirms. Practice applies the play immediately. Escape, pointer cancellation, focus loss, an invalid destination or a new game snapshot discards the gesture.

## Scene implementation

For 3D, follow the figures from [composition.ts](../../../client/src/components/forest/composition.ts) into the [renderer](renderer.md). Opening a panel should preserve actor identity and camera position. The standalone guide uses the same models with its own camera and controls. When WebGL or a model fails, the guide and gallery show a portrait from the species artwork alongside the error.

## Verify changes

Run `npm run test:forest`. Extend `scripts/testForestModels.mjs`, `client/test/forestGeometry.mjs` or `scripts/testForestView.mjs` for regressions. Browser checks complement these assertions.

1. Open `/?practice=1` on desktop and a phone-sized touch viewport. The hand starts hidden. Use `H` to toggle practice controls without moving the camera. Check ground, floor, whole tree, canopy, close-ups, height, zoom and a full rotation through foreground trees.
2. Check selection and placement in a crowded forest, including shared slots and tiny species. Use `M` to visit another tree. Test both visible buttons, a full orbit in Overview, zoom and reset, then a return to the same split-card selection. Switch to cards and back, and verify recovery after a failed model load.
3. Open `/guide.html#RedFox` or the changed key. Compare angles, arrival, idle and reaction with the game. Check reduced motion and winter lighting where applicable.
4. For performance work, compare equivalent production builds at the same viewport, pixel ratio, scene and camera. Record draw calls, submitted triangles and frame or interaction timings. Identify emulation separately from real devices. See [rendering measurements](../../assets/reviews/README.md).
