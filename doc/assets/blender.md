# Blender modeling and export

Use Blender 5.3.1 and run commands from the repository root. Run `npm run setup` for the client’s `gltfpack` executable. Follow [Git LFS instructions](README.md#fetch-only-the-sources-you-need) to fetch just the editable sources needed for the change.

## Choose the source

- For an existing model, start with `assets/atelier/<group>/<Key>.blend`. This file contains manual edits. `export.py` reads it through `forest_sources.py`. Changes to a builder alone do not affect the game.
- Use case-sensitive keys from `server/src/game/data/speciesData.json` plus `Sapling`. `forest_sources.relative_path` chooses the group. Use `ONLY` with comma-separated keys to limit a run.
- For a procedural starting point, find the species builder in `templates.py`. Reuse `shapes.py` for geometry, vertex colors and pivots, `rig.py` for bones and actions, and the relevant `atelier_*.py` for species features.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
ONLY=RedFox "$BLENDER" --background --factory-startup --python-exit-code 1 --python scripts/forest/templates.py
```

The template lands in `generated/atelier/animals/RedFox.blend`. Compare it with the edited source. Merge intended changes in Blender or explicitly promote a reviewed replacement before exporting. Blindly copying the generated directory would discard hand edits.

## Model and animation contract

- Compare silhouettes and markings against the card and [species reviews](reviews/README.md). Shape distinctive anatomy, fur clumps, layered plumage, irregular crowns, branching and root flares in geometry. Leave fine brushwork and lighting to the shared browser shaders. Check small species at normal playing distance.
- Preserve one indexed skinned mesh named `<Key>` parented to `<Key>Rig`. Keep the local base at Z = 0 and apply edits in mesh space. Preserve normals, normalized weights, the `body` bone and species-specific joints expected by [model tests](../../scripts/testForestModels.mjs).
- Keep the active `Color` vertex attribute and the material name selected in `templates.py`. Flora use `Leaf`, mammals `Coat`, birds `Plumage` and other wildlife `Shell`.
- Preserve the `Surface` UV layer where present. In exported UVs, leaf U runs from 0 to 1 and the integer part of V selects a brush profile. Keep each blade in one row, wood at U ≥ 2 and unmapped details at negative U. `shapes.py` accounts for the glTF V flip. Keep `-kv -vtf` in the packer.
- Keep three moving NLA tracks named `arrive`, `idle` and `react`. Make arrivals short and distinctive. Confine idle and reaction motion to the habitat and keep feet and perches anchored.
- Use unparented empties named `<Key>.perch`, `<Key>.trunk`, `<Key>.batL` and `<Key>.batR` on trees. Preserve `<Key>.contact` where present on residents. Blender coordinates `(x, y, z)` become game coordinates `(x, z, -y)`. The exporter derives height and mammal foot contacts from geometry and leg groups.

In Blender, enable overlays to see the attachment empties. For tree surfaces, use rows 0 through 15 with each midrib at its row plus 0.5. Bind moss, tufts and fallen leaves at the base to the body so crown motion leaves them grounded.

## Export and verify

Fetch both RedFox and Oak for this example. The first command after setting `BLENDER` writes both GLB tiers and updates shared metadata. The second renders 256 × 256 map crowns from the combined snapshot.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
ONLY=RedFox,Oak FOREST_BLEND="$PWD/generated/preview.blend" "$BLENDER" --background --factory-startup --python-exit-code 1 --python scripts/forest/export.py
"$BLENDER" --background "$PWD/generated/preview.blend" --python-exit-code 1 --python scripts/forest/crowns.py
npm run test:forest
```

Omit `FOREST_BLEND` and the crown command for animal-only exports. Snapshots must be `.blend` files under `generated/`. Omit `ONLY` only after fetching the full source set. Combine keys in one export to avoid concurrent writes to `client/src/data/atelier.json`.

### Full rebuild

After fetching all sources, run the following from a shell with `ONLY` unset. This rewrites the whole library. Check the diff for unrelated changes before staging.

```bash
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
FOREST_BLEND="$PWD/generated/Woodland-E.blend" \
  "$BLENDER" -b --factory-startup --python-exit-code 1 -P scripts/forest/export.py
"$BLENDER" -b generated/Woodland-E.blend --python-exit-code 1 -P scripts/forest/crowns.py
npm run test:forest
```

The full snapshot displays the rigs in a grid. Export exactly `ONLY=Beech,Birch,Sycamore,RedDeer,RedFox,Bullfinch` for the six-model practice study. If publishing a requested milestone, attach the combined scene to its versioned release and keep it outside the source library.

### Check the result

Check both the full and lite models in the [game and guide](../client/forest/README.md#verify-changes). Update `design`, `arrival` and `idle` in the appropriate `flora.json`, `mammals.json` or `wildlife.json` and matching `client/src/guide/*.zh-CN.json` when appearance or behavior changes.
