import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { socket } from './services/socket';
import { ApiError, apiRequest } from './services/api';
import SessionNotice, { type SessionMessage } from './components/SessionNotice';
import Lobby from './components/Lobby';
import Game from './components/Game';
import RulesPage, { type RulesContext } from './components/RulesPage';
import Practice from './components/forest/Practice';
import AuthScreen, { ForestLoading } from './components/AuthScreen';
import AccountHome, { type GameFilter } from './components/AccountHome';
import { LanguageSwitcher, useI18n } from './i18n';
import type { AccountProfile, GameStatus, GameSummary, Player, SerializedGameState } from '../../shared/types';
import './App.css';

const ForestLessons = lazy(() => import('./components/ForestLessons'));
const CardGallery = lazy(() => import('./components/CardGallery'));

function App() {
  const { t, language } = useI18n();
  const zh = language === 'zh-CN';
  const [request, setRequest] = useState<'create_game' | 'join_game' | 'open_game' | 'start_game' | 'restore'>();
  const opening = Boolean(request);
  const progress = {
    create_game: zh ? '正在创建房间…' : 'Creating room…',
    join_game: zh ? '正在加入房间…' : 'Joining room…',
    open_game: zh ? '正在打开对局…' : 'Opening game…',
    start_game: zh ? '正在发牌…' : 'Dealing cards…',
    restore: zh ? '正在同步对局…' : 'Syncing game…',
  };
  const [notice, setNotice] = useState<SessionMessage>();
  const [learning, setLearning] = useState(false);
  const [practice, setPractice] = useState<'preview' | 'free' | null>(() => {
    const params = new URLSearchParams(location.search);
    // Keep existing bookmarks to the painted forest preview working.
    return params.get('practice') === '1' || params.get('style') === 'E' ? 'preview' : null;
  });
  const [boot, setBoot] = useState<'checking' | 'failed' | 'changed' | 'ready'>('checking');
  const [historyCount, setHistoryCount] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [gameFilter, setGameFilter] = useState<GameFilter>({ query: '', page: 0 });
  const [gameStarted, setGameStarted] = useState(false);
  const [gameState, setGameState] = useState<SerializedGameState | null>(null);
  const [playerId, setPlayerId] = useState<string>();
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const roomCodeRef = useRef<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [showGallery, setShowGallery] = useState(() => new URLSearchParams(location.search).has('card'));
  const [rules, setRules] = useState<RulesContext>();

  useEffect(() => {
    if (boot !== 'checking') return;
    localStorage.removeItem('forest_shuffle_session');
    let active = true;
    apiRequest<{ account: AccountProfile }>('/api/auth/me', { signal: AbortSignal.timeout(10000) })
      .then(result => {
        if (!active) return;
        setAccount(result.account);
        setBoot('ready');
      })
      .catch(error => {
        if (active) setBoot(error instanceof ApiError && error.status === 401 ? 'ready' : 'failed');
      });
    return () => { active = false; };
  }, [boot]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), notice.kind === 'restored' ? 2800 : 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const clearSession = () => {
    roomCodeRef.current = null;
    setRequest(undefined); setNotice(undefined); setRoomCode(null); setPlayerId(undefined);
    setGameState(null); setPlayers([]); setGameStarted(false); setIsHost(false);
    setGameFilter({ query: '', page: 0 });
    setGames([]); setHistoryCount(0); setIsConnected(false); setRetrying(false); setAccount(null);
  };

  useEffect(() => {
    if (!account) { socket.disconnect(); return; }
    let restoring = false;
    let interrupted = false;
    const synced = (room: boolean) => {
      if (interrupted) setNotice({ kind: 'restored', room });
      interrupted = false;
      restoring = false;
    };
    const onConnect = () => {
      setRetrying(false);
      setIsConnected(true);
      if (roomCodeRef.current) {
        restoring = true;
        setRequest('restore');
        socket.emit('open_game', { roomCode: roomCodeRef.current });
      }
    };
    const onDisconnect = () => {
      interrupted = true;
      setNotice(undefined); setRetrying(true); setIsConnected(false); setRequest(undefined);
    };
    const onGameStart = ({ gameState }: { gameState: SerializedGameState }) => {
      synced(true);
      setRequest(undefined); setGameState(gameState); setGameStarted(true);
    };
    const onGameStateUpdate = (state: SerializedGameState) => { setNotice(undefined); setGameState(state); setGameStarted(true); };
    const onGameJoined = ({ roomCode, currentPlayerId, isHost, status }: { roomCode: string; currentPlayerId: string; isHost?: boolean; status?: GameStatus }) => {
      const url = new URL(location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        history.replaceState(null, '', url);
      }
      roomCodeRef.current = roomCode;
      if (!status || status === 'LOBBY') { restoring = false; setRequest(undefined); }
      if (status === 'LOBBY') setGameFilter({ history: false, query: '', page: 0 });
      setRoomCode(roomCode); setPlayerId(currentPlayerId); setIsHost(Boolean(isHost)); setGameStarted(status !== undefined && status !== 'LOBBY');
    };
    const onGameCreated = ({ roomCode, currentPlayerId }: { roomCode: string; currentPlayerId: string }) => {
      setRoomCode(roomCode); setPlayerId(currentPlayerId); setIsHost(true); setGameStarted(false);
    };
    const onPlayerListUpdate = (nextPlayers: Player[]) => {
      synced(true);
      setPlayers(nextPlayers);
    };
    const onGamesListUpdate = (nextGames: GameSummary[], completed: number) => {
      if (!roomCodeRef.current) synced(false);
      setGames(nextGames);
      setHistoryCount(completed);
    };
    const onSummary = (summary: GameSummary) => {
      setGames(previous => {
        const others = previous.filter(game => game.roomCode !== summary.roomCode);
        if (summary.status === 'ENDED') return others;
        return [summary, ...others].sort((a, b) => Number(a.status === 'LOBBY') - Number(b.status === 'LOBBY')
          || b.updatedAt.localeCompare(a.updatedAt));
      });
      if (summary.status === 'ENDED') setHistoryCount(count => count + 1);
    };
    const onError = (message: string) => {
      interrupted = false;
      if (restoring) {
        restoring = false;
        roomCodeRef.current = null;
        setRoomCode(null); setGameState(null); setGameStarted(false); setPlayers([]);
      }
      setRequest(undefined);
      setNotice({ kind: 'error', message });
    };
    const changed = (event?: Event) => {
      if (event instanceof CustomEvent && event.detail !== account.id) return;
      clearSession();
      setBoot('changed');
    };
    const onConnectError = (error: Error) => {
      interrupted = true;
      setIsConnected(false);
      setRetrying(true);
      if (error.message === 'Session changed') changed();
      if (error.message === 'Authentication required') clearSession();
    };
    window.addEventListener('session-changed', changed);
    socket.auth = { accountId: account.id };
    socket.on('session_closed', clearSession);
    socket.on('game_summary_update', onSummary);
    socket.on('connect', onConnect); socket.on('disconnect', onDisconnect); socket.on('connect_error', onConnectError);
    socket.on('game_start', onGameStart); socket.on('game_state_update', onGameStateUpdate);
    socket.on('game_created', onGameCreated); socket.on('game_joined', onGameJoined);
    socket.on('player_list_update', onPlayerListUpdate); socket.on('games_list_update', onGamesListUpdate); socket.on('error', onError);
    socket.connect();
    // Reconnection replaces the active list and count, covering any missed updates.
    return () => {
      window.removeEventListener('session-changed', changed);
      socket.off('session_closed', clearSession);
      socket.off('game_summary_update', onSummary);
      socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); socket.off('connect_error', onConnectError);
      socket.off('game_start', onGameStart); socket.off('game_state_update', onGameStateUpdate);
      socket.off('game_created', onGameCreated); socket.off('game_joined', onGameJoined);
      socket.off('player_list_update', onPlayerListUpdate); socket.off('games_list_update', onGamesListUpdate); socket.off('error', onError);
      socket.disconnect();
    };
  }, [account]);

  const requestRoom = (event: 'create_game' | 'join_game' | 'open_game' | 'start_game', data?: object) => {
    if (opening || !socket.connected) return;
    setNotice(undefined);
    setRequest(event);
    socket.emit(event, data);
  };

  const backToGames = () => {
    setNotice(undefined);
    setRequest(undefined);
    roomCodeRef.current = null;
    if (roomCode && socket.connected) socket.emit('close_game', { roomCode });
    setRoomCode(null); setPlayerId(undefined); setPlayers([]); setGameState(null); setGameStarted(false); setIsHost(false);
  };
  const rematch = () => {
    if (opening || !socket.connected) return;
    backToGames();
    requestRoom('create_game');
  };
  const logout = async () => {
    await apiRequest('/api/auth/logout', { expectedAccount: account?.id, method: 'POST', signal: AbortSignal.timeout(10000) });
    socket.disconnect();
    clearSession();
  };

  if (practice) return <Practice preview={practice === 'preview'} onExit={() => {
    const url = new URL(location.href);
    url.searchParams.delete('practice');
    url.searchParams.delete('style');
    url.searchParams.delete('view');
    history.replaceState(null, '', url);
    setPractice(null);
  }} />;
  if (learning && !roomCode) return <Suspense fallback={<ForestLoading />}>
    <ForestLessons key={account?.id} accountId={account?.id} onExit={() => setLearning(false)}
      onPractice={() => { setLearning(false); setPractice('free'); }} />
  </Suspense>;
  // Like the field guide, the card catalogue is read-only and can be linked before sign-in.
  if (showGallery && !roomCode) return <>
    <div className="status-bar"><LanguageSwitcher /></div>
    <Suspense fallback={<ForestLoading />}>
      <CardGallery onBack={() => {
        const url = new URL(location.href);
        url.searchParams.delete('card');
        url.searchParams.delete('side');
        history.replaceState(null, '', url);
        setShowGallery(false);
      }} onOpenRules={setRules} />
    </Suspense>
    {rules && <RulesPage context={rules} returnLabel={zh ? '返回卡牌图鉴' : 'Back to cards'} onClose={() => setRules(undefined)} />}
  </>;
  if (boot === 'checking') return <ForestLoading />;
  if (boot === 'failed' || boot === 'changed') return <main className="loading-screen">
    <strong>{t('forestShuffle')}</strong>
    <span role="alert">{boot === 'changed'
      ? (zh ? '浏览器的登录账号已切换，请重新载入。' : 'The signed-in account changed. Reload to continue.')
      : zh ? '暂时无法确认登录状态，请检查网络。' : 'Could not check your session. Check your connection.'}</span>
    <button className="account-primary" onClick={() => setBoot('checking')}>
      {boot === 'changed' ? (zh ? '重新载入' : 'Reload') : zh ? '重试' : 'Retry'}
    </button>
  </main>;
  if (!account) return <><div className="status-bar"><LanguageSwitcher /></div><AuthScreen onPractice={() => setLearning(true)} onAuthenticated={setAccount} /></>;

  return <>
    <div className="status-bar"><LanguageSwitcher /><span>{t('status')}: {isConnected ? t('connected') : t('disconnected')}</span></div>
    <SessionNotice connected={isConnected} retrying={retrying} progress={request && progress[request]}
      notice={notice} retry={() => socket.connect()} dismiss={() => setNotice(undefined)} />
    {gameStarted && gameState && roomCode ? <Game connected={isConnected && !opening} gameState={gameState} playerId={playerId} roomCode={roomCode} onOpenRules={setRules} onBackToGames={backToGames} onRematch={rematch} />
      : roomCode && gameStarted ? <ForestLoading restoring />
      : roomCode ? <Lobby ready={isConnected && !opening} onStart={data => requestRoom('start_game', data)} roomCode={roomCode} players={players} isHost={isHost} playerId={playerId} onOpenRules={() => setRules('setup')} onBackToGames={backToGames} />
      : <AccountHome
          account={account} games={games} historyCount={historyCount} ready={isConnected && !opening}
          filter={gameFilter} onFilter={setGameFilter} onAccountChange={setAccount}
          onCreate={() => requestRoom('create_game')}
          onJoin={code => requestRoom('join_game', { roomCode: code })}
          onOpen={code => requestRoom('open_game', { roomCode: code })}
          onPractice={() => setLearning(true)} onLogout={logout}
          onOpenGallery={() => setShowGallery(true)} onOpenRules={() => setRules('overview')}
        />}
    {rules && <RulesPage context={rules} returnLabel={gameState?.gameEnded ? (zh ? '返回结算' : 'Back to results') : gameStarted ? t('backToGame') : roomCode ? t('backToLobby') : t('backHome')} onClose={() => setRules(undefined)} />}
  </>;
}

export default App;
