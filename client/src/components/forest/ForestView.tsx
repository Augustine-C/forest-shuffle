import { getCardArtwork } from '../cardArtwork';
import ForestMap from './ForestMap';
import OverviewPlots from './OverviewPlots';
import { InspectionArt } from '../CardDetails';
import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EnhancedCard, PlacedTree } from '../../../../shared/types';
import { translateCardText, speciesLabel } from '../../data/cardTranslations.zh-CN';
import { useI18n } from '../../i18n';
import { compose, half, slots, heightOf, offset, plot, type Slot, type Figure, type ViewMode } from './composition';
import Scene from './Scene';
import type { Arrival } from './follow';
import type { Navigation } from './ForestBoard';

export interface ForestViewProps {
  forest: PlacedTree[];
  navigation?: Navigation;
  arrival?: Arrival;
  watching?: boolean;
  winter?: number;
  selected?: EnhancedCard;
  dragging?: EnhancedCard;
  focusOnDrop?: React.Ref<(index: number) => void>;
  placement?: { treeIndex: number; slot: Slot } | null;
  available: (tree: PlacedTree, side: Slot) => boolean;
  onPlace: (index: number, side: Slot, pointerTime?: number) => void;
  onPlant?: () => void;
  plantLabel?: string;
  onFailed?: () => void;
  readOnly?: boolean;
  free?: boolean;
  practice?: boolean;
}

