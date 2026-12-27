# Forest Shuffle

- Before editing, check `git status -sb`. Use the [module index](doc/README.md) to select the affected workflows. Follow only relevant sections, including cross-directory dependencies.
- Follow [development and delivery](doc/development.md) for setup, coding conventions and checks. Keep module details in `doc/` and update them with behavior changes.
- Preserve the hand-painted forest and card views of the same game. Keep rules on the server, shared contracts in `shared/types.ts` and species keys consistent across code and assets.
- For runtime models, crowns or habitat data follow [asset management](doc/assets/README.md). For 3D changes shared with the field guide follow [rendering](doc/client/forest/renderer.md).
- Run `npm run lint`, `npm run build` and `npm test` from the root. Check visible changes on desktop and phone. Report failures or skipped checks.
- Stage only task files and commit validated changes locally unless directed otherwise. Push, merge or restart services only when requested.
