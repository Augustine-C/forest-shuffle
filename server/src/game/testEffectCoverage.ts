import assert from 'node:assert/strict';
import { createEnhancedCard, getEnhancedCards, type CardTag } from './cards';
import { abilitiesFor, executeBonus, executeEffect, isSelectableEffect } from './effectsEngine';
import { GameState } from './gameState';

const card = (id: number) => createEnhancedCard(id)!;

function fixture(hand: number[] = []) {
    const game = new GameState();
    game.addPlayer('a', '', 'A', true);
    game.addPlayer('b', '', 'B');
    const player = game.players.get('a')!;
    player.hand = hand.map(card);
    player.forest = [{ tree: card(1) }, { tree: card(2) }];
    game.deck = [34, 35, 36].map(card);
    return { game, player };
}

// Visit every printed face, including aliases such as Beehive and Urtica.
// Exercise each handler once with matching cards available for conditional rules.
const seen = new Set<string>();
for (const entry of getEnhancedCards(['basic', 'alpine', 'edge'])) {
    entry.species.forEach((species, speciesIndex) => {
        const abilities = abilitiesFor(species.name);
        for (const field of ['effect', 'bonus'] as const) {
            const ability = abilities[field];
            const label = entry.cardId + ' ' + species.name + ' ' + field;
            assert.equal(Boolean(ability), Boolean(species.speciesData[field]), label);
            const key = species.name + ':' + field;
            if (!ability || seen.has(key)) continue;
            seen.add(key);
            const { game, player } = fixture();
            game.clearing = [23, 75, 114].map(card);
            player.forest[0].left = [{ card: card(70), speciesIndex: 0 }];
            player.forest[0].right = [{ card: card(71), speciesIndex: 1 }];
            player.forest[1].left = [{ card: card(90), speciesIndex: 0 }];
            const context = { gameState: game, player, card: entry, speciesIndex };
            if (field === 'effect') {
                assert.equal(isSelectableEffect(entry, speciesIndex, player), ability !== 'passive', label);
            }
            const result = (field === 'effect' ? executeEffect : executeBonus)(context);
            const acted = Boolean(result.cardsDrawn || result.extraTurn || result.cardsMoved.length || result.bonusActions.length);
            assert.equal(acted, ability !== 'passive', label);
        }
    });
}

// Alpine and Woodland Edge free effects apply to the chosen half only.
// A free card cannot grant its own printed effect or bonus.
const freeEffects: [number, CardTag, number, number][] = [
    [177, 'Plant', 126, 1],
    [187, 'Amphibian', 119, 1],
    [190, 'Butterfly', 128, 0],
    [212, 'Bird', 117, 0]
];
for (const [id, tag, target, side] of freeEffects) {
    for (const useEffect of [false, true]) {
        const payment = card(id).species[1].speciesData.cost ? [23] : [];
        const { game, player } = fixture([id, ...payment, target]);
        game.playCard('a', id, payment, 1, 0, id === 177 ? 'right' : 'bottom');
        assert.equal(game.pendingAction?.kind, 'chooseCardEffectAndBonus');
        game.resolvePendingAction('a', [], false, undefined, useEffect);
        if (useEffect) {
            const action = game.toSnapshot().pendingAction;
            assert.equal(action?.kind, 'playFreeCard');
            assert.equal(action.eligibleTag, tag);
            assert.equal(action.suppressEffectsAndBonus, true);
            const before = game.toSnapshot();
            assert.throws(() => game.playPendingFreeCard('a', target, 1 - side, 1, side ? 'top' : 'bottom'));
            assert.deepEqual(game.toSnapshot(), before);
            const slot = side ? 'bottom' : 'top';
            game.playPendingFreeCard('a', target, side, 1, slot);
            assert.equal(player.forest[1][slot]?.[0].card.cardId, target);
        }
        assert.equal(game.pendingAction, undefined);
        assert.equal(player.hand.length, useEffect ? 0 : 1);
        assert.equal(game.activePlayerIndex, 1);
    }
}

// Bee Swarm includes its payment and both halves of clearing cards, retaining order.
for (const useEffect of [false, true]) {
    const { game, player } = fixture([222, 23]);
    game.clearing = [70, 198, 128, 71].map(card);
    game.playCard('a', 222, [23], 1, 0, 'right');
    game.resolvePendingAction('a', [], false, undefined, useEffect);
    assert.deepEqual(player.cave.map(c => c.cardId), useEffect ? [198, 128, 23] : []);
    assert.deepEqual(game.clearing.map(c => c.cardId), useEffect ? [70, 71] : [70, 198, 128, 71, 23]);
    assert.deepEqual(game.history.filter(move => move.kind === 'cave').map(move => move.count), useEffect ? [3] : []);
}

// The unused half of a European Hare is a bat. Only a visible bat qualifies.
for (const bat of [false, true]) {
    const { game, player } = fixture([220, 23, 24]);
    player.forest[0][bat ? 'right' : 'left'] = [{ card: card(71), speciesIndex: bat ? 1 : 0 }];
    game.playCard('a', 220, [23, 24], 0, 0, 'top');
    if (bat) {
        assert.equal(game.pendingAction?.kind, 'chooseCardEffectAndBonus');
        game.resolvePendingAction('a', [], false, undefined, true);
    }
    assert.equal(game.pendingAction, undefined);
    assert.equal(game.activePlayerIndex, bat ? 0 : 1);
}

const { game } = fixture([211]);
game.playCard('a', 211, [], 1, 0, 'bottom');
assert.equal(game.pendingAction, undefined, 'Stinging Nettle is passive');
assert.equal(game.activePlayerIndex, 1);

console.log(`Checked ${seen.size} species abilities and all printed faces across three decks.`);
