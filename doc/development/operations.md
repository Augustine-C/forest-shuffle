# Environment and delivery

## Setup

Use Node.js 24 or newer for built-in SQLite. Run `npm run setup` from the repository root on a fresh checkout or after lockfile changes. It runs `npm ci` in each application. Keep the client and server lockfiles separate. Building, playing and testing work with [Blender sources](../assets/README.md) left as LFS pointers.

- `npm run dev` starts both applications. Vite normally listens on 5173 and proxies `/api` and `/socket.io` to localhost on 3000. Adjust the proxy if changing the development server port.
- `npm run build` followed by `npm start` serves `client/dist`, the API and Socket.IO together. `PORT` overrides the default port 3000. Use the host's network address and actual port on a trusted LAN.
- For manual tests, point `FOREST_SHUFFLE_DB_PATH` to a separate temporary database. Keep production games and credentials out of test data.

## Verification

Run these checks for each integrated [stage](../development.md#repeat-for-each-stage). Report failures and skipped checks explicitly.

```sh
npm run lint
npm run build
npm test
```

Lint covers the client. Build checks and compiles both applications. Tests run `npm run test:forest` and the complete server suite. For visible changes, follow the [browser checks](../client/README.md#browser-checks). Distinguish phone emulation from physical-device testing. Run the [automated browser tests](automation.md) against the completed build.

## Delivery

- Check `git status -sb` and `git worktree list` before starting work. Reuse the assigned task branch. For new multi-stage work starting on main, prefer a dedicated branch unless the user specifies otherwise. Protect unrelated edits across worktrees.
- Push or merge only when requested. Verify the destination and ancestry, prefer a fast-forward where possible and confirm the resulting local and remote revisions. For pull requests include player impact, related issues, rule or data sources, verification and desktop and phone screenshots for visible changes.
- For a requested restart, identify the running checkout, previous revision, database path and port. Preserve the previous build or a way to rebuild it. Before changing persistent data, use the [database backup procedure](../../README.md#accounts-and-persistent-games).
- After starting the intended build, check the home page, guide and API. A signed-out request to `/api/auth/me` should return HTTP 401. Verify Socket.IO reconnects and LAN access when requested. If checks fail, preserve the database and return to the previous compatible build when safe. Report the service state and any unverified access.
