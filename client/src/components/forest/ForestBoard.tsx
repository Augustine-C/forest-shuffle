import { useRef, useState, type RefObject } from 'react';
import CardForest from './CardForest';
import ForestView, { type ForestViewProps } from './ForestView';
import type { CameraBookmark, ViewMode } from './composition';

export interface Navigation {
  tree: number;
  visit: (index: number) => void;
  mode: Exclude<ViewMode, 'close'>;
  setMode: (mode: Exclude<ViewMode, 'close'>) => void;
  camera: RefObject<CameraBookmark | undefined>;
}

// Keep the player's destination and lens, without keeping an offscreen WebGL canvas alive.
export default function ForestBoard({ flat, ...props }: ForestViewProps & { flat: boolean }) {
  const [tree, visit] = useState(0);
  const [mode, setMode] = useState<Navigation['mode']>('forest');
  const camera = useRef<CameraBookmark>(undefined);
  const Board = flat ? CardForest : ForestView;
  return <Board {...props} navigation={{ tree, visit, mode, setMode, camera }} />;
}
