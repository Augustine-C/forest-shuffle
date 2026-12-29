import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moveInHand, reconcileOrder } from '../client/src/components/forest/handOrder.ts';
import { choreography, updatePlayback } from '../client/src/components/playback.ts';
import { buildBook, exampleCards } from '../client/src/components/rulesBook.ts';
import cards from '../server/src/game/data/cardsData.json' with { type: 'json' };
import { inviteCode, myTurn, pastedCode, roomMessage } from '../client/src/components/roomFlow.ts';
import { bonusHint, bonusPayments, eligibleSpecies, latestAction, matchingPayment, paymentHint, standings, toggleClearingCard, turnHint } from '../client/src/components/turnFlow.ts';

assert.match(turnHint(0, 0, false), /^Draw 2 from the deck$/);
assert.match(turnHint(6, 2, true), /从牌库或空地抽 2 张/);
assert.match(turnHint(9, 3, true), /9\/10.*抽 1 张/);
assert.doesNotMatch(turnHint(9, 0, true), /空地/);
assert.match(turnHint(9, 3, false), /draw 1 from/);
assert.doesNotMatch(turnHint(10, 3, true), /抽/);
assert.doesNotMatch(turnHint(10, 0, false), /draw/i);

const game = { status: 'PLAYING', currentPlayerId: 'a', activePlayerId: 'a' };
assert.ok(myTurn(game));
assert.ok(!myTurn({ ...game, currentPlayerId: 'b' }));
assert.ok(!myTurn({ ...game, status: 'ENDED' }));
assert.ok(!myTurn({ ...game, activePlayerId: undefined }));
assert.equal(inviteCode(' ab1c '), 'AB1C');
assert.equal(inviteCode('abcde'), '');
assert.equal(pastedCode('http://localhost:3000/?room=xyz2'), 'XYZ2');
assert.equal(pastedCode('  xyZ2 '), 'XYZ2');
assert.equal(pastedCode('http://localhost:3000/?room=xyz22'), '');
assert.match(roomMessage('Room not found', true), /房间码/);
assert.match(roomMessage('Room not found', false), /code/);
assert.equal(roomMessage('Unknown error', false), 'Unknown error');

assert.deepEqual(toggleClearingCard([], 0, 1), [0]);
assert.deepEqual(toggleClearingCard([0], 9, 1), [9]);
assert.deepEqual(toggleClearingCard([9], 9, 1), []);
const pair = toggleClearingCard([1], 2, 2);
assert.deepEqual(pair, [1, 2]);
assert.deepEqual(toggleClearingCard(pair, 3, 2), [1, 2]);
assert.deepEqual(toggleClearingCard(pair, 1, 2), [2]);
assert.match(bonusHint('白桦', true, true, false, true), /每张支付牌.*白桦符号/);
assert.match(bonusHint('白桦', false, true, false, true), /不足/);
assert.match(bonusHint('白桦', true, false, true, true), /换掉/);
assert.match(bonusHint('Birch', true, true, true, false), /Bonus available/);
assert.match(paymentHint(2, 0, 3, true), /选 2 张其他手牌/);
assert.match(paymentHint(3, 0, 1, true), /还差 2 张/);
assert.match(paymentHint(2, 1, 3, true), /再选 1 张/);
assert.match(paymentHint(2, 2, 3, false), /clearing/);
assert.match(paymentHint(0, 0, 0, true), /无需支付/);
console.log('Checked invitations, turn ownership, clearing drafts and payment guidance.');

const fox = { name: 'Red Fox', treeSymbol: 'Oak', speciesData: { name: 'Red Fox', tags: ['Mammal'], bonus: '', cost: 2 } };
const owl = { name: 'Tawny Owl', treeSymbol: 'Beech', speciesData: { name: 'Tawny Owl', tags: ['Bird'], bonus: 'Receive 2 cards', cost: 2 } };
const split = { cardId: 1, species: [fox, owl] };
const hand = [split, { cardId: 2, species: [owl] }, { cardId: 3, species: [fox, owl] }, { cardId: 4, species: [fox] }];
assert.equal(eligibleSpecies(fox, { eligibleTag: 'Bird' }), false);
assert.equal(eligibleSpecies(owl, { eligibleTag: 'Bird' }), true);
assert.equal(eligibleSpecies(fox, { eligibleSpecies: 'red fox' }), true);
assert.deepEqual(bonusPayments(hand, split, 1), [2, 3]);
assert.equal(bonusPayments(hand, split, 0), undefined);
const matches = bonusPayments(hand, split, 1);
assert.deepEqual(matchingPayment(matches, [], 2), [2, 3]);
assert.deepEqual(matchingPayment(matches, [3], 2), [3, 2]);
assert.deepEqual(matchingPayment([2, 3, 5], [5], 2), [5, 2]);
assert.equal(matchingPayment(matches, [4], 2), undefined, 'preserve mismatched manual picks');
assert.equal(matchingPayment(matches, [2, 3], 2), undefined);
assert.equal(matchingPayment(matches, [], 3), undefined);
assert.equal(matchingPayment(undefined, [], 0), undefined);

