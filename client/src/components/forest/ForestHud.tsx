import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { EnhancedCard, PlacedTree } from '../../../../shared/types';
import { useI18n } from '../../i18n';
import { translateSpeciesName } from '../../data/cardTranslations.zh-CN';
import Card from '../Card';
import { half, slots, type Slot } from './composition';
import './ForestHud.css';

const icons = {
  back: 'M20 12H4m7-7-7 7 7 7',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  next: 'M3 6h3c5 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-6c1-1 2-2 4-2h3m-3-3 3 3-3 3',
  fan: 'M8 18 3 16l4-12 5 2m4 12 5-2-4-12-5 2M8 8h8v13H8Z',
  compact: 'M3 8h5v8H3zm7 0h5v8h-5zm7 0h5v8h-5z',
  hide: 'm5 9 7 7 7-7',
  cards: 'M8 5h12v16H8zM4 17V2h12',
  forest: 'M9 15 4 15 9 9 6 9 11 2 16 9 13 9 18 15 13 15M11 15v6m-5 0h11',
  players: 'M14 21v-2a6 6 0 0 0-12 0v2M8 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8m7 0a4 4 0 0 1 0 8m2 3q5 1 5 7',
  winter: 'M12 2v20M9 4l3 3 3-3m-6 16 3-3 3 3M3 7l18 10M3 17 21 7M3 11l4-2-1-4M18 19l-1-4 4-2M3 13l4 2-1 4M18 5l-1 4 4 2',
  menu: 'M4 6h16M4 12h16M4 18h16',
  cave: 'M2 20l2-9 5-7 7 1 5 8 1 7h-7l-1-6-2-2-3 3-1 5Z',
  clearing: 'M3 19h18M3 16c7-3 11-3 18 0M6 10a6 6 0 0 1 12 0M12 1v1M4 4l1 1m15-1-1 1',
};

export function HudIcon({ name }: { name: keyof typeof icons }) {
  return <svg className="hud-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={icons[name]} /></svg>;
}

export function ArtSwitch({ painted, choose }: { painted: boolean; choose: (value: boolean) => void }) {
  const zh = useI18n().language === 'zh-CN';
  return <div className="art-toggle" role="group" aria-label={zh ? '美术风格' : 'Art style'}>
    <button aria-pressed={!painted} onClick={() => choose(false)}>{zh ? '原版' : 'Original'}</button>
    <button aria-pressed={painted} onClick={() => choose(true)}>{zh ? '手绘 E' : 'Painted E'}</button>
  </div>;
}

