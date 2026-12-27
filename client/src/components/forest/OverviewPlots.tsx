import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { speciesLabel } from '../../data/species';
import { useI18n } from '../../i18n';
import { half, slots, type Figure } from './composition';
import type { ForestViewProps } from './ForestView';
import './OverviewPlots.css';

interface Props extends ForestViewProps {
  trees: Figure[];
  row: RefObject<HTMLDivElement | null>;
  index: number;
  visit: (index: number) => void;
}

const arrows = { left: '←', right: '→', top: '↑', bottom: '↓' };

export default function OverviewPlots({
  row, trees, index, forest, selected, available, placement, onPlace, onPlant, visit, practice, free, readOnly,
}: Props) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const name = (value: string) => speciesLabel(value, zh);
  const directions = zh ? { left: '左', right: '右', top: '上', bottom: '下' }
    : { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
  const details = useRef<HTMLDialogElement>(null);
  const [inspecting, inspect] = useState<number>();
  const [overflow, setOverflow] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = row.current!;
    const end = el.scrollWidth - el.clientWidth - el.scrollLeft < 2;
    const start = el.scrollLeft < 2;
    setEdges(old => old.start === start && old.end === end ? old : { start, end });
  }, [row]);
  useLayoutEffect(() => {
    const el = row.current!;
    const observer = new ResizeObserver(() => {
      // Compare with the whole strip, including the paging buttons when visible.
      setOverflow(el.scrollWidth > el.parentElement!.clientWidth + 1);
      measure();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, row, trees.length]);
  useLayoutEffect(() => {
    row.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index, overflow, row]);

  function page(by: number) {
    const el = row.current!;
    if (el.children.length < 2) return;
    const step = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left;
    el.scrollBy({ left: by * step * Math.max(1, Math.floor(el.clientWidth / step)) });
  }

  return <section className="overview-strip" aria-label={zh ? '树木、居民和空位' : 'Trees, residents and empty spots'}>
    {overflow && <button className="overview-page" disabled={edges.start} aria-label={zh ? '前一组树' : 'Previous plots'}
      onClick={() => page(-1)}>‹</button>}
    <div className="overview-row" ref={row} onScroll={measure}>
      {trees.map((host, i) => {
        const tree = forest[i];
        const title = tree?.isSapling ? t('sapling') : name(host.title ?? host.name);
        const heading = '#' + (i + 1) + ' ' + title;
        if (host.ghost) return <div className="overview-plot overview-new" key={host.id}>
          <strong>{zh ? '预览' : 'Preview'} · {heading}</strong>
          {practice && onPlant && !readOnly
            ? <button onClick={onPlant}>{zh ? '在这里种植' : 'Plant here'}</button>
            : <span>{zh ? '在操作栏确认种植' : 'Confirm planting in the action bar'}</span>}
        </div>;
        const empty = slots.filter(side => !tree[side]?.length).length;
        return <div className="overview-plot" key={host.id} role="group" aria-label={heading}
          data-tree={i} data-active={index === i}>
          <header>
            <button className="overview-heading" onClick={() => visit(i)} disabled={selected?.orientation === 'Tree'}
              title={zh ? '进入林间 · ' + heading : 'Ground view · ' + heading}>
              <img src={'/crowns/atelier/' + host.name + '.png'} draggable={false} alt="" />
              <strong>{heading}</strong>
            </button>
            <button className="overview-count" aria-haspopup="dialog"
              aria-label={(zh ? '查看全部位置 · ' : 'All spots · ') + heading}
              onClick={() => { inspect(i); details.current?.showModal(); }}>
              {zh ? '空位 ' + empty : empty + ' empty'} ⓘ
            </button>
          </header>
          {slots.map(side => {
            const residents = (tree[side] ?? []).map(({ card, speciesIndex }) => name(card.species[speciesIndex].name));
            const occupied = residents.length > 0;
            const current = occupied ? residents.join(zh ? '、' : ', ') : zh ? '空位' : 'Empty';
            const candidate = selected?.isSplitCard && !readOnly && available(tree, side)
              ? selected.species[half(side)] : undefined;
            const chosen = placement?.treeIndex === i && placement.slot === side;
            const cost = candidate && !free ? t('cost') + ' ' + candidate.speciesData.cost : '';
            const action = occupied && practice ? (zh ? '替换' : 'Replace') : (zh ? '放置' : 'Place');
            const description = [heading, directions[side], current, candidate && action + ' ' + name(candidate.name), cost]
              .filter(Boolean).join(' · ');
            return <button className="overview-slot" key={side} data-slot={side} data-filled={occupied}
              data-drop={candidate && side} disabled={!candidate} title={description} aria-label={description} aria-pressed={candidate && chosen}
              onClick={event => onPlace(i, side, event.detail ? event.timeStamp : undefined)}>
              <b>{chosen ? '✓' : arrows[side]}</b>
              <span>{candidate ? name(candidate.name) : current}
                {candidate && occupied && <small>{practice ? '↻ ' : '+ '}{current}</small>}
              </span>
              {candidate && cost && <em>{candidate.speciesData.cost}</em>}
              {residents.length > 1 && <em>×{residents.length}</em>}
            </button>;
          })}
        </div>;
      })}
    </div>
    {overflow && <button className="overview-page" disabled={edges.end} aria-label={zh ? '后一组树' : 'Next plots'}
      onClick={() => page(1)}>›</button>}
    <dialog className="overview-details" ref={details} aria-label={zh ? '居民和空位' : 'Residents and empty spots'}>
      {inspecting !== undefined && forest[inspecting] && <>
        <strong>#{inspecting + 1} {forest[inspecting].isSapling ? t('sapling') : name(forest[inspecting].tree.species[0].name)}</strong>
        {slots.map(side => <p key={side}>
          <b>{directions[side]}</b>
          {forest[inspecting][side]?.map(({card, speciesIndex}) => name(card.species[speciesIndex].name))
            .join(zh ? '、' : ', ') || (zh ? '空位' : 'Empty')}
        </p>)}
      </>}
      <button onClick={() => details.current?.close()}>{zh ? '关闭' : 'Close'}</button>
    </dialog>
  </section>;
}
