import { matchesSide, half } from '../../../shared/slots';
import type { CardOrientation, SpeciesData } from '../../../shared/types';
import type { ForestSlot } from './cardMatching';

interface SlotCard {
    orientation: CardOrientation;
    species: { speciesData: SpeciesData }[];
}

interface Resident {
    card: SlotCard;
    speciesIndex: number;
    playedTurn?: number;
}

type Habitat = Partial<Record<ForestSlot, Resident[]>>;

const speciesOf = (resident: Resident) => resident.card.species[resident.speciesIndex].speciesData;

// Both the preview and the server apply the same rules to the exposed half.
export function canOccupySlot(tree: Habitat, slot: ForestSlot, card: SlotCard, turn: number, viaEffect: boolean) {
    if (!matchesSide(card, slot)) return false;
    const species = card.species[half(slot)].speciesData;
    const existing = tree[slot] ?? [];
    if (species.name === 'Cuckoo') {
        return slot === 'top' && existing.length === 1 && speciesOf(existing[0]).tags.includes('Bird');
    }
    if (!existing.length) return true;

    const earlier = (item: Resident) => item.playedTurn === undefined || item.playedTurn < turn;
    if (species.name === 'European Hare') {
        return existing.every(item => speciesOf(item).name === 'European Hare') &&
            (viaEffect || existing.some(earlier));
    }
    if (species.name === 'Common Toad') {
        return existing.length === 1 && speciesOf(existing[0]).name === 'Common Toad' && earlier(existing[0]);
    }
    return species.tags.includes('Butterfly') &&
        existing.every(item => speciesOf(item).tags.includes('Butterfly')) &&
        [tree.top, tree.bottom, tree.left, tree.right].some(items =>
            items?.some(item => speciesOf(item).name === 'Stinging Nettle'));
}
