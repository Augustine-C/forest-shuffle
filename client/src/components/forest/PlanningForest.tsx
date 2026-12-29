import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { EnhancedCard, PlacedTree } from '../../../../shared/types';
import { speciesLabel } from '../../data/cardTranslations.zh-CN';
import { useI18n } from '../../i18n';
import { InspectionArt } from '../CardDetails';
import { getCardArtwork } from '../cardArtwork';
import { slots, type Slot } from './composition';
import { HudIcon } from './ForestHud';
import { clampShare, planningLayout } from './planning';
import './PlanningForest.css';

type Props = {
  forest: PlacedTree[];
  inspect: (card: EnhancedCard, side: number, slot?: Slot) => void;
};

function TreeList({ forest, inspect }: Props) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const arrows = { top: '↑', bottom: '↓', left: '←', right: '→' };
  const name = (card: EnhancedCard, side: number) => speciesLabel(card.species[side].name, zh);
  return <section id="planning-forest" className="planning-forest" aria-label={t('myForestTab')}>
    {!forest.length && <p>{t('emptyForest')}</p>}
    {forest.map(({ tree, isSapling, ...plot }, index) => <article key={index}>
      <button disabled={isSapling} onClick={() => inspect(tree, 0)}>
        <b>{index + 1}</b>
        {isSapling ? <HudIcon name="forest" /> :
          <InspectionArt className="planning-art" artwork={getCardArtwork(tree)} />}
        <strong>{isSapling ? t('sapling') : name(tree, 0)}</strong>
      </button>
      {slots.flatMap(slot => plot[slot]?.map(({ card, speciesIndex }) =>
        <button key={card.cardId} onClick={() => inspect(card, speciesIndex, slot)}>
          <b>{arrows[slot]}</b>
          <InspectionArt className="planning-art" artwork={getCardArtwork(card)} slot={slot} />
          {name(card, speciesIndex)}
        </button>) ?? [])}
    </article>)}
  </section>;
}

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const sync = () => setMatches(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [query]);
  return matches;
}

function readLayout(compact: boolean) {
  try {
    return planningLayout(localStorage.getItem(compact ? 'forest-plan-small' : 'forest-plan-wide'), compact);
  } catch {
    return planningLayout(null, compact);
  }
}

// Keep the scene in a stable position in the React tree, including across resizes.
export default function PlanningForest({ forest, inspect, children, watching }: Props & {
  children: ReactNode;
  watching: boolean;
}) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const compact = useMedia('(max-width: 760px), (max-height: 510px)');
  const stacked = useMedia('(max-width: 760px) and (min-height: 511px), (max-width: 539px)');
  const [wide, setWide] = useState(() => readLayout(false));
  const [small, setSmall] = useState(() => readLayout(true));
  const { open, share } = compact ? small : wide;
  const update = compact ? setSmall : setWide;
  useEffect(() => {
    try {
      localStorage.setItem(compact ? 'forest-plan-small' : 'forest-plan-wide', JSON.stringify({ open, share }));
    } catch {
      // Storage may be disabled. Keep the preference in memory during play.
    }
  }, [compact, open, share]);
  const resize = (value: number) => update({ open: true, share: clampShare(value) });
  const label = open ? zh ? '收起我的森林' : 'Hide my forest' : zh ? '展开我的森林' : 'Show my forest';
  return <div className="table-views" data-split={watching && open ? stacked ? 'rows' : 'columns' : undefined}
    style={{ '--plan-share': share / 100 } as CSSProperties}>
    {children}
    {watching && <div className="planning-area">
      <div className="planning-panel">
        {open && <div className="planning-divider" role="separator" tabIndex={0}
          aria-label={zh ? '调整我的森林大小' : 'Resize my forest'}
          aria-controls="planning-forest" aria-orientation={stacked ? 'horizontal' : 'vertical'}
          aria-valuenow={share} aria-valuemin={25} aria-valuemax={55} aria-valuetext={share + '%'}
          onPointerDown={event => {
            if (event.isPrimary && event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const box = event.currentTarget.closest('.planning-area')!.getBoundingClientRect();
            resize(100 * (stacked ? (box.bottom - event.clientY) / box.height : (box.right - event.clientX) / box.width));
          }}
          onKeyDown={event => {
            const { key } = event;
            if (key === 'Home') resize(25);
            else if (key === 'End') resize(55);
            else if (key === (stacked ? 'ArrowUp' : 'ArrowLeft')) resize(share + 5);
            else if (key === (stacked ? 'ArrowDown' : 'ArrowRight')) resize(share - 5);
            else return;
            event.stopPropagation();
            event.preventDefault();
          }} />}
        <button className="planning-toggle" aria-expanded={open} aria-label={label} title={label}
          aria-controls={open ? 'planning-forest' : undefined} onClick={() => update({ share, open: !open })}>
          <HudIcon name="forest" />{t('myForestTab')}<b>{forest.length}</b>
          <HudIcon name={open ? 'hide' : 'search'} />
        </button>
        {open && <TreeList forest={forest} inspect={inspect} />}
      </div>
    </div>}
  </div>;
}
