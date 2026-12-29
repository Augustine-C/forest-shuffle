import type { PlacedTree, PublicMove } from '../../../../shared/types';

export type Arrival = { seq: number; id: string; index: number };

// Resolve only the public face at this exact plot. A sapling's public ID is
// derived from its position, never from the hidden card under it.
export function resolveArrival(forest: PlacedTree[], move?: PublicMove): Arrival | undefined {
  if (move?.kind !== 'plant' && move?.kind !== 'place') return;
  const index = move.tree - 1;
  const plot = forest[index];
  if (!plot) return;
  const card = move.kind === 'plant' ? plot.tree
    : plot[move.slot]?.find(item => item.card.cardId === move.cardId)?.card;
  if (!card || (card.cardId !== move.cardId && !(move.kind === 'plant' && plot.isSapling))) return;
  return { index, id: String(card.cardId), seq: move.seq };
}

// A single snapshot can contain several committed plays. Only the viewing
// layer withholds later cards. Rules, actions and the journal stay live.
export function stagedForest(forest: PlacedTree[], queue: { move: PublicMove }[], paying = false): PlacedTree[] {
  let visible = forest;
  for (const { move } of queue.slice(paying ? 0 : 1)) {
    if (move.playerId !== queue[0].move.playerId) continue;
    const index = 'tree' in move ? move.tree - 1 : -1;
    if (move.kind === 'plant') visible = visible.slice(0, index);
    if (move.kind === 'place' && visible[index]) {
      const plot = visible[index];
      const residents = plot[move.slot]?.filter(item => item.card.cardId !== move.cardId);
      visible = visible.slice();
      visible[index] = { ...plot, [move.slot]: residents };
    }
  }
  return visible;
}
