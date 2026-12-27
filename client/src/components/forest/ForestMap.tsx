import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlacedTree } from '../../../../shared/types';
import { matchesSpecies } from '../../data/species';
import { slots, type Figure, type Slot } from './composition';

interface MapProps {
  forest: PlacedTree[];
  trigger: RefObject<HTMLButtonElement | null>;
  trees: Figure[];
  figures: Figure[];
  index: number;
  label: (name:string)=>string;
  travel: (index:number)=>void;
  available?: (tree:PlacedTree,slot:Slot)=>boolean;
  zh: boolean;
}

export default function ForestMap({forest,trigger,trees,figures,index,label,travel,available,zh}:MapProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = trigger.current;
    close.current?.focus({ preventScroll: true });
    return () => opener?.focus({ preventScroll: true });
  }, [trigger]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0,0]);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (query || filter) results.current?.scrollTo(0,0);
    else results.current?.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest',inline:'center'});
  }, [query,index,filter]);
  const start = useRef<number[]>([]);
  const moved = useRef(false);
  const xs = trees.map(f=>f.at[0]), zs = trees.map(f=>f.at[2]);
  const left = Math.min(...xs)-5, top = Math.min(...zs)-5;
  const width = Math.max(...xs)+5-left, height = Math.max(...zs)+5-top;
  const scale = (n:number) => setZoom(z=>Math.max(.7,Math.min(5,z*n)));
  const places = trees.map((host,i) => {
    const name = forest[i].isSapling ? zh?'树苗':'Sapling' : label(forest[i].tree.species[0].name);
    const residents = figures.filter(f=>f.treeIndex===i && f.slot && !f.ghost);
    const names = new Map<string,number>();
    for (const resident of residents) {
      const title = label(resident.title ?? resident.name);
      names.set(title,(names.get(title) ?? 0)+1);
    }
    const occupants = [...names].map(([name,n])=>n>1 ? name+' ×'+n : name).join(' · ');
    const matches = (!filter || !available || host.eligible) && (!query ||
      [host, ...residents].some(figure => matchesSpecies(figure.name, query)));
    return { host, i, name, occupants, matches };
  });
  const matches = places.filter(p => p.matches);
  const open = trees.filter(t => t.eligible).length;
  const population = figures.filter(f => f.slot && !f.ghost).length;
  return <section className="grove-map" role="dialog" aria-label={zh?'森林地图':'Forest map'}>
    <header>
      <strong>{zh?'森林地图':'Forest map'}</strong>
      {available ? <button className="map-open" aria-pressed={filter} disabled={!open}
        onClick={() => setFilter(!filter)}>{zh ? '可放置' : 'Open'} {open}/{trees.length}</button> : <small>{trees.length} {zh?'棵树':'trees'} · {population} {zh?'个居民':'residents'}</small>}
      <button ref={close} onClick={()=>travel(index)}>{zh?'返回森林':'Back to forest'} ×</button>
    </header>
    <div className="map-content">
      <div className="map-pan" onWheel={e=>scale(Math.exp(-e.deltaY*.002))}
        onPointerDown={e=>{
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          moved.current=false;
          start.current=[e.clientX,e.clientY,...pan];
        }} onPointerMove={e=>{
          if (!(e.target as HTMLElement).hasPointerCapture(e.pointerId)) return;
          const [x,y,px,py]=start.current;
          if(Math.hypot(e.clientX-x,e.clientY-y)>5) moved.current=true;
          if(moved.current) setPan([px+e.clientX-x,py+e.clientY-y]);
        }}>
        <div className="map-world" style={{width:'min(100cqw,'+(100*width/height)+'cqh)', aspectRatio:width/height,
          transform:'translate('+pan[0]+'px,'+pan[1]+'px) scale('+zoom+')'}}>
          {places.map(({host:f,i,name:title,occupants,matches})=>{
            const tree=forest[i];

            return <button key={f.id} data-matches={matches} disabled={filter && !f.eligible} className={'map-tree'+(f.eligible?' eligible':'')} aria-current={index===i}
              style={{left:100*(f.at[0]-left)/width+'%',top:100*(f.at[2]-top)/height+'%',width:Math.min(8/width*100,60)+'%'}}
              onClick={e=>{if(!moved.current || !e.detail) travel(i);}} title={[title,occupants].filter(Boolean).join(' · ')} aria-label={(i+1)+' '+title+' '+occupants}>
              <img src={'/crowns/atelier/'+f.name+'.png'} alt="" draggable={false} style={{transform:'rotate('+f.angle+'rad)'}}/>
              <b>{i+1}</b><span>{title}</span>
              {slots.map(side=><i key={side} className={side} data-filled={!!tree[side]?.length}
                data-open={available?.(tree,side)}>{(tree[side]?.length ?? 0)>1?tree[side]?.length:''}</i>)}
            </button>;
          })}
        </div>
      </div>
      <div className="map-index">
        <input type="search" aria-label={zh?'查找树木或物种':'Find a tree or species'}
          placeholder={zh?'查找树木或物种':'Find a tree or species'} value={query}
          onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' && matches.length === 1) {
              e.preventDefault();
              travel(matches[0].i);
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              if (query) setQuery('');
              else travel(index);
            }
          }}/>
        <div className="map-results" ref={results}>
          {!matches.length && <p>{zh?'这片森林里没有找到。':'No matches in this forest.'}</p>}
          {matches.map(({host,i,name,occupants})=>
            <button key={host.id} aria-current={index===i} onClick={()=>travel(i)}>
              <b>{i+1}</b>
              <span><strong>{name}</strong>{host.eligible && <em>{zh?'可放置':'Available'}</em>}
                <small>{occupants || (zh?'尚无居民':'No residents yet')}</small></span>
            </button>)}
        </div>
      </div>
    </div>
    <footer>
      <span role="status" aria-atomic="true">{query || filter
        ? (zh ? '匹配 ' + matches.length + ' / ' + trees.length + ' 棵树' : 'Matching trees · ' + matches.length + '/' + trees.length)
        : available ? zh?'金色代表可用位置':'Gold marks available slots' : zh?'点击树木前往 · 实心圆代表已有物种':'Choose a tree to visit · Dots show occupants'}</span>
      <button onClick={()=>scale(.8)} aria-label={zh?'缩小地图':'Zoom map out'}>−</button>
      <button onClick={()=>{setZoom(1);setPan([0,0]);}}>{zh?'全图':'Fit'}</button>
      <button onClick={()=>scale(1.25)} aria-label={zh?'放大地图':'Zoom map in'}>+</button>
    </footer>
  </section>;
}
