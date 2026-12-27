import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AccountProfile, GameHistoryPage, GameSummary } from '../../../shared/types';
import { myTurn, inviteCode, pastedCode } from './roomFlow';
import { accountMessage, apiRequest } from '../services/api';
import { useI18n } from '../i18n';
import { HudIcon } from './forest/ForestHud';
import './Woodland.css';
import './AccountHome.css';

export interface GameFilter {
  history?: boolean;
  query: string;
  page: number;
}

interface Props {
  filter: GameFilter;
  onFilter: (filter: GameFilter) => void;
  account: AccountProfile;
  ready: boolean;
  games: GameSummary[];
  historyCount: number;
  onAccountChange: (account: AccountProfile) => void;
  onPractice: () => void;
  onCreate: () => void;
  onJoin: (roomCode: string) => void;
  onOpen: (roomCode: string) => void;
  onLogout: () => Promise<void>;
  onOpenGallery: () => void;
  onOpenRules: () => void;
}

function Profile({ account, onAccountChange, onLogout }: Pick<Props, 'account' | 'onAccountChange' | 'onLogout'>) {
  const zh = useI18n().language === 'zh-CN';
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'save' | 'logout'>();
  const [logoutFailed, setLogoutFailed] = useState(false);
  const settings = zh ? '账号设置' : 'Account settings';

  const logout = async () => {
    if (busy) return;
    setBusy('logout');
    setLogoutFailed(false);
    setMessage('');
    try {
      await onLogout();
    } catch {
      setLogoutFailed(true);
      setBusy(undefined);
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy('save');
    setLogoutFailed(false);
    setMessage('');
    const displayName = new FormData(event.currentTarget).get('displayName');
    try {
      const result = await apiRequest<{ account: AccountProfile }>('/api/account/profile', {
        expectedAccount: account.id, method: 'PATCH', body: JSON.stringify({ displayName }), signal: AbortSignal.timeout(10000),
      });
      onAccountChange(result.account);
      setMessage(zh ? '显示名已更新，将用于之后加入的游戏。' : 'Display name updated for future games.');
    } catch (error) { setMessage(accountMessage((error as Error).message, zh)); }
    finally { setBusy(undefined); }
  };

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy('save');
    setLogoutFailed(false);
    setMessage('');
    const form = event.currentTarget;
    try {
      await apiRequest('/api/account/password', {
        expectedAccount: account.id, method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(form))), signal: AbortSignal.timeout(10000),
      });
      form.reset();
      setMessage(zh ? '密码已更新。' : 'Password updated.');
    } catch (error) { setMessage(accountMessage((error as Error).message, zh)); }
    finally { setBusy(undefined); }
  };

  return <>
    <button className="home-profile" aria-haspopup="dialog" title={settings} aria-label={account.displayName + ' · ' + settings}
      onClick={() => { setMessage(''); setLogoutFailed(false); dialog.current?.showModal(); }}>
      <span className="lobby-avatar" /><strong>{account.displayName}</strong><HudIcon name="hide" />
    </button>
    <dialog className="home-settings" ref={dialog} aria-labelledby="settings-title"
      onCancel={event => { if (busy === 'logout') event.preventDefault(); }}
      onClose={() => dialog.current?.querySelectorAll('form').forEach(form => form.reset())}>
      <header>
        <h2 id="settings-title">{settings}</h2>
        <button disabled={busy === 'logout'} aria-label={zh ? '关闭' : 'Close'} onClick={() => dialog.current?.close()}>×</button>
      </header>
      <p>@{account.username}</p>
      <form onSubmit={saveProfile}>
        <label>{zh ? '显示名' : 'Display name'}
          <input name="displayName" autoComplete="nickname" defaultValue={account.displayName} maxLength={32} required />
        </label>
        <button disabled={!!busy}>{zh ? '保存显示名' : 'Save name'}</button>
      </form>
      <form onSubmit={savePassword}>
        <label>{zh ? '当前密码' : 'Current password'}
          <input name="currentPassword" autoComplete="current-password" type="password" required />
        </label>
        <label>{zh ? '新密码（至少 8 位）' : 'New password (8+ characters)'}
          <input name="newPassword" autoComplete="new-password" type="password" minLength={8} maxLength={128} required />
        </label>
        <button disabled={!!busy}>{zh ? '修改密码' : 'Change password'}</button>
      </form>
      <p role="status">{logoutFailed
        ? zh ? '未能确认退出登录，请检查网络后重试。' : 'Could not confirm sign-out. Check your connection and retry.'
        : message}</p>
      <button disabled={!!busy} onClick={logout}>
        {busy === 'logout' ? (zh ? '正在退出…' : 'Signing out…')
          : logoutFailed ? (zh ? '重新退出登录' : 'Retry sign-out') : (zh ? '退出登录' : 'Sign out')}
      </button>
    </dialog>
  </>;
}

