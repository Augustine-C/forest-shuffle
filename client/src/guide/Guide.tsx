import { useEffect, useRef, useState } from 'react';
import { entries, groups, type Entry } from './entries';
import { studio, views, type View } from './studio';
import './style.css';

function Art({ entry }: { entry: Entry }) {
  return (
    <div role="img" aria-label={entry.name + ' card'} className={'art ' + entry.type + ' half-' + entry.side}>
      <div style={entry.art} />
    </div>
  );
}

function Viewer({ entry }: { entry: Entry }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof studio> | null>(null);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [angle, setAngle] = useState<View | null>('Portrait');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState('');

  useEffect(() => {
    try {
      stage.current = studio(canvas.current!, () => setAngle(null));
    } catch {
      queueMicrotask(() => setError('Enable WebGL to view the 3D model.'));
    }
    return () => stage.current?.dispose();
  }, []);

  useEffect(() => {
    let active = true;
    stage.current?.show(entry.key).then(() => {
      if (!active) return;
      setAngle('Portrait');
      setLoaded(entry.key);
      setError('');
    }).catch(() => {
      if (active) setError('This model could not be loaded.');
    });
    return () => { active = false; };
  }, [entry]);

  function toggle() {
    stage.current?.play(paused);
    setPaused(!paused);
  }

  return <section className="viewer" aria-label="3D model">
    <div className="studio">
      <canvas ref={canvas} aria-label={entry.name + ' in 3D'} />
      {error || entry.key !== loaded ? <p>{error || 'Loading model…'}</p> : null}
      <div className="motion">
        <button onClick={toggle}>{paused ? '▶ Play' : 'Ⅱ Pause'}</button>
        {(['arrive', 'react'] as const).map(clip => (
          <button key={clip} disabled={loaded !== entry.key} onClick={() => {
            if (paused) toggle();
            stage.current?.preview(clip);
          }}>{clip === 'arrive' ? '↻ Arrival' : 'React'}</button>
        ))}
      </div>
      <small>Drag to rotate · Scroll or pinch to zoom</small>
    </div>
    <div className="angles" aria-label="Viewing angle">
      {views.map(view => <button key={view} aria-pressed={angle === view}
        onClick={() => { setAngle(view); stage.current?.view(view); }}>{view}</button>)}
    </div>
  </section>;
}

function selected() {
  return entries.find(item => item.key === location.hash.slice(1)) ?? entries.find(item => item.key === 'RedFox')!;
}

export default function Guide() {
  const [current, setCurrent] = useState(selected);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const matching = entries.filter(item => (!filter || item.group === filter)
    && [item.name, item.key, item.group, item.deck].join(' ').toLowerCase().includes(search.toLowerCase().trim()));

  useEffect(() => {
    const update = () => setCurrent(selected());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    document.title = current.name + ' · Forest Shuffle Field Guide';
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current, open]);

  function step(by: number) {
    const index = matching.indexOf(current);
    location.assign("#" + matching[(index < 0 ? 0 : index + by + matching.length) % matching.length].key);
  }

  return <>
    <header>
      <div><img alt="" src="/grove.svg" /><span>Forest Shuffle</span></div>
      <button className="browse" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Browse'}</button>
      <a href="/">← Back to game</a>
    </header>
    <div className="layout">
      <nav className={open ? 'open' : ''}>
        <div className="filters">
          <h1>Field guide <span>{entries.length}</span></h1>
          <input aria-label="Search species" placeholder="Search species…" type="search" value={search}
            onChange={e => { setSearch(e.target.value); list.current?.scrollTo(0,0); }} />
          <select aria-label="Filter by type" value={filter}
            onChange={e => { setFilter(e.target.value); list.current?.scrollTo(0,0); }}>
            <option value="">All types</option>
            {groups.map(group => <option key={group}>{group}</option>)}
          </select>
        </div>
        <div className="list" ref={list}>
          {!matching.length && <p>No species found.</p>}
          {matching.map((item,i) => <div key={item.key}>
            {matching[i-1]?.group !== item.group && <h2>{item.group}</h2>}
            <a href={'#' + item.key} aria-current={item === current ? 'page' : undefined} onClick={() => setOpen(false)}>
              <div className="thumb"><Art entry={item} /></div>
              {item.name}{item.key === 'SqueakerEdge' && ' · Edge'}
            </a>
          </div>)}
        </div>
      </nav>
      <main>
        <div className="title">
          <div>
            <h2>{current.group} <span> / </span> {current.deck}</h2>
            <h1>{current.name}</h1>
          </div>
          <div className="step">
            <button aria-label="Previous model" disabled={!matching.length} onClick={() => step(-1)}>←</button>
            <button aria-label="Next model" disabled={!matching.length} onClick={() => step(1)}>→</button>
          </div>
        </div>
        <div className="plate">
          <Viewer entry={current} />
          <aside>
            <figure>
              <Art entry={current} />
              <figcaption>{current.number ? 'Card ' + String(current.number).padStart(3,'0') : 'Face-down card'}</figcaption>
            </figure>
            <div className="notes">
              <p>{current.notes.design}</p>
              <h2>Arrival</h2><p>{current.notes.arrival}</p>
              <h2>At rest</h2><p>{current.notes.idle}</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  </>;
}
