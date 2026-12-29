import { useEffect, useState } from 'react';
import type { SerializedGameState } from '../../../shared/types';
import { updatePlayback, type Playback } from './playback';

export function usePlayback(state: SerializedGameState, viewer: string | undefined, roomCode: string) {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(preference.matches);
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);
  const room = viewer && !state.gameEnded && !reduced ? roomCode : '';
  const [previous, setPrevious] = useState<Playback>({ room, seen: state.history?.at(-1)?.seq ?? 0, queue: [] });
  const current = updatePlayback(previous, room, state.history ?? [], viewer ?? '');
  if (current !== previous) setPrevious(current);

  const play = current.queue[0];
  useEffect(() => {
    if (!play) return;
    const timer = window.setTimeout(() => {
      setPrevious(last => last.queue[0] === play ? { ...last, queue: last.queue.slice(1) } : last);
    }, play.duration);
    return () => window.clearTimeout(timer);
  }, [play]);

  const skip = () => setPrevious(last => ({ ...last, queue: [] }));
  return { play, move: play?.move, skip };
}