const pageSize = 3;

// Only the visible page belongs in browser state. A later search, reconnect or
// history change invalidates in-flight requests, including any pending debounce.
function useHistoryPage(expectedAccount: string, enabled: boolean, count: number, page: number, query: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: GameHistoryPage }>();
  const path = '/api/games/history?' + new URLSearchParams({ page: String(page), query });
  const key = [count, attempt, path].join('/');
  useEffect(() => {
    if (!enabled || !count) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiRequest<GameHistoryPage>(path, {
          expectedAccount,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (!controller.signal.aborted) setResult({ key, data });
      } catch {
        if (!controller.signal.aborted) setResult({ key });
      }
    }, query ? 180 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, count, path, key, query, expectedAccount]);
  return { result: result?.key === key ? result : undefined, retry: () => setAttempt(n => n + 1) };
}

function SavedGames({ account, games, historyCount, filter, onFilter, ready, onOpen }:
  Pick<Props, 'account' | 'games' | 'historyCount' | 'filter' | 'onFilter' | 'ready' | 'onOpen'>) {
  const { language } = useI18n();
  const zh = language === 'zh-CN';
  const history = filter.history ?? (!games.length && historyCount > 0);
  const query = filter.query.trim().toLowerCase();
  const { result, retry } = useHistoryPage(account.id, history && ready, historyCount, filter.page, query);
  const waiting = history && historyCount > 0 && !result;
  const failed = history && result && !result.data;
  const count = history ? historyCount : games.length;
  const active = history ? [] : games.filter(game => game.roomCode.toLowerCase().includes(query)
    || game.players.some(player => player.name.toLowerCase().includes(query)))
    .sort((a, b) => Number(myTurn(b)) - Number(myTurn(a)));
  const pages = Math.ceil((history ? result?.data?.total ?? 0 : active.length) / pageSize);
  const page = history ? result?.data?.page ?? 0 : Math.max(0, Math.min(filter.page, pages - 1));
  const matches = history ? result?.data?.games ?? [] : active.slice(page * pageSize, (page + 1) * pageSize);
  const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const labels = {
    PLAYING: zh ? ['进行中', '继续游戏'] : ['Playing', 'Resume'],
    LOBBY: zh ? ['等候中', '回到房间'] : ['Waiting', 'Rejoin'],
    ENDED: zh ? ['已结束', '查看结算'] : ['Finished', 'Results'],
  };
  const search = zh ? '搜索房间码或玩家' : 'Search by code or player';
  const tabs = [zh ? '我的对局' : 'My games', zh ? '历史对局' : 'History'];

  return <section className="home-games" aria-label={zh ? '对局列表' : 'Games'}>
    <div className="home-toolbar">
      <div className="home-tabs" role="group" aria-label={zh ? '对局类型' : 'Game status'}>
        {tabs.map((title, index) => <button key={title} aria-pressed={history === Boolean(index)}
          onClick={() => {
            if (history !== Boolean(index)) onFilter({ history: Boolean(index), query: '', page: 0 });
          }}>
          {title}<span>{index ? historyCount : games.length}</span>
        </button>)}
      </div>
      {count > 0 && <label className="home-search">
        <HudIcon name="search" />
        <input type="search" aria-label={search} placeholder={search} value={filter.query} maxLength={128}
          onChange={event => onFilter({ history, query: event.target.value, page: 0 })} />
      </label>}
    </div>
    <div className="saved-games" aria-live="polite">
      {matches.map(game => {
        const names = game.players.map(player => player.name).join(' · ');
        const date = game.completedAt ?? game.updatedAt;
        const [status, action] = myTurn(game) ? (zh ? ['轮到你', '继续游戏'] : ['Your turn', 'Play'])
          : game.status === 'PLAYING' && game.activePlayerId ? (zh ? ['等待对手', '查看对局'] : ['Waiting', 'View game'])
            : labels[game.status];
        return <button className="saved-game" data-status={game.status} data-turn={myTurn(game)} disabled={!ready} key={game.roomCode}
          onClick={() => onOpen(game.roomCode)}>
          <strong>{game.roomCode}</strong>
          <span className="home-status">{status}</span>
          <span className="home-players" title={names}>
            <span className="home-portraits" aria-hidden="true">
              {game.players.map(player => <span key={player.id}><span className="lobby-avatar" /></span>)}
            </span>
            <span>{names}</span>
          </span>
          <time dateTime={date}>{dates.format(new Date(date))}</time>
          <b>{action}<HudIcon name="back" /></b>
        </button>;
      })}
      {!matches.length && <div className="home-empty">
        <span className="lobby-avatar" />
        {waiting ? (ready ? zh ? '正在加载历史对局…' : 'Loading history…' : zh ? '等待连接…' : 'Waiting for connection…')
          : failed ? <>{zh ? '历史对局加载失败。' : 'Could not load history.'}
            <button disabled={!ready} onClick={retry}>{zh ? '重试' : 'Retry'}</button></>
          : query && count ? <>{zh ? '没有匹配的对局' : 'No matching games'}
          <button onClick={() => onFilter({ history, query: '', page: 0 })}>{zh ? '清除搜索' : 'Clear search'}</button></>
          : history ? (zh ? '对局结束后，可以在这里回看结算。' : 'Finished games and scores will appear here.')
            : (zh ? '创建游戏或加入房间后，可以从这里继续。' : 'Create or join a game to pick it up here later.')}
      </div>}
    </div>
    {pages > 1 && <nav className="home-pages" aria-label={zh ? '对局翻页' : 'Game pages'}>
      <button disabled={!page} aria-label={zh ? '上一页' : 'Previous page'}
        onClick={() => onFilter({ ...filter, history, page: page - 1 })}><HudIcon name="back" /></button>
      {page + 1} / {pages}
      <button disabled={page + 1 === pages} aria-label={zh ? '下一页' : 'Next page'}
        onClick={() => onFilter({ ...filter, history, page: page + 1 })}><HudIcon name="back" /></button>
    </nav>}
  </section>;
}

