import { useRef, useState } from 'react';
import type { PlacedTree } from '../../../../shared/types';
import { slots, type Figure, type Slot } from './composition';

interface MapProps {
  forest: PlacedTree[];
  trees: Figure[];
  index: number;
  label: (name:string)=>string;
  travel: (index:number)=>void;
  available?: (tree:PlacedTree,slot:Slot)=>boolean;
  zh: boolean;
}

export default function ForestMap({forest,trees,index,label,travel,available,zh}:MapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0,0]);
  const start = useRef<number[]>([]);
  const moved = useRef(false);
  const xs = trees.map(f=>f.at[0]), zs = trees.map(f=>f.at[2]);
  const left = Math.min(...xs)-5, top = Math.min(...zs)-5;
  const width = Math.max(...xs)+5-left, height = Math.max(...zs)+5-top;
  const scale = (n:number) => setZoom(z=>Math.max(.7,Math.min(5,z*n)));
  return <section className="grove-map" role="dialog" aria-label={zh?'森林地图':'Forest map'}>
    <header>
      <strong>{zh?'森林地图':'Forest map'}</strong>
      <button onClick={()=>travel(index)}>{zh?'返回森林':'Back to forest'} ×</button>
    </header>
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
        {trees.map((f,i)=>{
          const tree=forest[i];
          const title = tree.isSapling ? zh?'树苗':'Sapling' : label(tree.tree.species[0].name);
          return <button key={f.id} className={'map-tree'+(f.eligible?' eligible':'')} aria-current={index===i}
            style={{left:100*(f.at[0]-left)/width+'%',top:100*(f.at[2]-top)/height+'%',width:Math.min(8/width*100,60)+'%'}}
            onClick={e=>{if(!moved.current || !e.detail) travel(i);}} title={title} aria-label={(i+1)+' '+title}>
            <img src={'/crowns/'+f.name+'.png'} alt="" draggable={false} style={{transform:'rotate('+f.angle+'rad)'}}/>
            <b>{i+1}</b><span>{title}</span>
            {slots.map(side=><i key={side} className={side} data-filled={!!tree[side]?.length}
              data-open={available?.(tree,side)}>{(tree[side]?.length ?? 0)>1?tree[side]?.length:''}</i>)}
          </button>;
        })}
      </div>
    </div>
    <footer>
      <span>{available ? zh?'金色代表可用位置':'Gold marks available slots' : zh?'点击树木前往 · 数字代表物种数量':'Choose a tree to visit · Dots show occupants'}</span>
      <button onClick={()=>scale(.8)} aria-label={zh?'缩小地图':'Zoom map out'}>−</button>
      <button onClick={()=>{setZoom(1);setPan([0,0]);}}>{zh?'全图':'Fit'}</button>
      <button onClick={()=>scale(1.25)} aria-label={zh?'放大地图':'Zoom map in'}>+</button>
    </footer>
  </section>;
}
