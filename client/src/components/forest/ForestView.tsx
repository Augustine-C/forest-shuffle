import { getCardArtwork } from '../cardArtwork';
import ForestMap from './ForestMap';
import { InspectionArt } from '../CardDetails';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EnhancedCard, PlacedTree } from '../../../../shared/types';
import { translateCardText, speciesLabel } from '../../data/cardTranslations.zh-CN';
import { useI18n } from '../../i18n';
import { compose, half, slots, heightOf, offset, plot, type Slot, type Figure, type ViewMode } from './composition';
import Scene from './Scene';
import type { Navigation } from './ForestBoard';

export interface ForestViewProps {
  forest: PlacedTree[];
  navigation?: Navigation;
  winter?: number;
  selected?: EnhancedCard;
  placement?: { treeIndex: number; slot: Slot } | null;
  available: (tree: PlacedTree, side: Slot) => boolean;
  onPlace: (index: number, side: Slot) => void;
  onPlant?: () => void;
  plantLabel?: string;
  onFailed?: () => void;
  readOnly?: boolean;
  free?: boolean;
  practice?: boolean;
}

function ForestView({forest, selected, placement, available, onPlace, onPlant, plantLabel, onFailed, readOnly, free, practice, navigation, winter}: ForestViewProps) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const label = (name: string) => speciesLabel(name, zh);
  const visit = navigation?.visit;
  const mapTrigger = useRef<HTMLButtonElement>(null);
  const [focus, setFocus] = useState(() => {
    const initial = placement?.treeIndex ?? navigation?.tree ?? 0;
    const open = (tree: PlacedTree) => slots.some(side => available(tree, side));
    if (selected?.isSplitCard && forest[initial] && !open(forest[initial])) return Math.max(0, forest.findIndex(open));
    return initial;
  });
  const [detail, setDetail] = useState<string>();
  const [localMode,setLocalMode] = useState<Exclude<ViewMode,'close'>>('forest');
  const mode = navigation?.mode ?? localMode;
  const setMode = navigation?.setMode ?? setLocalMode;
  const [close, setClose] = useState(false);
  const [scenic,setScenic] = useState(false);
  const [map,setMap] = useState(false);
  const [names,setNames] = useState(false);
  const [previous, setPrevious] = useState(forest.length);
  const [card,setCard] = useState(selected?.cardId);
  const planting = selected?.orientation === 'Tree';
  function inspect(id?:string, zoom = false) {
    setDetail(id);
    setClose(zoom);
  }
  function travel(i:number) {
    setFocus(i);
    inspect();
    setMap(false);
  }
  if (previous !== forest.length) {
    setPrevious(forest.length);
    travel(forest.length>previous?forest.length-1:0);
  }
  if (selected?.cardId!==card) {
    setCard(selected?.cardId);
    inspect();
    setMap(false);
    const eligible = selected?.isSplitCard && ((tree:PlacedTree)=>slots.some(s=>available(tree,s)));
    if (eligible && forest.length && (!forest[focus] || !eligible(forest[focus]))) setFocus(Math.max(0,forest.findIndex(eligible)));
  }
  const current = Math.min(Math.max(0,forest.length-1),focus);
  useLayoutEffect(() => visit?.(current), [current, visit]);
  const index = planting ? forest.length : current;
  const tree = forest[index];
  const previewSlot = placement?.treeIndex === index ? placement.slot : undefined;
  const figures = useMemo(() => compose(forest, index, selected, previewSlot, available, practice),
    [forest, index, selected, previewSlot, available, practice]);
  const trees = figures.filter(f=>!f.slot);
  const places = trees.flatMap((tree, i) => tree.eligible ? [i] : []);
  const next = places.find(i => i > index) ?? places[0];
  const jump = zh ? '下一棵可放置的树' : 'Next available tree';
  const active = figures.filter(f=>f.treeIndex===index);
  const target = active.find(f=>f.id===detail);
  const side = target?.slot;
  const group = side && tree?.[side];
  const item = group?.find(i=>String(i.card.cardId)===detail);
  const original = item?.card ?? tree?.tree;
  const species = original?.species[item?.speciesIndex ?? 0];
  const title = planting ? label(selected.species[0].name)
    : tree?.isSapling ? t('sapling') : tree ? label(tree.tree.species[0].name) : '';
  const step = (by: number) => travel((index+by+forest.length)%forest.length);
  const pick = (figure?: Figure, zoom=false) => {
    if (planting || figure?.treeIndex===undefined || figure.ghost) return inspect();
    setFocus(figure.treeIndex);
    if (selected) return;
    inspect(figure.id,zoom);
  };
  const directions = zh ? {left:'左', right:'右', top:'上', bottom:'下'} :
    {left:'Left', right:'Right', top:'Top', bottom:'Bottom'};
  const mapTitle=zh?'森林地图':'Forest map';
  const mapButton = !planting && !!tree;
  const back = () => map ? setMap(false) : close ? setClose(false) : inspect();
  const shortcut = useEffectEvent((e:KeyboardEvent)=>{
    if (e.defaultPrevented || document.querySelector('.rules-overlay, dialog[open], [role=dialog]:not(.grove-map)')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select')) return;
    if (practice && !map && e.key.toLowerCase()==='h' && !e.repeat) {
      setScenic(!scenic);
      return;
    }
    if (scenic && e.key==='Escape') return setScenic(false);
    if (e.key==='Escape') back();
    if (mapButton && e.key.toLowerCase()==='m') {
      setScenic(false);
      setMap(!map);
    }
    if (mapButton && !map && forest.length>1 && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      step(e.key==='ArrowLeft'?-1:1);
      e.preventDefault();
    }
  });
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>shortcut(e);
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[]);
  const choices = tree && selected?.isSplitCard && slots.filter(s=>available(tree,s));
  const anchors = {left:[-2.1,1.13,1],right:[2.1,1.13,1],top:[0,2.92,1.46],bottom:[0,.42,2.18]} as const;
  return <Scene camera={navigation?.camera} suspended={map && mapButton} figures={figures} view={{index,winter,mode:close && target?'close':mode,subject:close?detail:undefined}} onPick={pick} onFailed={onFailed}>
    <div className="glade-tools" data-scenic={scenic}>
      {mapButton && <button ref={mapTrigger} title={mapTitle} aria-label={mapTitle} onClick={()=>setMap(true)}>
        <svg viewBox="0 0 24 24"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16"/></svg>
        <span>{zh?'地图':'Map'}</span>
      </button>}
      {close ? <button onClick={back}>‹ {zh?'返回':'Back'}</button> :
        <select aria-label={zh?'视角':'Camera angle'} value={mode} onChange={e=>{
          setMode(e.currentTarget.value as typeof mode);
          // Return pointer users to the forest so shortcuts work after choosing a view.
          if (!e.currentTarget.matches(':focus-visible')) e.currentTarget.blur();
        }}>
          <option value="forest">{zh?'林间':'Ground'}</option>
          <option value="roots">{zh?'林地':'Forest floor'}</option>
          <option value="tree">{zh?'全树':'Whole tree'}</option>
          <option value="canopy">{zh?'树冠':'Canopy'}</option>
        </select>}
      <button title={zh?'物种名称':'Species labels'} aria-pressed={names} onClick={()=>setNames(!names)}>
        <svg viewBox="0 0 24 24"><path d="M3 3h9l10 10-9 9L3 12Z"/><circle cx="8" cy="8" r="1.3"/></svg>
      </button>
    </div>
    {title && <nav className="tree-nav" aria-label={t('trees')}>
      {!planting && forest.length>1 && <button onClick={()=>step(-1)} aria-label={zh?'上一棵':'Previous tree'}>‹</button>}
      {places.length > 0 && next !== index
        ? <button className="tree-jump" aria-label={jump + ' · ' + places.length} title={jump} onClick={() => travel(next)}>
            <strong>{title}</strong><small>#{index + 1}</small><span>{zh ? '可放' : 'Open'} {places.length} ↻</span>
          </button>
        : <button disabled={planting || !!selected} onClick={()=>inspect(detail===trees[index].id?undefined:trees[index].id)}>
            <strong>{title}</strong>{!planting && <small>{index+1} / {forest.length}</small>}
          </button>}
      {!planting && forest.length>1 && <button onClick={()=>step(1)} aria-label={zh?'下一棵':'Next tree'}>›</button>}
    </nav>}
    {!tree && !selected && <div className="glade-notice">{readOnly?t('emptyForest'):t('noTrees')}</div>}
    {choices && !choices.length && forest.length > 1 && <div className="glade-notice">{zh?'这棵树没有可放置的位置。':'No matching spot on this tree.'}</div>}
    <div className="markers">
      {planting && <button className="world-tag target" data-anchor={offset(plot(index,practice),[0,.8,1]).join(',')} disabled={!onPlant} onClick={onPlant}>
        {onPlant ? plantLabel ?? (zh ? '在这里种植' : 'Plant here') : (zh ? '选择手牌支付费用' : 'Select cards to pay')}
      </button>}
      {choices && choices.map(side=>{
        const choice = selected!.species[half(side)];
        const chosen = placement?.slot===side && placement.treeIndex===index;
        const preview = chosen && active.find(f => f.ghost && f.slot === side);
        const anchor = preview
          ? offset(preview.at, [0, heightOf(preview) + .12, 0])
          : offset(plot(index,practice),[...anchors[side]]);
        return <button key={side} className={'world-tag target'+(chosen?' chosen':'')} data-slot={side}
          data-anchor={anchor.join(',')} aria-pressed={chosen} onClick={()=>onPlace(index,side)}>
          <small>{chosen?'✓':'+'} {directions[side]} {!free && ' · '+t('cost')+' '+choice.speciesData.cost}</small>
          {label(choice.name)}
        </button>;
      })}
      {names && !selected && !close && active.map(f=>{
        if(!f.slot) return null;
        const items=tree[f.slot]!;
        if(f.id!==String(items[0].card.cardId)) return null;
        return <button className="world-tag" key={f.id} data-slot={f.slot} data-anchor={offset(f.at,[0,heightOf(f)+.08,0]).join(',')}
          onClick={()=>pick(f)}>{label(items[0].card.species[items[0].speciesIndex].name)}{items.length>1 && ' ×'+items.length}</button>;
      })}
    </div>
    {target && original && (species || tree?.isSapling) && <aside className="species-info" data-zoom={close}>
      <button className="info-close" aria-label={t('closeDetails')} onClick={()=>inspect()}>×</button>
      {(!tree.isSapling || item) && <InspectionArt className="original-card" artwork={getCardArtwork(original)} slot={side} />}
      <strong>{side && species ? label(species.name) : title}</strong>
      {group && group.length>1 && <div>{group.map((g,i)=><button key={i} aria-pressed={g===item} onClick={()=>inspect(String(g.card.cardId),close)}>{i+1}</button>)}</div>}
      {species && (!tree.isSapling || item) && <>
        <small>{t('cost')} {species.speciesData.cost}</small>
        {(['effect','bonus','points'] as const).map(kind=>species.speciesData[kind] && <p key={kind}>
          <b>{t(kind)}</b> · {zh?translateCardText(species.speciesData[kind],kind):species.speciesData[kind]}
        </p>)}
      </>}
      <button onClick={()=>setClose(!close)}>{close?(zh?'返回':'Back'):(zh?'特写':'Close-up')}</button>
      {species && (!tree.isSapling || item) && <a href={'/guide.html#'+target.name} target="_blank" rel="noreferrer">{zh?'图鉴':'Field guide'} ↗</a>}
    </aside>}
    {map && mapButton && <ForestMap forest={forest} trees={trees} figures={figures} index={index} label={label}
      travel={travel} trigger={mapTrigger} available={selected?.isSplitCard?available:undefined} zh={zh}/>}
  </Scene>;
}

export default ForestView;
