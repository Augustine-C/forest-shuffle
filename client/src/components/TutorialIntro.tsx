import { useMemo, useState } from 'react';
import { LanguageSwitcher, useI18n } from '../i18n';
import { cardCatalog } from '../data/cardCatalog';
import { speciesLabel } from '../data/species';
import { getCardArtwork } from './cardArtwork';
import { HudIcon } from './forest/ForestHud';
import Scene from './forest/Scene';
import { compose, half, story, type Slot } from './forest/composition';
import './TutorialIntro.css';

interface Props {
  page: number;
  onPage: (page: number) => void;
  resume: boolean;
  onStart: () => void;
  onExit: () => void;
}

const card = (id: number) => cardCatalog.find(item => item.cardId === id)!;
const birch = card(24);
const sides: Slot[] = ['left', 'right', 'top', 'bottom'];
const example = (side: Slot) => card(side === 'left' || side === 'right' ? 72 : 132);

function Art({ id }: { id: number }) {
  return <span className="pro-art" aria-hidden="true" style={getCardArtwork(card(id))} />;
}

function Planting({ side }: { side?: Slot }) {
  return <div className="pro-plant" aria-hidden="true">
    {side && <div key={side} data-tuck={side}><Art id={example(side).cardId} /></div>}
    <Art id={24} />
  </div>;
}

function Grove({ side }: { side?: Slot }) {
  const [failed, setFailed] = useState(false);
  const figures = useMemo(() => side
    ? compose([{ tree: birch, [side]: [{ card: example(side), speciesIndex: half(side) }] }], 0)
    : story, [side]);
  if (failed) return side ? null : <div className="pro-meadow" />;
  return <Scene figures={figures} view={{ index: 0, mode: 'forest' }} onFailed={() => setFailed(true)} />;
}

function TreeSlots({ zh, split }: { zh: boolean; split: boolean }) {
  const [side, choose] = useState<Slot>(split ? 'right' : 'top');
  const directions = zh ? ['左', '右', '上', '下'] : ['Left', 'Right', 'Top', 'Bottom'];
  const name = (slot: Slot) => speciesLabel(example(slot).species[half(slot)].name, zh);
  if (!split) return <>
    <Planting side={side} />
    {sides.map((slot, i) => <button key={slot} data-slot={slot} aria-pressed={side === slot}
      onClick={() => choose(slot)}>{directions[i]} · {name(slot)}</button>)}
  </>;
  return <>
    <div className="pro-preview"><Grove side={side} /><Planting side={side} /></div>
    <div className="pro-picker">
      {[24, 72, 132].map(id => <div key={id}>
        <Art id={id} />
        {sides.map((slot, i) => example(slot).cardId === id && <button key={slot} data-half={slot}
          aria-pressed={slot === side} aria-label={directions[i] + ' · ' + name(slot)}
          onClick={() => choose(slot)}>{['←', '→', '↑', '↓'][i]}</button>)}
      </div>)}
      <strong aria-live="polite">{name(side)} · {directions[sides.indexOf(side)]}</strong>
    </div>
  </>;
}

function CardKey({ zh }: { zh: boolean }) {
  const [focus, select] = useState(0);
  // The fox occupies the right half of physical card 72. Positions are relative to that printed face.
  const marks = [
    [59, 7, zh ? '费用' : 'Cost', zh ? '打出赤狐要用另外两张手牌支付。' : 'Pay two other cards from your hand to play the fox.'],
    [89, 8, zh ? '树种符号' : 'Tree symbol', zh ? '这半张牌有橡树符号。用它支付时可以匹配橡树奖励。' : 'This oak symbol can help pay for a matching oak bonus.'],
    [61, 65, zh ? '类型' : 'Type', zh ? '爪印是赤狐的类型。其他卡牌可能会统计森林中的爪印。' : 'The paw identifies a group of animals that other cards can count.'],
    [75, 81, zh ? '效果' : 'Effect', zh ? '打出赤狐时，你可以为森林里的每只欧洲野兔抽一张牌。' : 'When you play the fox, you may draw one card per European Hare in your forest.'],
    [75, 94, zh ? '得分' : 'Scoring', zh ? '结算时，每只欧洲野兔为赤狐带来 2 分。' : 'At the end, the fox scores two points for each European Hare.'],
  ] as const;
  return <>
    <div className="pro-face">
      <Art id={72} />
      <i style={{ left: marks[focus][0] + '%', top: marks[focus][1] + '%' }} />
    </div>
    <div className="pro-labels">
      {marks.map(([, , label], i) => <button key={i} aria-pressed={i === focus} onClick={() => select(i)}>
        {i + 1} · {label}
      </button>)}
    </div>
    <p aria-live="polite">{marks[focus][3]}</p>
  </>;
}

