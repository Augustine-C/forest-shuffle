# Client and server contracts

[shared/types.ts](../../shared/types.ts) contains dependency-free data shapes consumed by both applications. Keep payloads JSON-compatible. Leave runtime behavior, database records and UI-only props in their owning applications. Use explicit literal unions, PascalCase types and camelCase fields. Make a field optional only if a valid producer can omit it.

## Preserve these invariants

- `EnhancedCard.cardId` identifies a physical card. Preserve `DeckType` (`basic`, `alpine`, `edge`) and `CardOrientation` (`Tree`, `hCard`, `vCard`, `wCard`). `PlacedCard.speciesIndex` identifies the played half. Each side of a `PlacedTree` is an optional array because some species share a slot.
- `PendingAction` is discriminated by `kind`. Preserve the distinction between choosing a draw source, selecting effects and bonuses, and continuing an interrupted bonus. Account for every variant in server resolution and client prompts.
- `SerializedGameState` is a viewer-specific projection. Use `handCount` and `caveCount` for other seats. Face-down saplings use synthetic negative IDs. Keep `myScoreBreakdown` separate from end-of-game `finalBreakdowns`.
- `PublicAction` contains only visible facts. Only public faces carry catalogue IDs. Never include hidden card IDs or card objects. `PublicMove.seq` starts at one and keeps increasing when older entries expire. `turn` uses the zero-based game turn. `revision` tracks mutations independently.
- Keep `AccountProfile` and `GameSummary` limited to the public fields the UI needs. Keep credentials and session secrets outside these contracts.

## Validate consumers

Trace changes through [server](../server/README.md) serialization, persistence and socket handlers, then [client](../client/README.md) state, lessons and views. Check how older snapshots and clients handle new fields. Call out breaking changes explicitly.

This directory has no separate package. Run the root lint, build and test commands. For payload changes include two-player privacy, history and reconnect tests.

## Three representations of the same turn

| Representation | Producer and consumer | What survives |
| --- | --- | --- |
| Game snapshot | [GameState](../../server/src/game/gameState.ts) and SQLite | Deck order, private cards, pending queue and deferred resolutions needed to resume |
| Viewer state | [serializeGameState](../../server/src/game/serialization.ts) to one seat | Own hand and cave, other seats' counts, public forests and current choice. Each sapling uses `-(treeIndex + 1)` instead of the hidden card ID. |
| Public history | `recordMove` to the action feed | Ordered public facts. Each entry holds the public facts at the time of the move. Retain the most recent 20 entries across all seats. |

One turn can involve several mutations and several public events. Use `revision` to reject stale commands and `seq` to identify fresh history entries. A saved snapshot must never be emitted as a player update.

## Reading public moves

| Move | Public details |
| --- | --- |
| `plant`, `place` | Ordered `paymentCardIds` belong to the same action as the played `cardId`. The tree number starts at one. A split card exposes only the played `slot`. A face-down planting has no species or ID, and its count covers consecutive trees from the given number. |
| `draw` | A deck draw carries only its source and count. A clearing draw also carries the visible `cardIds` in take order. |
| `cave` | Source (hand or clearing) and count only. |
| `effect`, `bonus` | Species and source card ID, plus the visible slot for a split card. Subsequent entries record actual draws, placements and other changes. |
| `winter`, `reveal` | Winter progress precedes any replacement. A normal reveal supplies the face-up card ID added to the clearing. |
| `clear` | Clearing IDs in table order and the cause (`limit` or `effect`). |

A move can represent several cards. Animation steps do not consume history entries. Older snapshots can lack source, face and payment details. Keep those entries as recorded and display only known facts. Clients predating `reveal` and `clear` need a refresh to display those entries.

## Mole choices

`playPaidCards.plans` belongs only to the acting seat. Its hand and forest preview reflect the reservations. Scores, public moves and every other seat still reflect committed plays. A missing plan in an older save means an empty draft. Send `undo` or `commit` as the choice ID, or decline to discard all reservations. See the [client flow](../client/turns.md#mole-planning).

After commitment, `chooseMoleCard` exposes a list of opaque choice IDs, species, zero-based tree indices, slots and active bonuses. Send one of the current IDs to resolve that card next. The [server queue](../server/game.md#mole-batches) owns all continuations. Update client and server together. Players with an older open tab must refresh to see the new controls.

## Account lists

On connect or reconnect, `games_list_update` carries an array of unfinished summaries and a second argument with the count of completed games. Each subsequent `game_summary_update` carries just the changed `GameSummary` for the receiving account. Use the room code to replace an entry or remove it when it ends. A fresh initial event replaces both the list and count after missed events.

`GET /api/games/history?page=0&query=...` returns a `GameHistoryPage` of three or fewer completed summaries for the signed-in account. Page numbers start at zero and clamp to the last page. The total counts matches before paging. Search matches literal room-code and player-name substrings. Never include full game state, hands or cave contents in either list.