function ForestView({forest, selected: draft, dragging, focusOnDrop, placement, available, onPlace, onPlant, plantLabel, onFailed, readOnly, free, practice, navigation, winter, arrival, watching}: ForestViewProps) {
  const selected = dragging ?? draft;
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const label = (name: string) => speciesLabel(name, zh);
  const visit = navigation?.visit;
  const mapTrigger = useRef<HTMLButtonElement>(null);
  const overviewRow = useRef<HTMLDivElement>(null);
  const overviewTrigger = useRef<HTMLButtonElement>(null);
  const open = (tree: PlacedTree) => slots.some(side => available(tree, side));
  const [focus, setFocus] = useState(() => {
    const initial = placement?.treeIndex ?? navigation?.tree ?? 0;
    if (selected?.isSplitCard && forest[initial] && !open(forest[initial])) return Math.max(0, forest.findIndex(open));
    return initial;
  });
  useImperativeHandle(focusOnDrop, () => setFocus, []);
  const [detail, setDetail] = useState<string>();
  const [localMode,setLocalMode] = useState<Exclude<ViewMode,'close'>>('forest');
  const mode = navigation?.mode ?? localMode;
  const setMode = navigation?.setMode ?? setLocalMode;
  const [close, setClose] = useState(false);
  const [scenic,setScenic] = useState(false);
  const [map,setMap] = useState(false);
  const [overview, setOverview] = useState(false);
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
    setOverview(false);
  }
  // Only a new public placement may take the camera to another plot.
  // Keep manual inspection, maps and subsequent navigation under user control.
  const [followed, setFollowed] = useState<number>();
  const browsing = map || overview || detail !== undefined;
  if (arrival && followed !== arrival.seq) {
    setFollowed(arrival.seq);
    if (!browsing) setFocus(arrival.index);
  }
  if (previous !== forest.length) {
    setPrevious(forest.length);
    const next = forest.length > previous ? forest.length - 1 : 0;
    if (!watching) {
      if (overview && forest.length) setFocus(next);
      else travel(next);
    }
  }
  if (selected?.cardId!==card) {
    setCard(selected?.cardId);
    inspect();
    setMap(false);
    if (selected?.isSplitCard && !dragging && forest.length && (!forest[focus] || !open(forest[focus]))) {
      const next = forest.findIndex(open);
      if (next >= 0) setFocus(next);
    }
  }
  // Preview an available destination without changing the bookmark on cancellation.
  const at = Math.min(Math.max(0, forest.length - 1), focus);
  const candidate = dragging && !overview && forest[at] && !open(forest[at]) ? forest.findIndex(open) : -1;
  const current = candidate < 0 ? at : candidate;
  useLayoutEffect(() => visit?.(at), [at, visit]);
  const index = planting ? forest.length : current;
  const tree = forest[index];
  // Browsing other plots must not move or hide a pending payment preview.
  const previewIndex = overview && placement ? placement.treeIndex : index;
  const previewSlot = placement?.treeIndex === previewIndex ? placement.slot : undefined;
  const figures = useMemo(() => compose(forest, previewIndex, selected, previewSlot, available, practice),
    [forest, previewIndex, selected, previewSlot, available, practice]);
  const trees = figures.filter(f=>!f.slot);
  const places = trees.flatMap((tree, i) => tree.eligible ? [i] : []);
  const next = places.find(i => i > index) ?? places[0];
  const jump = zh ? '下一棵可放置的树' : 'Next available tree';
  const active = figures.filter(f=>f.treeIndex===index);
  const landing = !browsing && arrival && active.find(f => f.id === arrival.id);
  const target = active.find(f=>f.id===detail);
  const side = target?.slot;
  const group = side && tree?.[side];
  const item = group?.find(i=>String(i.card.cardId)===detail);
  const original = item?.card ?? tree?.tree;
  const species = original?.species[item?.speciesIndex ?? 0];
  const title = planting ? label(selected.species[0].name)
    : tree?.isSapling ? t('sapling') : tree ? label(tree.tree.species[0].name) : '';
  const step = (by: number) => travel((index+by+forest.length)%forest.length);
  function enterTree(i: number) {
    setMode('forest');
    travel(i);
    overviewTrigger.current?.focus({ preventScroll: true });
  }
  const pick = (figure?: Figure, zoom=false) => {
    if (planting || figure?.treeIndex===undefined || figure.ghost) return inspect();
    if (overview) {
      if (!selected?.isSplitCard) return enterTree(figure.treeIndex);
      overviewRow.current?.children[figure.treeIndex]?.scrollIntoView({ block: 'nearest', inline: 'center' });
      return setFocus(figure.treeIndex);
    }
    setFocus(figure.treeIndex);
    if (selected) return;
    inspect(figure.id,zoom);
  };
  const directions = zh ? {left:'左', right:'右', top:'上', bottom:'下'} :
    {left:'Left', right:'Right', top:'Top', bottom:'Bottom'};
  const mapTitle=zh?'森林地图':'Forest map';
  const overviewTitle = zh ? '3D 全景' : '3D overview';
  const mapButton = !planting && !!tree;
  const toggleMap = () => {
    setOverview(false);
    setScenic(false);
    setMap(!map);
  };
  const toggleOverview = () => {
    inspect();
    setOverview(!overview);
    overviewTrigger.current?.focus({ preventScroll: true });
  };
  const back = () => map ? setMap(false) : close ? setClose(false) : inspect();
  const shortcut = useEffectEvent((e:KeyboardEvent)=>{
    if (e.defaultPrevented || document.querySelector('.rules-overlay, dialog[open], [role=dialog]:not(.grove-map)')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select')) return;
    if (practice && !map && e.key.toLowerCase()==='h' && !e.repeat) {
      setScenic(!scenic);
      return;
    }
    if (scenic && e.key==='Escape') return setScenic(false);
    if (overview && e.key === 'Escape') {
      e.preventDefault();
      return toggleOverview();
    }
    if (e.key==='Escape') back();
    if (mapButton && e.key.toLowerCase()==='m' && !e.repeat) toggleMap();
    if (mapButton && !map && !overview && forest.length>1 && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      step(e.key==='ArrowLeft'?-1:1);
      e.preventDefault();
    }
  });
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>shortcut(e);
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[]);
  const choices = !overview && tree && selected?.isSplitCard && slots.filter(s=>available(tree,s));
  const residents = figures.filter(f => f.slot && !f.ghost).length;
  const anchors = {left:[-2.1,1.13,1],right:[2.1,1.13,1],top:[0,2.92,1.46],bottom:[0,.42,2.18]} as const;
  return <Scene camera={navigation?.camera} suspended={map && mapButton} figures={figures} view={{index,winter,overview,watching,arrival:landing ? arrival : undefined,mode:close && target?'close':mode,subject:close?detail:undefined}} onPick={pick} onFailed={onFailed}>
    <div className="glade-tools" data-scenic={scenic}>
      {(mapButton || overview) && <>
        {mapButton && <button ref={mapTrigger} title={mapTitle + ' (M)'} aria-label={mapTitle} aria-keyshortcuts="M" aria-haspopup="dialog" onClick={toggleMap}>
          <svg viewBox="0 0 24 24"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16"/></svg>
          <span>{zh?'地图':'Map'}</span>
        </button>}
        <button ref={overviewTrigger} title={overviewTitle} aria-label={overviewTitle} aria-pressed={overview} onClick={toggleOverview}>
          <svg viewBox="0 0 24 24"><path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
          <span>{zh?'全景':'Overview'}</span>
        </button>
      </>}
      {!overview && <div className="view-angle">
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
      </div>}
    </div>
    {overview && <OverviewPlots row={overviewRow} forest={forest} trees={trees} index={index} visit={enterTree}
      selected={selected} available={available} placement={placement} readOnly={readOnly} practice={practice} free={free}
      onPlant={onPlant} onPlace={(i, side, pointerTime) => {
        setFocus(i);
        onPlace(i, side, pointerTime);
      }} />}
    {overview && <div className="overview-summary" role="status">
      <strong>{zh ? `${forest.length} 棵树 · ${residents} 个居民`
        : `${forest.length} ${forest.length === 1 ? 'tree' : 'trees'} · ${residents} ${residents === 1 ? 'resident' : 'residents'}`}</strong>
      <span>{dragging ? (zh ? '拖到下方金色位置' : 'Drop on a gold spot below')
        : selected?.isSplitCard
        ? zh ? '点树定位 · 点金色位置选位' : 'Find a tree · Pick a gold spot'
        : planting ? title : zh ? '点树进入林间' : 'Pick a tree to visit'}</span>
    </div>}
    {!overview && title && <nav className="tree-nav" aria-label={t('trees')}>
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
    <div className="markers" data-dense={overview && trees.length > 10}>
      {landing && <span className="world-tag" data-arrival={landing.id} data-slot={landing.slot} data-tree={index}
        data-anchor={offset(landing.at,[0, heightOf(landing) + .22, 0]).join(',')}>
        {landing.slot ? directions[landing.slot] + ' · ' + label(landing.title ?? landing.name) : title}
      </span>}
      {overview && trees.map((host,i) => {
        if (host.ghost) return <span key={host.id} className="overview-seed" aria-hidden="true"
          data-anchor={offset(host.at,[0,1,0]).join(',')}>+</span>;
        const plotTree = forest[i];
        const name = plotTree.isSapling ? t('sapling') : label(host.title ?? host.name);
        const title = (zh ? `前往第 ${i+1} 棵树 · ${name}` : `Visit tree ${i+1} · ${name}`) +
          (!readOnly && host.eligible ? zh ? ' · 可放置' : ' · Available' : '');
        return <button className="overview-marker" key={host.id} data-tree={i} title={title} aria-label={title}
          data-anchor={offset(host.at, [0, heightOf(host) * .08, 0]).join(',')}
          disabled={planting} aria-current={i === index} data-eligible={!readOnly && host.eligible} onClick={()=>enterTree(i)}>
          <span>{i+1}
            {slots.map(side => <i key={side} aria-hidden="true" data-side={side}
              data-filled={!!plotTree[side]?.length}
              data-open={!!selected?.isSplitCard && !readOnly && available(plotTree, side)} />)}
          </span>
        </button>;
      })}
      {planting && !overview && <button className="world-tag target" data-anchor={offset(plot(index,practice),[0,.8,1]).join(',')} disabled={!onPlant} onClick={onPlant}>
        {onPlant ? plantLabel ?? (zh ? '在这里种植' : 'Plant here') : (zh ? '选择手牌支付费用' : 'Select cards to pay')}
      </button>}
      {choices && choices.map(side=>{
        const choice = selected!.species[half(side)];
        const chosen = placement?.slot===side && placement.treeIndex===index;
        const preview = chosen && active.find(f => f.ghost && f.slot === side);
        const anchor = preview
          ? offset(preview.at, [0, heightOf(preview) + .12, 0])
          : offset(plot(index,practice),[...anchors[side]]);
        return <button key={side} className={'world-tag target'+(chosen?' chosen':'')} data-slot={side} data-tree={index} data-drop={side}
          data-anchor={anchor.join(',')} aria-pressed={chosen} onClick={()=>onPlace(index,side)}>
          <small>{chosen?'✓':'+'} {directions[side]} {!free && ' · '+t('cost')+' '+choice.speciesData.cost}</small>
          {label(choice.name)}
        </button>;
      })}
      {!overview && names && !selected && !close && active.map(f=>{
        if(!f.slot || f === landing) return null;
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
