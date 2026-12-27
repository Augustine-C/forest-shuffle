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

## Summaries and memory

[Persistence](../../server/src/persistence.ts) saves one small summary per seat in the same transaction as the snapshot and memberships. The first startup after an upgrade fills missing summaries from existing saves. Unreadable saves are logged and left intact. Repair them from a backup and restart to retry. Before upgrading persistent data follow the [backup procedure](../../README.md#accounts-and-persistent-games).

Rooms load on demand. Only unfinished rooms stay in memory. After a successful final save, drop the cached room and send the final states and [summary changes](../shared/README.md#account-lists) from the current record. Opening a result reads SQLite again. Use the authenticated history route for search and paging. The original full-list HTTP endpoint remains available for compatibility.

Run `npm --prefix server run benchmark:lists` for two-seat full-list and first-page timings at 1–200 completed games per account. These in-memory SQLite measurements exclude network and rendering. Compare the 100-game full-list result with the 10 ms goal on the same machine. Keep timing out of pass/fail tests.

## Sessions and invitations

An authenticated loopback request to `/api/invite` can obtain a single unambiguous LAN IPv4 address from [invite.ts](../../server/src/invite.ts). Other requests receive no host suggestion. Use `npm --prefix server run test:invite` to exercise interface selection. Logging out deletes the current session and closes sockets for that session only.