function Table({ zh }: { zh: boolean }) {
  const [active, select] = useState(0);
  const areas = [
    ['cards', zh ? '牌库' : 'Deck', zh ? '牌库里的牌背面朝上，你不知道下一张是什么。' : 'The deck is face down. The next card is a surprise.'],
    ['clearing', zh ? '林间空地' : 'Clearing', zh ? '双方都能拿这里的明牌，包括对方支付的牌。' : 'Both players can take these face-up cards, including cards paid by the other player.'],
    ['players', zh ? '对手' : 'Rival', zh ? '打开玩家菜单查看对手的森林。对手的手牌是保密的。' : 'Use the players menu to visit the other forest. Your rival’s hand stays private.'],
    ['cave', zh ? '洞穴' : 'Cave', zh ? '有些效果能把牌放进洞穴，每张计 1 分。' : 'Some effects put cards in your cave. Each is worth one point.'],
    ['forest', zh ? '我的森林' : 'My forest', zh ? '把树种在这里，再把物种放到树的四周。' : 'Plant trees here and tuck residents around them.'],
    ['journal', zh ? '得分' : 'Score', zh ? '点击分数，看看每个物种贡献了多少分。' : 'Choose your score to see how each species contributes.'],
    ['fan', zh ? '手牌' : 'Hand', zh ? '你有 6 张起始手牌，最多持有 10 张。' : 'Start with six cards. You can hold up to ten.'],
  ] as const;
  return <>
    <div className="pro-board">
      {areas.map(([icon, label], i) => <button key={icon} onClick={() => select(i)} aria-pressed={active === i}>
        <HudIcon name={icon} />{label}
      </button>)}
    </div>
    <p aria-live="polite">{areas[active][2]}</p>
  </>;
}

function Turn({ zh }: { zh: boolean }) {
  const [draw, setDraw] = useState(true);
  return <>
    <div className="pro-choice">
      <button aria-pressed={draw} onClick={() => setDraw(true)}>
        <span><Art id={24} /><Art id={72} /></span>{zh ? '抽牌 · 最多两张' : 'Draw up to two'}
      </button>
      {zh ? '或' : 'or'}
      <button aria-pressed={!draw} onClick={() => setDraw(false)}>
        <Art id={24} />{zh ? '打出一张牌' : 'Play one card'}
      </button>
    </div>
    <p aria-live="polite">{draw
      ? zh ? '每抽一张都可选牌库或空地。手牌满 10 张时必须出牌。' : 'Choose the deck or clearing for each draw. With ten in hand, you must play.'
      : zh ? '种树或放置物种。特殊效果还可能让你继续行动。' : 'Plant a tree or add a resident. Effects may give you more actions.'}</p>
    <div className="pro-winter"><HudIcon name="winter" /><HudIcon name="winter" /><HudIcon name="winter" />
      {zh ? '第三张冬季牌出现，对局立即结束。' : 'The third winter card ends play immediately.'}
    </div>
  </>;
}

export default function TutorialIntro({ page, onPage, onStart, onExit, resume }: Props) {
  const { language } = useI18n();
  const zh = language === 'zh-CN';
  const pages = zh ? [
    ['欢迎来到森林', '种下树木，让动物、植物和蘑菇在这里安家。每个物种都有自己的得分方式，游戏结束时得分最高的人获胜。'],
    ['一棵树，四个位置', '每棵树的上、下、左、右都能容纳物种。点击四周的标签，看看它们会住在哪里。'],
    ['一张牌，两种选择', '树木牌可以独立种植。分栏牌只能使用其中一半，方向决定位置。点一个箭头，看看另一半如何被树盖住。'],
    ['读懂一张牌', '以右半边的赤狐为例。点击编号，认识牌面上不同的符号。'],
    ['认识牌桌', '点一点各个区域，看看哪些资源属于你，哪些与对手共享。'],
    ['轮到你了', '双方轮流行动。每回合先在抽牌和出牌之间选一项。准备好亲手种下第一棵树了吗？'],
  ] : [
    ['Welcome to the forest', 'Plant trees and make a home for animals, plants and mushrooms. Each species scores differently. The highest score at the end wins.'],
    ['Four sides to a tree', 'A tree has a spot above, below and on either side. Pick a label to see where each resident lives.'],
    ['One card, two choices', 'Plant a tree on its own. For a split card, choose one half and tuck the other behind a tree. Try an arrow to see how it fits.'],
    ['Read a card', 'Look at the Red Fox on the right. Choose a number to find each part of its card.'],
    ['Around the table', 'Explore the areas to find out which resources belong to you and which you share.'],
    ['Your turn', 'Take turns with your rival. Choose either to draw or to play a card. Ready to plant your first tree?'],
  ];
  const start = resume ? (zh ? '返回对局' : 'Return to match') : (zh ? '开始我的第一局' : 'Start my first game');
  const last = page === pages.length - 1;
  return <main className="prologue" lang={language}>
    <header>
      <button onClick={onExit}><HudIcon name="back" />{zh ? '课程' : 'Lessons'}</button>
      <LanguageSwitcher />
      {!last && <button onClick={onStart}>{zh ? '跳过序章' : 'Skip intro'} ›</button>}
    </header>
    <section>
      <div className="pro-demo" key={page} data-scene-index={page}>
        {[<Grove />, <TreeSlots zh={zh} split={false} />, <TreeSlots zh={zh} split />,
          <CardKey zh={zh} />, <Table zh={zh} />, <Turn zh={zh} />][page]}
      </div>
      <div className="pro-copy">
        <div aria-live="polite">
          <small><HudIcon name="forest" />{zh ? '序章 · 森林初探' : 'FOREST BASICS'} · {page + 1} / {pages.length}</small>
          <h1>{pages[page][0]}</h1>
          <p>{pages[page][1]}</p>
        </div>
        <nav>
          {page > 0 && <button onClick={() => onPage(page - 1)}>{zh ? '上一步' : 'Back'}</button>}
          <button onClick={last ? onStart : () => onPage(page + 1)} className="pro-go">
            {last ? start : zh ? '下一步' : 'Next'} →
          </button>
        </nav>
      </div>
    </section>
  </main>;
}