const player = { id: 'a', name: 'Alice' };
const others = [{ id: 'b', name: 'Bob' }, { id: 'c', name: 'Carol' }];
const results = standings([player, ...others], { a: 5, b: 7, c: 7 });
assert.deepEqual(results.map(row => [row.player.id, row.rank]), [['b', 1], ['c', 1], ['a', 3]]);
const moves = [
  { kind: 'plant', seq: 1, tree: 1, paid: 0, count: 1 },
  { kind: 'winter', seq: 2, count: 1 },
  { kind: 'winter', seq: 3, count: 2 },
  { kind: 'draw', seq: 4, count: 1 }
];
assert.equal(latestAction(moves, 0), moves[2]);
assert.equal(latestAction(moves, 3), moves[3]);
assert.equal(latestAction(moves, 4), undefined);
assert.equal(latestAction(undefined, 0), undefined);
assert.equal(moves[0].kind, 'plant');
const swept = [moves[0], { kind: 'reveal', seq: 2, cardId: 12 }, { kind: 'clear', seq: 3, cardIds: [12] }];
assert.equal(latestAction(swept, 0), moves[0]);
assert.equal(latestAction(swept, 2), swept[2]);
console.log('Checked turn hints, payments, public move feedback and tied rankings.');

// Detect translated heading drift and broken deep links to split-card artwork.
const topics = ['overview', 'components', 'setup', 'draw', 'pay', 'place', 'effects', 'scoring', 'symbols', 'credits'];
for (const [language, file] of [['en', 'rules.md'], ['zh-CN', 'rules.zh-CN.md']]) {
  const source = readFileSync(new URL('../help/game-rules/' + file, import.meta.url), 'utf8');
  const { pages } = buildBook(language, source);
  assert.deepEqual(pages.map(page => page.id), topics);
  assert.deepEqual(pages.filter(page => page.lesson).map(page => page.id), Object.keys(exampleCards));
  for (const page of pages) {
    assert.ok(page.markdown.length > 0 && page.text.includes(page.title), language + ' ' + page.id);
  }
}
for (const [lesson, name] of Object.entries({ draw: 'Birch', pay: 'Linden', place: 'Red Fox', scoring: 'Goshawk' })) {
  const { card, side } = exampleCards[lesson];
  assert.equal(cards[card].species[side], name);
}
console.log('Checked bilingual rule chapters and illustrated card links.');


// A single snapshot can contain the paid play, its replacement reveal, a sweep
// and the new active seat. The actual actor is always the public move author.
const paidPlay = { kind: 'place', tree: 2, slot: 'right', cardId: 113, paid: 2, paymentCardIds: [42, 24] };
const batchMoves = [paidPlay, { kind: 'reveal', cardId: 30 }, { kind: 'clear', cardIds: [42, 24, 30], reason: 'limit' }]
  .map((entry, index) => ({ ...entry, seq: 10 + index, turn: 4, playerId: 'Holly' }));
const baseline = { room: 'PINE', seen: 9, queue: [] };
const playing = updatePlayback(baseline, 'PINE', batchMoves, 'Rowan');
assert.deepEqual(playing.queue.map(item => item.move.seq), [10, 11, 12]);
assert.deepEqual(playing.queue.flatMap(item => item.flights.map(f => [f.route, f.cardId])), [
  ['payment', 42], ['payment', 24], ['place', 113], ['reveal', 30], ['clear', 42], ['clear', 24], ['clear', 30],
]);
assert.equal(playing.queue[0].duration, 2400);
assert.equal(playing.queue[0].move.slot, 'right');
assert.ok(playing.queue.every(item => item.flights.every(f => f.delay + f.duration <= item.duration)));
assert.equal(updatePlayback(playing, 'PINE', batchMoves, 'Rowan'), playing, 'duplicate snapshot must not restart a flight');
assert.deepEqual(updatePlayback(playing, '', batchMoves, 'Rowan').queue, []);
assert.deepEqual(updatePlayback(playing, 'FIRS', batchMoves, 'Rowan').queue, []);
assert.deepEqual(updatePlayback(baseline, 'PINE', batchMoves.slice(1), 'Rowan').queue, [], 'do not replay a partial batch');
assert.deepEqual(updatePlayback(baseline, 'PINE', batchMoves, 'Holly').queue, [], 'own cards already have local feedback');
const nextMove = { seq: 13, playerId: 'Rowan', kind: 'draw', count: 1, source: 'deck' };
assert.deepEqual(updatePlayback(playing, 'PINE', [...batchMoves, nextMove], 'Rowan').queue, []);
assert.deepEqual(choreography(nextMove).flights.map(f => f.cardId), [undefined]);
assert.deepEqual(choreography({ kind: 'plant', count: 3, paid: 0 }).flights.map(f => f.cardId),
  [undefined, undefined, undefined]);
assert.deepEqual(choreography({ kind: 'draw', count: 2, source: 'clearing', cardIds: [7, 8] }).flights.map(f => f.cardId),
  [7, 8]);
console.log('Checked opponent playback ordering, hidden faces, gaps and takeover.');

const originalOrder = [41, 42, 43, 44];
const arranged = moveInHand(originalOrder, 41, 43);
assert.deepEqual(originalOrder, [41, 42, 43, 44]);
assert.deepEqual(arranged, [42, 43, 41, 44]);
assert.deepEqual(moveInHand(arranged, 41, 42), originalOrder);
assert.equal(reconcileOrder(arranged, originalOrder), arranged);
assert.deepEqual(reconcileOrder(arranged, [50, 41, 42, 44, 51]), [42, 41, 44, 50, 51]);
assert.equal(moveInHand(arranged, 99, 42), arranged);
assert.equal(moveInHand(arranged, 41, 99), arranged);
assert.equal(moveInHand(arranged, 41, 41), arranged);
console.log('Checked hand reordering, removal, new draws and stale destinations.');
