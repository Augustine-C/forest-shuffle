import type { EnhancedCard, EnhancedSpecies, PendingFreeCardPlay, Player, PublicMove, SerializedGameState } from '../../../shared/types';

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

// Announce one action per update. A winter card takes precedence over its draw.
export function latestAction(history: PublicMove[] = [], seen: number) {
  const fresh = history.filter(item => item.seq > seen).reverse();
  return fresh.find(item => item.kind === 'winter') ?? fresh[0];
}
