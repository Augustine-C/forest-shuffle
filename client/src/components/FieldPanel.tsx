import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import './FieldPanel.css';

export default function FieldPanel({ title, children, onClose, kind = '' }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  kind?: string;
}) {
  const node = useRef<HTMLDialogElement>(null);
  const { language } = useI18n();
  useLayoutEffect(() => {
    const dialog = node.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      // Some browsers lose focus when React removes an open dialog.
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  return <dialog className={'field-panel ' + kind} ref={node} aria-label={title}
    onKeyDown={e => e.stopPropagation()}
    onCancel={onClose} onClick={e => {
      e.stopPropagation();
      if (e.target === e.currentTarget) onClose();
    }}>
    <header>
      <h2>{title}</h2>
      <button onClick={onClose} aria-label={language === 'zh-CN' ? '关闭' : 'Close'}>×</button>
    </header>
    <section>{children}</section>
  </dialog>;
}
