import { useEffect, useRef, useState } from 'react';
import { LanguageSwitcher, useI18n } from '../i18n';
import { getCardArtwork } from '../components/cardArtwork';
import { entries, groups, type Entry, groupLabel, entryName } from './entries';
import { matchesSpecies } from '../data/species';
import Viewer from './Viewer';
import CardNotes from './CardNotes';
import './style.css';

function selected() {
  return entries.find(item => item.key === location.hash.slice(1)) ?? entries.find(item => item.key === 'RedFox')!;
}

function FieldNotes({ entry }: { entry: Entry }) {
  const zh = useI18n().language === 'zh-CN';
  const notes = zh ? entry.notesZh : entry.notes;
  const [number, setNumber] = useState(() => Number(new URLSearchParams(location.search).get('card')));
  const item = entry.appearances.find(({ card }) => card.cardId === number) ?? entry.appearances[0];
  const link = item && '/?card=' + item.card.cardId + '&side=' + item.side;
  return <aside>
    <div className="observation">
      <figure>
        {item ? <a href={link}>
          <span className="print" style={getCardArtwork(item.card)} />
          {zh ? '卡牌 ' : 'Card '} #{item.card.cardId} ↗
        </a> : <><span className="print" style={entry.art} /><figcaption>{zh ? '牌背' : 'Card back'}</figcaption></>}
      </figure>
      <div className="notes">
        <h2>{zh ? '观察笔记' : 'Field notes'}</h2><p>{notes.design}</p>
        <h2>{zh ? '入场' : 'Arrival'}</h2><p>{notes.arrival}</p>
        <h2>{zh ? '停留时' : 'At rest'}</h2><p>{notes.idle}</p>
      </div>
    </div>
    {item && <details className="guide-card">
      <summary>{zh ? '卡牌与计分' : 'Cards & scoring'} · {entry.appearances.length}</summary>
      <div className="copies">
        {entry.appearances.map(({ card }) => <button key={card.cardId}
          aria-pressed={card === item.card} onClick={() => setNumber(card.cardId)}>#{card.cardId}</button>)}
      </div>
      <CardNotes key={item.card.cardId} card={item.card} side={item.side} />
      <a href={link}>{zh ? '前往卡牌图鉴' : 'Open card gallery'} ↗</a>
    </details>}
  </aside>;
}

export default function Guide() {
  const zh = useI18n().language === 'zh-CN';
  const [current, setCurrent] = useState(selected);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const browse = useRef<HTMLButtonElement>(null);
  const matching = entries.filter(item => (!filter || item.group === filter)
    && (matchesSpecies(item.key, search) || [item.group, groupLabel(item.group, true), item.deck, groupLabel(item.deck, true)]
      .some(label => label.toLowerCase().includes(search.toLowerCase().trim()))));

  useEffect(() => {
    const update = () => {
      setCurrent(selected());
      window.scrollTo(0, 0);
    };
    const dismiss = () => setOpen(false);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || !compact.matches) return;
      if (event.target instanceof HTMLInputElement && event.target.value) return;
      dismiss();
      browse.current?.focus({ preventScroll: true });
    };
    const compact = matchMedia('(max-width: 810px)');
    compact.addEventListener('change', dismiss);
    window.addEventListener('hashchange', update);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      compact.removeEventListener('change', dismiss);
      window.removeEventListener('hashchange', update);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, []);
  useEffect(() => {
    document.title = entryName(current, zh) + (zh ? ' · 物种图鉴' : ' · Forest Shuffle Field Guide');
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current, open, zh]);

  function step(by: number) {
    const index = matching.indexOf(current);
    location.assign('#' + matching[(index < 0 ? 0 : index + by + matching.length) % matching.length].key);
  }

  return <>
    <header>
      <a href="/">← {zh ? '返回游戏' : 'Back to game'}</a>
      <span><img alt="" src="/grove.svg" draggable={false} />Forest Shuffle</span>
      <button ref={browse} className="browse" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? (zh ? '关闭' : 'Close') : (zh ? '浏览物种' : 'Species')}</button>
      <LanguageSwitcher />
    </header>
    <div className="layout">
      <nav className={open ? 'open' : ''} aria-label={zh ? '物种列表' : 'Species index'}>
        <div className="filters">
          <h1>{zh ? '物种图鉴' : 'Field guide'} <span role="status">{matching.length}</span></h1>
          <input aria-label={zh ? '搜索物种' : 'Search species'} placeholder={zh ? '搜索物种…' : 'Search species…'} type="search" value={search}
            onChange={e => { setSearch(e.target.value); list.current?.scrollTo(0,0); }} />
          <select aria-label={zh ? '筛选类别' : 'Filter by type'} value={filter}
            onChange={e => { setFilter(e.target.value); list.current?.scrollTo(0,0); }}>
            <option value="">{zh ? '全部类别' : 'All types'}</option>
            {groups.map(group => <option key={group} value={group}>{groupLabel(group, zh)}</option>)}
          </select>
        </div>
        <div className="list" ref={list}>
          {!matching.length && <p>{zh ? '未找到匹配的物种。' : 'No species found.'}</p>}
          {matching.map((item,i) => <div key={item.key}>
            {matching[i-1]?.group !== item.group && <h2>{groupLabel(item.group, zh)}</h2>}
            <a href={'#' + item.key} aria-current={item === current ? 'page' : undefined} onClick={() => setOpen(false)}>
              <div className={`thumb ${item.type} half-${item.side}`}><div style={item.art} /></div>
              {entryName(item, zh)}{item.key === 'SqueakerEdge' && (zh ? ' · 林缘' : ' · Edge')}
            </a>
          </div>)}
        </div>
      </nav>
      <main inert={open}>
        <div className="title">
          <div>
            <h2>{groupLabel(current.group, zh)} <span> / </span> {groupLabel(current.deck, zh)}</h2>
            <h1>{entryName(current, zh)}</h1>
          </div>
          <div className="step">
            <button aria-label={zh ? '上一个模型' : 'Previous model'} disabled={!matching.length} onClick={() => step(-1)}>←</button>
            <button aria-label={zh ? '下一个模型' : 'Next model'} disabled={!matching.length} onClick={() => step(1)}>→</button>
          </div>
        </div>
        <div className="plate">
          <Viewer entry={current} />
          <FieldNotes key={current.key} entry={current} />
        </div>
      </main>
    </div>
  </>;
}
