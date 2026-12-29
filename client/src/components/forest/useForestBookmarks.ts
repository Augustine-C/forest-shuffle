import { useMemo } from 'react';
import type { Navigation } from './ForestBoard';

type Position = Pick<Navigation, 'tree' | 'mode' | 'camera'>;

export interface ForestBookmark {
  saved?: Position;
  remember: (position: Position) => void;
}

// Keep only navigation data for this game. The renderer writes the final lens
// into the saved camera ref when its canvas is released, after layout cleanup.
export function forestBookmarks(room: string, viewer?: string) {
  const seats = new Map<string, Position>();
  return (owner?: string): ForestBookmark | undefined => {
    if (!room || !viewer || !owner) return;
    return {
      saved: seats.get(owner),
      remember: position => seats.set(owner, position),
    };
  };
}

export function useForestBookmarks(room: string, viewer?: string) {
  return useMemo(() => forestBookmarks(room, viewer), [room, viewer]);
}
