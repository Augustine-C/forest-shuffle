import { useLayoutEffect, useRef } from 'react';
import type { PublicMove, SerializedGameState } from '../../../shared/types';
import { useI18n } from '../i18n';
import { getCardArtwork, publicCard } from './cardArtwork';
import { InspectionArt } from './CardDetails';
import { HudIcon } from './forest/ForestHud';
import { Entry } from './TurnFeedback';
import type { Play, Flight } from './playback';
import './TablePlayback.css';

type Point = { x: number; y: number };

function center(node: Element | null, fallback: Point): Point {
  const rect = node?.getBoundingClientRect();
  if (!rect?.width || !rect.height || rect.right < 0 || rect.left > innerWidth) return fallback;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function animateFlight(node: HTMLElement, flight: Flight, move: PublicMove, index: number) {
  const board = node.closest('.forest-hud')!;
  const anchor = center(node, { x: innerWidth / 2, y: innerHeight / 2 });
  const seat = center(board.querySelector('.table-caption b'), anchor);
  const deck = center(board.querySelector('.hud-draw'), anchor);
  const clearing = center(board.querySelector('.hud-clearing .clearing-list'),
    center(board.querySelector('.hud-public-toggle'), anchor));
  const face = board.querySelector('.hud-clearing [data-card-id="' + flight.cardId + '"]');
  const { route, duration, delay } = flight;
  let from = seat;
  let to = anchor;
  if (route === 'draw' || route === 'reveal') from = deck;
  if (route === 'clear' || route === 'take' || (move.kind === 'cave' && move.source === 'clearing')) from = clearing;
  if (route === 'take' || route === 'draw' || route === 'cave') to = seat;
  if (route === 'payment' || route === 'reveal') to = center(face, clearing);
  if (route === 'clear') to = { x: innerWidth + 48, y: clearing.y };
  if (route === 'effect') from = anchor;
  if (move.kind === 'plant' && move.count > 1) {
    to = { x: anchor.x + (index - (move.count - 1) / 2) * Math.min(45, innerWidth / (move.count + 2)), y: anchor.y };
  }
  const pose = (at: Point, scale: number, angle = 0) =>
    'translate(' + (at.x - anchor.x) + 'px,' + (at.y - anchor.y) + 'px) rotate(' + angle + 'deg) scale(' + scale + ')';
  const landing = route === 'place' || route === 'effect';
  const show = landing ? to : { x: anchor.x + (index % 3 - 1) * 22, y: anchor.y };
  return node.animate([
    { transform: pose(from, .32, -9), opacity: 0, visibility: 'hidden' },
    { transform: pose(from, .45, -6), opacity: 1, visibility: 'visible', offset: .04 },
    { transform: pose(show, 1.06, 2), opacity: 1, offset: landing ? .26 : .42 },
    { transform: pose(show, 1), opacity: 1, offset: landing ? .88 : .58 },
    { transform: pose(to, landing ? .92 : .32), opacity: 0, visibility: 'visible' },
  ], { duration, delay, easing: 'ease-in-out', fill: 'both' });
}

function FlyingCard({ flight, move, index }: { flight: Flight; move: PublicMove; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const animation = animateFlight(ref.current!, flight, move, index);
    return () => animation.cancel();
  }, [flight, move, index]);
  const card = flight.cardId === undefined ? undefined : publicCard(flight.cardId);
  return <div ref={ref} className="table-flight" data-route={flight.route} aria-hidden="true">
    {card ? <InspectionArt className="table-face" artwork={getCardArtwork(card)}
      slot={'slot' in move && flight.route !== 'payment' ? move.slot : undefined} />
      : <div className="table-back"><HudIcon name="forest" /></div>}
  </div>;
}

export default function TablePlayback({ play, state, playerId, skip }: {
  play: Play; state: SerializedGameState; playerId: string; skip: () => void;
}) {
  const zh = useI18n().language === 'zh-CN';
  const { move, flights } = play;
  const host = move.kind === 'place'
    ? state.players.find(player => player.id === move.playerId)?.forest[move.tree - 1] : undefined;
  return <div className="table-playback" data-actor={move.playerId} data-kind={move.kind} data-seq={move.seq}>
    <div className="table-caption">
      <span role="status"><Entry state={state} move={move} playerId={playerId} /></span>
      <button type="button" onClick={skip}>{zh ? '跳过' : 'Skip'}</button>
    </div>
    <div className="table-stage" key={move.seq} data-side={move.kind === 'place' ? move.slot : undefined}>
      {host && <div className="table-host" aria-hidden="true">
        {host.isSapling ? <div className="table-back"><HudIcon name="forest" /></div>
          : <InspectionArt className="table-face" artwork={getCardArtwork(host.tree)} />}
      </div>}
      {flights.map((flight, index) => <FlyingCard key={index} flight={flight} index={index} move={move} />)}
    </div>
  </div>;
}
