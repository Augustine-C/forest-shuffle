import type { EnhancedCard } from '../../../shared/types';
import type { Guide } from './TutorialRun';

interface Draft {
  guide: Guide;
  selected?: EnhancedCard;
  placing: boolean;
  sapling: boolean;
  paid: number[];
  clearing: number[];
  cost: number;
  zh: boolean;
}

const hand = (id: number) => '.my-hand [data-card-id="' + id + '"]';
const primary = '.hud-actions .action-btn.primary';

export function instruction({guide, selected, placing, sapling, paid, clearing, cost, zh}: Draft) {
  const {step, rival} = guide;
  const text = zh ? step.zh : step.en;
  const options = step.choices.map(c => c.data);
  const first = options[0];
  if (rival) return { target: '.tour-rival', text };
  if (selected) {
    if (first.asSapling && !sapling) return { target: '.tour-sapling', text };
    if (placing && !sapling) {
      const tree = '[data-tree="' + first.targetTreeIndex + '"]';
      const slot = '[data-drop="' + first.targetSlot + '"]';
      return { target: tree + slot + ',' + tree + ' ' + slot, from: hand(selected.cardId), text };
    }
    if (cost && !sapling) {
      const plans = options.map(item => item.costCardIds ?? []);
      const plan = plans.find(ids => paid.every(id => ids.includes(id)));
      if (!plan) {
        const wrong = paid.find(id => !plans.some(ids => ids.includes(id))) ?? paid[paid.length - 1];
        return { target: hand(wrong), correction: true,
          text: zh ? '本课要保留这张牌。再点一次撤回。' : 'Keep this card for later. Tap it again to undo.' };
      }
      const next = plan.find(id => !paid.includes(id));
      if (next !== undefined) return { target: hand(next), from: '.tour-empty',
        text: plans.length > 1 ? text : zh ? '点亮起的手牌支付，还需 ' + (cost - paid.length) + ' 张。'
          : 'Tap the glowing card to pay. ' + (cost - paid.length) + ' left.' };
    }
    return { target: primary, text: paid.length
      ? zh ? '确认后，支付牌会进入公共空地。' : 'Confirm to move these cards to the shared clearing.'
      : zh ? '确认打出这张牌。' : 'Confirm your play.' };
  }
  if (clearing.length) return { target: primary, text: zh ? '确认拿入手牌。' : 'Confirm to take this card.' };
  if (first.choiceId === 'deck' || first.source === 'deck') return { target: '.hud-draw', text };
  if (first.choiceId === 'clearing' || first.source === 'clearing') {
    return { target: '.clearing-list [data-card-id="' + (first.cardId ?? first.cardIds?.[0]) + '"]', text };
  }
  if (first.cardId !== undefined) return { target: hand(first.cardId), text };
  if (first.choiceId) return { target: '.tour-trigger', text };
  return { target: primary, text };
}
