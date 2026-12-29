import assert from 'node:assert/strict';
import '../client/test/foliage.mjs';
import { cardLayout, plotRatio } from '../client/src/components/forest/cardLayout.ts';
import { figureVisibility, updateHabitats } from '../client/src/components/forest/visibility.ts';
import cards from '../server/src/game/data/cardsData.json' with { type: 'json' };
import species from '../server/src/game/data/speciesData.json' with { type: 'json' };
import atelier from '../client/src/data/atelier.json' with { type: 'json' };
import {
  compose, half, heightOf, interacts, keyOf, matchesSide, offset, plot, slots, story
} from '../client/src/components/forest/composition.ts';

import { resolveArrival, stagedForest } from '../client/src/components/forest/follow.ts';
import { clampShare, planningLayout } from '../client/src/components/forest/planning.ts';

assert.deepEqual(planningLayout(null, true), { open: false, share: 35 });
assert.deepEqual(planningLayout(null, false), { open: true, share: 35 });
assert.deepEqual(planningLayout('{"open":true,"share":43}', true), { open: true, share: 43 });
assert.deepEqual(planningLayout('{"open":true,"share":80}', false), { open: true, share: 55 });
assert.deepEqual(planningLayout('bad', true), planningLayout(null, true));
assert.equal(clampShare(-5), 25);
assert.equal(clampShare(42.8), 43);

const normalize = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const byName = new Map(Object.keys(species).map(key => [normalize(key), key]));
assert.equal(byName.size, Object.keys(species).length, 'Ambiguous normalized species names');
const catalog = Object.entries(cards).map(([id, entry]) => ({
  cardId: Number(id),
  orientation: entry.type,
  isSplitCard: ['hCard', 'vCard'].includes(entry.type),
  species: entry.species.filter(Boolean).map(name => {
    const key = byName.get(normalize(name));
    assert(key, 'Card ' + id + ' references ' + name);
    assert.equal(keyOf(name), key);
    return { name, speciesData: species[key] };
  })
}));

function checkFigure(figure) {
  assert(Object.hasOwn(atelier, figure.name), 'No model for ' + figure.name);
  assert.equal(figure.at.length, 3);
  assert(figure.at.every(Number.isFinite) && Number.isFinite(figure.angle ?? 0));
  assert(Number.isFinite(figure.size) && figure.size > 0 && heightOf(figure) > 0);
}

const trees = catalog.filter(c => c.orientation === 'Tree').map(tree => ({ tree }));
const oak = trees.find(t => t.tree.species[0].name === 'Oak');
const sides = catalog.find(c => c.orientation === 'hCard');
const forest = [oak, { tree: sides, isSapling: true }];
const snapshot = structuredClone(forest);
assert.deepEqual(compose([], 0), []);
assert.deepEqual(compose(forest, 0).map(f => f.name), ['Oak', 'Sapling']);
assert.deepEqual(compose(forest, 0, sides).map(f => f.name), ['Oak', 'Sapling']);
assert.deepEqual(slots.map(half), [0, 1, 0, 1]);
story.forEach(checkFigure);

// A committed batch can contain a new tree and a resident on an existing one.
// The reveal runs in the order seen by the observer, even after the seat changed.
const publicForest = [{ ...oak, left: [{ card: sides, speciesIndex: 0 }] }, { tree: { cardId: -2 }, isSapling: true }];
const play = { kind: 'place', playerId: 'a', tree: 1, slot: 'left', cardId: sides.cardId, seq: 16 };
const plant = { kind: 'plant', playerId: 'a', tree: 2, count: 1, seq: 17 };
const batch = [{ move: { kind: 'effect', playerId: 'a' } }, { move: play }, { move: plant }];
const pendingForest = stagedForest(publicForest, batch);
assert.equal(pendingForest.length, 1);
assert.deepEqual(pendingForest[0].left, []);
assert.equal(resolveArrival(pendingForest, play), undefined);
const firstForest = stagedForest(publicForest, batch.slice(1));
assert.deepEqual(stagedForest(publicForest, batch.slice(1), true), pendingForest, 'hold placement until payment finishes');
assert.equal(firstForest.length, 1);
assert.deepEqual(resolveArrival(firstForest, play), { id: String(sides.cardId), index: 0, seq: 16 });
assert.equal(resolveArrival(firstForest, { ...play, slot: 'right' }), undefined);
assert.equal(resolveArrival(firstForest, plant), undefined);
assert.deepEqual(resolveArrival(publicForest, plant), { id: '-2', index: 1, seq: 17 });
assert.equal(stagedForest(publicForest, [{ move: play }, { move: { ...plant, playerId: 'b' } }]), publicForest);
assert.equal(publicForest[0].left.length, 1);
assert.equal(publicForest.length, 2);

