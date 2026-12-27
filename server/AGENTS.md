# Server and game engine

Paths here are relative to `server/`. Run commands from the repository root.

## Requests, persistence and visibility

- `src/server.ts` hosts Express, Socket.IO and the built client. Keep handlers thin. Authenticate through `src/auth.ts`, derive the player from the session, check room membership, status and supplied revision, then call a game method.
- Preserve `persistMutation` for gameplay changes. It snapshots state, advances the revision on success and restores the prior state on failure. Publish updates after persistence succeeds. Keep `GameState.toSnapshot` and `fromSnapshot` compatible with existing saved games and pending choices.
- `src/persistence.ts` uses Node's SQLite support. Use a temporary `FOREST_SHUFFLE_DB_PATH` for manual tests. Keep the default `server/data/forest-shuffle.sqlite`, its sidecar files, credentials and session tokens out of commits and logs.
- Send each player the result of `serializeGameState(game, viewerId)` in `src/game/serialization.ts`. Other players see hand and cave counts only, even at game end. Keep sapling identities hidden, public history safe for all seats and full score breakdowns private until the game ends.

## Game rules

- `src/game/gameState.ts` coordinates setup, turns and pending resolutions. Use `deck.ts` for deck construction, `cardMatching.ts` for matching, `effectsEngine.ts` for effects and `scoringEngine.ts` for scores. Trace card definitions through `cards.ts`, `cardDefinitions.ts` and `data/`. See [reference conversions](../help/AGENTS.md) before regenerating JSON.
- Validate turn or pending-action ownership, card identity, split half, costs, target and slot before changing state. Cover both draw sources, clearing limits, nested effects, optional bonuses and winter replacement or termination where relevant.
- Keep modules imported by client lessons browser-compatible. Place SQLite, filesystem and network code outside that dependency graph. Update [shared contracts](../shared/AGENTS.md), client prompts and lesson fixtures together when action shapes change.

## Tests

Add deterministic success and rejection cases to the relevant `test*.ts` scripts. Check that rejected actions leave state unchanged. Register new scripts in `server/package.json` so `npm test` includes them.

Use `npm --prefix server run test:validation` for input checks. Other focused targets include `test:placement`, `test:clearing`, `test:effects`, `test:nested`, `test:scoring`, `test:lessons` and `verify:data`. Run `npm --prefix server test` for the entire server suite.

For event or snapshot changes, exercise `test:multiplayer`, `test:history` and `test:persistence`. Check two viewers, stale requests and reconnecting during a pending action in the browser.
