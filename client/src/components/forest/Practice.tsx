import { useState } from 'react';
import type { EnhancedCard, PlacedTree } from '../../../../shared/types';
import { cardCatalog } from '../../data/cardCatalog';
import { LanguageSwitcher, useI18n } from '../../i18n';
import ForestView from './ForestView';
import { useForestStyle } from './useForestStyle';
import CardForest from './CardForest';
import { ArtSwitch, HandDock, HudHeader, HudIcon, ViewSwitch, type HandMode } from './ForestHud';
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

export default function Practice({ onExit }: { onExit: () => void }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const params = new URLSearchParams(location.search);
  const cardsFirst = params.get('view') === 'cards';
  const preview = !cardsFirst && params.get('style') === 'E';
  const [painted, setPainted] = useForestStyle();
  const [forest, setForest] = useState<PlacedTree[]>(opening);
  const [selected, select] = useState<EnhancedCard>();
  const [cards, setCards] = useState(deck);
  const [failed, setFailed] = useState(false);
  const [flat, setFlat] = useState(cardsFirst);
  const [mode, setMode] = useState<HandMode>(preview ? 'hidden' : 'fan');
  const finish = () => {
    setCards(cards.filter(item => item !== selected));
    select(undefined);
  };
  const add = (index: number, side: Slot) => {
    if (!selected || !matchesSide(selected, side)) return;
    setForest(forest.map((tree, i) => i === index
      ? { ...tree, [side]: [{ card: selected, speciesIndex: half(side) }] } : tree));
    finish();
  };
  const plant = () => {
    if (selected?.orientation !== 'Tree') return;
    setForest([...forest, { tree: selected, isShrub: selected.species[0].speciesData.tags.includes('Shrub') }]);
    finish();
  };
  const reset = () => {
    select(undefined);
    setForest(opening);
    setCards(deck);
    setMode(preview ? 'hidden' : 'fan');
  };
  const next = () => {
    setCards([...cards.slice(7), ...cards.slice(0, 7)]);
    select(undefined);
    setMode('fan');
  };
  const Board = failed || flat ? CardForest : ForestView;
  const resetLabel = zh ? '重新开始' : 'Start over';
  return <main className="forest-play forest-hud practice" data-hand={mode}>
    <HudHeader>
      <div className="hud-cluster hud-title">
        <button onClick={onExit} aria-label={zh ? '返回' : 'Back'}><HudIcon name="back" /></button>
        <h1>{zh ? '练习森林' : 'Practice forest'}</h1>
        {!flat && !failed && <ArtSwitch painted={painted} choose={setPainted} />}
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
            <p>{zh ? '所有物种均可切换手绘和原版。双击模型查看特写，打开地图可按物种找树。按 H 隐藏或显示界面。' : 'Browse the map to locate a resident. Double-click for a close-up. Switch to Original to compare. Press H to hide or show the controls.'}</p>
            <p>{zh ? '选择手牌，然后在森林里种树或放置物种。可以替换已有物种。练习不计费用或得分。'
              : 'Pick a card, then plant a tree or place a species in the forest. You can replace a species at any spot. No costs or scoring.'}</p>
            <LanguageSwitcher />
          </div>
        </details>
      </div>
    </HudHeader>
    <section className="hud-scene">
      <Board painted={painted} forest={forest} selected={selected} available={(_, side) => !!selected && matchesSide(selected, side)}
        practice free onPlace={add} onPlant={plant} onFailed={() => setFailed(true)} />
    </section>
    <HandDock cards={cards.slice(0, 7)} selected={selected} mode={mode} onMode={setMode}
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
