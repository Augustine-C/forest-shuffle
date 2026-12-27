import type { PendingMoleOrder, PendingPaidCardPlays, Player } from '../../../shared/types';
import { speciesLabel } from '../data/cardTranslations.zh-CN';
import { useI18n } from '../i18n';
import './MoleActions.css';

interface MoleActionsProps {
  action: PendingMoleOrder | PendingPaidCardPlays;
  player: Player;
  choose: (choiceId?: string) => void;
}

export default function MoleActions({ action, player, choose }: MoleActionsProps) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const directions = zh ? { top: '上方', bottom: '下方', left: '左侧', right: '右侧' }
    : { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' };
  const label = (name: string, treeIndex: number, slot: keyof typeof directions | undefined, bonus: boolean) =>
    speciesLabel(name, zh) + ' · #' + (treeIndex + 1)
    + (slot ? ' ' + directions[slot] : '') + (bonus ? ' · ' + t('bonus') : '');

  if (action.kind === 'chooseMoleCard') {
    return <section className="mole-actions" aria-label={t('moleOrder')}>
      <strong>{t('moleOrder')}</strong>
      <span>{zh ? '还剩 ' + action.choices.length + ' 张，最后一张自动进入结算'
        : action.choices.length + ' left · The last card is selected automatically'}</span>
      <div>
        {action.choices.map(choice => <button key={choice.id} className="action-btn" onClick={() => choose(choice.id)}>
          {label(choice.cardName, choice.treeIndex, choice.slot, choice.bonusActive)}
        </button>)}
      </div>
    </section>;
  }

  const plans = action.plans ?? [];
  const cost = plans.reduce((sum, play) => sum + play.costCardIds.length, 0);
  // New trees are appended to the owner's private preview. Show the last addition first,
  // including anonymous saplings whose face-down IDs never match their original cards.
  let nextTree = player.forest.length;
  return <section className="mole-actions" aria-label={t('molePlan')}>
    <strong>{t('molePlan')}{plans.length > 0 && ' · ' + t('moleCost', { cost })}</strong>
    {plans.length > 0 && <ul>
      {[...plans].reverse().map(play => {
        const index = play.targetTreeIndex ?? --nextTree;
        const tree = player.forest[index];
        const card = play.targetSlot ? tree[play.targetSlot]?.find(item => item.card.cardId === play.cardId)?.card : tree.tree;
        const name = play.asSapling ? t('sapling') : card?.species[play.speciesIndex].speciesData.name ?? '';
        return <li key={play.cardId}>
          {label(name, index, play.targetSlot, play.bonusActive)}
          <span>{t('cost')} {play.costCardIds.length}</span>
        </li>;
      })}
    </ul>}
    <div>
      <span>{!player.hand.length ? t('moleEmpty') : plans.length ? t('moleMore') : t('paidPlayHelp')}</span>
      {plans.length > 0 && <>
        <button className="action-btn primary" onClick={() => choose('commit')}>{t('moleCommit', { count: plans.length })}</button>
        <button className="action-btn" onClick={() => choose('undo')}>{t('moleUndo')}</button>
      </>}
      <button className="action-btn subtle" onClick={() => choose()}>{plans.length ? t('moleCancel') : t('decline')}</button>
    </div>
  </section>;
}
