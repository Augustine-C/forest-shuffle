import type { MolePlay } from '../../../shared/types';
import { half, matchesSide } from '../../../shared/slots';
import { getCardBonus, getCardCost, isShrubCard } from './cards';
import type { Player, PlacedTree } from './gameState';
import { canOccupySlot } from './placement';

export type PlayRequest = Omit<MolePlay, 'bonusActive'>;

// Apply only hand and forest changes. The caller publishes costs, reveals and history
// after the entire play (or Mole batch) has passed these same checks.
export function placeCard(player: Player, play: PlayRequest, turn: number, mode: 'normal' | 'free' | 'mole') {
    const { cardId, speciesIndex, costCardIds, asSapling, targetTreeIndex, targetSlot } = play;
    const card = player.hand.find(item => item.cardId === cardId);
    if (!card) throw new Error('Card is not in player hand');
    if (!Number.isInteger(speciesIndex) || !card.species[speciesIndex]) {
        throw new Error('Invalid card side');
    }
    if (typeof asSapling !== 'boolean') throw new Error('Invalid sapling choice');
    const cost = asSapling || mode === 'free' ? 0 : getCardCost(card, speciesIndex);
    if (player.hand.length - 1 < cost) {
        throw new Error(`Not enough cards! Need ${cost}, have ${player.hand.length - 1}`);
    }
    if (!Array.isArray(costCardIds) || costCardIds.length !== cost) {
        throw new Error(`Payment must contain exactly ${cost} cards`);
    }
    if (new Set(costCardIds).size !== cost) throw new Error('Payment contains duplicate cards');
    if (costCardIds.includes(cardId)) throw new Error('The played card cannot pay for itself');
    const paymentCards = costCardIds.map(id => {
        const payment = player.hand.find(item => item.cardId === id);
        if (!payment) throw new Error('Payment contains a card that is not in hand');
        return payment;
    });

    let placedTree: PlacedTree;
    if (!asSapling && card.isSplitCard) {
        if (targetTreeIndex === undefined || targetSlot === undefined) {
            throw new Error('Split cards require a target tree and slot');
        }
        if (!matchesSide(card, targetSlot) || half(targetSlot) !== speciesIndex) {
            throw new Error('Card orientation is incompatible with target slot');
        }
        if (!Number.isInteger(targetTreeIndex)) throw new Error('Invalid target tree');
        placedTree = player.forest[targetTreeIndex];
        if (!placedTree) throw new Error('Target tree does not exist');
        if (!canOccupySlot(placedTree, targetSlot, card, turn, mode !== 'normal')) {
            if (card.species[speciesIndex].speciesData.name === 'Cuckoo') {
                throw new Error('Cuckoo must share a top slot with exactly one bird');
            }
            throw new Error('The selected card cannot share this occupied slot');
        }
        // Replace the slot array so a draft never changes a real resident list.
        placedTree[targetSlot] = [...(placedTree[targetSlot] ?? []), { card, speciesIndex, playedTurn: turn }];
    } else {
        if (targetTreeIndex !== undefined || targetSlot !== undefined) throw new Error('A planting has no target slot');
        placedTree = asSapling
            ? { tree: card, isSapling: true, treePlayedTurn: turn }
            : { tree: card, isShrub: isShrubCard(card), treePlayedTurn: turn };
        player.forest.push(placedTree);
    }
    player.hand = player.hand.filter(item => item !== card && !paymentCards.includes(item));
    const bonusActive = cost > 0 && Boolean(getCardBonus(card, speciesIndex)) && paymentCards.every(payment =>
        payment.species.some(species => species.treeSymbol === card.species[speciesIndex].treeSymbol)
    );
    return { card, paymentCards, speciesIndex, placedTree, targetSlot, asSapling, bonusActive };
}

export type Placement = ReturnType<typeof placeCard>;

export function previewMole(player: Player, plans: PlayRequest[], turn: number) {
    const preview = { ...player, hand: [...player.hand], forest: player.forest.map(tree => ({ ...tree })) };
    const placements = plans.map(plan => placeCard(preview, plan, turn, 'mole'));
    return { preview, placements };
}
