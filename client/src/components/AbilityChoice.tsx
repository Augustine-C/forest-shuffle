import { useState } from 'react';
import type { PendingCardChoices } from '../../../shared/types';
import { translateCardText, translateSpeciesName } from '../data/cardTranslations.zh-CN';
import { useI18n } from '../i18n';

export default function AbilityChoice({ action, choose }: {
  action: PendingCardChoices; choose: (effect: boolean, bonus: boolean) => void;
}) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const both = !!(action.effectText && action.bonusText);
  const [effect, setEffect] = useState(!!action.effectText);
  const [bonus, setBonus] = useState(!!action.bonusText);
  const name = zh ? translateSpeciesName(action.cardName) : action.cardName;
  const skipLabel = both ? t('useNeither') : effect ? (zh ? '跳过效果' : 'Skip effect') : (zh ? '跳过奖励' : 'Skip bonus');
  const confirmLabel = () => {
    if (effect && bonus) return t('useBoth');
    if (effect) return both ? (zh ? '仅用效果' : 'Effect only') : t('useEffectOnly');
    if (bonus) return both ? (zh ? '仅用奖励' : 'Bonus only') : t('useBonusOnly');
    return zh ? '请选择能力' : 'Select an ability';
  };
  return <div className="ability-choice">
    <strong>{both ? t('chooseAbilities', { name }) : name}</strong>
    {(['effect', 'bonus'] as const).map(kind => {
      const text = kind === 'effect' ? action.effectText : action.bonusText;
      return text && <label key={kind}>
        {both && <input type="checkbox" checked={kind === 'effect' ? effect : bonus}
          onChange={e => (kind === 'effect' ? setEffect : setBonus)(e.target.checked)} />}
        <span><b>{t(kind)}</b> · {zh ? translateCardText(text, kind) : text}</span>
      </label>;
    })}
    <div>
      <button className="action-btn subtle" onClick={() => choose(false, false)}>{skipLabel}</button>
      <button className="action-btn primary" disabled={!effect && !bonus} onClick={() => choose(effect, bonus)}>
        {confirmLabel()}
      </button>
    </div>
  </div>;
}
