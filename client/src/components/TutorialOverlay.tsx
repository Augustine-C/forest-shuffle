import { useLayoutEffect, useRef } from 'react';
import type { EnhancedCard, SerializedGameState } from '../../../shared/types';
import type { instruction } from './tutorialCue';
import { getCardArtwork } from './cardArtwork';
import { useI18n } from '../i18n';

export function PaymentSlots({ paid, cards, cost, matches }: {
  paid: number[]; cards: EnhancedCard[]; cost: number; matches?: number[];
}) {
  const row = useRef<HTMLSpanElement>(null);
  const count = useRef(0);
  useLayoutEffect(() => {
    const added = paid.length > count.current;
    count.current = paid.length;
    if (!added || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const slot = row.current!.querySelectorAll('.tour-filled')[paid.length - 1];
    const start = row.current!.closest('.hud-dock')?.querySelector('.my-hand [data-card-id="' + paid.at(-1) + '"]');
    if (!slot || !start) return;
    const a = start.getBoundingClientRect();
    const b = slot.getBoundingClientRect();
    const ghost = slot.cloneNode(true) as HTMLElement;
    ghost.className = 'tour-flight';
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { left: b.x + 'px', top: b.y + 'px', width: b.width + 'px', height: b.height + 'px' });
    document.body.append(ghost);
    ghost.animate([{ transform: 'translate(' + (a.x - b.x) + 'px,' + (a.y - b.y) + 'px) scale(1.6)' },
      { transform: 'none' }], { duration: 320, easing: 'ease-out' }).onfinish = () => ghost.remove();
    return () => ghost.remove();
  }, [paid]);
  const zh = useI18n().language === 'zh-CN';
  return <span ref={row} className="tour-payment">
    <b>{zh ? '支付' : 'Pay'} {paid.length}/{cost}</b>
    {Array.from({ length: cost }, (_, i) => {
      const card = cards.find(item => item.cardId === paid[i]);
      return <span key={i} style={card && getCardArtwork(card)}
        className={card ? 'tour-filled' : i === paid.length ? 'tour-empty' : ''}>
        {card ? '✓' : i + 1}
      </span>;
    })}
    {matches && paid.length === cost && <b>{paid.every(id => matches.includes(id))
      ? zh ? '✓ 符号匹配' : '✓ Match'
      : zh ? '无符号奖励' : 'No bonus'}</b>}
  </span>;
}

// The renderer projects its own world tags. Follow those actual buttons, including
// during camera moves, without maintaining a second copy of the projection math.
export default function TutorialOverlay({ target, from, correction, state }:
  ReturnType<typeof instruction> & { state: SerializedGameState }) {
  const arrow = useRef<SVGSVGElement>(null);
  const last = useRef(state);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = state;
    if (before.revision === state.revision) return;
    const board = arrow.current!.closest('main')!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flash = (selector: string, text: string) => {
      const node = board.querySelector(selector);
      if (!node) return;
      node.querySelector('.tour-delta')?.remove();
      const tag = document.createElement('strong');
      tag.className = 'tour-delta';
      tag.textContent = text;
      node.append(tag);
      window.setTimeout(() => tag.remove(), 1900);
    };
    const delta = state.myScore - before.myScore;
    if (delta) flash('.live-score', (delta > 0 ? '+' : '') + delta);
    if (state.winterCardsDrawn > before.winterCardsDrawn) flash('.hud-winter', '❄ ' + state.winterCardsDrawn + '/3');
    const hand = state.players[0].hand;
    const added = hand.find(item => !before.players[0].hand.some(prev => prev.cardId === item.cardId));
    if (added && !reduced) {
      const card = board.querySelector('.my-hand [data-card-id="' + added.cardId + '"]');
      const source = before.clearing.some(item => item.cardId === added.cardId) ? '.hud-clearing' : '.hud-draw';
      const start = board.querySelector(source)?.getBoundingClientRect();
      if (card && start) {
        const end = card.getBoundingClientRect();
        card.animate([{ transform: 'translate(' + (start.x - end.x) + 'px,' + (start.y - end.y) + 'px) scale(.45)' },
          { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      }
    }
  }, [state]);
  useLayoutEffect(() => {
    const svg = arrow.current!;
    const board = svg.closest('main')!;
    let current: HTMLElement | null = null;
    let frame = 0;
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(track);
    };
    const size = new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);
    const track = () => {
      frame = 0;
      const node = board.querySelector<HTMLElement>(target);
      if (node !== current) {
        if (current) size.unobserve(current);
        current?.removeAttribute('data-tour-target');
        current = node;
        if (node) {
          size.observe(node);
          node.dataset.tourTarget = correction ? 'undo' : 'next';
          if (!node.matches('.world-tag')) node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        }
      }
      const hidden = !node || !node.getClientRects().length || !!board.querySelector('.grove-map, .species-info, .card-table[data-overview=true]');
      svg.style.visibility = hidden ? 'hidden' : 'visible';
      if (node && !hidden) {
        const box = node.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const origin = from ? board.querySelector(from)?.getBoundingClientRect() : undefined;
        const sign = box.top < 64 || (origin && origin.top > box.bottom) ? 1 : -1;
        const y = sign < 0 ? box.top - 6 : box.bottom + 6;
        const sx = origin ? origin.left + origin.width / 2 : x;
        const sy = origin ? (sign > 0 ? origin.top : origin.bottom) : y + sign * 28;
        const line = svg.querySelector('path')!;
        const d = 'M' + sx + ' ' + sy + ' Q' + x + ' ' + (y + sign * 52) + ' ' + x + ' ' + y;
        if (line.getAttribute('d') !== d) line.setAttribute('d', d);
        svg.querySelector('g')!.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(1 ' + -sign + ')');
      }
    };
    // React replaces cards on a play, while the renderer moves labels via inline styles.
    changes.observe(board, { childList: true });
    for (const child of board.children) {
      if (child !== svg) changes.observe(child, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open'] });
    }
    size.observe(board);
    board.addEventListener('scroll', schedule, true);
    board.addEventListener('transitionend', schedule);
    track();
    return () => {
      size.disconnect();
      changes.disconnect();
      board.removeEventListener('scroll', schedule, true);
      board.removeEventListener('transitionend', schedule);
      cancelAnimationFrame(frame);
      current?.removeAttribute('data-tour-target');
    };
  }, [target, from, correction]);
  return <svg ref={arrow} className="tour-arrow" aria-hidden="true">
    <path fill="none" strokeWidth="3" strokeDasharray="4 6" strokeLinecap="round" />
    <g>{state.turnNumber === 0 && target.startsWith('.my-hand')
      ? <path className="tour-tap" stroke="#4e3613" strokeWidth="1.6"
        d="M-3 -3v-13l-5 5c-3 2-6-1-4-4l8-11v-6h16v6q4 5 3 12v4c0 4-5 4-5 0 0 5-5 5-5 0 0 4-4 4-4 0v7c0 4-4 4-4 0Z" />
      : <path d="M-9 -14 L0 0 L9 -14 L0 -10 Z" />}</g>
  </svg>;
}
