import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { socket } from '../services/socket';
import Card from './Card';
import { useForestStyle } from './forest/useForestStyle';
import CardForest from './forest/CardForest';
import { ArtSwitch, HandDock, HudHeader, HudIcon, ViewSwitch, type HandMode } from './forest/ForestHud';
import ForestView from './forest/ForestView';
import { slots, half, matchesSide, type Slot as ForestSlot } from './forest/composition';
import type {
    SerializedGameState,
    Player,
    EnhancedCard,
    PlacedTree,
    PendingAction,
    ScoreBreakdownItem
} from '../../../shared/types';
import { LanguageSwitcher, useI18n } from '../i18n';
import { translateCardTag, translateCardText, translateSpeciesName, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import TurnFeedback from './TurnFeedback';
import { bonusPayments, eligibleSpecies, standings, turnHint } from './turnFlow';
import { iconForDeck, iconForTreeSymbol } from './gameIconData';

interface SelectedPlacement {
    treeIndex: number;
    slot: ForestSlot;
}

interface GameProps {
    connected: boolean;
    gameState: SerializedGameState;
    playerId: string | undefined;
    roomCode: string;
    onOpenRules: () => void;
    onBackToGames: () => void;
}

export default function Game({ connected, gameState, playerId, roomCode, onOpenRules, onBackToGames }: GameProps) {
    const { language, t } = useI18n();
    const [selectedCardId, setSelectedCardId] = useState<number | null>(null);
    const [selectedSpeciesIndex, setSelectedSpeciesIndex] = useState<number>(0);
    const [selectedPlacement, setSelectedPlacement] = useState<SelectedPlacement | null>(null);
    const [costCardIds, setCostCardIds] = useState<number[]>([]);
    const [request, setRequest] = useState<SerializedGameState>();
    const [sapling, setSapling] = useState(false);
    const locked = request === gameState || !connected;
    const [clearingCardIds, setClearingCardIds] = useState<number[]>([]);
    const [mode, setMode] = useState<HandMode>('fan');
    const playersMenu = useRef<HTMLDetailsElement>(null);
    const zh = language === 'zh-CN';
    const [painted, setPainted] = useForestStyle();
    const [flat, setFlat] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const [clearingOpen, setClearingOpen] = useState<boolean>();
    const [caveOpen, setCaveOpen] = useState(false);
    const [viewedForestPlayerId, setViewedForestPlayerId] = useState(playerId);

    const myPlayer = gameState.players.find((p: Player) => p.id === playerId);
    const scoreBreakdown = gameState.myScoreBreakdown;
    const viewedForestPlayer = gameState.players.find((p: Player) => p.id === viewedForestPlayerId) ?? myPlayer;
    const isViewingMyForest = viewedForestPlayer?.id === playerId;

    // Calculate active player
    const activePlayer = gameState.players[gameState.activePlayerIndex];
    const isMyTurn = activePlayer?.id === playerId;

    const selectedCard = myPlayer?.hand.find((c: EnhancedCard) => c.cardId === selectedCardId);
    useEffect(() => {
        // A rejected play keeps the selected card, location and payment editable.
        const unlock = () => setRequest(undefined);
        socket.on('error', unlock);
        socket.on('disconnect', unlock);
        return () => {
            socket.off('error', unlock);
            socket.off('disconnect', unlock);
        };
    }, []);
    const send = (event: 'draw_card' | 'resolve_pending_action' | 'play_card' | 'play_pending_card' | 'play_pending_paid_card', payload: object) => {
        if (locked || !socket.connected || !isMyTurn) return;
        setRequest(gameState);
        socket.emit(event, payload);
    };
    const pendingAction = gameState.pendingAction;
    const myPendingAction = pendingAction?.playerId === playerId ? pendingAction : undefined;
    const clearingPendingAction = myPendingAction?.kind === 'selectClearingCards' ? myPendingAction : undefined;
    const freePlayPendingAction = myPendingAction?.kind === 'playFreeCard' ? myPendingAction : undefined;
    const paidPlayPendingAction = myPendingAction?.kind === 'playPaidCards' ? myPendingAction : undefined;
    const handExchangePendingAction = myPendingAction?.kind === 'exchangeHandForDeck' ? myPendingAction : undefined;
    const saplingPendingAction = myPendingAction?.kind === 'playSaplings' ? myPendingAction : undefined;
    const handSelectionPendingAction = handExchangePendingAction ?? saplingPendingAction;
    const takeAllPendingAction = myPendingAction?.kind === 'takeAllMatching' ? myPendingAction : undefined;
    const triggeredDrawAction = myPendingAction?.kind === 'triggeredDraws' ? myPendingAction : undefined;
    const cardChoiceAction = myPendingAction?.kind === 'chooseCardEffectAndBonus' ? myPendingAction : undefined;
    const mulliganAction = myPendingAction?.kind === 'initialMulligan' ? myPendingAction : undefined;
    const drawSourceAction = myPendingAction?.kind === 'chooseDrawSource' ? myPendingAction : undefined;
    // Required selections temporarily reveal their cards without changing the player's layout.
    const requireHand = Boolean(handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || mulliganAction);
    const cave = caveOpen && !clearingPendingAction && !requireHand && !drawSourceAction;
    const clearing = !cave && (Boolean(clearingPendingAction) || (clearingOpen ?? gameState.clearing.length > 0));
    const visibleMode = cave || (requireHand && mode === 'hidden') ? 'fan' : mode;
    const openHand = (next: HandMode) => {
        setCaveOpen(false);
        setMode(next);
    };
    const deckLabel = (deck: string) => deck === 'edge' ? t('edge') : deck === 'alpine' ? t('alpine') : t('baseGame');
    const speciesName = (name: string | undefined) => language === 'zh-CN' && name ? translateSpeciesName(name) : name ?? '';
    const abilityText = (text: string, kind: 'effect' | 'bonus') => language === 'zh-CN' ? translateCardText(text, kind) : text;

    const scoreItemTitle = (item: ScoreBreakdownItem) => {
        if (item.kind === 'butterflySet') return t('butterflySet', { number: item.setNumber });
        if (item.kind === 'cave') return language === 'zh-CN' ? '洞穴' : 'Cave';
        return speciesName(item.speciesName);
    };

    const scoreItemDetail = (item: ScoreBreakdownItem) => {
        switch (item.kind) {
            case 'butterflySet':
                return `${t('differentButterflies', { count: item.speciesNames.length })} · ${item.speciesNames.map(speciesName).join(language === 'zh-CN' ? '、' : ', ')}`;
            case 'cards': return t('scoringCards', { count: item.count });
            case 'collection': return t('collectionCards', { count: item.count });
            case 'cave': return t('caveCards', { count: item.count });
        }
    };

    const pendingPrompt = (action: PendingAction) => {
        if (action.kind === 'chooseDrawSource') {
            if (!gameState.clearing.length) return zh ? '空地没有牌，请从牌库抽取' : 'The clearing is empty. Draw from the deck.';
            return t('chooseTurnAction');
        }
        if (language === 'en') return action.prompt;
        switch (action.kind) {
            case 'initialMulligan': return '起始手牌中没有树，是否重抽？';
            case 'selectClearingCards': return '从林间空地选择卡牌';
            case 'playFreeCard':
                if (action.eligibleSpecies) return '免费打出' + speciesName(action.eligibleSpecies);
                if (action.eligibleTag) return '免费打出带「' + translateCardTag(action.eligibleTag) + '」符号的牌';
                return '免费打出一张符合条件的卡牌';
            case 'playPaidCards': return '打出任意数量的卡牌';
            case 'exchangeHandForDeck': return '将手牌放入洞穴并抽取等量卡牌';
            case 'playSaplings': return '将任意数量的手牌作为树苗打出';
            case 'takeAllMatching': return '拿取所有符合条件的林间空地卡牌';
            case 'triggeredDraws': return '选择永久效果的抽牌结算顺序';
            case 'chooseCardEffectAndBonus': return '选择要使用的卡牌能力';
            case 'continueCardBonus': return '继续结算卡牌奖励';
        }
    };

    const resetCardSelection = () => {
        setSelectedCardId(null);
        setSelectedSpeciesIndex(0);
        setSelectedPlacement(null);
        setCostCardIds([]);
        setSapling(false);
    };

    // Only clear the draft after the server accepts the action. Rejections unlock the same choices.
    if ((request && request !== gameState) || (selectedCardId !== null && (!selectedCard || !isMyTurn))) {
        setRequest(undefined);
        resetCardSelection();
        setClearingCardIds([]);
    }

    const stepBack = () => {
        if (sapling) setSapling(false);
        else if (costCardIds.length) setCostCardIds(ids => ids.slice(0, -1));
        else if (selectedPlacement) {
            setSelectedPlacement(null);
            setSelectedSpeciesIndex(0);
        } else resetCardSelection();
    };
    const escape = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || locked ||
            document.querySelector('.rules-overlay, .grove-map, .species-info, .card-table[data-overview=true], .card-table[data-focus=true]')) return;
        if (cave) setCaveOpen(false);
        else if (!isViewingMyForest) setViewedForestPlayerId(playerId);
        else if (selectedCard) stepBack();
    });
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => escape(event);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const handleCardClick = (card: EnhancedCard) => {
        if (!isMyTurn || locked) return;
        if (handSelectionPendingAction) {
            setCostCardIds(current => current.includes(card.cardId)
                ? current.filter(cardId => cardId !== card.cardId)
                : [...current, card.cardId]
            );
            return;
        }
        if (myPendingAction && !freePlayPendingAction && !paidPlayPendingAction) return;

        if (selectedCardId === card.cardId) {
            resetCardSelection();
        } else if (selectedCardId !== null && costCardIds.includes(card.cardId)) {
            // Remove from cost
            setCostCardIds(prev => prev.filter(id => id !== card.cardId));
        } else if (selectedCard && !canSwitchCard) {
            if (!sapling && !hasEnoughPayment) setCostCardIds(prev => [...prev, card.cardId]);
        } else {
            // Until a slot is chosen, another card replaces the preview without paying.
            setViewedForestPlayerId(playerId);
            setSelectedCardId(card.cardId);
            setSelectedSpeciesIndex(0);
            setSelectedPlacement(null);
            setCostCardIds([]);
        }
    };

    const handleStartDraw = (source: 'deck' | 'clearing', cardId?: number) => {
        send('draw_card', { roomCode, source, cardId });
        setClearingCardIds([]);
    };

    const handleClearingCardClick = (cardId: number) => {
        if (!isMyTurn || selectedCardId !== null) return;
        if (drawSourceAction) {
            handleDrawSource('clearing', cardId);
            return;
        }
        if (!gameState.pendingAction) {
            handleStartDraw('clearing', cardId);
            return;
        }
        if (!clearingPendingAction) return;
        if (clearingPendingAction.count === 1) {
            send('resolve_pending_action', { roomCode, cardIds: [cardId] });
            return;
        }
        const selectionLimit = clearingPendingAction.count;
        setClearingCardIds(current => current.includes(cardId)
            ? current.filter(id => id !== cardId)
            : current.length < selectionLimit ? [...current, cardId] : current
        );
    };

    const handlePendingAction = (decline: boolean) => {
        if (!myPendingAction || !playerId) return;
        send('resolve_pending_action', {
            roomCode,
            cardIds: decline ? [] : handSelectionPendingAction ? costCardIds : clearingCardIds,
            decline
        });
    };

    const handleTriggeredDraw = (choiceId?: string) => {
        if (!triggeredDrawAction || !playerId) return;
        send('resolve_pending_action', {
            roomCode,
            choiceId,
            decline: choiceId === undefined
        });
    };

    const handleDrawSource = (choiceId: 'deck' | 'clearing', cardId?: number) => {
        if (!drawSourceAction || !playerId) return;
        send('resolve_pending_action', {
            roomCode,
            choiceId,
            cardIds: choiceId === 'clearing' ? [cardId ?? clearingCardIds[0]].filter((id): id is number => id !== undefined) : []
        });
        setClearingCardIds([]);
        setCaveOpen(false);
    };

    const handleCardChoices = (useEffect: boolean, useBonus: boolean) => {
        if (!cardChoiceAction || !playerId) return;
        send('resolve_pending_action', {
            roomCode,
            useEffect,
            useBonus
        });
    };

    const handleSelectPlacement = (treeIndex: number, slot: ForestSlot) => {
        if (!selectedCard || locked || sapling) return;
        setCaveOpen(false);
        const speciesIndex = half(slot);
        if (speciesIndex !== selectedSpeciesIndex) setCostCardIds([]);
        setSelectedSpeciesIndex(speciesIndex);
        setSelectedPlacement({ treeIndex, slot });
    };

    const handlePlayCard = () => {
        const asSapling = sapling;
        if (selectedCardId === null || !selectedCard || locked || !socket.connected) return;

        const targetTreeIndex = asSapling ? undefined : selectedPlacement?.treeIndex;
        const targetSlot = asSapling ? undefined : selectedPlacement?.slot;
        if (selectedCard.isSplitCard && !asSapling && (targetTreeIndex === undefined || !targetSlot)) {
            return;
        }

        const speciesIndex = targetSlot ? half(targetSlot) : selectedSpeciesIndex;
        const requiredCost = asSapling || freePlayPendingAction
            ? 0
            : selectedCard.species[speciesIndex]?.speciesData.cost || 0;
        if (!asSapling && costCardIds.length !== requiredCost) return;

        const playEvent = freePlayPendingAction
            ? 'play_pending_card'
            : paidPlayPendingAction ? 'play_pending_paid_card' : 'play_card';
        send(playEvent, {
            roomCode,
            cardId: selectedCardId,
            costCardIds: freePlayPendingAction || asSapling ? [] : costCardIds,
            speciesIndex,
            targetTreeIndex,
            targetSlot,
            asSapling
        });
    };

    const canPlaceInSlot = (tree: PlacedTree, slot: ForestSlot) => {
        if (!selectedCard) return false;
        if (!matchesSide(selectedCard, slot)) return false;
        const speciesIndex = half(slot);
        const species = selectedCard.species[speciesIndex];
        if (freePlayPendingAction && !eligibleSpecies(species, freePlayPendingAction)) return false;
        const existingCards = tree[slot] ?? [];
        if (species.speciesData.name === 'Cuckoo') {
            const existingSpecies = existingCards.map(placedCard =>
                placedCard.card.species[placedCard.speciesIndex]
            );
            return slot === 'top' && existingCards.length === 1 &&
                existingSpecies[0]?.speciesData.tags.includes('Bird') === true;
        }
        if (existingCards.length === 0) return true;
        const existingSpecies = existingCards.map(placedCard =>
            placedCard.card.species[placedCard.speciesIndex]
        );
        const playedViaEffect = Boolean(freePlayPendingAction || paidPlayPendingAction);

        if (species.speciesData.name === 'European Hare') {
            return existingSpecies.every(existing => existing?.speciesData.name === 'European Hare') &&
                (playedViaEffect || existingCards.some(existing =>
                    existing.playedTurn === undefined || existing.playedTurn < gameState.turnNumber
                ));
        }
        if (species.speciesData.name === 'Common Toad') {
            return existingCards.length === 1 &&
                existingSpecies[0]?.speciesData.name === 'Common Toad' &&
                (existingCards[0].playedTurn === undefined || existingCards[0].playedTurn < gameState.turnNumber);
        }
        const hasStingingNettle = (['top', 'bottom', 'left', 'right'] as ForestSlot[]).some(treeSlot =>
            (tree[treeSlot] ?? []).some(placedCard =>
                placedCard.card.species[placedCard.speciesIndex]?.speciesData.name === 'Stinging Nettle'
            )
        );
        return species.speciesData.tags.includes('Butterfly') && hasStingingNettle &&
            existingSpecies.every(existing => existing?.speciesData.tags.includes('Butterfly'));
    };

    const selectedCost = selectedCard
        ? selectedCard.species[selectedSpeciesIndex]?.speciesData.cost ?? 0
        : 0;
    const effectiveCost = freePlayPendingAction ? 0 : selectedCost;
    const hasEnoughPayment = costCardIds.length >= effectiveCost;
    const selectedName = selectedCard
        ? speciesName(selectedCard.species[selectedSpeciesIndex]?.name)
        : '';
    const canClickClearing = !locked && isMyTurn && selectedCardId === null && Boolean(
        drawSourceAction || clearingPendingAction || (!pendingAction && myPlayer && myPlayer.hand.length < 10)
    );
    const canClickHand = !locked && isMyTurn && Boolean(
        handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || !gameState.pendingAction
    );

    if (!myPlayer) return <div>{language === 'zh-CN' ? '错误：游戏状态中找不到该玩家' : 'Error: Player not found in game state'}</div>;

    const scoreDetails = <>
        <div className="score-breakdown-list">
            {!scoreBreakdown && <p className="score-breakdown-unavailable">{t('breakdownUnavailable')}</p>}
            {scoreBreakdown?.items.map((item, index) => (
                <div className={`score-breakdown-item ${item.points === 0 ? 'zero' : ''}`} key={`${item.kind}-${item.kind === 'butterflySet' ? item.setNumber : item.kind === 'cave' ? 'cave' : item.speciesName}-${index}`}>
                    <span>
                        <strong>{scoreItemTitle(item)}</strong>
                        <small>{scoreItemDetail(item)}</small>
                    </span>
                    <b>{item.points > 0 ? '+' : ''}{item.points}</b>
                </div>
            ))}
        </div>
        <div className="score-breakdown-total">
            <span>{t('totalScore')}</span>
            <strong>{scoreBreakdown?.total ?? gameState.myScore}</strong>
        </div>
    </>;

    if (gameState.gameEnded) {
        const results = standings(gameState.players, gameState.finalScores);
        return <main className="game-over">
            <p>{zh ? '房间' : 'Room'} · {roomCode} · {t('winterCount', { count: gameState.winterCardsDrawn })}</p>
            <h1>{t('gameOver')}</h1>
            <ol className="final-scores" aria-label={zh ? '最终排名' : 'Final standings'}>
                {results.map(({ player, rank, score }) => (
                    <li key={player.id} data-first={rank === 1}>
                        <b>#{rank}</b><span>{player.name} {player.id === playerId && '(' + t('you') + ')'}</span>
                        <strong>{t('pointCount', { count: score })}</strong>
                    </li>
                ))}
            </ol>
            <details className="result-detail">
                <summary>{t('myScore')} · {t('scoreBreakdown')}</summary>
                {scoreDetails}
            </details>
            <button className="account-primary" onClick={onBackToGames}>{t('backHome')}</button>
            <button className="account-link" onClick={onOpenRules}>{t('viewRules')}</button>
        </main>;
    }

    const Board = flat || unavailable ? CardForest : ForestView;
    const showPlacement = selectedCard?.isSplitCard && !selectedPlacement;
    const insufficient = effectiveCost > myPlayer.hand.length - 1;
    const symbol = selectedCard?.species[selectedSpeciesIndex]?.treeSymbol;
    const matching = selectedCard && !showPlacement && !sapling && !freePlayPendingAction && !insufficient
        ? bonusPayments(myPlayer.hand, selectedCard, selectedSpeciesIndex) : undefined;
    const bonusPossible = matching && matching.length >= effectiveCost && costCardIds.every(id => matching.includes(id));
    const hasSpot = showPlacement && myPlayer.forest.some(tree => slots.some(slot => canPlaceInSlot(tree, slot)));
    const canConfirm = !locked && hasEnoughPayment && !showPlacement && isViewingMyForest;
    const playLabel = freePlayPendingAction ? t('playFree', { name: selectedName })
        : selectedCard?.orientation === 'Tree' ? t('plantPay', { name: selectedName, cost: effectiveCost })
        : t('playPay', { name: selectedName, cost: effectiveCost });
    const canSwitchCard = !sapling && (showPlacement || insufficient || (!selectedPlacement && effectiveCost === 0));
    const canPick = (card: EnhancedCard) => {
        if (selectedCard && !canSwitchCard) return card === selectedCard ||
            (!sapling && (costCardIds.includes(card.cardId) || !hasEnoughPayment));
        return !freePlayPendingAction || card.species.some(side => eligibleSpecies(side, freePlayPendingAction));
    };
    const freeChoice = freePlayPendingAction && myPlayer.hand.some(canPick);
    const idle = isMyTurn && !selectedCard && !pendingAction && isViewingMyForest && !cave;
    const showActions = idle || !isViewingMyForest || (isMyTurn && (selectedCard || pendingAction));
    const actions = showActions && <>
        {idle && <span className="turn-hint">
            <HudIcon name={myPlayer.hand.length === 10 ? 'fan' : 'cards'} />
            {turnHint(myPlayer.hand.length, gameState.clearing.length, zh)}
        </span>}
        {!isViewingMyForest && <>
            <strong>{t('playerForest', { name: viewedForestPlayer?.name ?? '' })}</strong>
            <button className="action-btn primary" onClick={() => setViewedForestPlayerId(playerId)}>{t('myForestTab')}</button>
        </>}
        {isMyTurn && mulliganAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(mulliganAction)}</strong>
                <span>{t('currentSixRemoved')}</span>
                <button className="action-btn primary" onClick={() => handlePendingAction(false)}>
                    {t('replacementHand')}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('keepHand')}
                </button>
            </div>
        )}
        {isMyTurn && drawSourceAction && (
            <div className="pending-action">
                <div className="draw-step">
                    <span className="step-count">{drawSourceAction.canCancel ? '1/' + drawSourceAction.remaining : '2/2'}</span>
                    <strong>{pendingPrompt(drawSourceAction)}</strong>
                </div>
                {!clearing && gameState.clearing.length > 0 && (
                    <button className="action-btn" onClick={() => setClearingOpen(true)}>
                        {zh ? '展开空地' : 'Show clearing'}
                    </button>
                )}
                {drawSourceAction.canCancel && (
                    <button className="action-btn" onClick={() => handlePendingAction(true)}>
                        {t('backTurn')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && clearingPendingAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(clearingPendingAction)}</strong>
                <span className="step-count">{clearingCardIds.length}/{clearingPendingAction.count}</span>
                <span>{clearingPendingAction.destination === 'cave' ? (zh ? '移入洞穴' : 'To cave') : (zh ? '加入手牌' : 'To hand')}</span>
                {clearingPendingAction.count > 1 && <button
                    className="action-btn primary"
                    disabled={clearingCardIds.length !== clearingPendingAction.count}
                    onClick={() => handlePendingAction(false)}
                >
                    {t('confirmSelection')}
                </button>}
                {clearingPendingAction.optional && (
                    <button className="action-btn" onClick={() => handlePendingAction(true)}>
                        {t('decline')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && freePlayPendingAction && !selectedCard && (
            <div className="pending-action">
                <strong>{pendingPrompt(freePlayPendingAction)}</strong>
                <span>{freeChoice ? t('selectEligible') : (zh ? '没有符合条件的手牌' : 'No matching cards in hand')}</span>
                {freePlayPendingAction.optional && (
                    <button className={freeChoice ? 'action-btn' : 'action-btn primary'} onClick={() => handlePendingAction(true)}>
                        {!freeChoice || freePlayPendingAction.repeatable ? t('done') : t('decline')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && paidPlayPendingAction && !selectedCard && (
            <div className="pending-action">
                <strong>{pendingPrompt(paidPlayPendingAction)}</strong>
                <span>{t('paidPlayHelp')}</span>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('done')}
                </button>
            </div>
        )}
        {isMyTurn && handExchangePendingAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(handExchangePendingAction)}</strong>
                <span>{t('selectedHandCards', { count: costCardIds.length })}</span>
                <button className="action-btn primary" onClick={() => handlePendingAction(false)}>
                    {t('exchangeSelected')}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('decline')}
                </button>
            </div>
        )}
        {isMyTurn && saplingPendingAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(saplingPendingAction)}</strong>
                <span>{t('selectedHandCards', { count: costCardIds.length })}</span>
                <button className="action-btn primary" onClick={() => handlePendingAction(false)}>
                    {t('playSaplings')}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('decline')}
                </button>
            </div>
        )}
        {isMyTurn && takeAllPendingAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(takeAllPendingAction)}</strong>
                <span>{myPlayer.hand.length + takeAllPendingAction.count > 10
                    ? (zh ? '超过 10 张手牌上限' : 'Exceeds the 10-card hand limit') : t('matchingMove')}</span>
                <button
                    className="action-btn primary"
                    disabled={myPlayer.hand.length + takeAllPendingAction.count > 10}
                    onClick={() => handlePendingAction(false)}
                >
                    {t('takeMatching')}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('decline')}
                </button>
            </div>
        )}
        {isMyTurn && triggeredDrawAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(triggeredDrawAction)}</strong>
                <span>{t('triggerOrder')}</span>
                {triggeredDrawAction.triggers.map(trigger => (
                    <button
                        key={trigger.id}
                        className="action-btn primary"
                        onClick={() => handleTriggeredDraw(trigger.id)}
                    >
                        {t('drawFor', { name: speciesName(trigger.sourceName) })}
                    </button>
                ))}
                <button className="action-btn" onClick={() => handleTriggeredDraw()}>
                    {t('finishTriggers')}
                </button>
            </div>
        )}
        {isMyTurn && cardChoiceAction && (
            <div className="pending-action">
                <strong>{t('chooseAbilities', { name: speciesName(cardChoiceAction.cardName) })}</strong>
                {cardChoiceAction.effectText && <span>{t('effect')}: {abilityText(cardChoiceAction.effectText, 'effect')}</span>}
                {cardChoiceAction.bonusText && <span>{t('bonus')}: {abilityText(cardChoiceAction.bonusText, 'bonus')}</span>}
                {cardChoiceAction.effectText && cardChoiceAction.bonusText && (
                    <button className="action-btn primary" onClick={() => handleCardChoices(true, true)}>
                        {t('useBoth')}
                    </button>
                )}
                {cardChoiceAction.effectText && (
                    <button className={cardChoiceAction.bonusText ? 'action-btn' : 'action-btn primary'} onClick={() => handleCardChoices(true, false)}>
                        {t('useEffectOnly')}
                    </button>
                )}
                {cardChoiceAction.bonusText && (
                    <button className={cardChoiceAction.effectText ? 'action-btn' : 'action-btn primary'} onClick={() => handleCardChoices(false, true)}>
                        {t('useBonusOnly')}
                    </button>
                )}
                <button className="action-btn" onClick={() => handleCardChoices(false, false)}>
                    {t('useNeither')}
                </button>
            </div>
        )}

        {isMyTurn && pendingAction && !myPendingAction && <span>{t('waitingPending')}</span>}
        {isMyTurn && selectedCard && isViewingMyForest && (sapling ? <>
            <strong>{zh ? '背面朝上种下，免付费用且不触发能力' : 'Plant face down for free, without abilities'}</strong>
            <button className="action-btn primary" onClick={handlePlayCard}>{zh ? '确认种树苗' : 'Plant sapling'}</button>
            <button className="action-btn" onClick={stepBack}>{zh ? '返回' : 'Back'}</button>
        </> : <>
            {showPlacement ? <strong>{hasSpot
                ? (zh ? '选择高亮位置，确定要打出的物种' : 'Pick a highlighted spot to choose a species')
                : !myPlayer.forest.length ? (zh ? '需要先种树才能放置物种' : 'Plant a tree before placing a species')
                    : (zh ? '森林中没有适合这张牌的位置' : 'No matching spot in your forest')}</strong>
                : <>
                    <div className="hud-price">
                        <strong>{selectedName}{selectedPlacement && ' · #' + (selectedPlacement.treeIndex + 1)}</strong>
                        {effectiveCost > 0 && <span>
                            {insufficient ? (zh ? '其他手牌不足，无法支付' : 'Not enough other cards to pay')
                                : hasEnoughPayment ? (zh ? '已选齐支付牌' : 'Payment ready') : (zh ? '选择其他手牌支付' : 'Select other cards to pay')}
                            {' · '}{costCardIds.length}/{effectiveCost}
                        </span>}
                        {matching && symbol && <span className="payment-bonus">
                            <GameIcon name={iconForTreeSymbol(symbol)} />
                            {bonusPossible ? hasEnoughPayment ? (zh ? '可使用奖励' : 'Bonus available')
                                : zh ? '全部用' + translateTreeSymbol(symbol) + '支付可获奖励' : 'Pay with ' + symbol + ' for bonus'
                                : zh ? '本次支付无奖励' : 'No bonus with this payment'}
                        </span>}
                    </div>
                    <button className="action-btn primary" disabled={!canConfirm} onClick={handlePlayCard}>{playLabel}</button>
                </>}
            {(selectedPlacement || costCardIds.length > 0) && <button className="action-btn" onClick={stepBack}>
                <HudIcon name="back" />{zh ? '上一步' : 'Back'}
            </button>}
            {!pendingAction && <button className="action-btn" onClick={() => setSapling(true)}>{t('playSapling')}</button>}
            <button className="action-btn subtle" onClick={resetCardSelection}>{t('cancelPlay')}</button>
        </>)}
    </>;

    const clearingLabel = zh ? '林间空地' : 'Clearing';
    const toggleClearing = () => {
        setCaveOpen(false);
        setClearingOpen(!clearing);
    };
    const publicCards = clearing && (
        <section className="clearing-area hud-clearing" id="clearing" aria-label={clearingLabel}>
            <button className="clearing-label" disabled={Boolean(clearingPendingAction)}
                aria-label={zh ? '收起林间空地' : 'Collapse clearing'} onClick={toggleClearing}>
                <HudIcon name="clearing" />
                <span>{clearingLabel}</span>
                {!clearingPendingAction && <HudIcon name="hide" />}
            </button>
            <div className="clearing-list" role="group"
                aria-label={canClickClearing && !clearingPendingAction ? t('clickClearingToTake') : clearingLabel}>
                {!gameState.clearing.length && <span>{t('empty')}</span>}
                {gameState.clearing.map(item => <Card key={item.cardId} card={item} preview
                    isCostSelected={clearingPendingAction && clearingPendingAction.count > 1 ? clearingCardIds.includes(item.cardId) : undefined}
                    onClick={canClickClearing ? () => handleClearingCardClick(item.cardId) : undefined} />)}
            </div>
        </section>
    );
    const drawer = cave ? (
        <section className="my-cave hud-drawer">
            <header>
                <strong>{t('myCave', { count: myPlayer.cave.length })}</strong>
                <button aria-label={t('closeDetails')} onClick={() => setCaveOpen(false)}>×</button>
            </header>
            <div className="hud-drawer-list">
                {!myPlayer.cave.length && <span>{t('empty')}</span>}
                {myPlayer.cave.map(item => <Card key={item.cardId} card={item} preview />)}
            </div>
        </section>
    ) : undefined;
    const lockDrawer = Boolean(clearingPendingAction || requireHand || drawSourceAction || locked);
    const drawLabel = drawSourceAction ? t('takeDeckNow') : t('drawDeck');
    const controls = <>
        <button className="hud-accent hud-draw" aria-label={drawLabel}
            title={t('deckCount', { count: gameState.deckCount })}
            onClick={() => drawSourceAction ? handleDrawSource('deck') : handleStartDraw('deck')}
            disabled={locked || !isMyTurn || myPlayer.hand.length >= 10 || Boolean(selectedCard || (pendingAction && !drawSourceAction))}>
            <HudIcon name="cards" /><span>{zh ? '抽牌' : 'Draw'}</span> {gameState.deckCount}
        </button>
        <button className="hud-public-toggle" disabled={Boolean(clearingPendingAction)}
            aria-expanded={clearing} aria-controls={clearing ? 'clearing' : undefined} aria-label={clearingLabel}
            onClick={toggleClearing}>
            <HudIcon name="clearing" /><span className="hud-wide">{clearingLabel}</span>
            {zh && <span className="hud-short">空地</span>} {gameState.clearing.length}
            <HudIcon name="hide" />
        </button>
        <button disabled={lockDrawer} aria-pressed={cave}
            aria-label={t('myCave', { count: myPlayer.cave.length })} onClick={() => setCaveOpen(!caveOpen)}>
            <HudIcon name="cave" /><span className="hud-wide">{zh ? '洞穴' : 'Cave'}</span> {myPlayer.cave.length}
        </button>
    </>;

    return <main className="game-board forest-play forest-hud" data-hand={visibleMode}>
        <HudHeader>
            <div className="hud-cluster">
                <span role="status" key={activePlayer?.id} className={'hud-turn' + (isMyTurn ? ' active' : '')}>
                    {isMyTurn ? zh ? '轮到你' : 'Your turn' : t('waitingFor', { name: activePlayer?.name ?? '' })}
                </span>
                <details name="hud" className="score-panel">
                    <summary className="live-score" aria-label={t('currentScore', { score: gameState.myScore })}>
                        <GameIcon name="points" />
                        <span className="hud-wide">{t('myScore')}</span>
                        <strong>{gameState.myScore}</strong>
                        <span className="score-expand" aria-hidden="true">⌄</span>
                    </summary>
                    <div className="score-breakdown">
                        <h3>{t('scoreBreakdown')}</h3>
                        {scoreDetails}
                    </div>
                </details>

                <span className="hud-winter" title={t('winterCount', { count: gameState.winterCardsDrawn })}>
                    <HudIcon name="winter" />{gameState.winterCardsDrawn}/3
                </span>
            </div>
            <div className="hud-cluster">
                <details name="hud" className="hud-players" ref={playersMenu}>
                    <summary aria-label={t('chooseForest')}>
                        <HudIcon name="players" /><span className="hud-wide">{t('opponents')}</span>
                    </summary>
                    <div className="hud-popover" aria-label={t('chooseForest')}>
                        {gameState.players.map(player => (
                            <button key={player.id} aria-pressed={viewedForestPlayer?.id === player.id}
                                onClick={() => {
                                    setViewedForestPlayerId(player.id);
                                    playersMenu.current?.removeAttribute('open');
                                }}>
                                <strong>{player.id === playerId ? t('myForestTab') : player.name}</strong>
                                <small>
                                    {t('handCount', { count: player.handCount ?? player.hand.length })} · {t('forestCount', { count: player.forest.length })} · {t('caveCount', { count: player.caveCount ?? player.cave.length })}
                                </small>
                            </button>
                        ))}
                    </div>
                </details>
                <ViewSwitch flat={flat} failed={unavailable} toggle={() => setFlat(!flat)} />
                <details name="hud" className="hud-menu">
                    <summary aria-label={zh ? '游戏菜单' : 'Game menu'}><HudIcon name="menu" /></summary>
                    <div className="hud-popover">
                        <strong>{zh ? '房间' : 'Room'} · {roomCode}</strong>
                        {gameState.includedDecks.map(deck => (
                            <span key={deck}><GameIcon name={iconForDeck(deck)} /> {deckLabel(deck)}</span>
                        ))}
                        <LanguageSwitcher />
                        {!flat && !unavailable && <ArtSwitch painted={painted} choose={setPainted} />}
                        <button onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); onOpenRules(); }}>{t('rules')}</button>
                        <button onClick={onBackToGames}>{t('backHome')}</button>
                    </div>
                </details>
            </div>
        </HudHeader>
        <TurnFeedback state={gameState} playerId={myPlayer.id} />
        <section className="hud-scene">
            <Board painted={painted} key={viewedForestPlayer?.id} forest={viewedForestPlayer?.forest ?? []}
                selected={isViewingMyForest && !sapling ? selectedCard : undefined}
                placement={isViewingMyForest ? selectedPlacement : undefined}
                available={(tree, side) => !sapling && isViewingMyForest && canPlaceInSlot(tree, side)} onPlace={handleSelectPlacement}
                onPlant={canConfirm && !sapling ? handlePlayCard : undefined}
                free={Boolean(freePlayPendingAction)} readOnly={!isViewingMyForest || !isMyTurn}
                onFailed={() => setUnavailable(true)} />
        </section>
        <HandDock cards={myPlayer.hand} selected={selectedCard} payments={sapling ? [] : costCardIds} busy={locked} canPick={canPick}
            matches={bonusPossible && !hasEnoughPayment ? matching : undefined}
            speciesIndex={showPlacement || sapling ? undefined : selectedSpeciesIndex}
            onPick={canClickHand ? handleCardClick : undefined} mode={visibleMode} onMode={openHand}
            actions={actions} controls={controls}
            trays={{ clearing: publicCards, cave: drawer, requireHand }} />
    </main>;
}
