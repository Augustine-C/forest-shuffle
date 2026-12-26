import { useEffect, useRef, useState } from 'react';
import { entries, groups, type Entry } from './entries';
import { studio, views, type View } from './studio';
import { useForestStyle } from '../components/forest/useForestStyle';
import './style.css';

const savedLanguage = localStorage.getItem('forest_shuffle_language');
const zh = savedLanguage ? savedLanguage === 'zh-CN' : navigator.language.toLowerCase().startsWith('zh');
document.documentElement.lang = zh ? 'zh-CN' : 'en';
const viewNames: Record<View, string> = {
  Portrait: '自然视角', Front: '正面', Side: '侧面', Back: '背面', Above: '俯视',
};
const names: Record<string, string> = {
  Mammals: '哺乳动物', Birds: '鸟类', Bats: '蝙蝠', 'Amphibians & reptiles': '两栖与爬行动物',
  Butterflies: '蝴蝶', Insects: '昆虫', Trees: '树木', Shrubs: '灌木', Plants: '植物', Mushrooms: '菌菇',
  Alpine: '阿尔卑斯', 'Woodland Edge': '林缘', 'Base game': '基础版',
};
const label = (name: string) => zh ? names[name] ?? name : name;
const displayName = (entry: Entry) => zh ? entry.chinese : entry.name;

function Art({ entry }: { entry: Entry }) {
  return (
    <div role="img" aria-label={displayName(entry) + (zh ? '卡牌' : ' card')} className={'art ' + entry.type + ' half-' + entry.side}>
      <div style={entry.art} />
    </div>
  );
}

function Viewer({ entry }: { entry: Entry }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof studio> | null>(null);
  const [painted, choose] = useForestStyle();
  const modelKey = entry.key + (painted ? '-E' : '');
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [angle, setAngle] = useState<View | null>('Portrait');
  const [previous, setPrevious] = useState(entry.key);
  if (previous !== entry.key) {
    setPrevious(entry.key);
    setAngle('Portrait');
  }
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState('');

  useEffect(() => {
    try {
      stage.current = studio(canvas.current!, () => setAngle(null));
    } catch {
      queueMicrotask(() => setError(zh ? '请启用 WebGL 查看 3D 模型。' : 'Enable WebGL to view the 3D model.'));
    }
    return () => stage.current?.dispose();
  }, []);

  useEffect(() => {
    let active = true;
    stage.current?.show(entry.key,painted).then(() => {
      if (!active) return;
      setLoaded(modelKey);
      setError('');
    }).catch(() => {
      if (active) setError(zh ? '模型加载失败。' : 'This model could not be loaded.');
    });
    return () => { active = false; };
  }, [entry,painted,modelKey]);

  function toggle() {
    stage.current?.play(paused);
    setPaused(!paused);
  }

  return <section className="viewer" aria-label={zh ? '3D 模型' : '3D model'}>
    <div className="studio">
      <canvas ref={canvas} aria-label={displayName(entry) + (zh ? '的 3D 模型' : ' in 3D')} />
      {error || modelKey !== loaded ? <p>{error || (zh ? '正在加载模型…' : 'Loading model…')}</p> : null}
      <div className="motion">
        <button onClick={toggle}>{paused ? (zh ? '▶ 播放' : '▶ Play') : (zh ? 'Ⅱ 暂停' : 'Ⅱ Pause')}</button>
        {(['arrive', 'react'] as const).map(clip => (
          <button key={clip} disabled={loaded !== modelKey} onClick={() => {
            if (paused) toggle();
            stage.current?.preview(clip);
          }}>{clip === 'arrive' ? (zh ? '↻ 入场' : '↻ Arrival') : (zh ? '互动' : 'React')}</button>
        ))}
      </div>
      <small>{zh?'拖动旋转 · 滚轮或双指缩放':'Drag to rotate · Scroll or pinch to zoom'}</small>
    </div>
    <div className="styles" role="group" aria-label={zh?'美术风格':'Art style'}>
      <button aria-pressed={!painted} onClick={()=>choose(false)}>{zh?'原版':'Original'}</button>
      <button aria-pressed={painted} onClick={()=>choose(true)}>{zh?'手绘 E':'Painted E'}</button>
    </div>
    <div className="angles" aria-label={zh ? '视角' : 'Viewing angle'}>
      {views.map(view => <button key={view} aria-pressed={angle === view}
        onClick={() => { setAngle(view); stage.current?.view(view); }}>{zh ? viewNames[view] : view}</button>)}
    </div>
  </section>;
}