const inhabitants = new Map();
const covered = new Set();
for (const card of catalog) {
  const targets = card.orientation === 'hCard' ? ['left', 'right']
    : card.orientation === 'vCard' ? ['top', 'bottom'] : [];
  assert.deepEqual(slots.filter(side => matchesSide(card, side)), targets);
  if (card.orientation === 'Tree') {
    const preview = compose(forest, 1, card);
    assert.equal(preview.length, forest.length + 1);
    const host = preview.at(-1);
    assert(host.ghost && host.arrival === 'grow');
    assert.equal(host.name, keyOf(card.species[0].name));
    assert.deepEqual(host.at, plot(forest.length));
    checkFigure(host);
    covered.add(host.name);
    continue;
  }
  for (const [index, slot] of targets.entries()) {
    const expected = keyOf(card.species[index].name);
    const preview = compose(forest, 1, card, slot, tree => tree === forest[1]);
    assert.deepEqual(preview.filter(f => f.eligible).map(f => f.treeIndex), [1]);
    assert.equal(preview.filter(f => f.ghost).length, 1);
    const ghost = preview.find(f => f.ghost);
    assert.equal(ghost.treeIndex, 1);
    assert.equal(ghost.name, expected);
    assert.equal(ghost.slot, slot);
    checkFigure(ghost);

    const item = { card, speciesIndex: index };
    const placed = compose([oak, { ...forest[1], [slot]: [item] }], 0).at(-1);
    assert(!placed.ghost);
    assert.equal(placed.name, expected);
    assert.deepEqual(placed.at, ghost.at, 'The confirmed model should match the preview');
    assert.equal(placed.id, String(card.cardId));
    inhabitants.set(expected, { item, slot, placed });
    covered.add(expected);
  }
}
assert.deepEqual(covered, new Set(Object.keys(species)));
assert.deepEqual(forest, snapshot, 'Previews must not mutate game state');

// Check internationalized display-name collisions and distinct arrival paths.
assert(covered.has('Squeaker') && covered.has('SqueakerEdge'));
for (const [key, arrival, ground] of [
  ['RedFox', 'walk'], ['EuropeanHare', 'hop'], ['RedSquirrel', 'climb'],
  ['Mole', 'emerge', 'mound'], ['CapraIbex', 'walk', 'rock'], ['TreeFrog', 'hop', 'pond'],
  ['Chaffinch', 'land'], ['PennyBun', 'grow']
]) {
  const { placed } = inhabitants.get(key);
  assert.equal(placed.arrival, arrival, key);
  assert.equal(placed.ground, ground, key);
}

// Test attachment in world space on a rotated tree, including shrubs and saplings.
const hosts = new Map(trees.map(t => [keyOf(t.tree.species[0].name), t]));
hosts.set('Sapling', forest[1]);

// In the practice grove the fir crosses the camera before its owl and deer.
// Asset completion and previous visits can also put residents first in the map.
{
  const fir = { ...hosts.get('SilverFir'), top: [inhabitants.get('TawnyOwl').item],
    right: [inhabitants.get('RoeDeer').item] };
  const figures = compose([oak, oak, oak, oak, fir], 0, undefined, undefined, undefined, true);
  const [tree, deer, owl] = figures.filter(f => f.treeIndex === 4);
  assert.deepEqual([tree.name, deer.name, owl.name], ['SilverFir', 'RoeDeer', 'TawnyOwl']);
  const actors = figures.map(figure => ({ figure, visual: {}, root: { visible: true } })).reverse();
  const visibility = new Map();
  const focus = { x: 0, y: 1.9, z: 0 };
  const alpha = figure => figureVisibility(figure, visibility);
  for (const radius of [8.45, 16, 21]) {
    const values = new Set();
    for (let degree = 0; degree < 360; degree++) {
      const yaw = degree * Math.PI / 180;
      const eye = { x: radius * Math.sin(yaw), y: 2.6, z: radius * Math.cos(yaw) };
      updateHabitats(visibility, actors, 0, eye, focus);
      assert.equal(alpha(figures[0]), 1);
      assert.equal(alpha(owl), alpha(tree));
      assert.equal(alpha(deer), alpha(tree));
      values.add(alpha(tree));
    }
    assert(values.has(0) && values.has(1) && values.size > 2, 'Expected a gradual foreground fade');
  }
  const eye = { x: 4, y: 3, z: 16 };
  updateHabitats(visibility, actors, 4, eye, focus);
  assert.equal(alpha(tree), 1, 'Never fade the focused habitat');
  assert.equal(alpha({ ...tree, ghost: true }), .64);
  // Looking down from the air must not fade a tree at the camera target,
  // even when the active tree is elsewhere.
  const above = { x: tree.at[0], y: 90, z: tree.at[2] };
  const center = { ...above, y: 0 };
  updateHabitats(visibility, actors, 0, above, center, true);
  assert.equal(alpha(tree), 1);
  assert.equal(alpha(owl), 1);
  updateHabitats(visibility, actors.filter(a => a.figure !== tree), 0, above, center, true);
  assert.equal(alpha(owl), 0);
  updateHabitats(visibility, actors.filter(a => a.figure !== tree), 4, eye, focus);
  assert.equal(alpha(owl), 0, 'Wait for the perch to load');
  assert.equal(alpha({ ...owl, ghost: true }), 0);
}

