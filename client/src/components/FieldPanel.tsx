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
  const { t } = useI18n();
  useLayoutEffect(() => {
    const dialog = node.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className={'field-panel ' + kind} ref={node} aria-label={title}
    onKeyDown={e => e.stopPropagation()}
    onCancel={onClose} onClick={e => {
      e.stopPropagation();
      if (e.target === e.currentTarget) onClose();
    }}>
    <header>
      <h2>{title}</h2>
      <button onClick={onClose} aria-label={t('closeDetails')}>×</button>
    </header>
    <section>{children}</section>
  </dialog>;
}
