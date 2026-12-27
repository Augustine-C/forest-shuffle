import { useContext, useState } from 'react';
import type { EnhancedCard } from '../../../shared/types';
import { useI18n } from '../i18n';
import { translateCardTag, translateCardText, translateSpeciesName, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import { iconForTreeSymbol, iconForTag } from './gameIconData';
import { getCardArtwork } from './cardArtwork';
import FieldPanel from './FieldPanel';
import { CardHelp } from './cardHelp';

export default function CardDetails({ card, side, close }: {
  card: EnhancedCard; side: number; close: () => void;
}) {
  const { t, language } = useI18n();
  const zh = language === 'zh-CN';
  const [index, setIndex] = useState(side);
  const { speciesData: data, treeSymbol } = card.species[index];
  const local = (name: string) => zh ? translateSpeciesName(name) : name;
  const rules = useContext(CardHelp);
  const axis = card.orientation === 'hCard' ? (zh ? ['左', '右'] : ['Left', 'Right'])
    : (zh ? ['上', '下'] : ['Top', 'Bottom']);
  return <FieldPanel title={(zh ? '卡牌速查' : 'Card details') + ' · #' + card.cardId} onClose={close}>
    {card.isSplitCard && <div className="field-sides">
      {card.species.map((s, i) => <button key={i} aria-pressed={index === i}
        onClick={() => setIndex(i)}>{axis[i]} · {local(s.name)}</button>)}
    </div>}
    <div className="field-specimen">
      <div style={getCardArtwork(card)} className="field-art" />
      <div>
        <h3>{local(data.name)}</h3>
        <b>{t('cost')} · {data.cost}</b>
        {treeSymbol && <span><GameIcon name={iconForTreeSymbol(treeSymbol)} />
          {zh ? translateTreeSymbol(treeSymbol) : treeSymbol}</span>}
        {data.tags.map(tag => <span key={tag}><GameIcon name={iconForTag(tag)} />{zh ? translateCardTag(tag) : tag}</span>)}
      </div>
    </div>
    {(['effect','bonus','points'] as const).map(kind => data[kind] && <p key={kind}>
      <b>{t(kind)}</b> · {zh ? translateCardText(data[kind], kind) : data[kind]}
    </p>)}
    {rules && <button onClick={() => rules(data.cost ? 'pay' : 'place')}>{t('rules')} →</button>}
    <button className="field-primary" onClick={close}>{zh ? '返回原步骤' : 'Back to play'}</button>
  </FieldPanel>;
}
