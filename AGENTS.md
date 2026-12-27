# Forest Shuffle

## Development

- Check `git status -sb` first. Preserve unrelated work and read the relevant [module docs](doc/README.md). Update them when behavior changes.
- Follow the [development workflow](doc/development.md). Design complex work before coding. Give independent tasks to parallel agents and integrate dependent changes in order.
- Use strict TypeScript, explicit types, single quotes and semicolons. Follow local indentation, usually two spaces in the client and four in the server. Use PascalCase for components and types, camelCase for functions and values.
- Keep rules in `server/src/game/` and contracts in `shared/types.ts`. Preserve species keys, card IDs, orientations and deck identifiers. Keep hand-painted 3D and card views in sync. Follow [asset](doc/assets/README.md) and [rendering](doc/client/forest/renderer.md) guidance where applicable.

## Each stage

- Add regression coverage for changed behavior. Run `npm run lint`, `npm run build` and `npm test` from the root. Verify visible changes on desktop and phone.
- Assign [independent review](doc/development/review.md) to an agent who did not author the change. Resolve findings, retest and report any gaps.
- Commit each validated stage locally unless directed otherwise. Include only task files. Push, merge or restart services only when requested.
