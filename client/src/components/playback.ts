import type { PublicMove } from '../../../shared/types';

export type Flight = {
  route: 'payment' | 'place' | 'take' | 'draw' | 'reveal' | 'clear' | 'cave' | 'effect';
  cardId?: number;
  delay: number;
  duration: number;
};

export type Play = { move: PublicMove; duration: number; flights: Flight[] };

// All times belong to the presentation, never to the turn clock. A multi-card
// transaction uses overlapping flights so it cannot hold the table for seconds per card.
export function choreography(move: PublicMove): Play {
  const flights: Flight[] = [];
  function spread(route: Flight['route'], duration: number, count: number, ids?: number[]) {
    const interval = Math.min(180, 600 / Math.max(1, count - 1));
    for (let i = 0; i < count; i++) flights.push({ route, cardId: ids?.[i], delay: i * interval, duration });
    return duration + Math.max(0, count - 1) * interval;
  }

  switch (move.kind) {
    case 'plant':
    case 'place': {
      const delay = move.paid ? spread('payment', 720, move.paid, move.paymentCardIds) : 0;
      const duration = Math.max(2400, delay + 1500);
      const count = move.kind === 'plant' ? move.count : 1;
      for (let i = 0; i < count; i++) {
        const start = delay + i * Math.min(160, 440 / count);
        flights.push({ route: 'place', cardId: move.cardId, delay: start, duration: duration - start });
      }
      return { move, flights, duration };
    }
    case 'draw': {
      const duration = move.source === 'clearing'
        ? spread('take', 1000, move.count, move.cardIds)
        : spread('draw', 900, move.count);
      return { move, flights, duration };
    }
    case 'clear':
      return { move, flights, duration: spread('clear', 680, move.cardIds.length, move.cardIds) };
    case 'reveal':
      return { move, flights, duration: spread('reveal', 900, 1, [move.cardId]) };
    case 'cave':
      return { move, flights, duration: spread('cave', 800, move.count) };
    case 'effect':
    case 'bonus':
      if (move.cardId != null) flights.push({ route: 'effect', cardId: move.cardId, delay: 0, duration: 1050 });
      return { move, flights, duration: 1050 };
    case 'winter':
      return { move, flights, duration: 1500 };
  }
}

export type Playback = { room: string; seen: number; queue: Play[] };

export function updatePlayback(previous: Playback, room: string, history: PublicMove[], viewer: string): Playback {
  const seen = history.at(-1)?.seq ?? 0;
  // Room changes, reconnect, rematches and gaps establish a new baseline.
  if (room !== previous.room || seen < previous.seen || history[0]?.seq > previous.seen + 1) {
    return { room, seen, queue: [] };
  }
  if (seen === previous.seen) return previous;
  if (!room) return { room, seen, queue: [] };
  const fresh = history.filter(move => move.seq > previous.seen);
  const lastOwn = fresh.map(move => move.playerId).lastIndexOf(viewer);
  const queue = lastOwn === -1 ? previous.queue : [];
  return { room, seen, queue: [...queue, ...fresh.slice(lastOwn + 1).map(choreography)] };
}
