import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { EnhancedCard } from '../../../../shared/types';
import DragOverlay, { type Drop, type Gesture } from './DragOverlay';

export type LiftCard = (card: EnhancedCard, event: ReactPointerEvent<HTMLDivElement>) => void;

// A gesture belongs to one hand or server snapshot, never to a later turn.
export function usePlayDrag(scope: object | undefined) {
  const focus = useRef<((index: number) => void) | null>(null);
  const [gesture, setGesture] = useState<Gesture>();
  if (gesture && gesture.scope !== scope) setGesture(undefined);

  const start: LiftCard = (card, event) => {
    if (!scope || gesture) return;
    const source = event.currentTarget;
    // Install targets and the release handler before even a very quick flick ends.
    flushSync(() => setGesture({ card, source, pointer: event.nativeEvent, scope }));
  };
  return {
    card: gesture?.card,
    start,
    focus,
    overlay: (drop: Drop, free: boolean, noSpot = false) => gesture &&
      <DragOverlay gesture={gesture} drop={drop} free={free} noSpot={noSpot} cancel={() => setGesture(undefined)} />,
  };
}