export default function AccountHome(props: Props) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const [pasteError, setPasteError] = useState(false);
  const [roomCode, setRoomCode] = useState(() => inviteCode(new URLSearchParams(location.search).get('room') ?? ''));
  return <main className="account-home" lang={language}>
    <header className="home-hero">
      <Profile account={props.account} onLogout={props.onLogout} onAccountChange={props.onAccountChange} />
      <div className="home-title">
        <div className="lobby-brand"><HudIcon name="forest" />{zh ? 'Forest Shuffle' : 'Welcome back'}</div>
        <h1>{t('forestShuffle')}</h1>
      </div>
      <div className="account-actions">
        <button className="account-primary" disabled={!props.ready} onClick={props.onCreate}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" /></svg>
          {zh ? '创建房间' : 'Create room'}
        </button>
        <form className="join-account-game" onSubmit={event => {
          event.preventDefault();
          if (props.ready && !pasteError && roomCode.length === 4) props.onJoin(roomCode);
        }}>
          <label>{zh ? '4 位房间码' : 'Room code'}
            <input placeholder="ABCD" aria-label={zh ? '四位房间码' : 'Four-character room code'} autoComplete="off"
              autoCapitalize="characters" spellCheck={false} value={roomCode}
              onPaste={event => {
                const code = pastedCode(event.clipboardData.getData('text'));
                event.preventDefault();
                setPasteError(!code);
                if (code) setRoomCode(code);
              }}
              onFocus={event => event.target.select()}
              aria-invalid={pasteError} aria-describedby={pasteError ? 'room-hint' : undefined}
              onChange={event => {
                setPasteError(false);
                setRoomCode(event.target.value.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase());
              }} />
          </label>
          <button disabled={!props.ready || pasteError || roomCode.length !== 4}>{zh ? '加入房间' : 'Join'}<HudIcon name="back" /></button>
        </form>
      </div>
      {pasteError && <span role="alert" id="room-hint">{zh ? '请粘贴 4 位房间码或完整邀请链接。' : 'Paste a four-character code or a full invitation link.'}</span>}
    </header>
    <SavedGames key={props.account.id} account={props.account} games={props.games} historyCount={props.historyCount}
      ready={props.ready} onOpen={props.onOpen} filter={props.filter} onFilter={props.onFilter} />
    <nav className="account-resources" aria-label={zh ? '探索森林' : 'Explore'}>
      <button onClick={props.onPractice}><HudIcon name="forest" />{zh ? '教学与自由练习' : 'Lessons & free play'}</button>
      <a href="/guide.html">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18C1 6 12 6 21 3c0 9-1 19-14 16M3 22 15 10" /></svg>
        {zh ? '物种图鉴' : 'Field guide'}
      </a>
      <button onClick={props.onOpenGallery}><HudIcon name="fan" />{zh ? '卡牌图鉴' : 'Card gallery'}</button>
      <button onClick={props.onOpenRules}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14" /></svg>
        {zh ? '游戏规则' : 'Rules'}
      </button>
    </nav>
  </main>;
}
