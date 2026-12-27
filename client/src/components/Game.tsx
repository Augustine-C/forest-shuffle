import { useEffect, useEffectEvent, useState } from 'react';
import { socket } from '../services/socket';
import Card from './Card';
import FieldPanel from './FieldPanel';
import CardDetails from './CardDetails';
import { CardHelp } from './cardHelp';
import AbilityChoice from './AbilityChoice';
import { getCardArtwork } from './cardArtwork';
import { useForestStyle } from './forest/useForestStyle';
import ForestBoard from './forest/ForestBoard';
import { ArtSwitch, HandDock, HudHeader, HudIcon, ViewSwitch, type HandMode } from './forest/ForestHud';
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
import { translateCardTag, translateSpeciesName, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import TurnFeedback, { Journal } from './TurnFeedback';
import type { TurnEvent, TurnPayload } from '../../../server/src/game/lessons';
import type { LessonControls } from './ForestLessons';
import type { RulesContext } from './RulesPage';
import WinterResults from './WinterResults';
import { bonusPayments, eligibleSpecies, turnHint } from './turnFlow';
import { iconForDeck, iconForTreeSymbol } from './gameIconData';

interface SelectedPlacement {
    treeIndex: number;
    slot: ForestSlot;
}

interface GameProps {
    lesson?: LessonControls;
    connected: boolean;
    gameState: SerializedGameState;
    playerId: string | undefined;
    roomCode: string;
    onOpenRules: (context: RulesContext) => void;
    onBackToGames: () => void;
    onRematch: () => void;
}

export default function Game({ lesson, connected, gameState, playerId, roomCode, onOpenRules, onBackToGames, onRematch }: GameProps) {
    const { language, t } = useI18n();
    const [selectedCardId, setSelectedCardId] = useState<number | null>(null);
    const [selectedSpeciesIndex, setSelectedSpeciesIndex] = useState<number>(0);
    const [selectedPlacement, setSelectedPlacement] = useState<SelectedPlacement | null>(null);
    const [costCardIds, setCostCardIds] = useState<number[]>([]);
    const [revision, setRevision] = useState(gameState.revision);
    const [journal, setJournal] = useState(false);
    const [syncHint, setSyncHint] = useState('');
    const [request, setRequest] = useState<SerializedGameState>();
    const [sapling, setSapling] = useState(false);
    const locked = request === gameState || !connected;
    const [clearingCardIds, setClearingCardIds] = useState<number[]>([]);
    const [mode, setMode] = useState<HandMode>('fan');
    const [panel, setPanel] = useState<'players' | 'menu' | 'score' | 'cave' | 'hand' | 'leave'>();
    const [reading, setReading] = useState<{ card: EnhancedCard; side: number }>();
    const [detailed, setDetailed] = useState(() => localStorage.getItem('forest-hints') !== 'compact');
    const close = () => setPanel(undefined);
    const zh = language === 'zh-CN';
    const [painted, setPainted] = useForestStyle();
    const [flat, setFlat] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const [clearingOpen, setClearingOpen] = useState<boolean>();
    const [viewedForestPlayerId, setViewedForestPlayerId] = useState(playerId);

    const myPlayer = gameState.players.find((p: Player) => p.id === playerId);
    const [startedLive] = useState(!gameState.gameEnded);
    const viewedForestPlayer = gameState.players.find((p: Player) => p.id === viewedForestPlayerId) ?? myPlayer;
    const isViewingMyForest = viewedForestPlayer?.id === playerId;

    // Calculate active player
    const activePlayer = gameState.players[gameState.activePlayerIndex];
    const isMyTurn = activePlayer?.id === playerId;

    useEffect(() => {
        if (!syncHint) return;
        const timeout = window.setTimeout(() => setSyncHint(''), 3600);
        return () => window.clearTimeout(timeout);
    }, [syncHint]);
    const selectedCard = myPlayer?.hand.find((c: EnhancedCard) => c.cardId === selectedCardId);
    useEffect(() => {
        if (lesson) return;
        // A rejected play keeps the selected card, location and payment editable.
        const unlock = () => setRequest(undefined);
        socket.on('error', unlock);
        socket.on('disconnect', unlock);
        return () => {
            socket.off('error', unlock);
            socket.off('disconnect', unlock);
        };
    }, [lesson]);
    const send = (event: TurnEvent, payload: TurnPayload) => {
        if (locked || !isMyTurn) return;
        if (lesson) {
            if (lesson.submit(event, payload)) setRequest(gameState);
            return;
        }
        if (!socket.connected) return;
        setRequest(gameState);
        socket.emit(event, { ...payload, revision: gameState.revision });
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
    const requireHand = Boolean(lesson?.goal || handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || mulliganAction);
    const requireClearing = Boolean(clearingPendingAction || lesson?.clearing);
    const clearing = requireClearing || (clearingOpen ?? gameState.clearing.length > 0);
    const visibleMode = requireHand && mode === 'hidden' ? 'fan' : mode;
    const deckLabel = (deck: string) => deck === 'edge' ? t('edge') : deck === 'alpine' ? t('alpine') : t('baseGame');
    const speciesName = (name: string | undefined) => language === 'zh-CN' && name ? translateSpeciesName(name) : name ?? '';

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

    // An unchanged revision means the server still has the same hand, slots,
    // pending choices and current player. Reopening the room never replays a send.
    const hasDraft = !!(selectedCardId !== null || costCardIds.length || clearingCardIds.length);
    const advanced = !lesson && revision !== gameState.revision;
    if (advanced) {
        setRevision(gameState.revision);
        if (hasDraft && !request) setSyncHint(zh ? '局面已更新，请按当前回合重新选择。'
            : 'The board changed. Review the current turn before choosing again.');
    }
    if (advanced || (request && request !== gameState) || (selectedCardId !== null && (!selectedCard || !isMyTurn))) {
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
            document.querySelector('dialog[open], .grove-map, .species-info, .card-table[data-overview=true], .card-table[data-focus=true]')) return;
        if (!isViewingMyForest) setViewedForestPlayerId(playerId);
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
        const speciesIndex = half(slot);
        if (speciesIndex !== selectedSpeciesIndex) setCostCardIds([]);
        setSelectedSpeciesIndex(speciesIndex);
        setSelectedPlacement({ treeIndex, slot });
    };

    const handlePlayCard = () => {
        const asSapling = sapling;
        if (selectedCardId === null || !selectedCard || locked || (!lesson && !socket.connected)) return;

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
        if (lesson && !lesson.slotAvailable(tree.tree.cardId, slot)) return false;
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
    const canClickClearing = (!lesson || lesson.clearing) && !locked && isMyTurn && selectedCardId === null && Boolean(
        drawSourceAction || clearingPendingAction || (!pendingAction && myPlayer && myPlayer.hand.length < 10)
    );
    const canClickHand = (!lesson || lesson.goal !== undefined) && !locked && isMyTurn && Boolean(
        handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || !gameState.pendingAction
    );

    if (!myPlayer) return <div>{language === 'zh-CN' ? '错误：游戏状态中找不到该玩家' : 'Error: Player not found in game state'}</div>;

    const scoreDetails = (scoreBreakdown: SerializedGameState['myScoreBreakdown'], total: number) => <>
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
            <strong>{scoreBreakdown?.total ?? total}</strong>
        </div>
    </>;

    if (gameState.gameEnded) {
        return <WinterResults lesson={lesson} state={gameState} viewer={myPlayer.id} roomCode={roomCode}
            animate={startedLive} connected={connected} painted={painted}
            scoreDetails={scoreDetails} onHome={onBackToGames} onRules={() => onOpenRules('scoring')} onRematch={onRematch} />;
    }

    const showPlacement = selectedCard?.isSplitCard && !selectedPlacement;
    const rulesContext: RulesContext = mulliganAction ? 'setup'
        : drawSourceAction ? 'draw'
        : showPlacement ? 'place'
        : selectedCard && !hasEnoughPayment ? 'pay'
        : selectedCard ? 'place'
        : myPendingAction ? 'effects'
        : 'turn';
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
        if (lesson && lesson.chapter !== 1 && card.cardId !== lesson.goal) return false;
        return !freePlayPendingAction || card.species.some(side => eligibleSpecies(side, freePlayPendingAction));
    };
    const freeCards = freePlayPendingAction && !selectedCard ? myPlayer.hand.filter(canPick).map(card => card.cardId) : undefined;
    const freeChoice = Boolean(freeCards?.length);
    const idle = isMyTurn && !selectedCard && !pendingAction && isViewingMyForest;
    const showActions = (idle && (detailed || lesson)) || !isViewingMyForest || (isMyTurn && (selectedCard || pendingAction));
    const placementText = selectedPlacement && (zh
        ? { top: '上方', bottom: '下方', left: '左侧', right: '右侧' }
        : { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' })[selectedPlacement.slot];
    const actions = showActions && <>
        {idle && (lesson ? lesson.hint : <span className="turn-hint">
            <HudIcon name={myPlayer.hand.length === 10 ? 'fan' : 'cards'} />
            {turnHint(myPlayer.hand.length, gameState.clearing.length, zh)}
        </span>)}
        {!isViewingMyForest && <>
            {isMyTurn && <strong>{zh ? '轮到你' : 'Your turn'}</strong>}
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
                    {lesson ? lesson.hint : <strong>{pendingPrompt(drawSourceAction)}</strong>}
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
                {freeChoice && freePlayPendingAction.suppressEffectsAndBonus && detailed &&
                    <span>{zh ? '本次不触发效果或奖励' : 'No effect or bonus on this play'}</span>}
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
                        className="action-btn"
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
        {isMyTurn && cardChoiceAction && <AbilityChoice key={cardChoiceAction.resolutionId}
            action={cardChoiceAction} choose={handleCardChoices} />}
        {isMyTurn && pendingAction && !myPendingAction && <span>{t('waitingPending')}</span>}
        {isMyTurn && selectedCard && isViewingMyForest && (sapling ? <>
            <strong>{zh ? '背面朝上种下，免付费用且不触发能力' : 'Plant face down for free, without abilities'}</strong>
            <button className="action-btn primary" onClick={lesson ? resetCardSelection : handlePlayCard}>{lesson ? (zh ? '本课先选白桦' : 'Choose the birch instead') : zh ? '确认种树苗' : 'Plant sapling'}</button>
            <button className="action-btn" onClick={stepBack}>{zh ? '返回' : 'Back'}</button>
        </> : <>
            {showPlacement ? <strong>{hasSpot
                ? (zh ? '选择高亮位置，确定要打出的物种' : 'Pick a highlighted spot to choose a species')
                : !myPlayer.forest.length ? (zh ? '需要先种树才能放置物种' : 'Plant a tree before placing a species')
                    : (zh ? '森林中没有适合这张牌的位置' : 'No matching spot in your forest')}</strong>
                : <>
                    <div className="hud-price">
                        <strong>{selectedName}{selectedPlacement && ' · #' + (selectedPlacement.treeIndex + 1) + ' ' + placementText}</strong>
                        {effectiveCost > 0 && <span>
                            {insufficient ? (zh ? '其他手牌不足，无法支付' : 'Not enough other cards to pay')
                                : !detailed ? t('cost') : hasEnoughPayment ? (zh ? '已选齐支付牌' : 'Payment ready') : (zh ? '选择其他手牌支付' : 'Select other cards to pay')}
                            {' · '}{costCardIds.length}/{effectiveCost}
                        </span>}
                        {matching && symbol && <span className="payment-bonus">
                            <GameIcon name={iconForTreeSymbol(symbol)} />
                            {bonusPossible ? hasEnoughPayment ? (zh ? '可使用奖励' : 'Bonus available')
                                : zh ? '全部用' + translateTreeSymbol(symbol) + '支付可获奖励' : 'Pay with ' + symbol + ' for bonus'
                                : zh ? '本次支付无奖励' : 'No bonus with this payment'}
                        </span>}
                    </div>
                    <button className="action-btn primary" disabled={!canConfirm} onClick={handlePlayCard}>
                        {hasEnoughPayment ? playLabel : zh ? '还差 ' + (effectiveCost - costCardIds.length) + ' 张'
                            : 'Need ' + (effectiveCost - costCardIds.length) + ' more'}
                    </button>
                </>}
            <button className="action-btn help-step" aria-label={t('rules')} onClick={() => onOpenRules(rulesContext)}>?</button>
            {(selectedPlacement || costCardIds.length > 0) && <button className="action-btn" onClick={stepBack}>
                <HudIcon name="back" />{zh ? '上一步' : 'Back'}
            </button>}
            {!pendingAction && (!lesson || (lesson.chapter === 1 && showPlacement)) && <button className="action-btn" onClick={() => setSapling(true)}>{t('playSapling')}</button>}
            <button className="action-btn subtle" onClick={resetCardSelection}>{t('cancelPlay')}</button>
        </>)}
    </>;

    const clearingLabel = zh ? '林间空地' : 'Clearing';
    const toggleClearing = () => {
        setClearingOpen(!clearing);
    };
    const publicCards = clearing && (
        <section className="clearing-area hud-clearing" id="clearing" aria-label={clearingLabel}>
            <button className="clearing-label" disabled={requireClearing}
                aria-label={zh ? '收起林间空地' : 'Collapse clearing'} onClick={toggleClearing}>
                <HudIcon name="clearing" />
                <span>{clearingLabel}</span>
                {!requireClearing && <HudIcon name="hide" />}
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
    const drawLabel = drawSourceAction ? t('takeDeckNow') : t('drawDeck');
    const controls = <>
        <button className="hud-accent hud-draw" aria-label={drawLabel}
            title={t('deckCount', { count: gameState.deckCount })}
            onClick={() => drawSourceAction ? handleDrawSource('deck') : handleStartDraw('deck')}
            disabled={(lesson && !lesson.deck) || locked || !isMyTurn || myPlayer.hand.length >= 10 || Boolean(selectedCard || (pendingAction && !drawSourceAction))}>
            <HudIcon name="cards" /><span>{zh ? '抽牌' : 'Draw'}</span> {gameState.deckCount}
        </button>
        <button className="hud-public-toggle" disabled={requireClearing}
            aria-expanded={clearing} aria-controls={clearing ? 'clearing' : undefined} aria-label={clearingLabel}
            onClick={toggleClearing}>
            <HudIcon name="clearing" /><span className="hud-wide">{clearingLabel}</span>
            {zh && <span className="hud-short">空地</span>} {gameState.clearing.length}
            <HudIcon name="hide" />
        </button>
        <button aria-haspopup="dialog"
            aria-label={t('myCave', { count: myPlayer.cave.length })} onClick={() => setPanel('cave')}>
            <HudIcon name="cave" /><span className="hud-wide">{zh ? '洞穴' : 'Cave'}</span> {myPlayer.cave.length}
        </button>
    </>;

    const historyLabel = zh ? '回合记录' : 'Turn history';
    const titles = {
        cave: t('myCave', { count: myPlayer.cave.length }),
        score: t('scoreBreakdown'), players: t('chooseForest'),
        menu: zh ? '游戏菜单' : 'Game menu',
        leave: zh ? '离开本局？' : 'Leave this game?',
        hand: zh ? '卡牌速查' : 'Inspect cards',
    };
    const inspect = () => selectedCard
        ? setReading({ card: selectedCard, side: selectedSpeciesIndex })
        : setPanel('hand');
    const shelf = (cards: EnhancedCard[]) => <div className="field-cards">
        {!cards.length && <span>{t('empty')}</span>}
        {cards.map(card => <button key={card.cardId} onClick={() => setReading({ card, side: 0 })}>
            <span className="field-art" style={getCardArtwork(card)} />
            {card.species.map(s => speciesName(s.name)).join(' / ')}
        </button>)}
    </div>;
    return <CardHelp.Provider value={onOpenRules}><main className="game-board forest-play forest-hud" data-hand={visibleMode} data-lesson={lesson?.chapter}>
        <HudHeader>
            <div className="hud-cluster">
                {lesson ? <button className="learn-index" onClick={lesson.courses}>
                    <HudIcon name="back" />{zh ? '课程' : 'Lessons'} {lesson.chapter}/3
                </button> : <button className="journal-button" aria-haspopup="dialog"
                    title={historyLabel} aria-label={historyLabel} onClick={() => setJournal(true)}>
                    <span role="status" key={activePlayer?.id} className={'hud-turn' + (isMyTurn ? ' active' : '')}>
                        {isMyTurn ? zh ? '轮到你' : 'Your turn' : t('waitingFor', { name: activePlayer?.name ?? '' })}
                    </span>
                    <HudIcon name="journal" />
                </button>}
                <button className="live-score" aria-haspopup="dialog" onClick={() => setPanel('score')}
                    aria-label={t('currentScore', { score: gameState.myScore })}>
                    <GameIcon name="points" /><span className="hud-wide">{t('myScore')}</span>
                    <strong>{gameState.myScore}</strong>
                </button>
                <span className="hud-winter" title={t('winterCount', { count: gameState.winterCardsDrawn })}>
                    <HudIcon name="winter" />{gameState.winterCardsDrawn}/3
                </span>
            </div>
            <div className="hud-cluster">
                <button aria-label={titles.hand} title={titles.hand} aria-haspopup="dialog" onClick={inspect}>
                    <HudIcon name="search" /><span className="hud-wide">{zh ? '看牌' : 'Inspect'}</span>
                </button>
                {lesson ? <button onClick={lesson.replay} aria-label={zh ? '再练一次' : 'Restart lesson'}>
                    <HudIcon name="reset" />
                </button> : <button aria-label={titles.players} aria-haspopup="dialog" onClick={() => setPanel('players')}>
                    <HudIcon name="players" /><span className="hud-wide">{t('opponents')}</span>
                </button>}
                <ViewSwitch flat={flat} failed={unavailable} toggle={() => setFlat(!flat)} />
                <button className="hud-menu" aria-haspopup="dialog" aria-label={titles.menu} onClick={() => setPanel('menu')}>
                    <HudIcon name="menu" />
                </button>
            </div>
        </HudHeader>
        {panel && <FieldPanel kind={panel === 'cave' ? 'my-cave' : 'field-' + panel}
            title={titles[panel]} onClose={close}>
            {panel === 'score' && <>
                {scoreDetails(gameState.myScoreBreakdown, gameState.myScore)}
                <button onClick={() => onOpenRules('scoring')}>{zh ? '计分规则' : 'Scoring rules'} →</button>
            </>}
            {panel === 'hand' && <>
                <small>{zh ? '长按卡牌，或选中卡牌后按 I 查看详情。' : 'Hold a card or focus it and press I to inspect.'}</small>
                <h3>{t('myHand', { count: myPlayer.hand.length })}</h3>
                {shelf(myPlayer.hand)}
                <h3>{clearingLabel}</h3>
                {shelf(gameState.clearing)}
            </>}
            {panel === 'cave' && <>
                {shelf(myPlayer.cave)}
                <button onClick={() => onOpenRules('scoring')}>{zh ? '计分规则' : 'Scoring rules'} →</button>
            </>}
            {panel === 'players' && gameState.players.map(player => (
                <button key={player.id} aria-pressed={viewedForestPlayer?.id === player.id}
                    onClick={() => { setViewedForestPlayerId(player.id); close(); }}>
                    <strong>{player.id === playerId ? t('myForestTab') : player.name}</strong>
                    {player === activePlayer && <b> · {zh ? '行动中' : 'Active'}</b>}
                    <small>
                        {t('handCount', { count: player.handCount ?? player.hand.length })} · {t('forestCount', { count: player.forest.length })} · {t('caveCount', { count: player.caveCount ?? player.cave.length })}
                    </small>
                </button>
            ))}
            {panel === 'menu' && <>
                <h3>{lesson ? roomCode : (zh ? '房间' : 'Room') + ' · ' + roomCode}</h3>
                <div className="field-decks">{gameState.includedDecks.map(deck => (
                    <span key={deck}><GameIcon name={iconForDeck(deck)} /> {deckLabel(deck)}</span>
                ))}</div>
                <LanguageSwitcher />
                {!flat && !unavailable && <ArtSwitch painted={painted} choose={setPainted} />}
                <div className="field-sides">{[true, false].map(value => <button key={String(value)} aria-pressed={detailed === value}
                    onClick={() => {
                        setDetailed(value);
                        localStorage.setItem('forest-hints', value ? 'detailed' : 'compact');
                    }}>{value ? zh ? '详细提示' : 'Full hints' : zh ? '精简提示' : 'Brief hints'}</button>)}</div>
                {!lesson && <button onClick={() => setJournal(true)}>{historyLabel}</button>}
                <button className="field-primary" onClick={() => { close(); onOpenRules(rulesContext); }}>{t('rules')}</button>
                <button onClick={() => !lesson && hasDraft ? setPanel('leave') : onBackToGames()}>{lesson?.home ?? t('backHome')}</button>
            </>}
            {panel === 'leave' && <>
                <p>{zh ? '离开会清除尚未提交的选择。已同步的对局可从首页继续。'
                    : 'Unsaved selections will be lost. You can resume the saved game from home.'}</p>
                <button className="field-primary" onClick={close}>{t('backToGame')}</button>
                <button onClick={onBackToGames}>{t('backHome')}</button>
            </>}
        </FieldPanel>}
        {reading && <CardDetails card={reading.card} side={reading.side} close={() => setReading(undefined)} />}
        {journal && <Journal state={gameState} playerId={myPlayer.id} close={() => setJournal(false)} />}
        {syncHint ? <div className="turn-feedback" role="status">{syncHint}</div>
            : <TurnFeedback state={gameState} playerId={myPlayer.id} />}
        <section className="hud-scene">
            <ForestBoard winter={gameState.winterCardsDrawn} flat={flat || unavailable} painted={painted} key={viewedForestPlayer?.id} forest={viewedForestPlayer?.forest ?? []}
                selected={isViewingMyForest && !sapling ? selectedCard : undefined}
                placement={isViewingMyForest ? selectedPlacement : undefined}
                available={(tree, side) => !sapling && isViewingMyForest && canPlaceInSlot(tree, side)} onPlace={handleSelectPlacement}
                onPlant={canConfirm && !sapling ? handlePlayCard : undefined}
                free={Boolean(freePlayPendingAction)} readOnly={!isViewingMyForest || !isMyTurn}
                onFailed={() => setUnavailable(true)} />
        </section>
        <HandDock cards={myPlayer.hand} selected={selectedCard} payments={sapling ? [] : costCardIds} busy={locked} canPick={canPick}
            goal={lesson?.goal}
            matches={bonusPossible && !hasEnoughPayment ? matching : freeCards}
            speciesIndex={showPlacement || sapling ? undefined : selectedSpeciesIndex}
            onPick={canClickHand ? handleCardClick : undefined} mode={visibleMode} onMode={setMode}
            actions={actions} controls={controls}
            trays={{ clearing: publicCards, requireHand }} />
    </main></CardHelp.Provider>;
}
