# Forest Shuffle module guide

Start with the task below. Each module page explains the data it owns and links to narrower workflows. Follow the affected path through the table when a change crosses directories. Run commands from the repository root.

## Project

[Development and delivery](development.md) covers planning, parallel work and staged commits. See [independent review](development/review.md) and [setup, testing and deployment](development/operations.md) for the detailed steps. The [player guide](../README.md) covers controls, game modes and supported decks.

## Modules

| Task or entry point | Module | Specific workflow |
| --- | --- | --- |
| Login, rooms, bilingual UI, lessons, guide | [Client](client/README.md) | [Turns, payment and reconnects](client/turns.md) |
| Card table, map, 3D forest | [Forest views](client/forest/README.md) | [Rendering, visibility and picking](client/forest/renderer.md) |
| Accounts, sockets, saved games | [Server](server/README.md) | [Game rules and resolution](server/game.md) |
| Payloads, player visibility, history | [Shared types](shared/README.md) | [Viewer state](shared/README.md#three-representations-of-the-same-turn) |
| Rules, sprite sheets, card sources | [Reference material](help/README.md) | [Data conversion](help/README.md#regeneration) |
| Editable models, GLBs, map crowns, habitat data | [Assets and Git LFS](assets/README.md) | [Blender modeling and export](assets/blender.md) · [Species reviews and measurements](assets/reviews/README.md) |

## Follow the data

- **Online turn.** The [client](client/turns.md) submits an intent and revision. The [server](server/README.md) checks membership and runs the [engine](server/game.md). After saving, it sends each seat its own [projection](shared/README.md). Both forest views consume that state. Local lessons reuse the engine. Free practice composes models locally.
- **Species change.** Match the [card data](help/README.md) key to the [editable source](assets/README.md). [Export](assets/blender.md) both model tiers, anchors and any map crown. Check [the forest and guide](client/forest/README.md#verify-changes) and both languages. This also applies to files under `client/public/`, `client/src/data/` and `client/src/guide/`.

Keep explanations with the module that owns the behavior. Link to the relevant section from other workflows. The measurements under `assets/reviews/` describe a historical comparison.
