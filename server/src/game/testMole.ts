import assert from 'node:assert/strict';
import { createEnhancedCard, type EnhancedCard } from './cards';
import { GameState } from './gameState';
import { serializeGameState } from './serialization';

const card = (id: number) => createEnhancedCard(id)!;
const ids = (cards: EnhancedCard[]) => cards.map(item => item.cardId);
const hand = (game: GameState) => ids(game.players.get('a')!.hand);
const commit = (game: GameState) => game.resolvePendingAction('a', [], false, 'commit');
const pass = (game: GameState) => game.resolvePendingAction('a', [], true);

function fixture(remaining: number[], deck: number[] = [], mushroom?: number): GameState {
    const game = new GameState(2);
    game.addPlayer('a', 'socket-a', 'Alice', true);
    game.addPlayer('b', 'socket-b', 'Ben');
    const player = game.players.get('a')!;
    player.forest = [{ tree: card(1) }, { tree: card(2) }];
    if (mushroom) player.forest[1].bottom = [{ card: card(mushroom), speciesIndex: 1 }];
    player.hand = [141, 30, 31, ...remaining].map(card);
    game.deck = deck.map(card);
    game.playCard('a', 141, [30, 31], 1, 0, 'bottom');
    return game;
}

function use(game: GameState, name: string, bonus = false) {
    const action = game.pendingAction;
    assert.equal(action?.kind, 'chooseCardEffectAndBonus');
    assert.equal(action.cardName, name);
    assert.equal(Boolean(action.bonusText), bonus);
    game.resolvePendingAction('a', [], false, undefined, true, bonus);
}

function order(game: GameState) {
    const action = game.pendingAction;
    assert.equal(action?.kind, 'chooseMoleCard');
    return action.choices;
}

function next(game: GameState, name: string) {
    const choice = order(game).find(option => option.cardName === name);
    assert.ok(choice, 'Missing choice for ' + name);
    game.resolvePendingAction('a', [], false, choice.id);
}

function rejects(game: GameState, attempt: () => void) {
    const before = game.toSnapshot();
    assert.throws(attempt);
    assert.deepEqual(game.toSnapshot(), before, 'rejection must not change any saved state');
}

// Accept an old snapshot without a draft. Undo releases both payment and position.
{
    const initial = fixture([23, 126, 32, 137, 33]);
    use(initial, 'Mole');
    const legacy = initial.toSnapshot();
    assert.equal(legacy.pendingAction?.kind, 'playPaidCards');
    delete legacy.pendingAction.plans;
    const game = GameState.fromSnapshot(legacy);
    rejects(game, () => commit(game));
    rejects(game, () => game.resolvePendingAction('a', [], false, 'undo'));
    rejects(game, () => game.playPendingPaidCard('b', 23, []));
    game.playPendingPaidCard('a', 126, [32], 0, 0, 'top');
    rejects(game, () => game.playPendingPaidCard('a', 137, [32], 0, 1, 'top'));
    rejects(game, () => game.playPendingPaidCard('a', 137, [126], 0, 1, 'top'));
    rejects(game, () => game.playPendingPaidCard('a', 137, [33], 0, 0, 'top'));
    rejects(game, () => game.playPendingPaidCard('a', 32, []));
    rejects(game, () => game.playPendingPaidCard('a', 126, [33], 0, 1, 'top'));
    rejects(game, () => game.resolvePendingAction('a', [23], false, 'commit'));
    rejects(game, () => game.resolvePendingAction('a', [], true, 'commit'));
    game.resolvePendingAction('a', [], false, 'undo');
    game.playPendingPaidCard('a', 137, [32], 0, 0, 'top');
    pass(game);
    assert.deepEqual(hand(game), [23, 126, 32, 137, 33]);
    assert.equal(game.players.get('a')!.forest[0].top, undefined);
    assert.deepEqual(ids(game.clearing), [30, 31]);
    assert.equal(game.activePlayerIndex, 1);
}

// A new tree can host a card in the same batch. Before commitment only Alice sees it.
{
    let game = fixture([23, 127, 33, 34], [40, 41, 42, 43, 44, 45], 145);
    use(game, 'Mole');
    const before = game.toSnapshot();
    const observer = JSON.stringify(serializeGameState(game, 'b'));
    game.playPendingPaidCard('a', 23, []);
    game.playPendingPaidCard('a', 127, [33, 34], 0, 2, 'top');
    game = GameState.fromSnapshot(game.toSnapshot());
    const own = serializeGameState(game, 'a');
    assert.equal(own.pendingAction?.kind, 'playPaidCards');
    assert.equal(own.pendingAction.plans?.length, 2);
    assert.equal(own.pendingAction.plans?.[1].bonusActive, true);
    assert.deepEqual(own.players[0].hand, []);
    assert.equal(own.players[0].forest[2].top?.[0].card.cardId, 127);
    assert.equal(JSON.stringify(serializeGameState(game, 'b')), observer);
    assert.deepEqual(game.toSnapshot().players, before.players);
    assert.deepEqual(game.toSnapshot().deck, before.deck);
    commit(game);
    assert.deepEqual(hand(game), []);
    assert.deepEqual(ids(game.clearing), [30, 31, 33, 34, 40]);
    assert.deepEqual(game.history.slice(-3).map(move => move.kind), ['plant', 'place', 'reveal']);
    const placed = game.history[game.history.length - 2];
    assert.equal(placed.kind, 'place');
    assert.deepEqual(placed.paymentCardIds, [33, 34]);
    game = GameState.fromSnapshot(game.toSnapshot());
    assert.equal(order(game).length, 2);
    assert.equal(order(game).find(item => item.cardName === 'Tawny Owl')?.bonusActive, true);
    rejects(game, () => game.resolvePendingAction('a', [], false, 'unknown'));
    rejects(game, () => pass(game));
    next(game, 'Tawny Owl');
    assert.equal(game.pendingAction?.kind, 'triggeredDraws');
    game = GameState.fromSnapshot(game.toSnapshot());
    game.resolvePendingAction('a', [], false, '145:1');
    assert.deepEqual(hand(game), [41], 'Penny Bun resolves before the selected card');
    use(game, 'Tawny Owl', true);
    assert.deepEqual(hand(game), [41, 42, 43, 44]);
    rejects(game, () => game.playPendingPaidCard('a', 41, [42]));
    use(game, 'Birch');
    assert.deepEqual(hand(game), [41, 42, 43, 44, 45]);
    assert.equal(game.pendingAction, undefined);
    assert.equal(game.activePlayerIndex, 1);
}

