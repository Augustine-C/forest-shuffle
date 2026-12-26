# Forest Shuffle

A browser-based multiplayer implementation of Forest Shuffle built with React, TypeScript, Express, and Socket.IO.

## Playing in 3D

Choose **Try the 3D forest** on the sign-in page or account home to practice without a second player. Pick a card and choose a highlighted position to place or replace a species. **Next hand** cycles through the deck. Practice is local and has no costs, scores or saved progress.

Multiplayer games open in 3D by default. Your hand, clearing and cave still use cards. A played tree grows on its own plot, and each played half of a split card becomes a model in its habitat. For example, a red squirrel climbs to a branch and a mole emerges from the soil. Select a tree card, choose payment cards and confirm planting. For a split card, select a highlighted position to preview that species and its cost, then pay and confirm the play. The server validates each action and resolves effects and scoring.

In multiplayer, **Clearing** and **Hand** open and close independently. Scroll the upper row to browse face-up cards. Hover or press and hold to inspect a card in either row. Tap a clearing card to take it when drawing. On short landscape screens, both rows sit beside the forest.

The action bar shows how many cards you can draw. With nine cards in hand you can draw one, and with ten you must play. Before placing a split card, tap another card to change your preview. A dashed outline marks payment cards that can earn a matching-symbol bonus. **Back** or Esc undoes one unconfirmed step. **Cancel** clears the whole preview. Planting a card face down as a sapling requires confirmation. Draws and confirmed moves are final.

At game end, expand your score breakdown to review points. Open **Results** from your completed games to revisit the standings.

| Action | Controls |
| --- | --- |
| Rotate and change camera height | Drag horizontally or vertically, or use A/D and ↑/↓ |
| Change viewpoint | Choose **Ground**, **Forest floor**, **Whole tree** or **Canopy** |
| Zoom | Pinch, scroll, or press + or − |
| Reset the camera | Use the circular arrow |
| Visit another tree | Use ←/→ or open the map with M and search by tree or resident |
| Show species names | Toggle the tag icon next to the viewpoint selector |
| Inspect a species | Click or tap a model for its details. Double-click or double-tap for a close-up |
| Return from a close-up or map | Press Esc |

The forest opens in **Painted E** by default. Choose **Original** in the game menu, practice toolbar or field guide to switch styles. The device remembers your choice. Use the players menu to inspect another player's public forest. Fan out your hand, compact it or hide it for a wider view of the forest. **Card view** switches back to the flat board. Practice and multiplayer both fall back to cards when WebGL 2 or a model fails to load. The forest respects the device's reduced-motion preference.

## Card view

