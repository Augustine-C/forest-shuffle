import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { socket } from './services/socket';
import { apiRequest } from './services/api';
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
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState('');
  const roomErrors: Record<string, string> = {
    'Game state changed. Review your next action.': '对局已更新，请检查当前操作。',
    'Room not found': '找不到房间，请检查四位房间码。',
    'Room is full': '房间已满，请加入其他房间。',
    'Game already started': '这局已经开始，无法中途加入。',
    'Game session not found': '找不到这局游戏，请返回首页。',
    'The selected card is no longer in the clearing': '这张牌已离开林间空地，请重新选择。',
  };
  const [learning, setLearning] = useState(false);
  const [practice, setPractice] = useState(() => new URLSearchParams(location.search).get('style') === 'E');
  const [loading, setLoading] = useState(true);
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
    localStorage.removeItem('forest_shuffle_session');
    apiRequest<{ account: AccountProfile }>('/api/auth/me')
      .then(result => setAccount(result.account))
      .catch(() => setAccount(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => { roomCodeRef.current = roomCode; }, [roomCode]);

  useEffect(() => {
    if (!account) { socket.disconnect(); return; }
    const onConnect = () => {
      setIsConnected(true);
      if (roomCodeRef.current) {
        setOpening(true);
        socket.emit('open_game', { roomCode: roomCodeRef.current });
      }
    };
    const onDisconnect = () => { setIsConnected(false); setOpening(false); };
    const onGameStart = ({ gameState }: { gameState: SerializedGameState }) => { setOpening(false); setGameState(gameState); setGameStarted(true); };
    const onGameStateUpdate = (state: SerializedGameState) => { setGameState(state); setGameStarted(true); };
    const onGameJoined = ({ roomCode, currentPlayerId, isHost, status }: { roomCode: string; currentPlayerId: string; isHost?: boolean; status?: GameStatus }) => {
      if (!status || status === 'LOBBY') setOpening(false);
      if (status === 'LOBBY') setGameFilter({ history: false, query: '', page: 0 });
      setRoomCode(roomCode); setPlayerId(currentPlayerId); setIsHost(Boolean(isHost)); setGameStarted(status !== undefined && status !== 'LOBBY');
    };
    const onGameCreated = ({ roomCode, currentPlayerId }: { roomCode: string; currentPlayerId: string }) => {
      setRoomCode(roomCode); setPlayerId(currentPlayerId); setIsHost(true); setGameStarted(false);
    };
    const onPlayerListUpdate = (nextPlayers: Player[]) => setPlayers(nextPlayers);
    const onGamesListUpdate = (nextGames: GameSummary[]) => setGames(nextGames);
    const onError = (message: string) => { setOpening(false); setNotice(message); };
    const onConnectError = (error: Error) => {
      setIsConnected(false);
      if (error.message.includes('Authentication')) {
        setAccount(null); setRoomCode(null); setGameState(null); setGameStarted(false);
      }
    };
    socket.on('connect', onConnect); socket.on('disconnect', onDisconnect); socket.on('connect_error', onConnectError);
    socket.on('game_start', onGameStart); socket.on('game_state_update', onGameStateUpdate);
    socket.on('game_created', onGameCreated); socket.on('game_joined', onGameJoined);
    socket.on('player_list_update', onPlayerListUpdate); socket.on('games_list_update', onGamesListUpdate); socket.on('error', onError);
    socket.connect();
    apiRequest<{ games: GameSummary[] }>('/api/games').then(result => setGames(result.games)).catch(() => undefined);
    return () => {
      socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); socket.off('connect_error', onConnectError);
      socket.off('game_start', onGameStart); socket.off('game_state_update', onGameStateUpdate);
      socket.off('game_created', onGameCreated); socket.off('game_joined', onGameJoined);
      socket.off('player_list_update', onPlayerListUpdate); socket.off('games_list_update', onGamesListUpdate); socket.off('error', onError);
      socket.disconnect();
    };
  }, [account]);

  const requestRoom = (event: 'create_game' | 'join_game' | 'open_game' | 'start_game', data?: object) => {
    if (opening || !socket.connected) return;
    setNotice('');
    setOpening(true);
    socket.emit(event, data);
  };

  const backToGames = () => {
    setNotice('');
    setOpening(false);
    if (roomCode && socket.connected) socket.emit('close_game', { roomCode });
    setRoomCode(null); setPlayerId(undefined); setPlayers([]); setGameState(null); setGameStarted(false); setIsHost(false);
  };
  const rematch = () => {
    if (opening || !socket.connected) return;
    backToGames();
    requestRoom('create_game');
  };
  const logout = async () => {
    socket.disconnect(); await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    backToGames();
    setGameFilter({ query: '', page: 0 });
    setGames([]);
    setAccount(null);
  };

  if (loading) return <ForestLoading />;
  if (practice) return <Practice onExit={() => {
    const url = new URL(location.href);
    url.searchParams.delete('style');
    url.searchParams.delete('view');
    history.replaceState(null, '', url);
    setPractice(false);
  }} />;
  if (learning && !roomCode) return <Suspense fallback={<ForestLoading />}>
    <ForestLessons key={account?.id} accountId={account?.id} onExit={() => setLearning(false)}
      onPractice={() => { setLearning(false); setPractice(true); }} />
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
  if (!account) return <><div className="status-bar"><LanguageSwitcher /></div><AuthScreen onPractice={() => setLearning(true)} onAuthenticated={setAccount} /></>;

  return <>
    <div className="status-bar"><LanguageSwitcher /><span>{t('status')}: {isConnected ? t('connected') : t('disconnected')}</span></div>
    {(!isConnected || opening || notice) && <div className="session-notice" role="status">
      {!isConnected ? (zh ? '连接中断，正在重连…' : 'Reconnecting…')
        : opening ? (zh ? '正在进入房间…' : 'Opening game…')
        : <>{zh ? roomErrors[notice] ?? notice : notice}
          <button aria-label={t('closeDetails')} onClick={() => setNotice('')}>×</button></>}
    </div>}
    {gameStarted && gameState && roomCode ? <Game connected={isConnected && !opening} gameState={gameState} playerId={playerId} roomCode={roomCode} onOpenRules={setRules} onBackToGames={backToGames} onRematch={rematch} />
      : roomCode && gameStarted ? <ForestLoading restoring />
      : roomCode ? <Lobby ready={isConnected && !opening} onStart={data => requestRoom('start_game', data)} roomCode={roomCode} players={players} isHost={isHost} playerId={playerId} onOpenRules={() => setRules('setup')} onBackToGames={backToGames} />
      : <AccountHome
          account={account} games={games} ready={isConnected && !opening}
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
