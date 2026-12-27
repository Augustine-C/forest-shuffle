import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { EnhancedCard } from '../../../../shared/types';
import { speciesLabel } from '../../data/species';
import { useI18n } from '../../i18n';
import { getCardArtwork } from '../cardArtwork';
import { half, slots, type Slot } from './composition';
import './PlayDrag.css';

type Placement = { treeIndex: number; slot: Slot };
export type Drop = (card: EnhancedCard, placement: Placement | undefined, time: number) => void;
export type Gesture = {
  card: EnhancedCard;
  source: HTMLDivElement;
  pointer: PointerEvent;
  scope: object;
};

function placementAt(target: HTMLElement): Placement | undefined {
  const slot = slots.find(side => side === target.dataset.drop);
  const treeIndex = Number(target.closest<HTMLElement>('[data-tree]')?.dataset.tree);
  if (slot && Number.isInteger(treeIndex)) return { treeIndex, slot };
}

// Scroll only the board beneath the pointer. Leave the clearing and hand alone.
function scrollEdge(hit: Element | null, x: number, y: number) {
  const viewport = hit?.closest('.forest-grid, .overview-strip');
  if (!viewport) return;
  const row = viewport.querySelector('.overview-row');
  const bounds = viewport.getBoundingClientRect();
  const distance = row ? x - bounds.left : y - bounds.top;
  const remaining = (row ? bounds.width : bounds.height) - distance;
  const edge = row ? 32 : 22;
  const speed = distance < edge ? -6 : remaining < edge ? 6 : 0;
  if (!speed) return;
  if (row) row.scrollLeft += speed;
  else viewport.scrollTop += speed;
}

export default function DragOverlay({ gesture, drop, cancel, free, noSpot }: {
  gesture: Gesture; drop: Drop; cancel: () => void; free: boolean; noSpot: boolean;
}) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const { source, pointer, card } = gesture;
  const planting = card.orientation === 'Tree';
  const ghost = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLElement>();
  const finish = useEffectEvent((event?: PointerEvent, hit?: HTMLElement) => {
    cancel();
    if (!hit || !event) return;
    const spot = placementAt(hit);
    if (planting ? hit.dataset.drop === 'plant' : spot) drop(card, spot, event.timeStamp);
  });

  useLayoutEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const board = source.closest('.forest-hud')!;
    const floating = ghost.current!;
    source.setAttribute('data-lifted', 'true');
    let current: HTMLElement | undefined;
    let frame = 0;
    let x = pointer.clientX;
    let y = pointer.clientY;

    const find = (hit: Element | null) => {
      if (!board.contains(hit)) return;
      const target = hit?.closest<HTMLElement>('[data-drop]:not(:disabled)');
      if (target && planting === (target.dataset.drop === 'plant')) return target;
    };
    const position = () => {
      floating.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      floating.dataset.below = String(y < 150);
      floating.dataset.edge = x < 88 ? 'left' : x > innerWidth - 88 ? 'right' : '';
    };
    // Camera projection and scrolling can move targets even under a stationary finger.
    const paint = () => {
      const hit = document.elementFromPoint(x, y);
      const next = find(hit);
      if (current !== next) {
        current?.removeAttribute('data-over');
        current = next;
        if (current) current.dataset.over = 'true';
        setTarget(current);
      }
      if (!planting && !next) scrollEdge(hit, x, y);
      frame = requestAnimationFrame(paint);
    };
    const stop = () => finish();
    const lost = (event: PointerEvent) => {
      if (event.pointerId === pointer.pointerId) stop();
    };
    window.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer.pointerId) return;
      x = event.clientX;
      y = event.clientY;
      position();
    }, options);
    window.addEventListener('pointerup', event => {
      if (event.pointerId === pointer.pointerId) finish(event, find(document.elementFromPoint(event.clientX, event.clientY)));
    }, options);
    window.addEventListener('pointercancel', lost, options);
    source.addEventListener('lostpointercapture', lost, options);
    window.addEventListener('blur', stop, options);
    window.addEventListener('pointerdown', stop, options);
    window.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') stop();
    }, options);
    position();
    paint();
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      current?.removeAttribute('data-over');
      source.removeAttribute('data-lifted');
    };
  }, [source, pointer, planting]);

  const spot = target && placementAt(target);
  const species = card.species[spot ? half(spot.slot) : 0];
  const name = speciesLabel(species.name, zh);
  const direction = zh ? { left: '左', right: '右', top: '上', bottom: '下' }
    : { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
  const cost = free ? '' : ' · ' + t('cost') + ' ' + species.speciesData.cost;
  return <>
    {planting && <div className="plant-drop" data-drop="plant">
      <strong>{zh ? '＋ 在这里种植' : '＋ Plant here'}</strong>
      <span>{name}{cost}</span>
    </div>}
    <div className="play-drag" ref={ghost} aria-hidden="true" data-valid={!!target}>
      <div className="drag-preview">
        <i style={getCardArtwork(card)} />
        {!planting && <span>{spot ? '#' + (spot.treeIndex + 1) + ' ' + direction[spot.slot] + ' · ' + name + cost
          : noSpot ? (zh ? '没有合适的位置' : 'No matching spot')
          : zh ? '拖到金色位置' : 'Drag to a gold spot'}</span>}
      </div>
    </div>
  </>;
}