function selected() {
  return entries.find(item => item.key === location.hash.slice(1)) ?? entries.find(item => item.key === 'RedFox')!;
}

export default function Guide() {
  const [current, setCurrent] = useState(selected);
  const notes = zh ? current.notesZh : current.notes;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const matching = entries.filter(item => (!filter || item.group === filter)
    && [item.name, item.chinese, item.key, item.group, label(item.group), item.deck, label(item.deck)].join(' ').toLowerCase().includes(search.toLowerCase().trim()));

  useEffect(() => {
    const update = () => setCurrent(selected());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    document.title = displayName(current) + (zh ? ' · 物种图鉴' : ' · Forest Shuffle Field Guide');
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current, open]);

  function step(by: number) {
    const index = matching.indexOf(current);
    location.assign("#" + matching[(index < 0 ? 0 : index + by + matching.length) % matching.length].key);
  }

  return <>
    <header>
      <div><img alt="" src="/grove.svg" /><span>Forest Shuffle</span></div>
      <button className="browse" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? (zh?'关闭':'Close') : (zh?'浏览':'Browse')}</button>
      <a href="/">← {zh?'返回游戏':'Back to game'}</a>
    </header>
    <div className="layout">
      <nav className={open ? 'open' : ''}>
        <div className="filters">
          <h1>{zh?'物种图鉴':'Field guide'} <span>{entries.length}</span></h1>
          <input aria-label={zh ? '搜索物种' : 'Search species'} placeholder={zh?'搜索物种…':'Search species…'} type="search" value={search}
            onChange={e => { setSearch(e.target.value); list.current?.scrollTo(0,0); }} />
          <select aria-label={zh ? '筛选类别' : 'Filter by type'} value={filter}
            onChange={e => { setFilter(e.target.value); list.current?.scrollTo(0,0); }}>
            <option value="">{zh ? '全部类别' : 'All types'}</option>
            {groups.map(group => <option key={group} value={group}>{label(group)}</option>)}
          </select>
        </div>
        <div className="list" ref={list}>
          {!matching.length && <p>{zh ? '未找到匹配的物种。' : 'No species found.'}</p>}
          {matching.map((item,i) => <div key={item.key}>
            {matching[i-1]?.group !== item.group && <h2>{label(item.group)}</h2>}
            <a href={'#' + item.key} aria-current={item === current ? 'page' : undefined} onClick={() => setOpen(false)}>
              <div className="thumb"><Art entry={item} /></div>
              {displayName(item)}{item.key === 'SqueakerEdge' && (zh ? ' · 林缘' : ' · Edge')}
            </a>
          </div>)}
        </div>
      </nav>
      <main>
        <div className="title">
          <div>
            <h2>{label(current.group)} <span> / </span> {label(current.deck)}</h2>
            <h1>{displayName(current)}</h1>
          </div>
          <div className="step">
            <button aria-label={zh ? '上一个模型' : 'Previous model'} disabled={!matching.length} onClick={() => step(-1)}>←</button>
            <button aria-label={zh ? '下一个模型' : 'Next model'} disabled={!matching.length} onClick={() => step(1)}>→</button>
          </div>
        </div>
        <div className="plate">
          <Viewer entry={current} />
          <aside>
            <figure>
              <Art entry={current} />
              <figcaption>{current.number ? (zh ? '卡牌 ' : 'Card ') + String(current.number).padStart(3,'0') : (zh ? '背面朝下的卡牌' : 'Face-down card')}</figcaption>
            </figure>
            <div className="notes">
              <p>{notes.design}</p>
              <h2>{zh ? '入场' : 'Arrival'}</h2><p>{notes.arrival}</p>
              <h2>{zh ? '停留时' : 'At rest'}</h2><p>{notes.idle}</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  </>;
}
