import { useI18n } from '../i18n';
import { roomMessage } from './roomFlow';

export type SessionMessage = { kind: 'error'; message: string } | { kind: 'restored'; room: boolean };
type Props = {
  connected: boolean;
  retrying: boolean;
  progress?: string;
  notice?: SessionMessage;
  retry: () => void;
  dismiss: () => void;
};

export default function SessionNotice({ connected, retrying, progress, notice, retry, dismiss }: Props) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const waiting = connected ? progress : retrying
    ? (zh ? '连接中断，正在重连…' : 'Reconnecting…') : (zh ? '正在连接…' : 'Connecting…');
  if (waiting) return <div className="session-notice" data-kind="waiting" role="status">
    <span>{waiting}</span>
    {!connected && retrying && <button className="retry-connection" onClick={retry}>
      {zh ? '立即重试' : 'Retry now'}
    </button>}
  </div>;
  if (!notice) return null;
  if (notice.kind === 'restored') return <div className="session-notice" data-kind="restored" role="status">
    <span aria-hidden="true">✓</span>
    {notice.room ? (zh ? '已重新连接，对局已同步' : 'Reconnected. Game synced.')
      : (zh ? '已重新连接，对局列表已更新' : 'Reconnected. Games updated.')}
  </div>;
  return <div className="session-notice" data-kind="error" role="alert">
    <span>{roomMessage(notice.message, zh)}</span>
    <button aria-label={t('closeNotice')} onClick={dismiss}>×</button>
  </div>;
}
