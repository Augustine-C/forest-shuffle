import { useEffect, useEffectEvent, useRef, useState, type RefObject, type ReactNode } from 'react';
import { speciesLabel } from '../../data/cardTranslations.zh-CN';
import { useI18n } from '../../i18n';
import type { CameraBookmark, Figure, View } from './composition';
import type { createRenderer } from './renderer';
import './forest.css';

interface SceneProps {
  figures: Figure[];
  cover?: boolean;
  suspended?: boolean;
  children?: ReactNode;
  onFailed?: () => void;
  view?: View;
  camera?: RefObject<CameraBookmark | undefined>;
  onPick?: (figure?: Figure, close?:boolean) => void;
}

export default function Scene({ figures, cover = false, suspended = false, children, onFailed, onPick, view, camera }: SceneProps) {
  const { language } = useI18n();
  const zh = language === 'zh-CN';
  const canvas = useRef<HTMLCanvasElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const renderer = useRef<Awaited<ReturnType<typeof createRenderer>>>(undefined);
  const [status, setStatus] = useState<'loading' | 'preparing' | 'ready' | 'failed'>('loading');
  const mounted = status === 'preparing' || status === 'ready';

  const pick = useEffectEvent((figure?: Figure, close?:boolean) => onPick?.(figure,close));
  const hover = useEffectEvent((title?:string,x=0,y=0) => {
    if (!tooltip.current) return;
    const el = tooltip.current;
    el.hidden = !title;
    if (!title) return;
    el.textContent = speciesLabel(title, zh);
    el.style.left = Math.max(6,Math.min(x-el.offsetWidth/2,window.innerWidth-el.offsetWidth-6))+'px';
    el.style.top = Math.max(8,y-el.offsetHeight-14)+'px';
  });
  const reportFailure = useEffectEvent(() => onFailed?.());
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const element = canvas.current!;
    const fail = () => {
      if (signal.aborted) return;
      setStatus('failed');
      reportFailure();
      controller.abort();
    };
    element.addEventListener('webglcontextlost', fail, {signal});
    import('./renderer').then(({createRenderer}) => createRenderer(element, cover, signal,
      (figure, close) => pick(figure,close), fail, (title,x,y)=>hover(title,x,y), camera, () => setStatus('ready')))
      .then(view => {
        if (!view || signal.aborted) return;
        renderer.current = view;
        setStatus('preparing');
      }).catch(error=>{console.error(error);fail();});
    return () => {
      controller.abort();
      renderer.current = undefined;
    };
  }, [cover, camera]);

  useEffect(() => {
    if (!mounted) return;
    renderer.current?.suspend(suspended);
    if (!suspended) renderer.current?.setFigures(figures,view);
  }, [figures, mounted, view, suspended]);

  useEffect(() => {
    if (cover) return;
    const move = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select,[role=dialog]') ||
          document.querySelector('dialog[open], [role=dialog], .rules-overlay')) return;
      const controls = renderer.current;
      switch(e.key.toLowerCase()) {
        case 'a': controls?.orbit(-.24,0); break;
        case 'd': controls?.orbit(.24,0); break;
        case 'arrowup': controls?.orbit(0,.13); break;
        case 'arrowdown': controls?.orbit(0,-.13); break;
        case '+': case '=': controls?.zoom(.14); break;
        case '-': controls?.zoom(-.14); break;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown',move);
    return () => window.removeEventListener('keydown',move);
  },[cover]);

  return <div data-scene={status} data-overview={view?.overview} className={cover ? 'glade glade-cover' : 'glade'}>
    <canvas ref={canvas} aria-label={zh ? '拖动旋转森林' : 'Drag to rotate the forest'} />
    {!cover && status !== 'ready' && <span className="glade-notice">{status !== 'failed'
      ? zh ? '正在加载森林…' : 'Growing the forest…'
      : zh ? '无法加载 3D 场景' : '3D view unavailable'}</span>}
    {mounted && <>
      {children}
      {!cover && <span className="hover-name" ref={tooltip} hidden />}
      <div className="camera-tools">
        {!cover && !view?.overview && <>
          <button title={zh ? '升高' : 'Raise camera'} onClick={() => renderer.current?.orbit(0,.16)}>↑</button>
          <button title={zh ? '降低' : 'Lower camera'} onClick={() => renderer.current?.orbit(0,-.16)}>↓</button>
        </>}
        <button aria-label={zh ? '放大' : 'Zoom in'} onClick={() => renderer.current?.zoom(.14)}>+</button>
        <button aria-label={zh ? '缩小' : 'Zoom out'} onClick={() => renderer.current?.zoom(-.14)}>−</button>
        <button aria-label={zh ? '重置视角' : 'Reset camera'} onClick={() => renderer.current?.reset()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>
          </svg>
        </button>
      </div>
    </>}
  </div>;
}