for (const [name, tree] of hosts) {
  for (const [resident, peg] of [
    ['Bullfinch', 'perch'], ['Chaffinch', 'perch'], ['RedSquirrel', 'perch'], ['GreatSpottedWoodpecker', 'trunk'],
    ['HypsugoSavii', 'batL'], ['BrownLongEaredBat', 'batR']
  ]) {
    const { item, slot } = inhabitants.get(resident);
    const [, host, animal] = compose([oak, { ...tree, [slot]: [item] }], 1);
    const target = offset(host.at, atelier[name][peg], host.size, host.angle);
    const contact = offset(animal.at, atelier[resident].contact, animal.size, animal.angle);
    assert(target.every((v, i) => Math.abs(v - contact[i]) < 1e-6), resident + ' detached from ' + name);
  }
}

for (const key of ['EuropeanHare', 'CommonToad', 'PeacockButterfly']) {
  const { slot, item } = inhabitants.get(key);
  const shared = Array.from({ length: 5 }, (_, i) => ({ ...item, card: { ...item.card, cardId: 300 + i } }));
  const figures = compose([{ ...oak, [slot]: shared }], 0).slice(1);
  assert.equal(figures.length, shared.length);
  assert.equal(new Set(figures.map(f => f.at.join(','))).size, shared.length, key + ' overlap');
}

// Changing focus or adding a new ring must never move an existing tree.
const many = compose(trees, 0);
assert.equal(many.length, trees.length);
assert.deepEqual(many, compose(trees, trees.length - 1));
assert.deepEqual(many.slice(0, 18), compose(trees.slice(0, 18), 0));
for (const [i, tree] of many.entries()) {
  assert.deepEqual(tree.at, plot(i));
  for (const other of many.slice(i + 1)) {
    const distance = Math.hypot(tree.at[0] - other.at[0], tree.at[2] - other.at[2]);
    assert(distance > (tree.size + other.size) / 2, 'Tree plots overlap');
  }
}

for (const [first, second] of [
  ['RedSquirrel', 'Oak'], ['RedFox', 'EuropeanHare'], ['MapButterfly', 'Urtica'],
  ['EuropeanFatDormouse', 'HypsugoSavii'], ['WildBoarFemale', 'SqueakerEdge'], ['CommonToad', 'CommonToad']
]) {
  const a = { id: 'a', name: first }, b = { id: 'b', name: second };
  assert(interacts(a, b) && interacts(b, a), first + ' and ' + second);
  assert(!interacts(a, { ...b, ghost: true }));
  assert(!interacts(a, a));
}
assert(!interacts({ id: 'a', name: 'Mole' }, { id: 'b', name: 'Birch' }));

console.log(`Checked ${catalog.length} cards, ${covered.size} species, habitat anchors, shared slots and forest layout.`);

// From the default camera, the low branch on the fir must not cover the face of a roe deer.
const silverFir = hosts.get('SilverFir');
const roe = catalog.find(card => card.species[1]?.name === 'Roe Deer');
const neighbors = [oak, oak, oak, oak];
const [fir, deer] = compose([...neighbors, { ...silverFir, right: [{ card: roe, speciesIndex: 1 }] }],
  4, undefined, undefined, undefined, true).slice(-2);
const branch = offset(fir.at, atelier.SilverFir.perch, fir.size, fir.angle);
assert(deer.at[0] - branch[0] > 1);
const previewDeer = compose([...neighbors, silverFir], 4, roe, 'right', undefined, true).at(-1);
assert.deepEqual(deer.at, previewDeer.at);

// The demo repositions the two neighboring plots. New trees
// must leave enough room for their existing crowns and inhabitants.
const practice = compose(trees, 0, undefined, undefined, undefined, true);
for (const [i, tree] of practice.entries()) {
  assert.deepEqual(tree.at, plot(i, true));
  for (const other of practice.slice(i + 1)) {
    assert(Math.hypot(tree.at[0] - other.at[0], tree.at[2] - other.at[2]) > (tree.size + other.size) / 2);
  }
}

// Measured play areas after reserving the header and the two card rows.
for (const [width, height] of [[1382, 502], [374, 476], [307, 242], [422, 275], [545, 198]]) {
  for (const count of [1, 3, 5, 8, 12, 24, 48, 96, 229]) {
    const normal = cardLayout(width, height, count, false);
    const payment = cardLayout(width, height - 58, count, false);
    assert.equal(normal.columns, payment.columns, 'Payment prompts must keep trees in their columns');
    for (const layout of [normal, payment, cardLayout(width, height, count, false, 420)]) {
      assert(layout.plot > 0 && layout.width <= width && layout.columns <= count);
    }
    const all = cardLayout(width, height, count, true);
    const rows = Math.ceil(count / all.columns);
    assert(all.width <= width && all.columnGap >= 0);
    assert(rows * (all.plot * plotRatio + all.caption + all.rowGap) - all.rowGap <= height - 12,
      'Overview clipped at ' + width + '×' + height + ' with ' + count + ' trees');
  }
}
assert.equal(cardLayout(1382, 502, 8, false).columns, 4);
assert.equal(cardLayout(374, 476, 8, false).columns, 2);
assert.equal(cardLayout(374, 476, 8, false, 240).columns, 1);
console.log('Checked responsive card rows, manual zoom and whole-forest overview.');