[Open the card table in practice](http://localhost:3000/?style=E&view=cards) or switch to **Card view** in a game. The table wraps trees into rows and adjusts their size as you open or close the clearing and hand. Scroll vertically through larger forests. Use **−** and **+** to set a size, then tap the percentage to return to **Auto**.

**Overview** (M) fits the entire forest on screen. Search for a tree or resident, then select the tree card or its numbered label to inspect it. Use the arrow buttons or ←/→ to visit neighboring trees. Esc returns to the table. Hover or hold a card for details.

## Field guide

Choose **Field guide** from a model's details or open [the guide directly](http://localhost:5173/guide.html) on the development server. On other devices, append `/guide.html` to the running game's address. The guide works without a game session. Search the 93 species and the sapling in English or Chinese. Compare the model with its card, drag to rotate, or choose a preset angle. Switching styles preserves your viewing angle and zoom. **Arrival** and **React** replay the model's animations. A URL fragment links directly to an entry, for example `/guide.html#RedFox`.

## Editing the 3D assets

Playing, building and testing the game require only the files in ordinary Git. The client ships with 188 painted GLBs, 192 original GLBs, 14 map images per style and the corresponding habitat data. To skip downloading the Blender sources when Git LFS is installed, prefix your clone command with `GIT_LFS_SKIP_SMUDGE=1`.

Each species has an editable source for each style in [assets/atelier](assets/atelier) and [assets/blender](assets/blender). The `trees/` directory includes shrubs and the sapling, `plants/` includes fungi, and `animals/` includes insects. Git LFS tracks these files, PSD, EXR and HDR files, and any source textures under `assets/textures/`. The [combined Woodland scene](https://github.com/Augustine-C/forest-shuffle/releases/tag/woodland-natural-v1) is a downloadable snapshot of all 94 original models.

### Painted E

Open [the practice forest](http://localhost:3000/?style=E) on the production server or append `?style=E` to the development or LAN URL. The forest opens with the hand hidden. Press **H** in practice to hide or restore the controls without moving the camera. Use **Forest floor** for the roots, fungi and small animals. The game loads detailed models on the active plot on desktop and lighter versions on nearby plots and mobile devices.

Blender 5.3.1 can rebuild the full set from `assets/atelier/{trees,plants,animals}` after setup. If you skipped LFS downloads, run `git lfs pull --include="assets/atelier/**"` to retrieve just the painted sources. The exporter writes the standard and lightweight models to `client/public/models/atelier/` and their attachment points to `client/src/data/atelier.json`. The second command renders map images into `client/public/crowns/atelier/`.

```bash
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
FOREST_STYLE=atelier FOREST_BLEND="$PWD/generated/Woodland-E.blend" \
  "$BLENDER" -b --factory-startup --python-exit-code 1 -P scripts/forest/export.py
FOREST_STYLE=atelier "$BLENDER" -b generated/Woodland-E.blend --python-exit-code 1 -P scripts/forest/crowns.py
npm run test:forest
```

The full scene arranges 94 rigs in a grid. Use `ONLY=Beech,Birch,Sycamore,RedDeer,RedFox,Bullfinch` on the export command for the six-model study, with a separate `FOREST_BLEND` path. Pass `FOREST_STYLE=atelier` to both Blender commands when exporting individual painted models.

The painted trees use the `Surface` layer for curved leaves and bark. Keep U between 0 at the stem and 1 at the tip. Each blade stays in a single V row, with its midrib at the row number plus 0.5. Rows 0 through 15 vary the margin, veins and brush direction. Keep the moss, tufts and fallen leaves bound to the body so they follow the tree without swaying with the crown. Bark starts at U = 2. Unmapped accents use negative U. The game adds brush shading, ground cover, lighting and fog at runtime. To regenerate the procedural starting models, use `FOREST_STYLE=atelier` with the template command below. Review files in `generated/atelier/` before copying them into `assets/atelier/`.

### Edit and export a species

Install Git LFS once with `brew install git-lfs` on macOS. Run these commands from the repository root. Use `git lfs pull` without `--include` to download every source.

```bash
git lfs install
git lfs pull --include="assets/blender/animals/RedFox.blend,assets/blender/trees/Oak.blend"
npm run setup
```

Open the individual file in Blender 5.3.1. Preserve the mesh name, its parent armature (`<key>Rig`), the material name, the `Color` attribute, the `Surface` UV layer where present and the three NLA tracks. Edit geometry in local coordinates with the base at Z = 0. Turn on overlays to move the unparented sphere empties marking animal contact points and tree attachment sites. Keep their names intact.

Rebuild just the edited species and their map images with the following commands.

```bash
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
ONLY=RedFox,Oak FOREST_BLEND="$PWD/generated/preview.blend" \
  "$BLENDER" --background --factory-startup --python-exit-code 1 --python scripts/forest/export.py
"$BLENDER" --background "$PWD/generated/preview.blend" \
  --python-exit-code 1 --python scripts/forest/crowns.py
npm run test:forest
```

Omit `ONLY` for a full export. Omit `FOREST_BLEND` and the second Blender command when no map images or combined scene are needed. Keep snapshots in the ignored `generated/` directory. For a milestone, attach the full scene to a versioned GitHub Release.

Commit changed Blender sources together with their modeling scripts and game outputs. Use `git lfs status` to review the individual `.blend` sources. Keep the Python scripts, GLBs, PNGs and JSON in ordinary Git so the game works when LFS downloads are skipped.

- `client/public/models/<key>.glb` contains a skinned, vertex-painted model and its `arrive`, `idle` and `react` clips.
- `<key>.lite.glb` provides a simplified version for small screens and neighboring trees. Four procedural `.grove.glb` trees form the distant woodland.
- `client/src/data/habitats.json` records mesh heights and attachment points. The overhead map uses `client/public/crowns/<key>.png`.

### Generate a fresh starting model

The Python builders in `scripts/forest/{flora,mammals,wildlife}.py` use the shared shapes and pivots in `shapes.py` and animations in `rig.py`. The adjacent JSON files supply the English field guide text. The matching Chinese notes are under `client/src/guide/*.zh-CN.json`. Keep keys aligned with `server/src/game/data/speciesData.json` plus `Sapling`.

```bash
ONLY=RedFox "$BLENDER" --background --factory-startup --python-exit-code 1 \
  --python scripts/forest/templates.py
```

This writes `generated/templates/animals/RedFox.blend`. Review it and copy it into `assets/blender/animals/` only if you intend to replace the existing model and any manual edits. The exporter reads the individual files under `assets/blender/` by default. With `FOREST_STYLE=atelier`, the builders use the `atelier_*.py` modules and the exporter reads `assets/atelier/`.

### Natural materials and lighting

Blender builds the fur tufts, feather layers, branch geometry and foliage. The game and field guide add fine surface shading in `client/src/components/forest/surfaces.ts`. When exporting new geometry, retain the `Surface` UV layer with the generator's `-kv -vtf` options. Fur, feathers and leaves use local coordinates in the unit square, bark uses a U offset of two, and unwrapped details use a negative U. This keeps the patterns attached during animation.

Desktop rendering adds contact shading and depth of field in `lens.ts`. Mobile uses the simplified models and a smaller shadow map and skips the extra depth pass. The Blender library contains the painted meshes, UVs and rigs. The canopy lighting, fine surface shaders and camera effects run in the browser.

## Playable card sets

The runtime card database supports the base game, Alpine expansion, and Woodland Edge expansion. Hosts can enable either or both expansions in the lobby.

The digital appendix under `help/game-rules/` is broader than the runtime database: Exploration cards and promotional cards are retained there as rules reference material only. They are not offered in the lobby, dealt, rendered, or scored by the application.

Rules reference: [English rules](help/game-rules/rules.md) · [中文规则](help/game-rules/rules.zh-CN.md) · [card appendix](help/game-rules/appendix.md)

## Development

Node.js 24 or newer is required. The server uses Node's built-in SQLite module.

Install each application's locked dependencies once:

```bash
npm run setup
```

Start the server and Vite development client together:

```bash
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). Vite proxies Socket.IO traffic to the game server on port `3000`, including when another device joins through the host machine's network address.

### Playing across a LAN

On the same trusted network, open the host's LAN address on each device. For example, if the host is `192.168.1.20`, use `http://192.168.1.20:5173` with the development server or `http://192.168.1.20:3000` with the production server. Use the actual port from the server output. Each player signs in separately. One creates a lobby and the others enter its room code. Keep the server running while players reconnect.

## Production

Build both applications, then run the combined server:

```bash
npm run build
npm start
```

Open `http://localhost:3000`. Express serves the built React client and Socket.IO from the same process, port, and origin. Set `PORT` to override port `3000`.

## Accounts and persistent games

The first visit prompts each player to create a username, password, and display name. Login sessions last for 30 days. A player's display name is copied into a game when they join it, so later profile changes affect future games only.

Accounts, sessions, lobbies, active games, pending card resolutions, and completed results are stored in `server/data/forest-shuffle.sqlite`. Set `FOREST_SHUFFLE_DB_PATH` to place the database elsewhere. To make a simple backup, stop the server and copy the database file together with any adjacent `-wal` and `-shm` files. Restore those files while the server is stopped.

The bundled server uses ordinary HTTP and is intended for a trusted local network. Put it behind an HTTPS reverse proxy before exposing it to an untrusted network or the public internet.

## Validation

```bash
npm run lint
npm run build
npm test
```

The root `npm test` runs `npm run test:forest` followed by the server tests. The forest suite decodes both model variants and the background meshes, checks skeletons, animation clips and guide coverage, and tests card previews, placement, habitat alignment and stable tree positions.

Server tests cover card-data integrity, core game flow, effects/scoring integration, winter-card termination, and invalid action rejection.

## Current Scope

Implemented functionality includes room creation/joining, host-controlled setup, reconnectable player sessions, private hands and caves, turn enforcement, sequential deck/clearing draws, card payment and placement, face-down saplings, shrubs, shared slots, effects and bonuses, permanent triggers, winter replacement draws and game end, and explicit scoring for the supported card database.

See `TODOs.md` for the remaining rule and validation work.
