import assert from 'node:assert/strict';
import { createEnhancedCard } from './cards';
import { GameState } from './gameState';
import { serializeGameState } from './serialization';

const cards = (...ids: number[]) => ids.map(id => createEnhancedCard(id)!);
function table() {
    const game = new GameState(2);
    game.addPlayer('a', '', 'Alice', true);
    game.addPlayer('b', '', 'Bob');
    game.deck = [];
    return game;
}

// Do not infer moves from hand size. A payment and an instant refill may cancel
// out, and the bonus may run several requests after the payment.
const chain = table();
const alice = chain.players.get('a')!;
alice.forest = [{ tree: createEnhancedCard(90)!, isSapling: true }];
alice.hand = cards(214, 41, 132);
chain.clearing = cards(30, 31, 32);
assert.throws(() => chain.playCard('a', 214, [], 0, 0, 'top'), /Payment/);
assert.equal(chain.history.length, 0);
chain.playCard('a', 214, [41], 0, 0, 'top');
chain.resolvePendingAction('a', [], false, undefined, true, true);
assert.deepEqual(chain.history.map(move => move.kind), ['place', 'effect']);
assert.throws(() => chain.resolvePendingAction('a', [12345]), /no longer/);
assert.equal(chain.history.length, 2);
chain.resolvePendingAction('a', [30]);
chain.revision = 7;
const resumed = GameState.fromSnapshot(chain.toSnapshot());
assert.equal(serializeGameState(resumed, 'b').revision, 7);
resumed.resolvePendingAction('a', [31, 32]);
const view = serializeGameState(resumed, 'b');
assert.deepEqual(view.history, [
    { seq: 1, turn: 0, playerId: 'a', kind: 'place', species: 'Eurasian Magpie', tree: 1, slot: 'top', paid: 1, cardId: 214, paymentCardIds: [41] },
    { seq: 2, turn: 0, playerId: 'a', kind: 'effect', species: 'Eurasian Magpie', cardId: 214, slot: 'top' },
    { seq: 3, turn: 0, playerId: 'a', kind: 'draw', count: 1, source: 'clearing', cardIds: [30] },
    { seq: 4, turn: 0, playerId: 'a', kind: 'bonus', species: 'Eurasian Magpie', cardId: 214, slot: 'top' },
    { seq: 5, turn: 0, playerId: 'a', kind: 'cave', count: 2, source: 'clearing' }
]);
assert.deepEqual(view.history, serializeGameState(resumed, 'a').history);
assert.deepEqual(view.players[0].hand, []);
assert.deepEqual(view.players[0].cave, []);
assert.equal(view.players[0].forest[0].tree.cardId, -1);
assert.equal(view.players[0].forest[0].top![0].card.cardId, 214);
assert.equal(resumed.players.get('a')!.forest[0].tree.cardId, 90, 'private snapshot retains identity');
assert.doesNotMatch(JSON.stringify(view), /"cardId":(?:90|30|31|32|132)\b|Red Deer|Bullfinch/);

// A hand-to-cave exchange never identifies the discarded or replacement cards.
const exchange = table();
exchange.players.get('a')!.forest = [{ tree: createEnhancedCard(23)! }];
exchange.players.get('a')!.hand = cards(73, 32, 130, 131);
exchange.deck = cards(132, 133);
exchange.playCard('a', 73, [32], 0, 0, 'left');
exchange.resolvePendingAction('a', [], false, undefined, true);
exchange.resolvePendingAction('a', [131, 130]);
const exchanged = serializeGameState(exchange, 'b');
assert.deepEqual(exchanged.history.slice(-2), [
    { seq: 3, turn: 0, playerId: 'a', kind: 'cave', source: 'hand', count: 2 },
    { seq: 4, turn: 0, playerId: 'a', kind: 'draw', source: 'deck', count: 2 }
]);
assert.doesNotMatch(JSON.stringify(exchanged), /\b13[0-3]\b/);

