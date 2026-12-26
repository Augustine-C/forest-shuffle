import assert from 'node:assert/strict';
import { bonusPayments, eligibleSpecies, lastMove, standings, turnHint } from '../client/src/components/turnFlow.ts';

assert.match(turnHint(0, 0, false), /^Draw 2 from the deck$/);
assert.match(turnHint(6, 2, true), /抽 2 张（牌库或空地）/);
assert.match(turnHint(9, 3, false), /draw 1 from/);
assert.doesNotMatch(turnHint(10, 3, true), /抽/);
assert.doesNotMatch(turnHint(10, 0, false), /draw/i);

const fox = { name: 'Red Fox', treeSymbol: 'Oak', speciesData: { name: 'Red Fox', tags: ['Mammal'], bonus: '', cost: 2 } };
const owl = { name: 'Tawny Owl', treeSymbol: 'Beech', speciesData: { name: 'Tawny Owl', tags: ['Bird'], bonus: 'Receive 2 cards', cost: 2 } };
const split = { cardId: 1, species: [fox, owl] };
const hand = [split, { cardId: 2, species: [owl] }, { cardId: 3, species: [fox, owl] }, { cardId: 4, species: [fox] }];
assert.equal(eligibleSpecies(fox, { eligibleTag: 'Bird' }), false);
assert.equal(eligibleSpecies(owl, { eligibleTag: 'Bird' }), true);
assert.equal(eligibleSpecies(fox, { eligibleSpecies: 'red fox' }), true);
assert.deepEqual(bonusPayments(hand, split, 1), [2, 3]);
assert.equal(bonusPayments(hand, split, 0), undefined);

const player = { id: 'a', name: 'Alice' };
const others = [{ id: 'b', name: 'Bob' }, { id: 'c', name: 'Carol' }];
const results = standings([player, ...others], { a: 5, b: 7, c: 7 });
assert.deepEqual(results.map(row => [row.player.id, row.rank]), [['b', 1], ['c', 1], ['a', 3]]);
const state = (forest, handCount = 4) => ({
  players: [{ ...player, forest, hand: [], handCount }], activePlayerIndex: 0, turnNumber: 8
});
const tree = { tree: split, isSapling: true };
assert.deepEqual(lastMove(state([]), state([tree])), { player, kind: 'plant', count: 1, species: undefined });
assert.deepEqual(lastMove(state([tree]), state([{ ...tree, bottom: [{ card: split, speciesIndex: 1 }] }])),
  { player, kind: 'place', species: 'Tawny Owl', tree: 1 });
assert.deepEqual(lastMove(state([]), state([], 5)), { player, kind: 'draw', count: 1 });
assert.equal(lastMove(state([]), state([])), undefined);
assert.equal(lastMove(state([]), { ...state([], 6), turnNumber: 11 }), undefined);
console.log('Checked turn hints, payments, public move feedback and tied rankings.');
