# Forest Shuffle repository guidelines

Forest Shuffle is a TypeScript multiplayer game with local practice, interactive lessons and a standalone field guide. The hand-painted 3D forest and the card table present the same game state. Keep both playable.

## Find the right guide

Read the guide for each area you touch. Commands throughout these guides run from the repository root unless stated otherwise.

- [Client](client/AGENTS.md) covers React, Vite, bilingual UI, interactions and the field guide.
- [Server](server/AGENTS.md) covers accounts, rooms, SQLite persistence and the authoritative game engine.
- [Shared types](shared/AGENTS.md) covers card identities, player views and action contracts.
- [Reference material](help/AGENTS.md) covers rule sources, conversion tools and artwork imported by the client.

Three workflows span directories. Follow these guides even when editing outside their directories.

| Work | Guide |
| --- | --- |
| Editing `assets/atelier/`, generating templates or exporting rigs | [Blender modeling](scripts/forest/AGENTS.md) |
| Forest view, map, terrain, picking, shaders or `client/src/guide/studio.ts` | [3D rendering](client/src/components/forest/AGENTS.md) |
| Source files, `client/public/models/`, `client/public/crowns/` or `client/src/data/atelier.json` | [Asset management and Git LFS](assets/AGENTS.md) |

## Run and verify

Use Node.js 24 or newer for built-in SQLite. Run `npm run setup` on a fresh checkout or after lockfile changes. It runs `npm ci` separately in `client/` and `server/`. Keep their lockfiles separate. Normal development, builds and tests work with Blender sources left as LFS pointers.

- `npm run dev` starts both processes. Open Vite on the reported port, normally 5173. It proxies `/api` and `/socket.io` to localhost on port 3000.
- `npm run build` followed by `npm start` serves `client/dist`, the API and Socket.IO together on port 3000 by default. `PORT` changes the server port. Adjust the development proxy if changing that port in development.
- For LAN play use the host's network address and the appropriate port on a trusted network. Use a separate `FOREST_SHUFFLE_DB_PATH` for manual tests so they leave existing games intact.

Before submitting, run all three checks and report any failures or skipped checks.

```sh
npm run lint
npm run build
npm test
```

Lint covers the client. Build checks and compiles both applications. Tests run `npm run test:forest` and the complete server suite. Exercise affected browser flows separately for visible changes.

## Make focused changes

- Use strict TypeScript, explicit domain types, single quotes and semicolons. Follow local formatting, usually two spaces in the client and four in the server. Use PascalCase for components, component files and types, camelCase for helpers and values.
- Put game rules in `server/src/game/` and shared data contracts in `shared/types.ts`. Preserve canonical species keys, card IDs, orientations and deck identifiers across code, translations and assets.
- Check `git status -sb` before editing. Stage only task files, review `git diff --cached --stat` and run `git diff --cached --check`. Unless asked otherwise, commit validated changes locally with a focused imperative subject.
- Push, merge or restart a running service when requested. Check `git worktree list` before integrating into a branch checked out elsewhere. Preserve unrelated changes and prefer a fast-forward when possible.
- In pull requests describe player impact, relevant issues, rule or data sources and verification. Include desktop and phone screenshots for visible changes.
