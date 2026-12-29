import { useState } from 'react';
import type { EnhancedCard } from '../../../../shared/types';
import { moveInHand, reconcileOrder } from './handOrder';

export function useHandOrder(hand: EnhancedCard[] = [], room: string, playerId?: string) {
  const ids = hand.map(card => card.cardId);
  const [saved, setSaved] = useState({ room, playerId, ids });
  const order = saved.room === room && saved.playerId === playerId
    ? reconcileOrder(saved.ids, ids) : ids;
  if (order !== saved.ids) setSaved({ room, playerId, ids: order });

  const move = (id: number, target: number) => {
    setSaved(current => current.room === room && current.playerId === playerId
      ? { ...current, ids: moveInHand(current.ids, id, target) } : current);
  };
  // Keep the actual card references for payment and placement checks.
  return { cards: room ? order.map(id => hand.find(card => card.cardId === id)!) : hand, move };
}