// Saplings carry a public position and count only, even in final scoring.
const winter = table();
winter.players.get('a')!.hand = cards(90);
winter.playCard('a', 90, [], 0, undefined, undefined, true);
winter.deck = cards(67, 24, 68, 69, 25);
winter.playerDrawsTwo('b', 'deck');
winter.resolvePendingAction('b', [], false, 'deck');
assert.equal(winter.gameEnded, true);
assert.deepEqual(winter.history, [
    { seq: 1, turn: 0, playerId: 'a', kind: 'plant', tree: 1, count: 1, paid: 0 },
    { seq: 2, turn: 1, playerId: 'b', kind: 'winter', count: 1 },
    { seq: 3, turn: 1, playerId: 'b', kind: 'draw', count: 1, source: 'deck' },
    { seq: 4, turn: 1, playerId: 'b', kind: 'winter', count: 2 },
    { seq: 5, turn: 1, playerId: 'b', kind: 'winter', count: 3 }
]);
for (const playerId of ['a', 'b']) {
    assert.doesNotMatch(JSON.stringify(serializeGameState(winter, playerId)), /"cardId":90\b|Red Deer|Fallow Deer/);
}

const planting = table();
planting.players.get('a')!.hand = cards(24);
planting.deck = cards(67, 33);
planting.playCard('a', 24, []);
assert.deepEqual(planting.history, [
    { seq: 1, turn: 0, playerId: 'a', kind: 'plant', tree: 1, count: 1, paid: 0, species: 'Birch', cardId: 24, paymentCardIds: [] },
    { seq: 2, turn: 0, playerId: 'a', kind: 'winter', count: 1 },
    { seq: 3, turn: 0, playerId: 'a', kind: 'reveal', cardId: 33 }
]);

// A whole payment, placement, reveal and sweep can happen before either seat gets a snapshot.
const sweep = table();
sweep.players.get('a')!.hand = cards(1, 23);
sweep.deck = cards(33);
sweep.clearing = cards(34, 35, 36, 37, 38, 39, 40, 41);
sweep.playCard('a', 1, [23]);
assert.equal(sweep.activePlayerIndex, 1);
assert.deepEqual(sweep.clearing, []);
assert.deepEqual(serializeGameState(GameState.fromSnapshot(sweep.toSnapshot()), 'b').history, [
    { seq: 1, turn: 0, playerId: 'a', kind: 'plant', tree: 1, count: 1, paid: 1, species: 'Linden', cardId: 1, paymentCardIds: [23] },
    { seq: 2, turn: 0, playerId: 'a', kind: 'reveal', cardId: 33 },
    { seq: 3, turn: 0, playerId: 'a', kind: 'clear', reason: 'limit', cardIds: [34, 35, 36, 37, 38, 39, 40, 41, 23, 33] }
]);

const mixed = table();
mixed.deck = cards(129);
mixed.clearing = cards(31);
mixed.playerDrawsTwo('a', 'clearing', 31);
mixed.resolvePendingAction('a', [], false, 'deck');
const observer = serializeGameState(mixed, 'b');
assert.deepEqual(observer.history, [
    { seq: 1, turn: 0, playerId: 'a', kind: 'draw', count: 1, source: 'clearing', cardIds: [31] },
    { seq: 2, turn: 0, playerId: 'a', kind: 'draw', count: 1, source: 'deck' }
]);
assert.doesNotMatch(JSON.stringify(observer), /\b129\b/);
const oldHistory = table().toSnapshot();
oldHistory.history = [{ seq: 41, turn: 0, playerId: 'a', kind: 'draw', count: 1 }];
const legacy = GameState.fromSnapshot(oldHistory);
legacy.deck = cards(24);
legacy.playerDrawsTwo('a', 'deck');
assert.deepEqual(legacy.history[0], oldHistory.history[0]);
assert.equal(legacy.history[1].seq, 42);

// Legacy snapshots have no revision or history. Never reconstruct earlier
// choices from the private zones, and never reuse an expired sequence number.
const oldSave = table().toSnapshot();
delete oldSave.revision;
delete oldSave.history;
const restored = GameState.fromSnapshot(oldSave);
assert.equal(restored.revision, 0);
assert.deepEqual(restored.history, []);
for (let i = 0; i < 21; i++) {
    const actor = i % 2 ? 'b' : 'a';
    restored.players.get(actor)!.hand = cards(i + 1);
    restored.playCard(actor, i + 1, [], 0, undefined, undefined, true);
}
const roundTrip = GameState.fromSnapshot(restored.toSnapshot());
roundTrip.players.get('b')!.hand = cards(22);
roundTrip.playCard('b', 22, [], 0, undefined, undefined, true);
assert.deepEqual(roundTrip.history.map(move => move.seq), Array.from({ length: 20 }, (_, i) => i + 3));
console.log('✅ Public move order, privacy, winter interruption and history retention checks passed');