export function HudHeader({ children }: { children: ReactNode }) {
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const openMenu = () => header.current?.querySelector<HTMLDetailsElement>('details[open]');
    const dismiss = (event: PointerEvent) => {
      const menu = openMenu();
      if (menu && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      const menu = openMenu();
      if (menu && event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary')?.focus();
        event.stopPropagation();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return <header className="hud-top" ref={header}>{children}</header>;
}

export type HandMode = 'fan' | 'compact' | 'hidden';

type HandProps = {
  cards: EnhancedCard[];
  selected?: EnhancedCard;
  payments?: number[];
  speciesIndex?: number;
  onPick?: (card: EnhancedCard) => void;
  mode: HandMode;
  onMode: (mode: HandMode) => void;
  controls?: ReactNode;
  actions?: ReactNode;
  trays?: { clearing: ReactNode; cave: ReactNode; requireHand: boolean };
};

export function HandDock({ cards, selected, payments, speciesIndex, onPick, mode, onMode, controls, actions, trays }: HandProps) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const count = cards.length;
  const dock = useRef<HTMLElement>(null);
  const lastMode = useRef<HandMode>('fan');
  const handVisible = !trays?.cave && mode !== 'hidden';
  const toggleHand = () => {
    if (handVisible) lastMode.current = mode;
    onMode(handVisible ? 'hidden' : lastMode.current);
  };
  // Size the map and placement area from the live rows, including wrapped prompts.
  useEffect(() => {
    const footer = dock.current!;
    const board = footer.closest<HTMLElement>('.game-board');
    if (!board) return;
    const observer = new ResizeObserver(() => {
      board.style.setProperty('--dock-height', footer.offsetHeight + 'px');
    });
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);
  const labels = {
    fan: zh ? '展开手牌' : 'Fan hand',
    compact: zh ? '紧凑手牌' : 'Compact hand',
    hidden: zh ? '隐藏手牌' : 'Hide hand',
  };

  return <footer className="hud-dock" ref={dock}>
    {actions && <div className="hud-actions" aria-live="polite">{actions}</div>}
    {trays?.clearing}
    {trays?.cave}
    {handVisible && <section className="my-hand hand-cards hud-fan" aria-label={t('myHand', { count })}
      style={{ '--gaps': Math.max(1, count - 1) } as CSSProperties}>
      {!count && <span className="hud-empty">{t('empty')}</span>}
      {cards.map((item, index) => {
        const side = (index - (count - 1) / 2) / Math.max(3, (count - 1) / 2);
        const paid = payments?.includes(item.cardId);
        const chosen = selected === item;
        return <div className="hud-leaf" key={item.cardId} style={{
          '--angle': side * 8 + 'deg', '--rise': (1 - side * side) * 11 + 'px',
        } as CSSProperties}>
          <Card card={item} preview isSelected={chosen} isCostSelected={paid}
            selectedSpeciesIndex={chosen ? speciesIndex : undefined}
            onClick={onPick ? () => onPick(item) : undefined} />
          {paid && <span className="hud-paid" aria-hidden="true">✓</span>}
        </div>;
      })}
    </section>}
    <nav className="hud-strip tray-nav" aria-label={t('myHand', {count})}>
      <div className="hud-hand-options">
        {!trays ? <>
          <span className="hud-hand-count">{zh ? '手牌' : 'Hand'} <b>{count}</b></span>
          {(['fan', 'compact', 'hidden'] as const).map(key => <button key={key} aria-label={labels[key]} title={labels[key]}
            aria-pressed={mode === key} onClick={() => onMode(key)}><HudIcon name={key === 'hidden' ? 'hide' : key} /></button>)}
        </> : <>
          <button className="hud-hand-toggle" aria-expanded={handVisible} onClick={toggleHand}
            aria-label={handVisible ? labels.hidden : labels.fan} disabled={trays.requireHand}>
            <HudIcon name="fan" />{zh ? '手牌' : 'Hand'} {count}<HudIcon name="hide" />
          </button>
          <button aria-label={labels.compact} title={labels.compact} aria-pressed={handVisible && mode === 'compact'}
            onClick={() => onMode(handVisible && mode === 'compact' ? 'fan' : 'compact')}>
            <HudIcon name="compact" />
          </button>
        </>}
      </div>
      {controls}
    </nav>
  </footer>;
}

export function ViewSwitch({ flat, failed, toggle }: { flat: boolean; failed: boolean; toggle: () => void }) {
  const { language } = useI18n();
  const zh = language === 'zh-CN';
  const label = failed ? (zh ? '无法加载 3D' : '3D unavailable')
    : flat ? (zh ? '3D 森林' : '3D forest') : (zh ? '卡牌视图' : 'Card view');
  return <button className="hud-control view-mode" disabled={failed} aria-label={label} title={label} onClick={toggle}>
    <HudIcon name={flat ? 'forest' : 'cards'} />
    <span className={failed ? '' : 'hud-wide'}>{label}</span>
  </button>;
}

interface CardForestProps {
  forest: PlacedTree[];
  selected?: EnhancedCard;
  placement?: { treeIndex: number; slot: Slot } | null;
  available: (tree: PlacedTree, slot: Slot) => boolean;
  onPlace: (index: number, slot: Slot) => void;
  onPlant?: () => void;
  readOnly?: boolean;
}

export function CardForest({ forest, selected, placement, available, onPlace, onPlant, readOnly }: CardForestProps) {
  const { t, language } = useI18n();
  return <div className={'forest-grid' + (readOnly ? ' read-only' : '')}>
    {!forest.length && <p>{readOnly ? t('emptyForest') : t('noTrees')}</p>}
    {forest.map((tree, index) => <div className="tree-slot" key={tree.tree.cardId}>
      <div className="tree-card">
        {tree.isSapling ? <div className="card sapling-card">{t('sapling')}</div> : <Card card={tree.tree} />}
      </div>
      {slots.map(slot => {
        const open = !readOnly && available(tree, slot);
        const chosen = placement?.treeIndex === index && placement.slot === slot;
        const name = selected?.species[half(slot)]?.name ?? '';
        const items = tree[slot] ?? [];
        return <div key={slot} className={['slot', slot, open && 'available', chosen && 'chosen'].filter(Boolean).join(' ')}>
          {items.map((item, i) => <div key={item.card.cardId} className={'slot-' + slot + '-wrapper shared-slot-card'}
            style={{ transform: slot === 'top' || slot === 'bottom' ? 'translateX(' + i*8 + 'px)' : 'translateY(' + i*8 + 'px)' }}>
            <Card card={item.card} slot={slot} />
          </div>)}
          {items.length > 1 && <span className="shared-slot-count">×{items.length}</span>}
          {open && <button className="hud-place" aria-pressed={chosen} onClick={() => onPlace(index, slot)}
            aria-label={(language === 'zh-CN' ? translateSpeciesName(name) : name) + ' · ' + (index + 1)}>
            {chosen ? '✓' : '+'}
          </button>}
        </div>;
      })}
    </div>)}
    {selected?.orientation === 'Tree' && !readOnly && <button className="new-tree-zone available"
      disabled={!onPlant} onClick={onPlant}>+ {language === 'zh-CN' ? '种植' : 'Plant'}</button>}
  </div>;
}
