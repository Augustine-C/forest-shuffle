import type { EnhancedCard, EnhancedSpecies, PendingFreeCardPlay, Player, SerializedGameState } from '../../../shared/types';

export function eligibleSpecies(species: EnhancedSpecies, action: PendingFreeCardPlay) {
  const { eligibleTag, eligibleSpecies: name } = action;
  return (!name || species.speciesData.name.toLowerCase() === name.toLowerCase())
    && (!eligibleTag || species.speciesData.tags.some(tag => tag.toLowerCase() === eligibleTag.toLowerCase()));
}

export function turnHint(handSize: number, clearingSize: number, zh: boolean) {
  if (handSize >= 10) return zh ? '手牌已满，选择一张手牌打出' : 'Hand full · Play one card';
  const count = Math.min(2, 10 - handSize);
  const source = clearingSize ? (zh ? '牌库或空地' : 'deck or clearing') : (zh ? '牌库' : 'deck');
  if (zh) return (handSize ? '打出 1 张手牌，或' : '') + '抽 ' + count + ' 张（' + source + '）';
  return (handSize ? 'Play one card or draw ' : 'Draw ') + count + ' from the ' + source;
}

export function bonusPayments(hand: EnhancedCard[], selected: EnhancedCard, side: number) {
  const species = selected.species[side];
  if (!species.treeSymbol || !species.speciesData.bonus || !species.speciesData.cost) return;
  return hand.filter(card => card.cardId !== selected.cardId && card.species.some(s => s.treeSymbol === species.treeSymbol))
    .map(card => card.cardId);
}

export function standings(players: Player[], scores: SerializedGameState['finalScores']) {
  const rows = players.map(player => ({ player, score: scores?.[player.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);
  return rows.map(row => ({ ...row, rank: rows.findIndex(other => other.score === row.score) + 1 }));
}

// Compare public board changes only. A sapling's face and opponents' hands stay private.
export function lastMove(before: SerializedGameState, after: SerializedGameState) {
  const actor = before.players[before.activePlayerIndex];
  const next = after.players.find(player => player.id === actor?.id);
  if (!next || before.pendingAction?.kind === 'initialMulligan' || after.turnNumber > before.turnNumber + 1) return;
  const player = { id: actor.id, name: actor.name };
  const planted = next.forest.slice(actor.forest.length);
  if (planted.length) {
    const first = planted[0];
    return { player, kind: 'plant' as const, count: planted.length,
      species: first.isSapling ? undefined : first.tree.species[0].name };
  }
  for (const [index, tree] of next.forest.entries()) {
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      const added = tree[side]?.[actor.forest[index]?.[side]?.length ?? 0];
      if (added) return { player, kind: 'place' as const, species: added.card.species[added.speciesIndex].name, tree: index + 1 };
    }
  }
  const count = (next.handCount ?? next.hand.length) - (actor.handCount ?? actor.hand.length);
  if (count > 0) return { player, kind: 'draw' as const, count };
}
