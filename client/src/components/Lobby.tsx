import { useRef, useState } from 'react';
import type { DeckType, Player } from '../../../shared/types';
import { useI18n } from '../i18n';
import './Lobby.css';
import GameIcon from './GameIcon';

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

export default function Lobby({ roomCode, players, isHost, playerId, ready, onStart, onOpenRules, onBackToGames }: LobbyProps) {
    const { language, t } = useI18n();
    const zh = language === 'zh-CN';
    const [startingPlayerId, setStartingPlayerId] = useState(playerId ?? '');
    const [includedDecks, setIncludedDecks] = useState<DeckType[]>(['basic']);
    const codeText = useRef<HTMLElement>(null);
    const [copyStatus, setCopyStatus] = useState<'copied' | 'manual'>();
    const selectedStartingPlayerId = players.some(player => player.id === startingPlayerId)
        ? startingPlayerId
        : players.some(player => player.id === playerId)
            ? playerId ?? ''
            : players[0]?.id ?? '';

    const toggleExpansion = (deck: 'alpine' | 'edge') => {
        setIncludedDecks(current => current.includes(deck)
            ? current.filter(selected => selected !== deck)
            : [...current, deck]
        );
    };

    const handleStartGame = () => {
        if (ready && players.length >= 2) onStart({ roomCode, startingPlayerId: selectedStartingPlayerId, includedDecks });
    };

    const copyRoomCode = async () => {
        try {
            if (!navigator.clipboard) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(roomCode);
            setCopyStatus('copied');
        } catch {
            // The Clipboard API is often unavailable on a local HTTP connection.
            const selection = window.getSelection();
            if (selection && codeText.current) selection.selectAllChildren(codeText.current);
            setCopyStatus('manual');
        }
        window.setTimeout(() => setCopyStatus(undefined), 3000);
    };

    return (
        <main className="lobby lobby-room">
            <header className="room-lobby-header">
                <div>
                    <p className="lobby-eyebrow">{t('forestGathering')}</p>
                    <h1>{t('gameLobby')}</h1>
                    <p>{t('lobbyIntro')}</p>
                </div>
                <div className="room-header-actions">
                    <button type="button" className="room-rules-button" onClick={onBackToGames}>
                        {t('backHome')}
                    </button>
                    <button type="button" className="room-rules-button" onClick={onOpenRules}>
                        <span aria-hidden="true">?</span> {t('rules')}
                    </button>
                    <div className="room-code-card">
                        <span>{t('roomCode')}</span>
                        <strong ref={codeText}>{roomCode}</strong>
                        <button type="button" onClick={copyRoomCode}>
                            {copyStatus === 'manual' ? (zh ? '长按或手动复制' : 'Copy manually') : copyStatus === 'copied' ? t('copied') : t('copyCode')}
                        </button>
                    </div>
                </div>
            </header>

            <div className="room-lobby-grid">
                <section className="lobby-section player-list">
                    <div className="lobby-section-heading">
                        <div>
                            <p className="lobby-eyebrow">{t('atTable')}</p>
                            <h2>{t('players')}</h2>
                        </div>
                        <span className="player-count">{players.length} / 5</span>
                    </div>
                    <ul>
                        {players.map((player) => (
                            <li key={player.id}>
                                <span className="player-avatar" aria-hidden="true">
                                    {player.name.trim().charAt(0).toUpperCase() || '?'}
                                </span>
                                <span className="player-name">{player.name}</span>
                                {player.isHost && <span className="host-badge">{t('host')}</span>}
                                {player.id === playerId && <span className="you-badge">{t('you')}</span>}
                            </li>
                        ))}
                    </ul>
                    {players.length < 5 && (
                        <p className="invite-hint">{t('invite', { code: roomCode, count: 5 - players.length })}</p>
                    )}
                </section>

                <section className="lobby-section lobby-settings">
                    {isHost ? (
                        <>
                        <div className="lobby-section-heading">
                            <div>
                                <p className="lobby-eyebrow">{t('hostControls')}</p>
                                <h2>{t('gameSetup')}</h2>
                            </div>
                        </div>
                        <label className="lobby-field" htmlFor="starting-player">
                            <span>{t('startingPlayer')}</span>
                            <select
                                id="starting-player"
                                value={selectedStartingPlayerId}
                                onChange={event => setStartingPlayerId(event.target.value)}
                            >
                                {players.map(player => (
                                    <option key={player.id} value={player.id}>{player.name}</option>
                                ))}
                            </select>
                        </label>
                        <fieldset className="deck-picker">
                            <legend>{t('playableDecks')}</legend>
                            <label className="deck-option always-on">
                                <input type="checkbox" checked disabled />
                                <GameIcon name="tree" />
                                <span><strong>{t('baseGame')}</strong><small>{t('baseDesc')}</small></span>
                            </label>
                            <label className="deck-option">
                                <input
                                    type="checkbox"
                                    checked={includedDecks.includes('alpine')}
                                    onChange={() => toggleExpansion('alpine')}
                                />
                                <GameIcon name="alps" />
                                <span><strong>{t('alpine')}</strong><small>{t('alpineDesc')}</small></span>
                            </label>
                            <label className="deck-option">
                                <input
                                    type="checkbox"
                                    checked={includedDecks.includes('edge')}
                                    onChange={() => toggleExpansion('edge')}
                                />
                                <GameIcon name="woodland-edge" />
                                <span><strong>{t('edge')}</strong><small>{t('edgeDesc')}</small></span>
                            </label>
                            <small className="deck-note">{t('deckNote')}</small>
                        </fieldset>
                        <button className="lobby-primary start-game-button" disabled={!ready || players.length < 2} onClick={handleStartGame}>
                            {players.length < 2 ? (zh ? '再邀请 1 位玩家即可开始' : 'Invite one more player to start') : t('startGame') + ' →'}
                        </button>
                        </>
                    ) : (
                        <div className="waiting-state">
                            <span className="waiting-rings" aria-hidden="true" />
                            <p className="lobby-eyebrow">{t('readyToGrow')}</p>
                            <h2>{t('waitingHost')}</h2>
                            <p>{t('waitingHostDesc')}</p>
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
