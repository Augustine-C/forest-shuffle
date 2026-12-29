# Game engine

Paths below are relative to [the server](../../server/).

## Responsibilities

- `src/game/gameState.ts` coordinates setup, turns and pending resolutions. Use `deck.ts` for deck construction, `cardMatching.ts` for matching, `effectsEngine.ts` for effects and `scoringEngine.ts` for scores. Trace card definitions through `cards.ts`, `cardDefinitions.ts` and `data/`. See [reference conversions](../help/README.md) before regenerating JSON.
- Validate turn or pending-action ownership, card identity, split half, costs, target and slot before changing state. Cover both draw sources, clearing limits, nested effects, optional bonuses and winter replacement or termination where relevant.
- Keep modules imported by client lessons browser-compatible. Place SQLite, filesystem and network code outside that dependency graph. Update [shared contracts](../shared/README.md), client prompts and lesson fixtures together when action shapes change.

## From an action to the next turn

[GameState](../../server/src/game/gameState.ts) handles a command from the [room handler](README.md#room-and-action-lifecycle) or a local lesson. Setup chooses the decks and starting player, then handles eligible initial mulligans.

### Choose one normal action

- **Draw.** `playerDrawsTwo` caps a normal draw at the smaller of two and the remaining space in a ten-card hand. `resolveDrawSource` handles one card per choice. A deck draw takes no clearing IDs. A clearing draw removes exactly one available card. Once the first draw succeeds, a remaining choice cannot cancel that draw.
- **Play.** `playCardInternal` handles the selected card, half, payment and placement. Use `placement.ts` for shared preview and placement rules. Verify both orientation and exposed half before payment. Preserve the distinction between planting a sapling and attaching a species.

### Resolve pending choices and advance

- **Resolve.** A play can pause for an effect, bonus or triggered draw. `pendingAction` holds the current choice. The queue holds subsequent work. `completePendingAction` can resume a deferred bonus internally. Preserve resolution IDs, remaining work and extra turns through snapshot restore. A reconnect must resume the same decision.
- **Advance.** Once the action finishes, `finishTurn` clears a clearing of ten or more cards and increments the turn number. A pending extra turn keeps the same seat. Otherwise play advances to the next seat.

[effectsEngine.ts](../../server/src/game/effectsEngine.ts) handles winter cards during deck draws and reveals into the clearing. The first two winters are recorded and replaced. The third ends play immediately. Check that no follow-up choice continues after termination. [scoringEngine.ts](../../server/src/game/scoringEngine.ts) supplies the score breakdowns used in [viewer state](../shared/README.md).

## Public history

Publish committed payments in their selected order on the corresponding placement. A normal tree reveal adds its own event after any intervening winters. At turn end, record a sweep before incrementing the turn or moving to another seat. A removal effect uses the same public clearing snapshot with a different cause. A transfer to a cave reports only source and count.

Use [public moves](../shared/README.md#reading-public-moves) for these facts. Avoid reconstructing a move from the final clearing, which may already be empty. Run `npm --prefix server run test:history` for visibility, sequencing, legacy saves and retention.

## Mole batches

Follow [Mole in the appendix](../../help/game-rules/appendix.md). The original Mole resolves its permanent draws first.

1. Reserve each card, payment and position with `playPendingPaidCard`. [playPlan.ts](../../server/src/game/playPlan.ts) checks the cumulative plan on a copy, including earlier trees, occupied slots and spent cards. [Viewer state](../shared/README.md) projects the draft for its owner. No payment, move, score or reveal is published yet.
2. At commitment revalidate all plays, apply them on the original tree objects and publish costs and moves before revealing for trees. Resolving cards can no longer extend this batch. Discarding the draft instead passes directly to the enclosing continuation.
3. Queue the remaining card choices ahead of the enclosing bonus. Start the last card automatically. Each chosen card gets its permanent draws, then its effect and bonus. Recheck conditional abilities at resolution time. A second Mole gets a fresh hand selection including newly drawn cards. Complete it before resuming the first.
4. Preserve the queue and resolution IDs in snapshots. A third winter clears all outstanding work. Apply accumulated extra turns only after the entire queue finishes.

Run `npm --prefix server run test:mole` for [batch regressions](../../server/src/game/testMole.ts). Check [both browser layouts](../development/automation.md) after changing the protocol.

## Printed abilities and scoring

- [effectsEngine.ts](../../server/src/game/effectsEngine.ts) maps normalized card keys to typed effects and bonuses. Keep printed descriptions for display. Register passive abilities explicitly and resolve them through placement, triggers or scoring. Run `npm --prefix server run test:abilities` when updating cards.
- Count a filled sapling for Beech Marten, but never use its hidden species for Red Squirrel or Chaffinch. Shrubs do not count as full trees. See the [appendix](../../help/game-rules/appendix.md) and [tree rules](../../help/game-rules/rules.md).
- For Chamois, use the symbol on each actual card. In contrast to the appendix's species list, [the Alpine sheet](../../help/assets/mountain.jpg) shows Douglas Fir on A20 (card 181), consistent with the runtime data.

## Regression cases

Use the [server tests](README.md#tests) for the affected path. For example, draw from the clearing at nine cards, try the same ID after removal, restore a nested bonus from a snapshot, and draw a third winter during an effect. Compare both the saved state and each seat's visible result.

## Fixed two-seat tutorial

The browser runs [the scenario](../../server/src/game/tutorial.ts) locally. The fixed deal and short deck go through the usual actions, costs, pending choices, scoring and winter checks. Each step lists the accepted commands in stable order. The opponent takes the first option. Learners can change draw order and choose which payment to keep for the final combination. Canonicalize payment order before applying commands so a choice index replays deterministically. Bump the client bookmark version when changing the meaning of existing indices. Run `npm --prefix server run test:tutorial` to exhaust the branches and test rejected commands.
