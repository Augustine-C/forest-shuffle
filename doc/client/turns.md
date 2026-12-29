# Rooms, turns and reconnects

## Enter and resume a room

[App.tsx](../../client/src/App.tsx) connects the shared socket after authentication. Creating a room establishes the host. Joining uses the invite code. Opening an existing room restores the player's seat. On reconnect, the app sends `open_game` for the current room. It never replays the previous move. `SessionNotice` distinguishes connecting, restoring, failure and success. Announce recovery only after receiving the requested room state, lobby players or account list. Translate server errors at display time so changing language keeps the recovery action available.

`game_joined` sets the room, seat and status. A lobby receives `player_list_update`. For play and results, `game_start` supplies `{ gameState }` and `game_state_update` supplies the next state directly. The [account list](../shared/README.md#account-lists) receives one summary for each changed room. See [room lifecycle](../server/README.md#room-and-action-lifecycle).

Invites preserve the browser origin and port. On loopback, replace the hostname with the authenticated server's LAN suggestion. When no single address is available, share the room code. A failed sign-out keeps the current view and offers retry. A successful logout or a `session_closed` event clears local seat data. A failed initial session check can be retried without losing the invitation.

## Turn indicators

The online journal button shows the acting seat and highlights your turn in gold. Wide screens also show the opening phase or the one-based turn number used in history. The browser title identifies your active room while connected.

[TurnNotice](../../client/src/components/TurnFeedback.tsx) compares the active seat, opening mulligan phase and turn number between live snapshots. A same-seat increment indicates an extra turn. The non-interactive status appears for 2.6 seconds even with reduced motion. Keep it mounted between actions but unmount during restoration so a resumed snapshot establishes a new baseline. Revisions alone must never retrigger it.

## Public action journal

The journal opens from the acting seat or the results and lists the last 20 [public moves](../shared/README.md#reading-public-moves), newest first. Select a thumbnail to inspect a public card even after it has left the clearing. Payments appear in order before the played face. Split placements and their effects expose only the played half. Deck draws, cave transfers and face-down plantings have no thumbnail. Missing details on old moves stay omitted.

Live feedback starts from the current sequence on entry and reconnect. When several moves arrive together, a winter takes precedence, then a placement, then other actions ahead of automatic reveals and sweeps. The journal preserves each move regardless of which one was announced.

## Watching another seat

[usePlayback](../../client/src/components/usePlayback.ts) exposes the current opponent move, its timed flights and a single skip action. [Playback](../../client/src/components/playback.ts) consumes fresh public moves in sequence order. Use the move's player ID even if a later seat is already active. Append to a running queue without restarting its timer. A gap in history, a room change, reconnect or game end discards the queue. Reduced motion uses the brief text feedback.

[TablePlayback](../../client/src/components/TablePlayback.tsx) shows payments and the placement over roughly 2–3 seconds, then plays subsequent reveals, draws, abilities and clearing changes. The public slot determines both the visible half and the side of the host tree. A deck draw shows only backs. Never infer a hidden face or a past move from the current hand or clearing.

A turn notice appears immediately. Skip ends the whole remaining queue. Beginning a dock interaction on your turn also takes over, without consuming the input, closing a reader or issuing an extra action. The server turn and the player's draft never wait for a timer.

## Viewing your forest between turns

The main scene follows the player whose move is playing, then the active seat. Manual forest selection lasts for the current turn. Selecting the active player again resumes following. The live hand and clearing still belong to the local seat, so the first input can take over even when the main scene is showing the previous player.

[PlanningForest](../../client/src/components/forest/PlanningForest.tsx) adds a read-only list of your trees and their occupants. Each arrow indicates the attached side. Inspecting a resident shows the exposed half. Opening details does not select a card for play. The reader belongs to the game and stays open across turn changes. Only the main scene uses WebGL.

Drag the divider, use its arrow keys, or press Home or End to adjust the share from 25% to 55%. The panel starts at 35%, expanded on wide displays and collapsed on phones. Wide and compact layouts remember their own size and expansion in local storage. On narrow portrait screens the panel opens below the main scene.

## Draft and submit

[Game.tsx](../../client/src/components/Game.tsx) owns the draft. [turnFlow.ts](../../client/src/components/turnFlow.ts) computes hints, bonus matches and public feedback. Required choices temporarily reveal the hand or clearing while preserving the player's layout preference.

| Intent | Event and transition |
| --- | --- |
| Draw | `draw_card` carries the source and, for the clearing, one card ID. If another draw remains, `chooseDrawSource` uses `resolve_pending_action`. The first card is already taken. |
| Play | Preview the tree or select the slot and split half. Choose payment cards and confirm `play_card`. A face-down sapling has no attachment target or payment. |
| Follow up | Match the pending action to the local seat. Free and paid plays use `play_pending_card` and `play_pending_paid_card`. Other choices use `resolve_pending_action`. |
| Undo a draft | Back or Escape unwinds the latest unconfirmed step. Cancel clears the preview. Let open dialogs and the map handle Escape first. |

Selecting matching symbols only fills the payment draft. Preserve existing choices, show the count and bonus eligibility, and allow undo before explicit confirmation. After a pointer selects matches, disable the replacement confirmation button for 400 ms to prevent a double tap. Keyboard selection moves focus directly to confirmation. Block repeated activation during submission, including a held Enter key when focus moves to a follow-up choice.

Online sends carry the current revision and lock repeated submissions. A newer revision invalidates stale selections. Show the player what changed before they choose again. Lessons use `lesson.submit` locally. Keep both paths aligned with [engine resolution](../server/game.md).

## Mole planning

During `playPaidCards`, each `play_pending_paid_card` reserves a card, its payment and a position. The acting seat receives the remaining hand and a private forest preview, so later cards can attach to a planned tree. Both views use this same preview. Only the current unsubmitted selection is local.

[MoleActions](../../client/src/components/MoleActions.tsx) shows the newest addition first. Send `resolve_pending_action` with `choiceId` set to `undo` or `commit` to remove that addition or play the full plan. Declining discards the plan and ends this Mole's selection. Once committed, choose the next card by its supplied ID during `chooseMoleCard`. Resolve its normal triggers and abilities before selecting again. After reconnecting, use the server's current plan or choices.

## Check a change

Run `node scripts/testTurnFlow.mjs` for prompts and selection helpers. With two accounts, try a mixed draw, a split-card preview, a cancelled payment and reconnecting mid-choice. Check that the second player sees only [public information](../shared/README.md). Follow the [browser checks](README.md#browser-checks) for language and input coverage.

When a browser tab changes accounts, the cookie can change before another tab reconnects. The client includes its expected account on history, profile, password and logout requests and on the Socket.IO handshake. Reject a mismatch and reload identity before displaying any other seat.