// A second Mole has its own draft. It can spend the first batch's draw before the Jay resolves.
{
    let game = fixture([23, 159, 33, 34, 126, 32, 73], [38, 36]);
    use(game, 'Mole');
    game.playPendingPaidCard('a', 23, []);
    game.playPendingPaidCard('a', 159, [33, 34], 1, 1, 'bottom');
    game.playPendingPaidCard('a', 126, [32], 0, 1, 'top');
    commit(game);
    next(game, 'Birch');
    use(game, 'Birch');
    assert.deepEqual(hand(game), [73, 36]);
    next(game, 'Mole');
    use(game, 'Mole');
    game.playPendingPaidCard('a', 73, [36], 0, 2, 'left');
    game = GameState.fromSnapshot(game.toSnapshot());
    commit(game);
    assert.deepEqual(ids(game.clearing), [30, 31, 33, 34, 32, 38, 36]);
    use(game, 'Raccoon');
    assert.equal(game.pendingAction?.kind, 'exchangeHandForDeck');
    game = GameState.fromSnapshot(game.toSnapshot());
    pass(game);
    use(game, 'Eurasian Jay');
    assert.equal(game.pendingAction, undefined);
    assert.equal(game.turnNumber, 1);
    assert.equal(game.activePlayerIndex, 0);
}

// A draft containing only a face-down sapling needs no resolution choice.
{
    const game = fixture([36]);
    use(game, 'Mole');
    game.playPendingPaidCard('a', 36, [], 0, undefined, undefined, true);
    commit(game);
    assert.equal(serializeGameState(game, 'b').players[0].forest[2].tree.cardId, -3);
    const plant = game.history[game.history.length - 1];
    assert.equal(plant.kind, 'plant');
    assert.equal(plant.species, undefined);
    assert.equal(game.pendingAction, undefined);
    assert.equal(game.activePlayerIndex, 1);
}

// The Gnat can add a bat before the Barn Owl checks its condition in the same batch.
{
    const game = fixture([98, 71, 220, 32, 33]);
    use(game, 'Mole');
    game.playPendingPaidCard('a', 98, [], 1, 0, 'right');
    game.playPendingPaidCard('a', 220, [32, 33], 0, 1, 'top');
    commit(game);
    next(game, 'Gnat');
    use(game, 'Gnat');
    game.playPendingFreeCard('a', 71, 1, 1, 'right');
    pass(game);
    use(game, 'Barn Owl');
    assert.equal(game.pendingAction, undefined);
    assert.equal(game.activePlayerIndex, 0);
}

// The third winter can interrupt the original Mole or any later stage. No work may resume.
function ended(game: GameState) {
    const saved = game.toSnapshot();
    assert.equal(saved.gameEnded, true);
    assert.equal(saved.winterCardsDrawn, 3);
    assert.equal(saved.pendingAction, undefined);
    assert.deepEqual(saved.pendingActions, []);
    assert.deepEqual(saved.deferredChoiceResolutions, []);
    assert.deepEqual(saved.deferredBonusResolutions, []);
    assert.equal(saved.extraTurnsPending, 0);
    assert.deepEqual(ids(saved.deck), [37]);
}

{
    const game = fixture([23], [67, 37], 150);
    game.winterCardsDrawn = 2;
    game.resolvePendingAction('a', [], false, '150:1');
    ended(game);
    assert.deepEqual(hand(game), [23]);
}

{
    const game = fixture([23, 126, 32], [67, 37]);
    game.winterCardsDrawn = 2;
    use(game, 'Mole');
    game.playPendingPaidCard('a', 23, []);
    game.playPendingPaidCard('a', 126, [32], 0, 2, 'top');
    commit(game);
    ended(game);
    assert.equal(game.players.get('a')!.forest[2].top?.[0].card.cardId, 126);
    assert.deepEqual(ids(game.clearing), [30, 31, 32]);
}

{
    const game = fixture([23, 24, 126, 32], [35, 36, 67, 37]);
    game.winterCardsDrawn = 2;
    use(game, 'Mole');
    game.playPendingPaidCard('a', 23, []);
    game.playPendingPaidCard('a', 24, []);
    game.playPendingPaidCard('a', 126, [32], 0, 0, 'top');
    commit(game);
    next(game, 'Eurasian Jay');
    use(game, 'Eurasian Jay');
    next(game, 'Birch');
    use(game, 'Birch');
    ended(game);
}

console.log('✅ Mole draft, commitment, resolution and interruption checks passed');
