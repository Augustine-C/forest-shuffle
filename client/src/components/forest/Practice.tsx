import { useState } from 'react';
import type { EnhancedCard, PlacedTree } from '../../../../shared/types';
import { cardCatalog } from '../../data/cardCatalog';
import { LanguageSwitcher, useI18n } from '../../i18n';
import ForestBoard from './ForestBoard';
import { usePlayDrag } from './usePlayDrag';
import { HandDock, HudHeader, HudIcon, ViewSwitch, type HandMode } from './ForestHud';
import { half, matchesSide, slots, type Slot } from './composition';

const card = (id: number) => cardCatalog.find(item => item.cardId === id)!;

function habitat(treeId: number, positions: Partial<Record<Slot, number>>): PlacedTree {
  const tree: PlacedTree = { tree: card(treeId) };
  for (const side of slots) {
    const id = positions[side];
    if (id) tree[side] = [{ card: card(id), speciesIndex: half(side) }];
  }
  return tree;
}

const opening = [
  habitat(33, { left: 81, right: 110, top: 132, bottom: 157 }), // Stag, fox, bullfinch and fly agaric
  habitat(24, { right: 73 }),
  habitat(43, { top: 134 }),
  habitat(10, { right: 76, top: 122, bottom: 126 }),
  habitat(17, { right: 89, top: 127 }),
];
const placed = new Set(opening.flatMap(tree => [
  tree.tree.cardId, ...slots.flatMap(slot => tree[slot]?.map(item => item.card.cardId) ?? []),
]));
const firstHand = [72, 144, 35, 94, 117, 23, 90];
const deck = [
  ...firstHand.map(card),
  ...cardCatalog.filter(item => !item.isWinterCard && !placed.has(item.cardId) && !firstHand.includes(item.cardId))
    .sort((a, b) => (a.cardId * 97) % 233 - (b.cardId * 97) % 233),
];

export default function Practice({ preview, onExit }: { preview: boolean; onExit: () => void }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const cardsFirst = new URLSearchParams(location.search).get('view') === 'cards';
  const initialHand = preview && !cardsFirst ? 'hidden' : 'fan';
  const [forest, setForest] = useState<PlacedTree[]>(opening);
  const [selected, select] = useState<EnhancedCard>();
  const [cards, setCards] = useState(deck);
  const [failed, setFailed] = useState(false);
  const [flat, setFlat] = useState(cardsFirst);
  const [mode, setMode] = useState<HandMode>(initialHand);
  const drag = usePlayDrag(cards);
  const previewCard = drag.card ?? selected;
  const finish = (played: EnhancedCard) => {
    setCards(cards.filter(item => item !== played));
    select(undefined);
  };
  const add = (index: number, side: Slot, played = selected) => {
    if (!played || !forest[index] || !matchesSide(played, side)) return;
    if (drag.card) drag.focus.current?.(index);
    setForest(forest.map((tree, i) => i === index
      ? { ...tree, [side]: [{ card: played, speciesIndex: half(side) }] } : tree));
    finish(played);
  };
  const plant = (played = selected) => {
    if (played?.orientation !== 'Tree') return;
    setForest([...forest, { tree: played, isShrub: played.species[0].speciesData.tags.includes('Shrub') }]);
    finish(played);
  };
  const reset = () => {
    select(undefined);
    setForest(opening);
    setCards(deck);
    setMode(initialHand);
  };
  const next = () => {
    setCards([...cards.slice(7), ...cards.slice(0, 7)]);
    select(undefined);
    setMode('fan');
  };
  const resetLabel = zh ? '重新开始' : 'Start over';
  return <main className="forest-play forest-hud practice" data-hand={mode}>
    <HudHeader>
      <div className="hud-cluster hud-title">
        <button onClick={onExit} aria-label={zh ? '返回' : 'Back'}><HudIcon name="back" /></button>
        <h1>{zh ? '练习森林' : 'Practice forest'}</h1>
      </div>
      <div className="hud-cluster">
        <ViewSwitch flat={flat} failed={failed} toggle={() => setFlat(!flat)} />
        <button onClick={reset} aria-label={resetLabel} title={resetLabel}><HudIcon name="reset" />
          <span className="hud-wide">{resetLabel}</span>
        </button>
        <details name="hud" className="hud-menu">
          <summary aria-label={zh ? '练习说明' : 'Practice guide'}>?</summary>
          <div className="hud-popover">
            <strong>{zh ? '自由放置' : 'Free play'}</strong>
            <p>{zh ? '点「全景」查看每棵树的居民和空位。选手牌后点金色位置放置，点编号进入林间。「地图」可按物种找树。双击模型查看特写。按 H 隐藏或显示界面。' : 'Choose Overview to see each tree’s residents and empty spots. Pick a card and tap a gold spot to play. Tap a number to visit that tree. Search Map for a resident. Double-click for a close-up. Press H to hide or show the controls.'}</p>
            <p>{zh ? '也可以直接拖动手牌到金色位置或种植区，松手放置。可以替换已有物种。练习不计费用或得分。'
              : 'You can also drag a hand card to a gold spot or the planting area. You can replace a species at any spot. No costs or scoring.'}</p>
            <LanguageSwitcher />
          </div>
        </details>
      </div>
    </HudHeader>
    <section className="hud-scene">
      <ForestBoard flat={failed || flat} forest={forest} selected={selected}
        focusOnDrop={drag.focus} dragging={drag.card?.isSplitCard ? drag.card : undefined}
        available={(_, side) => !!previewCard && matchesSide(previewCard, side)}
        practice free onPlace={(i, side) => add(i, side)} onPlant={() => plant()} onFailed={() => setFailed(true)} />
    </section>
    {drag.overlay((item, spot) => spot ? add(spot.treeIndex, spot.slot, item) : plant(item), true)}
    <HandDock onLift={drag.start} cards={cards.slice(0, 7)} selected={selected} mode={mode} onMode={setMode}
      onPick={item => select(item === selected ? undefined : item)}
      controls={cards.length > 7 && <button className="hud-accent" onClick={next}>
        <HudIcon name="next" />{zh ? '换一手' : 'Next hand'}
      </button>}
      actions={selected && <>
        <strong>{selected.isSplitCard
          ? (zh ? '选择位置放置或替换物种' : 'Place or replace a species')
          : (zh ? '选择位置种树' : 'Plant your tree in the forest')}</strong>
        <button className="action-btn" onClick={() => select(undefined)}>{t('cancelPlay')}</button>
      </>} />
  </main>;
}
