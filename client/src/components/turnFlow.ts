import type { EnhancedCard, EnhancedSpecies, PendingFreeCardPlay, Player, PublicMove, SerializedGameState } from '../../../shared/types';

export function eligibleSpecies(species: EnhancedSpecies, action: PendingFreeCardPlay) {
  const { eligibleTag, eligibleSpecies: name } = action;
  return (!name || species.speciesData.name.toLowerCase() === name.toLowerCase())
    && (!eligibleTag || species.speciesData.tags.some(tag => tag.toLowerCase() === eligibleTag.toLowerCase()));
}

export function turnHint(handSize: number, clearingSize: number, zh: boolean) {
  if (handSize >= 10) return zh ? '手牌已满（10 张），请打出 1 张' : 'Hand full (10). Play 1 card.';
  const count = Math.min(2, 10 - handSize);
  const limit = handSize === 9 ? (zh ? '手牌 9/10 · ' : 'Hand 9/10 · ') : '';
  if (zh) {
    const source = clearingSize ? '牌库或空地' : '牌库';
    return limit + (handSize ? '点选或拖动 1 张手牌，或' : '') + '从' + source + '抽 ' + count + ' 张';
  }
  return limit + (handSize ? 'Tap or drag a card to play, or draw ' : 'Draw ') + count + ' from the ' + (clearingSize ? 'deck or clearing' : 'deck');
}

export function bonusPayments(hand: EnhancedCard[], selected: EnhancedCard, side: number) {
  const species = selected.species[side];
  if (!species.treeSymbol || !species.speciesData.bonus || !species.speciesData.cost) return;
  return hand.filter(card => card.cardId !== selected.cardId && card.species.some(s => s.treeSymbol === species.treeSymbol))
    .map(card => card.cardId);
}

// A suggestion only fills unused payment slots. Never discard a player's
// manual selection, even if replacing it could activate a bonus.
export function matchingPayment(matches: number[] | undefined, selected: number[], cost: number) {
  if (!matches || selected.length >= cost || matches.length < cost || selected.some(id => !matches.includes(id))) return;
  return [...selected, ...matches.filter(id => !selected.includes(id))].slice(0, cost);
}

export function standings(players: Player[], scores: SerializedGameState['finalScores']) {
  const rows = players.map(player => ({ player, score: scores?.[player.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);
  return rows.map(row => ({ ...row, rank: rows.findIndex(other => other.score === row.score) + 1 }));
}

// Announce one action per update. A winter card takes precedence over its draw.
export function latestAction(history: PublicMove[] = [], seen: number) {
  const fresh = history.filter(item => item.seq > seen).reverse();
  return fresh.find(item => item.kind === 'winter')
    ?? fresh.find(item => item.kind === 'plant' || item.kind === 'place')
    ?? fresh.find(item => item.kind !== 'clear' && item.kind !== 'reveal')
    ?? fresh[0];
}

// A single choice can be replaced directly. For a group, preserve the chosen
// cards at the limit until one is explicitly deselected.
export function toggleClearingCard(ids: number[], id: number, limit: number) {
  if (ids.includes(id)) return ids.filter(item => item !== id);
  if (limit === 1) return [id];
  return ids.length < limit ? [...ids, id] : ids;
}

export function paymentHint(required: number, selected: number, available: number, zh: boolean) {
  if (required > available) return zh ? '手牌不足，还差 ' + (required - available) + ' 张'
    : 'Short by ' + (required - available) + (required - available === 1 ? ' card' : ' cards');
  if (!required) return zh ? '无需支付' : 'Free to play';
  if (selected === required) return zh ? '支付牌将放入空地' : 'Payment goes to the clearing';
  if (!selected) return zh ? '选 ' + required + ' 张其他手牌支付' : 'Pay with ' + required + (required === 1 ? ' other card' : ' other cards');
  return zh ? '再选 ' + (required - selected) + ' 张手牌支付' : 'Select ' + (required - selected) + ' more to pay';
}

export function bonusHint(symbol: string, enoughMatches: boolean, allMatch: boolean, paid: boolean, zh: boolean) {
  if (!enoughMatches) return zh ? '带' + symbol + '符号的牌不足，无法获得奖励'
    : 'Not enough cards with the ' + symbol + ' symbol for a bonus';
  if (!allMatch) return zh ? '想获得奖励？换掉不带' + symbol + '符号的牌'
    : 'For the bonus, replace cards without the ' + symbol + ' symbol';
  if (paid) return zh ? '符号全部匹配，可使用奖励' : 'All symbols match. Bonus available.';
  return zh ? '每张支付牌都带' + symbol + '符号可获奖励'
    : 'For the bonus, each payment card needs the ' + symbol + ' symbol';
}
