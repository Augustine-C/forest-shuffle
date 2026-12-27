import { useContext, useState } from 'react';
import type { EnhancedCard } from '../../../shared/types';
import type { Slot } from '../../../shared/slots';
import { useI18n } from '../i18n';
import { translateCardTag, translateCardText, speciesLabel, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import { iconForTreeSymbol, iconForTag } from './gameIconData';
import { getCardArtwork } from './cardArtwork';
import FieldPanel from './FieldPanel';
import { CardHelp } from './cardHelp';

// Crop the same sprite in the floating preview, card reader and 3D details.
export function InspectionArt({ className, artwork, slot }: {
  className: string;
  artwork: ReturnType<typeof getCardArtwork>;
  slot?: Slot;
}) {
  return <div className={className + ' inspection-art'} data-slot={slot} aria-hidden="true">
    <div style={artwork} />
  </div>;
}

export default function CardDetails({ card, side, slot, close }: {
  card: EnhancedCard; side: number; slot?: Slot; close: () => void;
}) {
  const { t, language } = useI18n();
  const zh = language === 'zh-CN';
  const [index, setIndex] = useState(side);
  const { name, speciesData: data, treeSymbol } = card.species[index];
  const local = (name: string) => speciesLabel(name, zh);
  const rules = useContext(CardHelp);
  const axis = card.orientation === 'hCard' ? (zh ? ['左', '右'] : ['Left', 'Right'])
    : (zh ? ['上', '下'] : ['Top', 'Bottom']);
  return <FieldPanel title={(zh ? '卡牌速查' : 'Card details') + ' · #' + card.cardId} onClose={close}>
    {card.isSplitCard && !slot && <div className="field-sides">
      {card.species.map((s, i) => <button key={i} aria-pressed={index === i}
        onClick={() => setIndex(i)}>{axis[i]} · {local(s.name)}</button>)}
    </div>}
    <div className="field-specimen">
      <InspectionArt className="field-art" artwork={getCardArtwork(card)} slot={slot} />
      <div>
        <h3 aria-live="polite">{local(name)}</h3>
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
