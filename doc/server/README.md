# Server and game engine

Paths here are relative to [the server](../../server/). Run commands from the repository root.

## Requests, persistence and visibility

- `src/server.ts` hosts Express, Socket.IO and the built client. Keep handlers thin. Authenticate through `src/auth.ts`, derive the player from the session, check room membership, status and supplied revision, then call a game method.
- Use `persistMutation` for gameplay changes. Keep `GameState.toSnapshot` and `fromSnapshot` compatible with existing saved games and pending choices.
- `src/persistence.ts` uses Node's SQLite support. Use a temporary `FOREST_SHUFFLE_DB_PATH` for manual tests. Keep the default `data/forest-shuffle.sqlite`, its sidecar files, credentials and session tokens out of commits and logs.
- Send each player the result of `serializeGameState(game, viewerId)` in `src/game/serialization.ts`. Other players see hand and cave counts only, even at game end. Keep sapling identities hidden, public history safe for all seats and full score breakdowns private until the game ends.

## Room and action lifecycle

1. The HTTP auth routes establish the account. Socket.IO uses that identity for `create_game`, `join_game` and `open_game`. Opening an existing game restores a membership. A lobby returns the player list. Active and completed games return a private state.
2. In [server.ts](../../server/src/server.ts), `authorizedGame` resolves the seat and checks the requested status. A stale revision is rejected. A socket already in the private room also receives refreshed state. Older clients may omit the revision.
3. Inside `persistMutation`, [the engine](game.md) handles one action. The server updates revision, timestamps and completion status, then saves. If mutation or storage fails it restores both the engine snapshot and the prior room metadata.
4. On success, `emitGameEvent` sends a [viewer-specific projection](../shared/README.md) to each private room. The start event wraps the state in `{ gameState }`. The update event carries it directly. Account lists are refreshed separately.

For changes to resume behavior, follow the [client reconnect sequence](../client/turns.md) as well.

## Tests

Add deterministic success and rejection cases to the relevant `test*.ts` scripts. Check that rejected actions leave state unchanged. Register new scripts in `server/package.json` so `npm test` includes them.

Use `npm --prefix server run test:validation` for input checks. Other focused targets include `test:placement`, `test:clearing`, `test:effects`, `test:nested`, `test:scoring`, `test:lessons` and `verify:data`. Run `npm --prefix server test` for the entire server suite.

For event or snapshot changes, exercise `test:multiplayer`, `test:history` and `test:persistence`. Check two viewers, stale requests and reconnecting during a pending action in the browser.
