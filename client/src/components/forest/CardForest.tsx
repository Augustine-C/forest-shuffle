import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { matchesSpecies, speciesLabel } from '../../data/species';
import { useI18n } from '../../i18n';
import Card from '../Card';
import { HudIcon } from './ForestHud';
import type { ForestViewProps } from './ForestView';
import { half, slots } from './composition';
import { cardLayout, nativeWidth, plotRatio } from './cardLayout';
import './CardForest.css';

type TableView = 'table' | 'overview' | number;

export default function CardForest({ forest, selected: draft, dragging, focusOnDrop, placement, available, onPlace, onPlant, plantLabel, readOnly, navigation, winter, arrival }: ForestViewProps) {
  const selected = dragging ?? draft;
  const { t, language } = useI18n();
  const zh = language === 'zh-CN';
  const local = (name: string) => speciesLabel(name, zh);
  const [view, setView] = useState<TableView>('table');
  useImperativeHandle(focusOnDrop, () => (index: number) => {
    navigation?.visit(index);
    if (typeof view === 'number') setView(index);
  }, [navigation, view]);
  const [manual, setManual] = useState<number>();
  const [query, setQuery] = useState('');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const grid = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const scroll = useRef(0);
  const previous = useRef(forest);
  useLayoutEffect(() => {
    // Compare committed array lengths, never visible DOM nodes. Scrolling,
    // filtering, switching views and reopening a saved game are not plays.
    const before = previous.current;
    previous.current = forest;
    if (before === forest || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const arrive = (node?: Element | null) => node?.animate([
      { opacity: .4, scale: '.88', translate: '0 -10%' },
      { opacity: 1, scale: '1', translate: '0 0' }
    ], { duration: 340, easing: 'ease-out' });
    forest.forEach((tree, i) => {
      const plot = '[data-tree="' + i + '"]';
      if (!before[i]) return arrive(grid.current?.querySelector(plot));
      for (const side of slots) {
        const start = before[i][side]?.length ?? 0;
        if ((tree[side]?.length ?? 0) > start) {
          grid.current?.querySelectorAll(plot + ' .slot.' + side + ' .shared-slot-card')
            .forEach((node, index) => { if (index >= start) arrive(node); });
        }
      }
    });
  }, [forest]);
  const [lastSelection, setLastSelection] = useState(draft?.cardId);
  if (lastSelection !== draft?.cardId) {
    setLastSelection(draft?.cardId);
    if (draft?.isSplitCard && typeof view === 'number' && forest[view] &&
        !slots.some(side => available(forest[view], side))) setView('table');
  }
  const places = selected?.isSplitCard && !readOnly
    ? forest.flatMap((tree, i) => slots.some(side => available(tree, side)) ? [i] : []) : [];
  const overview = view === 'overview' && forest.length > 0;
  // An incompatible close-up temporarily exposes the other trees until release.
  const focus = typeof view === 'number' && forest[view] && (!dragging || places.includes(view)) ? view : undefined;
  const planting = selected?.orientation === 'Tree' && !readOnly;

  useLayoutEffect(() => {
    const node = grid.current!;
    const observer = new ResizeObserver(() => setSize({ width: node.clientWidth, height: node.clientHeight }));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const focusSearch = useRef(false);
  const changeView = (next: TableView, keyboard = false) => {
    focusSearch.current = keyboard;
    if (view === 'table') scroll.current = grid.current!.scrollTop;
    if (typeof next === 'number') navigation?.visit(next);
    setQuery('');
    setView(next);
  };
  const previousView = useRef(view);
  useLayoutEffect(() => {
    const last = previousView.current;
    previousView.current = view;
    if (last !== view) {
      if (view === 'overview' && focusSearch.current) searchBox.current?.focus({ preventScroll: true });
      else if (view === 'table') toggle.current?.focus({ preventScroll: true });
      else if (last === 'overview') backButton.current?.focus({ preventScroll: true });
    }
    grid.current!.scrollTop = view === 'table' ? scroll.current : 0;
  }, [view]);

  const shortcut = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || document.querySelector('.rules-overlay, dialog[open], [role=dialog]')) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if ((e.target as HTMLElement).closest('input, textarea, select')) {
      if (e.key !== 'Escape' || e.target !== searchBox.current) return;
      if (query) {
        e.preventDefault();
        setQuery('');
        return;
      }
    }
    if (e.key === 'Escape' && view !== 'table') {
      e.preventDefault();
      changeView('table');
    }
    if (forest.length && e.key.toLowerCase() === 'm' && !e.repeat) changeView(overview ? 'table' : 'overview', true);
    if (focus !== undefined) {
      if (e.key === 'ArrowLeft' && focus > 0) changeView(focus - 1);
      if (e.key === 'ArrowRight' && focus < forest.length - 1) changeView(focus + 1);
    }
  });
  useEffect(() => {
    const keys = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);

  const plots = forest.map((tree, i) => {
    const name = tree.isSapling ? 'Sapling' : tree.tree.species[0].name;
    const residents = slots.flatMap(side => (tree[side] ?? []).map(item => item.card.species[item.speciesIndex].name));
    const title = local(name);
    const matches = !query || [name, ...residents].some(item => matchesSpecies(item, query));
    return { tree, i, title, residents, matches };
  });
  const hits = plots.filter(p => p.matches);
  const total = plots.reduce((n, p) => n + p.residents.length, 0);
  const layout = focus === undefined
    ? cardLayout(size.width, size.height, forest.length, overview, manual)
    : cardLayout(size.width, size.height, 1, false);
  const { plot, caption, columnGap, rowGap } = layout;
  const style = {
    width: layout.width, columnGap, rowGap, '--plot': plot + 'px', '--caption': caption + 'px',
    '--height': plot * plotRatio + 'px',
  } as CSSProperties;
  const current = focus ?? navigation?.tree ?? 0;
  const next = places.find(i => i > current) ?? places[0];
  // Lifting or returning a card must not scroll away from the visible plots.
  const selectedId = draft?.cardId;
  // Let explicit close-ups and searches keep their own position.
  const follow = view === 'table' ? arrival : undefined;
  const target = placement?.treeIndex ?? follow?.index ?? current;
  const visit = navigation?.visit;
  useLayoutEffect(() => {
    if (follow) visit?.(follow.index);
  }, [follow, visit]);
  useLayoutEffect(() => {
    if (overview || !size.height) return;
    const anchor = grid.current?.querySelector('[data-tree="' + target + '"]');
    const slot = anchor?.querySelector('[data-arrival], .slot.chosen, .slot.available');
    (grid.current?.querySelector('.slot.chosen') ?? slot ?? grid.current?.querySelector('.slot.available') ?? anchor)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selectedId, target, follow?.seq, placement?.slot, overview, plot, size.height]);

  const back = zh ? '返回牌桌' : 'Back to table';
  const all = zh ? '全局概览' : 'Overview';
  const automatic = zh ? '自动缩放' : 'Auto fit';

  return <section className="card-table" data-winter={winter} data-overview={overview} data-focus={focus !== undefined} aria-label={zh ? '森林牌桌' : 'Forest table'}>
    {forest.length > 0 && <div className="table-tools">
      {focus !== undefined ? <>
        <button ref={backButton} onClick={() => changeView('table')} aria-label={back}><HudIcon name="back" /></button>
        <button className="tree-step" aria-label={zh ? '上一棵树' : 'Previous tree'} disabled={focus === 0} onClick={() => changeView(focus - 1)}>‹</button>
        {places.length > 0 && next !== focus ? <button className="table-next"
          aria-label={(zh ? '下一棵可放置的树' : 'Next available tree') + ' · ' + places.length}
          onClick={() => changeView(next)}>
          #{focus + 1} · {zh ? '可放' : 'Open'} {places.length} ↻
        </button> : <strong>{plots[focus].title} <small>{focus + 1} / {forest.length}</small></strong>}
        <button className="tree-step" aria-label={zh ? '下一棵树' : 'Next tree'} disabled={focus === forest.length - 1} onClick={() => changeView(focus + 1)}>›</button>
      </> : <>
        {!overview && places.length > 0 ? <button className="table-next" disabled={next === current && places.length === 1}
          aria-label={(zh ? '下一棵可放置的树' : 'Next available tree') + ' · ' + places.length}
          onClick={() => changeView(next)}>
          {zh ? '可放' : 'Open'} {places.length} ↻
        </button> : <span className="table-count"><HudIcon name="forest" />{forest.length} {zh ? '棵树' : forest.length === 1 ? 'tree' : 'trees'}
          <span> · {total} {zh ? '个居民' : total === 1 ? 'resident' : 'residents'}</span>
        </span>}
        {overview ? <label className="table-search">
          <HudIcon name="search" />
          <input ref={searchBox} type="search" placeholder={zh ? '树木或物种' : 'Tree or species'} aria-label={zh ? '查找树木或物种' : 'Find tree or species'}
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && hits.length === 1) {
                // The search input is replaced by a focused Back button in this event.
                e.preventDefault();
                changeView(hits[0].i);
              }
            }} />
          <small role="status" aria-atomic="true">{query && hits.length + '/' + forest.length}</small>
        </label> : <div className="table-zoom">
          <button aria-label={zh ? '缩小' : 'Zoom out'} disabled={plot <= 94} onClick={() => setManual(Math.max(94, plot / 1.24))}>−</button>
          <button title={automatic} aria-label={automatic} onClick={() => setManual(undefined)}>
            {manual ? Math.round(plot / nativeWidth * 100) + '%' : zh ? '自动' : 'Auto'}
          </button>
          <button aria-label={zh ? '放大' : 'Zoom in'} disabled={plot >= Math.min(420, size.width - 12)}
            onClick={() => setManual(Math.min(420, plot * 1.24))}>+</button>
        </div>}
      </>}
      <button ref={toggle} className="table-overview" aria-pressed={overview} onClick={event => changeView(overview ? 'table' : 'overview', event.detail === 0)}>
        <HudIcon name={overview ? 'back' : 'overview'} />{overview ? back : all}
      </button>
    </div>}
    <div className="forest-grid" ref={grid}>
      {!forest.length && !selected && <p className="table-empty">{readOnly ? t('emptyForest') : t('noTrees')}</p>}
      <div className="table-plots" style={style}>
        {plots.map(({ tree, i, title, residents, matches }) => {
          if (focus !== undefined && focus !== i) return null;
          const inspect = () => changeView(focus === undefined ? i : 'table');
          const label = [i + 1, title, ...residents.map(local)].join(' · ');
          return <div className="table-plot" data-tree={i} key={tree.tree.cardId} data-match={matches}>
            <div className="tree-slot">
              <div className="tree-card" data-arrival={arrival?.id === String(tree.tree.cardId) ? arrival.id : undefined}>
                {tree.isSapling ? <button className="card sapling-card" onClick={inspect}><HudIcon name="forest" />{title}</button>
                  : <Card card={tree.tree} preview onClick={inspect} />}
              </div>
              {slots.map(slot => {
                const open = !readOnly && available(tree, slot);
                const chosen = placement?.treeIndex === i && placement.slot === slot;
                const items = tree[slot] ?? [];
                const name = selected?.species[half(slot)]?.name ?? '';
                return <div key={slot} className={['slot', slot, open && 'available', chosen && 'chosen'].filter(Boolean).join(' ')}>
                  {items.map((item, index) => <div key={item.card.cardId} className="shared-slot-card"
                    data-arrival={arrival?.id === String(item.card.cardId) ? arrival.id : undefined}
                    style={{ transform: (slot === 'top' || slot === 'bottom' ? 'translateX(' : 'translateY(') + Math.min(index * 4, 30) + '%)' }}>
                    <Card card={item.card} slot={slot} preview />
                  </div>)}
                  {items.length > 1 && <span className="shared-slot-count">×{items.length}</span>}
                  {open && <button className="hud-place" data-drop={slot} aria-pressed={chosen} aria-label={local(name) + ' · ' + (i + 1)}
                    onClick={() => {
                      if (overview) changeView(i);
                      else navigation?.visit(i);
                      onPlace(i, slot);
                    }}><span>{chosen ? '✓' : '+'}</span></button>}
                </div>;
              })}
            </div>
            <button className="plot-name" aria-label={focus === undefined ? label : back} onClick={inspect}>
              <b>{i + 1}</b>{plot > 88 && <span>{title}</span>}
            </button>
          </div>;
        })}
      </div>
    </div>
    {planting && !overview && <button className="new-tree-zone" disabled={!onPlant} onClick={onPlant}>
      <HudIcon name="forest" />{plantLabel ?? (zh ? '种植 ' : 'Plant ') + local(selected.species[0].name)}
    </button>}
  </section>;
}
