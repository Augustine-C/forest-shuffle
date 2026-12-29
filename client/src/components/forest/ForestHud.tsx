import { useCallback, useState, useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { EnhancedCard } from '../../../../shared/types';
import { useI18n } from '../../i18n';
import Card from '../Card';
import GameIcon from '../GameIcon';
import type { GameIconName } from '../gameIconData';
import HandReorder, { type HandGesture, type Reorder } from './HandReorder';
import type { LiftCard } from './usePlayDrag';
import './ForestHud.css';

const icons = {
  journal: 'M4 3h16v18H4zM8 3v18m3-13h6m-6 4h5',
  overview: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 9h8v6H8Z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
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
  onLift?: LiftCard;
  onReorder?: Reorder;
  sortable?: boolean;
  canPick?: (card: EnhancedCard) => boolean;
  busy?: boolean;
  matches?: number[];
  tutorialSymbol?: GameIconName;
  goal?: number;
  mode: HandMode;
  onMode: (mode: HandMode) => void;
  controls?: ReactNode;
  actions?: ReactNode;
  trays?: { clearing: ReactNode; requireHand: boolean };
};

// Keep keyboard travel in the dock independent of camera and table shortcuts.
function navigateCards(event: ReactKeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.nativeEvent.isComposing || !(event.target instanceof HTMLElement)) return;
  const card = event.target.closest<HTMLElement>('.card[role=button]');
  const row = card?.closest<HTMLElement>('.hud-fan, .clearing-list');
  if (!card || !row) return;
  const items = Array.from(row.querySelectorAll<HTMLElement>('.card[role=button]'));
  const current = items.indexOf(card);
  let next: HTMLElement | undefined;
  switch (event.key) {
    case 'ArrowLeft': next = items[current - 1]; break;
    case 'ArrowRight': next = items[current + 1]; break;
    case 'Home': next = items[0]; break;
    case 'End': next = items[items.length - 1]; break;
    case 'ArrowUp':
    case 'ArrowDown': {
      const target = event.key === 'ArrowUp' ? '.clearing-list' : '.hud-fan';
      if (row.matches(target)) break;
      const other = event.currentTarget.querySelectorAll<HTMLElement>(target + ' .card[role=button]');
      next = other[Math.min(current, other.length - 1)];
      break;
    }
    default: return;
  }
  event.preventDefault();
  next?.focus();
}

export function HandDock({ cards, selected, payments, speciesIndex, onPick, onLift, onReorder, sortable, canPick, busy, matches, tutorialSymbol, goal, mode, onMode, controls, actions, trays }: HandProps) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const count = cards.length;
  const [gesture, setGesture] = useState<HandGesture>();
  const cancelSort = useCallback(() => setGesture(undefined), []);
  const sort: LiftCard | undefined = sortable && onReorder ? (card, event) => {
    flushSync(() => setGesture({ card, source: event.currentTarget, pointer: event.nativeEvent, move: onReorder }));
  } : undefined;
  const orderHint = zh ? '拖动或按 Shift 加左右方向键整理手牌' : 'Drag or use Shift + ← / → to reorder';
  function reorderKey(event: ReactKeyboardEvent, index: number) {
    if (!sort || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    const target = cards[index + (event.key === 'ArrowLeft' ? -1 : 1)];
    if (!target || !(event.target instanceof HTMLElement)) return;
    const focus = event.target;
    onReorder?.(cards[index].cardId, target.cardId);
    requestAnimationFrame(() => focus.focus({ preventScroll: true }));
  }
  const dock = useRef<HTMLElement>(null);
  const previousPayments = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const footer = dock.current!;
    const paid = previousPayments.current;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && paid.size) {
      // Only animate a payment after it actually appears in the public row.
      footer.querySelectorAll<HTMLElement>('.hud-clearing [data-card-id]').forEach(card => {
        const start = paid.get(card.dataset.cardId!);
        if (!start) return;
        const end = card.getBoundingClientRect();
        const dx = start.left - end.left;
        const dy = start.top - end.top;
        const ghost = document.createElement('div');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.cssText = card.style.cssText;
        Object.assign(ghost.style, {
          position: 'fixed', pointerEvents: 'none', zIndex: '12', borderRadius: '5px',
          top: end.top + 'px', left: end.left + 'px', width: end.width + 'px', height: end.height + 'px',
        });
        footer.appendChild(ghost);
        const movement = ghost.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + start.width / end.width + ')' },
          { transform: 'none', opacity: 0 }
        ], { duration: 340, easing: 'ease-out' });
        movement.onfinish = movement.oncancel = () => ghost.remove();
      });
    }
    paid.clear();
    footer.querySelectorAll<HTMLElement>('.hud-leaf .cost-selected').forEach(card => {
      paid.set(card.dataset.cardId!, card.getBoundingClientRect());
    });
  }, [cards, payments, trays?.clearing]);
  const lastMode = useRef<HandMode>('fan');
  const handVisible = mode !== 'hidden';
  const toggleHand = () => {
    if (handVisible) lastMode.current = mode;
    onMode(handVisible ? 'hidden' : lastMode.current);
  };
  // Size the map and placement area from the live rows, including wrapped prompts.
  useEffect(() => {
    const footer = dock.current!;
    const board = footer.closest<HTMLElement>('.forest-hud');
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

  return <footer className="hud-dock" ref={dock} onKeyDown={navigateCards} aria-busy={busy} inert={busy}>
    {gesture && <HandReorder gesture={gesture} cancel={cancelSort} />}
    {actions && <div className="hud-actions" aria-live="polite">{actions}</div>}
    {trays?.clearing}
    {handVisible && <section className="my-hand hand-cards hud-fan" aria-label={t('myHand', { count })}
      style={{ '--gaps': Math.max(1, count - 1) } as CSSProperties}>
      {!count && <span className="hud-empty">{t('empty')}</span>}
      {cards.map((item, index) => {
        const side = (index - (count - 1) / 2) / Math.max(3, (count - 1) / 2);
        const paid = payments?.includes(item.cardId);
        const chosen = selected === item;
        const blocked = onPick && canPick && !canPick(item);
        return <div className="hud-leaf" title={sort ? orderHint : undefined}
          onKeyDown={event => reorderKey(event, index)} data-blocked={blocked} data-match={matches?.includes(item.cardId)} key={item.cardId} style={{
          '--angle': side * 8 + 'deg', '--rise': (1 - side * side) * 11 + 'px',
        } as CSSProperties}>
          <Card card={item} preview isSelected={chosen} isCostSelected={paid}
            sortable={!!sort} onLift={sort ?? (onPick && !blocked ? onLift : undefined)}
            selectedSpeciesIndex={chosen ? speciesIndex : undefined}
            onClick={onPick && !blocked ? () => onPick(item) : undefined} />
          {tutorialSymbol && (chosen || matches?.includes(item.cardId)) &&
            <span className="tour-symbol"><GameIcon name={tutorialSymbol} /></span>}
          {goal === item.cardId && !selected && <span className="lesson-goal">{zh ? '选我' : 'Pick'}</span>}
          {paid && <span className="hud-paid" aria-hidden="true">✓ {(payments?.indexOf(item.cardId) ?? 0) + 1}</span>}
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
    <span className="hud-wide">{label}</span>
  </button>;
}
