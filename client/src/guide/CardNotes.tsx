import type { EnhancedCard } from '../../../shared/types';
import { useI18n } from '../i18n';
import { translateCardTag, translateCardText, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from '../components/GameIcon';
import { iconForTag, iconForTreeSymbol } from '../components/gameIconData';
import { getCardArtwork } from '../components/cardArtwork';
import { cardCatalog } from '../data/cardCatalog';
import './CardNotes.css';

export default function CardNotes({ card, side }: { card: EnhancedCard; side: number }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const { speciesData: data, treeSymbol } = card.species[side];
  const tree = treeSymbol && (zh ? translateTreeSymbol(treeSymbol) : treeSymbol);
  const examples = cardCatalog.filter(item => item !== card && !item.isWinterCard &&
    (item.deck === 'basic' || item.deck === card.deck) &&
    (!data.bonus || item.species.some(part => part.treeSymbol === treeSymbol))).slice(0, data.cost);
  return <div className="card-notes">
    <div className="specimen-tags">
      {treeSymbol && <span title={t('treeSymbol')}><GameIcon name={iconForTreeSymbol(treeSymbol)} />{tree}</span>}
      {data.tags.map(tag => <span key={tag}><GameIcon name={iconForTag(tag)} />{zh ? translateCardTag(tag) : tag}</span>)}
    </div>
    <details>
      <summary>{t('cost')} · {data.cost} <span>{zh ? '如何支付' : 'How to pay'}</span></summary>
      {data.cost ? <>
        <div className="payment-example" aria-hidden="true">
          {examples.map(item => <i key={item.cardId} style={getCardArtwork(item)} />)}
          <span>→</span><small>{zh ? '林间空地' : 'Clearing'}</small>
        </div>
        <p>{zh ? `将另外 ${data.cost} 张手牌放入林间空地。` : `Move ${data.cost} other ${data.cost === 1 ? 'card' : 'cards'} from your hand to the clearing.`}
          {data.bonus && (zh ? `每张支付牌都带有「${tree}」符号时，可使用奖励。双拼牌任意一侧匹配即可。`
            : ` For the bonus, every payment card must show the ${tree} symbol on at least one half.`)}</p>
      </> : <p>{zh ? '无需支付其他手牌。' : 'No other cards are needed.'}</p>}
    </details>
    {(['effect', 'bonus', 'points'] as const).map(kind => data[kind] && <p key={kind}>
      <b>{kind === 'points' && <GameIcon name="points" />}{t(kind)}</b>
      {zh ? translateCardText(data[kind], kind) : data[kind]}
    </p>)}
  </div>;
}
