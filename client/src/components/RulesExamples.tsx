import { translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import { iconForTreeSymbol } from './gameIconData';
import { cardCatalog } from '../data/cardCatalog';
import { getCardArtwork } from './cardArtwork';
import { exampleCards, lessons, type Lesson } from './rulesBook';

export function IllustrationCard({ id }: { id: number }) {
  const card = cardCatalog.find(item => item.cardId === id)!;
  return <span aria-hidden="true" className="rules-art" style={getCardArtwork(card)} />;
}

export function TreeKey({ zh }: { zh: boolean }) {
  const symbols = ['Sycamore', 'Birch', 'Beech', 'Douglas Fir', 'Oak', 'Horse Chestnut', 'Linden', 'Silver Fir'] as const;
  return <div className="rules-key">
    {symbols.map(name => <span key={name}>
      <GameIcon name={iconForTreeSymbol(name)} />{zh ? translateTreeSymbol(name) : name}
    </span>)}
  </div>;
}

export function IllustratedExample({ lesson, zh }: { lesson: Lesson; zh: boolean }) {
  const { card, side } = exampleCards[lesson];
  const [title, body] = lessons[lesson][zh ? 'zh-CN' : 'en'];
  return <figure className="rules-example">
    <div className="rules-equation" aria-hidden="true">
      {lesson === 'draw' && <>
        <span><i className="rules-art rules-deck" />{zh ? '牌库' : 'Deck'}</span>
        +
        <span><IllustrationCard id={exampleCards.draw.card} />{zh ? '空地' : 'Clearing'}</span>
      </>}
      {lesson === 'pay' && <>
        <span><IllustrationCard id={exampleCards.draw.card} />{zh ? '支付' : 'Pay'}</span>
        →
        <span><IllustrationCard id={card} />{zh ? '种下' : 'Plant'}</span>
      </>}
      {lesson === 'place' && <>
        <span><IllustrationCard id={card} />{zh ? '选右侧' : 'Right'}</span>
        →
        <span><span className="rules-tucked"><IllustrationCard id={exampleCards.draw.card} /><IllustrationCard id={card} /></span>
          {zh ? '白桦与赤狐' : 'Birch + fox'}</span>
      </>}
      {lesson === 'scoring' && <>
        <span><IllustrationCard id={exampleCards.draw.card} />1</span>
        +
        <span><span className="rules-bird"><IllustrationCard id={card} /></span>3</span>
        +
        <span><i className="rules-art rules-deck" />2</span>
        = 6
      </>}
    </div>
    <figcaption>
      <strong>{zh ? title + '示例' : title + ' example'}</strong>
      {body}
      <a className="rules-card-link" target="_blank" rel="noopener"
        href={'/?card=' + card + '&side=' + side}>
        {zh ? '在图鉴中查看示例牌' : 'Open example in card gallery'} ↗
      </a>
    </figcaption>
  </figure>;
}
