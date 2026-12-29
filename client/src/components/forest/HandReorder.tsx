import { useLayoutEffect, useRef } from 'react';
import type { EnhancedCard } from '../../../../shared/types';
import { getCardArtwork } from '../cardArtwork';
import './HandOrder.css';

export type HandGesture = { card: EnhancedCard; source: HTMLElement; pointer: PointerEvent; move: Reorder };
export type Reorder = (id: number, target: number) => void;

export default function HandReorder({ gesture, cancel }: { gesture: HandGesture; cancel: () => void }) {
  const ghost = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { source, card, pointer, move } = gesture;
    const row = source.closest('.hud-fan');
    const floating = ghost.current!;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    source.setAttribute('data-lifted', 'true');
    let target: HTMLElement | undefined;
    function track(event: PointerEvent) {
      if (event.pointerId !== pointer.pointerId) return;
      const { clientX: x, clientY: y } = event;
      floating.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      // Overlapping fan cards can obscure one another. Use the nearest
      // centre, including after rotation or a turn changes the dock height.
      let distance = Infinity;
      let nearest: HTMLElement | undefined;
      row?.querySelectorAll<HTMLElement>('.card[data-card-id]').forEach(item => {
        const rect = item.getBoundingClientRect();
        const dx = Math.abs(x - rect.left - rect.width / 2);
        if (dx <= rect.width / 2 && dx < distance && y >= rect.top && y <= rect.bottom) {
          nearest = item;
          distance = dx;
        }
      });
      if (target === nearest) return;
      target?.removeAttribute('data-reorder-target');
      target = nearest;
      if (target && target !== source) target.dataset.reorderTarget = 'true';
    }
    track(pointer);
    window.addEventListener('pointermove', track, options);
    window.addEventListener('pointerup', event => {
      if (event.pointerId !== pointer.pointerId) return;
      track(event);
      if (target && target !== source) move(card.cardId, Number(target.dataset.cardId));
      cancel();
    }, options);
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        cancel();
      }
    }, options);
    window.addEventListener('blur', cancel, options);
    window.addEventListener('pointercancel', cancel, options);
    source.addEventListener('lostpointercapture', cancel, options);
    return () => {
      controller.abort();
      target?.removeAttribute('data-reorder-target');
      source.removeAttribute('data-lifted');
    };
  }, [gesture, cancel]);

  return <div className="hand-order-ghost" ref={ghost} style={getCardArtwork(gesture.card)} aria-hidden="true" />;
}
