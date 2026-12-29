import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import CardForest from './CardForest';
import ForestView, { type ForestViewProps } from './ForestView';
import type { CameraBookmark, ViewMode } from './composition';
import type { ForestBookmark } from './useForestBookmarks';

export interface Navigation {
  tree: number;
  visit: (index: number) => void;
  mode: Exclude<ViewMode, 'close'>;
  setMode: (mode: Exclude<ViewMode, 'close'>) => void;
  camera: RefObject<CameraBookmark | undefined>;
}

// Keep the player's destination and lens, without keeping an offscreen WebGL canvas alive.
export default function ForestBoard({ flat, bookmark, ...props }: ForestViewProps & {
  flat: boolean;
  bookmark?: ForestBookmark;
}) {
  const [tree, visit] = useState(() => Math.min(bookmark?.saved?.tree ?? 0, Math.max(0, props.forest.length - 1)));
  const [mode, setMode] = useState<Navigation['mode']>(bookmark?.saved?.mode ?? 'forest');
  const localCamera = useRef<CameraBookmark>(undefined);
  const camera = bookmark?.saved?.camera ?? localCamera;
  useLayoutEffect(() => {
    bookmark?.remember({ tree, mode, camera });
  }, [bookmark, tree, mode, camera]);
  const Board = flat ? CardForest : ForestView;
  return <Board {...props} navigation={{ tree, visit, mode, setMode, camera }} />;
}
