# Forest Shuffle

A browser-based multiplayer implementation of Forest Shuffle built with React, TypeScript, Express, and Socket.IO.

[Module documentation](doc/README.md) · [Development workflow](doc/development.md)

## Playing in 3D

Choose **Lessons & free play** on the sign-in page or account home. Start with six interactive examples or skip to a guided match against Rowan. The fixed two-player scenario uses a shorter deck. Follow the gold cues, tap other hand cards to fill payment slots and confirm. Open the menu to undo your last decision. Resume on this device from the lessons page, or revisit an act after playing it.

Choose **Free play** to practice without a second player. Pick a card and choose a highlighted position to place or replace a species. **Next hand** cycles through the deck. Practice is local and has no costs, scores or saved progress.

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
| See the whole forest in 3D | Select **Overview**. Rotate or zoom, reset to fit, then tap a number to visit that tree. Select **Overview** again or press Esc to return |
| Drag a hand card | Drag a split card onto a gold spot in 3D, the overview strip or the card table. The direction selects the species. Drag a tree to **Plant here**. Release elsewhere or press Esc to cancel. Practice places the card immediately. Games still require confirmation |
| Play from the 3D overview | Swipe through the numbered trees. Tap an empty count to see every resident by direction. Select a hand card and choose a gold spot. Pay and confirm in a game. In practice the card takes effect immediately |
| Find a tree or resident | Select **Map** or press M to open the searchable forest map. Use ←/→ to visit adjacent trees at ground level |
| Show species names | Toggle the tag icon next to the viewpoint selector |
| Inspect a species | Click or tap a model for its details. Double-click or double-tap for a close-up |
| Return from a close-up or map | Press Esc |

The game, practice forest and field guide share the same hand-painted models. Use the players menu to inspect another player's public forest. Fan out your hand, compact it or hide it for a wider view of the forest. **Card view** switches back to the flat board. Practice and multiplayer both fall back to cards when WebGL 2 or a model fails to load. The forest respects the device's reduced-motion preference.

## Card view

[Open the card table in practice](http://localhost:3000/?practice=1&view=cards) or switch to **Card view** in a game. The table wraps trees into rows and adjusts their size as you open or close the clearing and hand. Scroll vertically through larger forests. Use **−** and **+** to set a size, then tap the percentage to return to **Auto**.

**Overview** (M) fits the entire forest on screen. Search for a tree or resident, then select the tree card or its numbered label to inspect it. Use the arrow buttons or ←/→ to visit neighboring trees. Esc returns to the table. Hover or hold a card for details.

## Field guide

Choose **Field guide** from a model's details or open [the guide directly](http://localhost:5173/guide.html) on the development server. On other devices, append `/guide.html` to the running game's address. The guide works without a game session. Search the 93 species and the sapling in English or Chinese. Compare the model with its card, drag to rotate, or choose a preset angle. **Arrival** and **React** replay the model's animations. A URL fragment links directly to an entry, for example `/guide.html#RedFox`.

## Editing the 3D assets

A normal clone includes all browser models, map images and habitat data. Blender sources remain Git LFS pointers until you fetch them. You can play, build and test without downloading them.

1. [Fetch the editable sources you need](doc/assets/README.md#fetch-only-the-sources-you-need).
2. [Edit or generate a model and export both tiers](doc/assets/blender.md).
3. [Check the practice forest and field guide](doc/client/forest/README.md#verify-changes) and [review the files to commit](doc/assets/README.md#review-a-model-change).

See [rendering and materials](doc/client/forest/renderer.md) and [species reviews and measurements](doc/assets/reviews/README.md) for visual and performance work.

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

The root `npm test` runs `npm run test:forest` followed by the server tests. The forest suite decodes both model variants, checks terrain, vegetation, skeletons, animated bounds and guide coverage, and tests card previews, placement, habitat alignment and stable tree positions.

Server tests cover card-data integrity, core game flow, effects/scoring integration, winter-card termination, and invalid action rejection.

## Current Scope

Implemented functionality includes room creation/joining, host-controlled setup, reconnectable player sessions, private hands and caves, turn enforcement, sequential deck/clearing draws, card payment and placement, face-down saplings, shrubs, shared slots, effects and bonuses, permanent triggers, winter replacement draws and game end, and explicit scoring for the supported card database.

See `TODOs.md` for the remaining rule and validation work.
