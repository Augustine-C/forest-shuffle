# Forest Shuffle

A browser-based multiplayer implementation of Forest Shuffle built with React, TypeScript, Express, and Socket.IO.

## Playing in 3D

Choose **Try the 3D forest** on the sign-in page or account home to practice without a second player. Pick a card and choose a highlighted position to place or replace a species. **Next hand** cycles through the deck. Practice is local and has no costs, scores or saved progress.

Multiplayer games open in 3D by default. Your hand, clearing and cave still use cards. A played tree grows on its own plot, and each played half of a split card becomes a model in its habitat. For example, a red squirrel climbs to a branch and a mole emerges from the soil. Select a tree card, choose payment cards and confirm planting. For a split card, select a highlighted position to preview that species and its cost, then pay and confirm the play. The server validates each action and resolves effects and scoring.

| Action | Controls |
| --- | --- |
| Rotate and change camera height | Drag horizontally or vertically, or use A/D and ↑/↓ |
| Change viewpoint | Choose **Ground**, **Whole tree** or **Canopy** |
| Zoom | Pinch, scroll, or press + or − |
| Reset the camera | Use the circular arrow |
| Visit another tree | Use ←/→ or open the map with M |
| Show species names | Toggle the tag icon next to the viewpoint selector |
| Inspect a species | Click or tap a model for its details. Double-click or double-tap for a close-up |
| Return from a close-up or map | Press Esc |

Use the players menu to inspect another player's public forest. Fan out your hand, compact it or hide it for a wider view of the forest. **Card view** switches back to the flat board. Practice and multiplayer both fall back to cards when WebGL 2 or a model fails to load. The forest respects the device's reduced-motion preference.

## Field guide

Choose **Field guide** from a model's details or open [the guide directly](http://localhost:5173/guide.html) on the development server. On other devices, append `/guide.html` to the running game's address. The guide works without a game session. Search the 93 species and the sapling, compare the model with its card, drag to rotate, or choose a preset angle. **Arrival** and **React** replay the model's animations. A URL fragment links directly to an entry, for example `/guide.html#RedFox`.

## Editing the 3D assets

Playing, building and testing the game require only the files in ordinary Git. The client ships with 192 GLBs, 14 map images and the corresponding habitat data. To skip downloading the Blender sources when Git LFS is installed, prefix your clone command with `GIT_LFS_SKIP_SMUDGE=1`.

Each species has one editable Blender file in [assets/blender](assets/blender). The `trees/` directory includes shrubs and the sapling, `plants/` includes fungi, and `animals/` includes insects. Git LFS tracks these files, PSD, EXR and HDR files, and any source textures under `assets/textures/`. The [combined Woodland scene](https://github.com/Augustine-C/forest-shuffle/releases/tag/woodland-natural-v1) is a downloadable snapshot of all 94 models.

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

Commit changed Blender sources together with their game outputs. Use `git lfs status` to review source changes.

- `client/public/models/<key>.glb` contains a skinned, vertex-painted model and its `arrive`, `idle` and `react` clips.
- `<key>.lite.glb` provides a simplified version for small screens and neighboring trees. Four procedural `.grove.glb` trees form the distant woodland.
- `client/src/data/habitats.json` records mesh heights and attachment points. The overhead map uses `client/public/crowns/<key>.png`.

### Generate a fresh starting model

The Python builders in `scripts/forest/{flora,mammals,wildlife}.py` use the shared shapes and pivots in `shapes.py` and animations in `rig.py`. The adjacent JSON files supply the field guide text. Keep keys aligned with `server/src/game/data/speciesData.json` plus `Sapling`.

```bash
ONLY=RedFox "$BLENDER" --background --factory-startup --python-exit-code 1 \
  --python scripts/forest/templates.py
```

This writes `generated/templates/animals/RedFox.blend`. Review it and copy it into `assets/blender/animals/` only if you intend to replace the existing model and any manual edits. The exporter always reads the individual files under `assets/blender/`.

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
