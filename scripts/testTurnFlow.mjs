import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildBook, exampleCards } from '../client/src/components/rulesBook.ts';
import cards from '../server/src/game/data/cardsData.json' with { type: 'json' };
import { bonusPayments, eligibleSpecies, latestAction, standings, turnHint } from '../client/src/components/turnFlow.ts';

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
