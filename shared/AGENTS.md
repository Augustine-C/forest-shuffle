# Client and server contracts

`shared/types.ts` contains dependency-free data shapes consumed by both applications. Keep payloads JSON-compatible. Leave runtime behavior, database records and UI-only props in their owning applications. Use explicit literal unions, PascalCase types and camelCase fields. Make a field optional only if a valid producer can omit it.

## Preserve these invariants

- `EnhancedCard.cardId` identifies a physical card. Preserve `DeckType` (`basic`, `alpine`, `edge`) and `CardOrientation` (`Tree`, `hCard`, `vCard`, `wCard`). `PlacedCard.speciesIndex` identifies the played half. Each side of a `PlacedTree` is an optional array because some species share a slot.
- `PendingAction` is discriminated by `kind`. Preserve the distinction between choosing a draw source, selecting effects and bonuses, and continuing an interrupted bonus. Account for every variant in server resolution and client prompts.
- `SerializedGameState` is a viewer-specific projection. Use `handCount` and `caveCount` for other seats. Face-down saplings use synthetic negative IDs. Keep `myScoreBreakdown` separate from end-of-game `finalBreakdowns`.
- `PublicAction` contains only visible facts. Never include hidden card IDs or card objects. `PublicMove.seq` starts at one and keeps increasing when older entries expire. `turn` uses the zero-based game turn. `revision` tracks mutations independently.
- Keep `AccountProfile` and `GameSummary` limited to the public fields the UI needs. Keep credentials and session secrets outside these contracts.

## Validate consumers

Trace changes through [server](../server/AGENTS.md) serialization, persistence and socket handlers, then [client](../client/AGENTS.md) state, lessons and views. Check how older snapshots and clients handle new fields. Call out breaking changes explicitly.

This directory has no separate package. Run the root lint, build and test commands. For payload changes include two-player privacy, history and reconnect tests.
