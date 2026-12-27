# Automated checks

[GitHub Actions](../../.github/workflows/verify.yml) checks pushes and pull requests on Node.js 24 without downloading Blender files. It installs both locked dependency trees, runs the [root checks](operations.md#verification), then tests the compiled applications in Chromium.

## Run browser tests

From the repository root, run `npm run setup` on a fresh checkout. Install the Playwright browser once and again when its version changes. On Linux runners add `--with-deps` to the install command.

```sh
npm --prefix client exec -- playwright install chromium --only-shell
npm run build
npm --prefix client run test:e2e
```

Rebuild after changing either application. Use `npm --prefix client run test:e2e -- --project=phone` to run the touch viewport alone. Check failure screenshots in `client/node_modules/.tmp/playwright/` before rerunning.

## Coverage and isolation

- [Smoke tests](../../client/e2e/smoke.spec.ts) exercise practice planting through overview search, then two independent accounts creating and joining a room, starting a match and resuming between draws.
- The [Mole scenario](../../client/e2e/mole.spec.ts) seeds a saved game, reserves payment, reloads, undoes and commits a batch and verifies the chosen resolution order.
- [Reconnect](../../client/e2e/reconnect.spec.ts) closes an active transport between draws, checks the other seat’s summary deltas and reopens a finished game. [History](../../client/e2e/history.spec.ts) and [invites](../../client/e2e/invite.spec.ts) cover retries, account state, keyboard copying and the room-code fallback.
- [Species](../../client/e2e/species.spec.ts) checks bilingual lookup and overview navigation. [Access](../../client/e2e/access.spec.ts) verifies half-card inspection, keyboard navigation and focus recovery. [Turns](../../client/e2e/turns.spec.ts) holds a server response to check drafts and repeated input. [Feedback](../../client/e2e/feedback.spec.ts) checks translated errors, painted entry screens and the WebGL fallback.
- [Drag tests](../../client/e2e/drag.spec.ts) use mouse input and Chromium touch events to check 3D and card-table placement, edge scrolling, cancellation, blocked spots and confirmation of a paid half.
- Chromium runs at 1440 × 900 and emulates a 390 × 844 touch screen. WebGL is disabled by default to check card fallback. The [3D overview test](../../client/e2e/overview.spec.ts) enables software WebGL for its isolated local scene and checks map controls, projected tree buttons, navigation, shared spots, practice placement and a paid split play on the last of 19 trees. In CI this suite uses half the device pixel ratio and a longer timeout for software rendering. It retains both CSS viewport sizes, all interaction checks and full-resolution local runs. For 3D changes also run the [rendering checks](../client/forest/README.md#verify-changes) in a WebGL browser and distinguish emulation from physical devices.
- Import `test` and `expect` from [the fixture](../../client/e2e/fixtures.ts). Each test starts its own loopback server on a free port with an in-memory database. Use relative URLs. Seed deterministic situations through the fixture's `server.persistence` before opening a game, keeping setup outside production routes.
