import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { useForestStyle } from '../components/forest/useForestStyle';
import { entryName, type Entry } from './entries';
import { studio, views, type View } from './studio';
import './Viewer.css';

const viewNames: Record<View, string> = {
  Portrait: '自然', Front: '正面', Side: '侧面', Back: '背面', Above: '俯视',
};

export default function Viewer({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const zh = useI18n().language === 'zh-CN';
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof studio> | null>(null);
  const [painted, choose] = useForestStyle();
  const modelKey = entry.key + (painted ? '-E' : '');
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [angle, setAngle] = useState<View | null>('Portrait');
  const [previous, setPrevious] = useState(entry.key);
  if (previous !== entry.key) {
    setPrevious(entry.key);
    setAngle('Portrait');
  }
  const [error, setError] = useState<'gpu' | 'model'>();
  const [loaded, setLoaded] = useState('');

  useEffect(() => {
    try {
      stage.current = studio(canvas.current!, () => setAngle(null));
    } catch {
      queueMicrotask(() => setError('gpu'));
    }
    return () => stage.current?.dispose();
  }, []);

  useEffect(() => {
    let active = true;
    stage.current?.show(entry.key,painted).then(() => {
      if (!active) return;
      setLoaded(modelKey);
      setError(undefined);
    }).catch(() => {
      if (active) setError('model');
    });
    return () => { active = false; };
  }, [entry,painted,modelKey]);

  function toggle() {
    stage.current?.play(paused);
    setPaused(!paused);
  }

  const ready = !error && loaded === modelKey;
  return <section className="specimen" data-compact={compact} aria-label={zh ? '3D 模型' : '3D model'}>
    <div className="studio" data-habitat={entry.appearances[0]?.card.deck ?? 'basic'}>
      <canvas ref={canvas} aria-label={entryName(entry, zh) + (zh ? '的 3D 模型' : ' in 3D')} />
      {!ready && <p role="status">{error === 'gpu' ? (zh ? '请启用 WebGL 查看模型。' : 'Enable WebGL for 3D.')
        : error ? (zh ? '模型加载失败。' : 'Model unavailable.') : (zh ? '正在加载模型…' : 'Loading model…')}</p>}
      {ready && <div className="motion">
        <button onClick={toggle}>{paused ? (zh ? '▶ 播放' : '▶ Play') : (zh ? 'Ⅱ 暂停' : 'Ⅱ Pause')}</button>
        {(['arrive', 'react'] as const).map(clip => (
          <button key={clip} onClick={() => {
            if (paused) toggle();
            stage.current?.preview(clip);
          }}>{clip === 'arrive' ? (zh ? '↻ 入场' : '↻ Arrival') : (zh ? '互动' : 'React')}</button>
        ))}
      </div>}
      {ready && !compact && <small>{zh ? '拖动旋转 · 滚轮或双指缩放' : 'Drag to rotate · Scroll or pinch to zoom'}</small>}
    </div>
    {!compact && <>
      <div className="angles" role="group" aria-label={zh ? '视角' : 'Viewing angle'}>
        {views.map(view => <button key={view} aria-pressed={angle === view} disabled={!ready}
          onClick={() => { setAngle(view); stage.current?.view(view); }}>{zh ? viewNames[view] : view}</button>)}
      </div>
      <div className="styles" role="group" aria-label={zh ? '美术风格' : 'Art style'}>
        <button aria-pressed={!painted} onClick={() => choose(false)}>{zh ? '原版' : 'Original'}</button>
        <button aria-pressed={painted} onClick={() => choose(true)}>{zh ? '手绘 E' : 'Painted E'}</button>
      </div>
    </>}
  </section>;
}
