import type { CardOrientation } from './types';

export type Slot = 'top' | 'bottom' | 'left' | 'right';

export function matchesSide(card: { orientation: CardOrientation }, slot: Slot) {
    return card.orientation === 'hCard' ? slot === 'left' || slot === 'right'
        : card.orientation === 'vCard' && (slot === 'top' || slot === 'bottom');
}

export function half(slot: Slot) {
    return slot === 'left' || slot === 'top' ? 0 : 1;
}
