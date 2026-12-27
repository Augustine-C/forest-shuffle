import { useEffect, useRef, useState } from 'react';
import type { DeckType, Player } from '../../../shared/types';
import { useI18n } from '../i18n';
import { HudIcon } from './forest/ForestHud';
import { inviteOrigin } from './invite';
import './Woodland.css';
import './Lobby.css';

interface LobbyProps {
  roomCode: string;
  ready: boolean;
  players: Player[];
  isHost: boolean;
  playerId: string | undefined;
  onStart: (data: { roomCode: string; startingPlayerId: string; includedDecks: DeckType[] }) => void;
  onOpenRules: () => void;
  onBackToGames: () => void;
}

const decks = [
  { id: 'basic', title: 'baseGame', description: 'baseDesc' },
  { id: 'alpine', title: 'alpine', description: 'alpineDesc' },
  { id: 'edge', title: 'edge', description: 'edgeDesc' },
] as const;

function RoomCode({ code, origin }: { code: string; origin?: string | null }) {
  const { language, t } = useI18n();
  const codeText = useRef<HTMLElement>(null);
  const zh = language === 'zh-CN';
  const manualLink = useRef<HTMLInputElement>(null);
  const linkButton = useRef<HTMLButtonElement>(null);
  const invite = origin ? new URL('/?room=' + code, origin).href : '';
  const [status, setStatus] = useState<'copied' | 'link' | 'manual' | 'manualLink'>();
  useEffect(() => {
    if (status === 'manualLink') {
      manualLink.current?.focus();
      manualLink.current?.select();
      return;
    }
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(undefined), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const copy = async (link = false) => {
    if (link && !invite) return;
    try {
      await navigator.clipboard.writeText(link ? invite : code);
      setStatus(link ? 'link' : 'copied');
    } catch {
      // The Clipboard API may be unavailable on a local HTTP connection.
      if (link) {
        setStatus('manualLink');
        return;
      }
      if (codeText.current) window.getSelection()?.selectAllChildren(codeText.current);
      setStatus('manual');
    }
  };
  return <div className="room-code-card">
    <span>{t('roomCode')}</span>
    <strong ref={codeText}>{code}</strong>
    <button type="button" onClick={() => copy()} aria-label={t('copyCode')} title={t('copyCode')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {status === 'copied' ? <path d="m4 12 5 5L20 6" /> : <>
          <rect x="8" y="8" width="12" height="13" rx="2" />
          <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2" />
        </>}
      </svg>
    </button>
    {origin !== null && <button type="button" className="invite-link" ref={linkButton}
      disabled={!invite} onClick={() => copy(true)}>
      {invite ? (zh ? '复制邀请链接' : 'Copy invite link') : (zh ? '查找内网地址…' : 'Finding LAN…')}
    </button>}
    {status === 'manualLink' && invite && <input className="manual-link" readOnly value={invite}
      aria-label={zh ? '手动复制邀请链接' : 'Copy invite link manually'}
      ref={manualLink} onFocus={event => event.target.select()}
      onKeyDown={event => { if (event.key === 'Escape') linkButton.current?.focus(); }}
      onBlur={() => setStatus(undefined)} />}
    <span role="status">{status === 'link' ? (zh ? '已复制链接，发给好友即可邀请' : 'Link copied. Send it to friends.')
      : status === 'copied' ? t('copied') : status === 'manual'
      ? (zh ? '长按或手动复制房间码' : 'Select and copy the code')
      : origin === null ? (zh ? '无法确定内网地址，请分享房间码' : 'LAN address unavailable. Share the code.') : null}</span>
  </div>;
}

function WaitingForHost() {
  const { language, t } = useI18n();
  const [index, setIndex] = useState(0);
  const zh = language === 'zh-CN';
  const tips = zh ? [
    '没有树牌时，可以把任意一张手牌背面朝上，免费种成树苗。',
    '抽牌时可以从牌库抽，也可以拿走林间空地的明牌。两张牌可以来自不同地方。',
    '要获得奖励，每张支付牌都要有匹配的树木符号。分栏牌任意一半匹配就行。',
    '第三张冬季牌出现时，游戏立即结束。别把想打的牌留到最后！',
  ] : [
    'No tree in hand? Plant any card face down as a sapling for free.',
    'Draw from the deck or take a face-up card from the clearing. You can choose a different source for each draw.',
    'For a bonus, every payment card must match the tree symbol. Either half of a split card counts.',
    'The game ends as soon as the third winter card appears. Play your best cards before then!',
  ];
  return <section className="waiting-state">
    <h2><span className="waiting-light" />{t('waitingHost')}</h2>
    <p>{t('waitingHostDesc')}</p>
    <div className="lobby-tip">
      <span className="lobby-avatar" aria-hidden="true" />
      <div aria-live="polite">
        <strong>{zh ? '林间小贴士' : 'Forest tips'} · {index + 1}/{tips.length}</strong>
        <p>{tips[index]}</p>
      </div>
      <button aria-label={zh ? '下一条提示' : 'Next tip'} onClick={() => setIndex((index + 1) % tips.length)}>
        <HudIcon name="back" />
      </button>
    </div>
  </section>;
}

export default function Lobby({ roomCode, players, isHost, playerId, ready, onStart, onOpenRules, onBackToGames }: LobbyProps) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const [startingPlayerId, setStartingPlayerId] = useState(playerId ?? '');
  const [includedDecks, setIncludedDecks] = useState<DeckType[]>(['basic']);
  const [origin, setOrigin] = useState<string | null>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    let active = true;
    inviteOrigin(controller.signal).catch(() => null).then(value => {
      if (active) setOrigin(value);
      window.clearTimeout(timer);
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [ready]);
  const first = players.find(player => player.id === startingPlayerId)
    ?? players.find(player => player.id === playerId) ?? players[0];
  const toggleExpansion = (deck: 'alpine' | 'edge') => {
    setIncludedDecks(current => current.includes(deck)
      ? current.filter(selected => selected !== deck)
      : [...current, deck]
    );
  };
  const start = () => {
    if (ready && first && players.length >= 2) onStart({ roomCode, startingPlayerId: first.id, includedDecks });
  };
  return <main className="lobby-room">
    <header className="lobby-hero">
      <nav>
        <button onClick={onBackToGames}><HudIcon name="back" />{t('backHome')}</button>
        <button onClick={onOpenRules}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14" /></svg>
          {t('rules')}
        </button>
      </nav>
      <div className="lobby-title">
        <div className="lobby-brand"><HudIcon name="forest" />Forest Shuffle</div>
        <h1>{t('gameLobby')}</h1>
        <RoomCode code={roomCode} origin={origin} />
      </div>
    </header>
    <div className="room-lobby-grid">
      <section className="player-list">
        <h2><HudIcon name="players" />{t('players')} <span className="player-count">{players.length} / 5</span></h2>
        <ul aria-live="polite">
          {players.map(player => (
            <li key={player.id}>
              <span className="lobby-avatar" aria-hidden="true" />
              <span className="player-name" title={player.name}>{player.name}</span>
              {player.id === playerId && <span className="you-badge">{t('you')}</span>}
              {player.isHost && <span className="host-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 5 4 4-7 4 7 5-4-2 11H5ZM6 21h12" /></svg>
                {t('host')}
              </span>}
            </li>
          ))}
        </ul>
        {players.length < 5 && <p className="invite-hint">
          {zh ? '还可邀请 ' + (5 - players.length) + ' 位好友，在首页输入房间码即可加入。'
            : players.length === 4 ? 'One seat left. Share the code to invite a friend.'
              : 'Share the code to invite up to ' + (5 - players.length) + ' more friends.'}
        </p>}
      </section>

      {isHost ? <section className="lobby-settings">
        <div className="setup-heading">
          <h2><HudIcon name="cards" />{t('gameSetup')}</h2>
          <label className="first-player" title={t('startingPlayer')}>
            <span>{zh ? '先手' : 'First player'}</span>
            <select id="starting-player" aria-label={zh ? '先手玩家' : 'First player'} value={first?.id ?? ''} onChange={event => setStartingPlayerId(event.target.value)}>
              {players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
            </select>
            <HudIcon name="hide" />
          </label>
        </div>
        <fieldset className="deck-picker" aria-label={t('playableDecks')}>
          {decks.map(({ id, title, description }) => (
            <label key={id} className={'deck-option deck-' + id}>
              <input type="checkbox" checked={includedDecks.includes(id)} disabled={id === 'basic'}
                onChange={() => id !== 'basic' && toggleExpansion(id)} />
              <span className="deck-art" aria-hidden="true" />
              <span className="deck-check" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10" /></svg>
              </span>
              <strong>{t(title)}</strong>
              <small>{id === 'basic' ? (zh ? '必选' : 'Required') : t(description)}</small>
            </label>
          ))}
        </fieldset>
        <div className="start-row">
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2" /></svg>
            {t('minutes')}
          </span>
          <button className="start-game-button" disabled={!ready || players.length < 2} onClick={start}>
            {players.length < 2 ? (zh ? '再邀请 1 位玩家即可开始' : 'Invite one more player') : zh ? '开始游戏 · ' + players.length + ' 人' : 'Start with ' + players.length + ' players'}
            {players.length >= 2 && <HudIcon name="back" />}
          </button>
        </div>
      </section> : <WaitingForHost />}
    </div>
  </main>;
}
