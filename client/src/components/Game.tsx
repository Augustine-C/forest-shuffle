import { canOccupySlot } from '../../../server/src/game/placement';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { socket } from '../services/socket';
import Card from './Card';
import FieldPanel from './FieldPanel';
import CardDetails from './CardDetails';
import { CardHelp } from './cardHelp';
import AbilityChoice from './AbilityChoice';
import MoleActions from './MoleActions';
import { getCardArtwork } from './cardArtwork';
import PlanningForest from './forest/PlanningForest';
import { useHandOrder } from './forest/useHandOrder';
import ForestBoard from './forest/ForestBoard';
import { useForestBookmarks } from './forest/useForestBookmarks';
import { resolveArrival, stagedForest } from './forest/follow';
import { usePlayDrag } from './forest/usePlayDrag';
import { HandDock, HudHeader, HudIcon, ViewSwitch, type HandMode } from './forest/ForestHud';
import { slots, half, matchesSide, type Slot as ForestSlot } from './forest/composition';
import type {
    SerializedGameState,
    Player,
    EnhancedCard,
    PlacedTree,
    PendingFreeCardPlay,
    ScoreBreakdownItem
} from '../../../shared/types';
import { LanguageSwitcher, useI18n } from '../i18n';
import { translateCardTag, speciesLabel, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import TablePlayback from './TablePlayback';
import { usePlayback } from './usePlayback';
import TurnFeedback, { Journal, TurnNotice } from './TurnFeedback';
import type { TurnEvent, TurnPayload } from '../../../server/src/game/lessons';
import type { LessonControls } from './ForestLessons';
import type { RulesContext } from './RulesPage';
import WinterResults from './WinterResults';
import { bonusHint, bonusPayments, eligibleSpecies, matchingPayment, paymentHint, toggleClearingCard, turnHint } from './turnFlow';
import { iconForDeck, iconForTreeSymbol } from './gameIconData';
import './TurnActions.css';
import { instruction } from './tutorialCue';
import TutorialOverlay, { PaymentSlots } from './TutorialOverlay';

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
    const guide = lesson?.guide;
    const submitting = !lesson && request === gameState;
    const locked = request === gameState || !connected;
    const keyboardSubmit = useRef(false);
    const focusConfirmation = useRef(false);
    const [confirmationGuard, setConfirmationGuard] = useState<number>();
    useEffect(() => {
        if (confirmationGuard === undefined) return;
        // On narrow screens Confirm can appear under the same finger as the slot or payment suggestion.
        const timer = window.setTimeout(() => setConfirmationGuard(undefined), 400);
        return () => window.clearTimeout(timer);
    }, [confirmationGuard]);
    const board = useRef<HTMLElement>(null);
    useEffect(() => {
        // The busy dock is inert and loses focus during the round trip. On
        // keyboard submissions, continue at the next actionable choice.
        if (locked || !keyboardSubmit.current) return;
        keyboardSubmit.current = false;
        if (document.activeElement !== document.body) return;
        const actions = board.current?.querySelector('.hud-actions');
        const next = actions?.querySelector<HTMLElement>('input:enabled, .primary:enabled')
            ?? actions?.querySelector<HTMLElement>('button:enabled')
            ?? board.current?.querySelector<HTMLElement>('.hud-draw:enabled, .my-hand [aria-pressed]');
        next?.focus();
    }, [locked]);
    const [clearingCardIds, setClearingCardIds] = useState<number[]>([]);
    const [mode, setMode] = useState<HandMode>('fan');
    const [panel, setPanel] = useState<'players' | 'menu' | 'score' | 'cave' | 'hand' | 'leave'>();
    const [reading, setReading] = useState<{ card: EnhancedCard; side: number; slot?: ForestSlot }>();
    const [detailed, setDetailed] = useState(() => localStorage.getItem('forest-hints') !== 'compact');
    const close = () => setPanel(undefined);
    const zh = language === 'zh-CN';
    const [flat, setFlat] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const [clearingOpen, setClearingOpen] = useState<boolean>();
    const [manualView, setManualView] = useState<{ id: string; turn: number }>();
    const setViewedForestPlayerId = (id?: string) => setManualView(id ? { id, turn: gameState.turnNumber } : undefined);
    const viewedForestPlayerId = lesson || manualView?.turn === gameState.turnNumber ? manualView?.id : undefined;

    const myPlayer = gameState.players.find((p: Player) => p.id === playerId);
    const bookmarks = useForestBookmarks(roomCode, playerId);
    const handOrder = useHandOrder(myPlayer?.hand, lesson ? '' : roomCode, playerId);
    const playback = usePlayback(gameState, playerId, connected && !lesson ? roomCode : '');
    const [startedLive] = useState(!gameState.gameEnded);
    const viewedForestPlayer = gameState.players.find((p: Player) => p.id === viewedForestPlayerId) ?? myPlayer;
    const isViewingMyForest = viewedForestPlayer?.id === playerId;

    // Calculate active player
    const activePlayer = gameState.players[gameState.activePlayerIndex];
    const isMyTurn = activePlayer?.id === playerId;
    // A replay may outlive the opponent's turn. Keep the live dock independent
    // from the temporary scene so the very first input can take over.
    const followId = !lesson && !viewedForestPlayerId && connected
        ? playback.move?.playerId ?? activePlayer?.id : undefined;
    const scenePlayer = gameState.players.find(player => player.id === followId) ?? viewedForestPlayer;
    const watching = Boolean(followId && scenePlayer && scenePlayer !== myPlayer);
    const sceneForest = watching && scenePlayer ? stagedForest(scenePlayer.forest, playback.queue, playback.paying) : scenePlayer?.forest ?? [];
    const arrival = watching ? resolveArrival(sceneForest, playback.move) : undefined;
    useEffect(() => {
        if (lesson || gameState.gameEnded || !isMyTurn || !connected) return;
        const original = document.title;
        document.title = (zh ? '轮到你' : 'Your turn') + ' · ' + roomCode + ' · ' + original;
        return () => { document.title = original; };
    }, [isMyTurn, connected, lesson, gameState.gameEnded, roomCode, zh]);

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
        keyboardSubmit.current = Boolean(document.activeElement?.matches(':focus-visible'));
        setRequest(gameState);
        socket.emit(event, { ...payload, revision: gameState.revision });
    };
    const pendingAction = gameState.pendingAction;
    const myPendingAction = pendingAction?.playerId === playerId ? pendingAction : undefined;
    const clearingPendingAction = myPendingAction?.kind === 'selectClearingCards' ? myPendingAction : undefined;
    const freePlayPendingAction = myPendingAction?.kind === 'playFreeCard' ? myPendingAction : undefined;
    const paidPlayPendingAction = myPendingAction?.kind === 'playPaidCards' ? myPendingAction : undefined;
    const moleAction = myPendingAction?.kind === 'chooseMoleCard' ? myPendingAction : paidPlayPendingAction;
    const handExchangePendingAction = myPendingAction?.kind === 'exchangeHandForDeck' ? myPendingAction : undefined;
    const saplingPendingAction = myPendingAction?.kind === 'playSaplings' ? myPendingAction : undefined;
    const handSelectionPendingAction = handExchangePendingAction ?? saplingPendingAction;
    const takeAllPendingAction = myPendingAction?.kind === 'takeAllMatching' ? myPendingAction : undefined;
    const triggeredDrawAction = myPendingAction?.kind === 'triggeredDraws' ? myPendingAction : undefined;
    const cardChoiceAction = myPendingAction?.kind === 'chooseCardEffectAndBonus' ? myPendingAction : undefined;
    const mulliganAction = myPendingAction?.kind === 'initialMulligan' ? myPendingAction : undefined;
    const drawSourceAction = myPendingAction?.kind === 'chooseDrawSource' ? myPendingAction : undefined;
    // Required selections temporarily reveal their cards without changing the player's layout.
    const requireHand = Boolean((selectedCard && !sapling) || lesson?.goal || handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || mulliganAction);
    const requireClearing = Boolean(clearingPendingAction || clearingCardIds.length || takeAllPendingAction || lesson?.clearing);
    const clearing = requireClearing || (clearingOpen ?? gameState.clearing.length > 0);
    const visibleMode = requireHand && mode === 'hidden' ? 'fan' : mode;
    const deckLabel = (deck: string) => deck === 'edge' ? t('edge') : deck === 'alpine' ? t('alpine') : t('baseGame');
    const speciesName = (name: string | undefined) => name ? speciesLabel(name, zh) : '';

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

    const freePlayLabel = ({ eligibleSpecies: name, eligibleTag: tag }: PendingFreeCardPlay) => {
        if (name) return zh ? '免费打出' + speciesName(name) : 'Play ' + speciesName(name) + ' for free';
        if (tag) return zh ? '免费打出带「' + translateCardTag(tag) + '」符号的牌' : 'Play a card with the ' + tag + ' symbol for free';
        return zh ? '免费打出 1 张牌' : 'Play a card for free';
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
            document.querySelector('dialog[open], .grove-map, .species-info, .glade[data-overview=true], .card-table[data-overview=true], .card-table[data-focus=true]')) return;
        if (!isViewingMyForest) setViewedForestPlayerId(playerId);
        else if (clearingCardIds.length) setClearingCardIds(ids => ids.slice(0, -1));
        else if (selectedCard || costCardIds.length) stepBack();
    });
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => escape(event);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const previewPlay = (card: EnhancedCard, placement: SelectedPlacement | null = null, time?: number) => {
        setViewedForestPlayerId(playerId);
        setSelectedCardId(card.cardId);
        setSelectedSpeciesIndex(placement ? half(placement.slot) : 0);
        setSelectedPlacement(placement);
        setCostCardIds([]);
        setConfirmationGuard(time);
    };

    const handleCardClick = (card: EnhancedCard) => {
        if (!isMyTurn || locked) return;
        setClearingCardIds([]);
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
            previewPlay(card);
        }
    };

    const draw = (source: 'deck' | 'clearing') => {
        const cardId = source === 'clearing' ? clearingCardIds[0] : undefined;
        if (source === 'clearing' && cardId === undefined) return;
        if (drawSourceAction) {
            send('resolve_pending_action', { roomCode, choiceId: source, cardIds: cardId === undefined ? [] : [cardId] });
        } else {
            send('draw_card', { roomCode, source, cardId });
        }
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

    const handleCardChoices = (useEffect: boolean, useBonus: boolean) => {
        if (!cardChoiceAction || !playerId) return;
        send('resolve_pending_action', {
            roomCode,
            useEffect,
            useBonus
        });
    };

    const handleSelectPlacement = (treeIndex: number, slot: ForestSlot, pointerTime?: number) => {
        if (!selectedCard || locked || sapling) return;
        setConfirmationGuard(pointerTime);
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

    const canPlaceInSlot = (tree: PlacedTree, slot: ForestSlot, card = selectedCard) => {
        if (!card) return false;
        if (lesson && !lesson.slotAvailable(tree.tree.cardId, slot)) return false;
        if (!matchesSide(card, slot)) return false;
        const speciesIndex = half(slot);
        const species = card.species[speciesIndex];
        if (freePlayPendingAction && !eligibleSpecies(species, freePlayPendingAction)) return false;
        return canOccupySlot(tree, slot, card, gameState.turnNumber,
            Boolean(freePlayPendingAction || paidPlayPendingAction));
    };

    const selectedCost = selectedCard
        ? selectedCard.species[selectedSpeciesIndex]?.speciesData.cost ?? 0
        : 0;
    const effectiveCost = freePlayPendingAction ? 0 : selectedCost;
    const hasEnoughPayment = costCardIds.length >= effectiveCost;
    const selectedName = selectedCard
        ? speciesName(selectedCard.species[selectedSpeciesIndex]?.name)
        : '';
    const canClickClearing = isViewingMyForest && (!lesson || lesson.clearing) && !locked && isMyTurn && selectedCardId === null && Boolean(
        drawSourceAction || clearingPendingAction || (!pendingAction && myPlayer && myPlayer.hand.length < 10)
    );
    const canClickHand = isViewingMyForest && (!lesson || lesson.goal !== undefined) && !locked && isMyTurn && Boolean(
        handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || !gameState.pendingAction
    );

    const drag = usePlayDrag(canClickHand && !handSelectionPendingAction && !sapling ? gameState : undefined);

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
            animate={startedLive} connected={connected}
            scoreDetails={scoreDetails} onHome={onBackToGames} onRules={() => onOpenRules('scoring')} onRematch={onRematch} />;
    }

    const clearingPick = !clearingPendingAction && gameState.clearing.find(card => card.cardId === clearingCardIds[0]);
    const showPlacement = selectedCard?.isSplitCard && !selectedPlacement;
    const rulesContext: RulesContext = mulliganAction ? 'setup'
        : drawSourceAction || clearingPick ? 'draw'
        : showPlacement ? 'place'
        : selectedCard && !hasEnoughPayment ? 'pay'
        : selectedCard ? 'place'
        : myPendingAction ? 'effects'
        : 'turn';
    const insufficient = effectiveCost > myPlayer.hand.length - 1;
    const symbol = selectedCard?.species[selectedSpeciesIndex]?.treeSymbol;
    const matching = selectedCard && !showPlacement && !sapling && !freePlayPendingAction && !insufficient
        ? bonusPayments(myPlayer.hand, selectedCard, selectedSpeciesIndex) : undefined;
    const suggestion = !lesson && matchingPayment(matching, costCardIds, effectiveCost);
    const enoughMatches = !!matching && matching.length >= effectiveCost;
    const allMatch = !!matching && costCardIds.every(id => matching.includes(id));
    const openSlots = showPlacement ? slots.filter(slot => myPlayer.forest.some(tree => canPlaceInSlot(tree, slot))) : [];
    const direction = zh ? { top: '上方', bottom: '下方', left: '左侧', right: '右侧' }
        : { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' };
    const canConfirm = !locked && isMyTurn && hasEnoughPayment && !showPlacement && isViewingMyForest;
    const planting = selectedCard?.orientation === 'Tree';
    const playLabel = paidPlayPendingAction ? t('moleAdd')
        : freePlayPendingAction ? t('playFree')
        : effectiveCost ? t(planting ? 'plantPay' : 'playPay', { cost: effectiveCost })
        : planting ? (zh ? '确认种下' : 'Plant tree') : (zh ? '确认打出' : 'Play card');
    const canSwitchCard = !sapling && (showPlacement || insufficient || (!selectedPlacement && effectiveCost === 0));
    const canPick = (card: EnhancedCard) => {
        if (selectedCard && !canSwitchCard) return card === selectedCard ||
            (!sapling && (costCardIds.includes(card.cardId) || !hasEnoughPayment));
        if (lesson && lesson.chapter !== 1 && card.cardId !== lesson.goal) return false;
        if (!freePlayPendingAction) return true;
        if (!card.isSplitCard) return eligibleSpecies(card.species[0], freePlayPendingAction);
        return myPlayer.forest.some(tree => slots.some(slot => canPlaceInSlot(tree, slot, card)));
    };
    // While paying, other hand cards are payment choices, never new plays.
    const canDrag = canClickHand && !handSelectionPendingAction && !sapling && (!selectedCard || canSwitchCard);
    const noSpot = drag.card?.isSplitCard && !myPlayer.forest.some(tree =>
        slots.some(side => canPlaceInSlot(tree, side, drag.card)));
    const drop = (card: EnhancedCard, placement: SelectedPlacement | undefined, time: number) => {
        if (!canDrag || !canPick(card) || !myPlayer.hand.includes(card)) return;
        if (placement) {
            const tree = myPlayer.forest[placement.treeIndex];
            if (!tree || !canPlaceInSlot(tree, placement.slot, card)) return;
            drag.focus.current?.(placement.treeIndex);
        } else if (card.orientation !== 'Tree') return;
        setClearingCardIds([]);
        previewPlay(card, placement, time);
    };
    const freeCards = freePlayPendingAction && !selectedCard ? myPlayer.hand.filter(canPick).map(card => card.cardId) : undefined;
    const freeChoice = !!freeCards?.length;
    const idle = isMyTurn && !selectedCard && !pendingAction && !clearingPick && isViewingMyForest;
    const drawStep = drawSourceAction && !drawSourceAction.canCancel ? 2 : 1;
    const drawTotal = drawSourceAction ? drawStep - 1 + drawSourceAction.remaining : Math.min(2, 10 - myPlayer.hand.length);
    const canDraw = isViewingMyForest && isMyTurn && !locked && !selectedCard && (!pendingAction || !!drawSourceAction) && drawTotal > 0;
    const canDrawDeck = canDraw && !clearingPick && (!lesson || lesson.deck);
    const revealClearing = !clearing && gameState.clearing.length > 0 && canDraw && (!lesson || lesson.clearing);
    const handHidden = visibleMode === 'hidden' && myPlayer.hand.length > 0;
    const cardNames = (card: EnhancedCard) => card.species.map(s => speciesName(s.name)).join(' / ');
    const cue = guide && instruction({ guide, selected: selectedCard, placing: Boolean(showPlacement),
        sapling, paid: costCardIds, clearing: clearingCardIds, cost: effectiveCost, zh });
    const showActions = !!guide || !isViewingMyForest || Boolean(clearingPick || (idle && (detailed || lesson || handHidden))
        || (isMyTurn && (selectedCard || pendingAction)));
    const actions = showActions && (!isViewingMyForest ? <>
        {isMyTurn && <strong>{zh ? '轮到你' : 'Your turn'}</strong>}
        <strong>{t('playerForest', { name: viewedForestPlayer?.name ?? '' })}</strong>
        <button className="action-btn primary tour-return" onClick={() => setViewedForestPlayerId(playerId)}>
            {zh ? '回到我的森林' : 'Return to my forest'}
        </button>
    </> : <>
        {guide && cue && <span className="tour-prompt" role="status">
            {guide.error && <b>{zh ? '按提示重试' : 'Follow the cue'}</b>}
            {guide.step.key === 'foxEffect' && <span className="tour-combo" aria-hidden="true">
                {[103, 72].map(id => <span key={id} style={getCardArtwork(myPlayer.forest[0][id === 103 ? 'left' : 'right']![0].card)} />)}
                <b>+2</b>
            </span>}
            {cue.text}
        </span>}
        {guide?.rival && <button className="action-btn primary tour-rival" onClick={() => {
            guide.advance();
            if (guide.step.choices[0].event === 'play_card') setViewedForestPlayerId(activePlayer.id);
        }}>
            {zh ? '观看对手行动' : 'Watch move'}
        </button>}
        {idle && !guide && (lesson ? lesson.hint : <span className="turn-hint">
            <HudIcon name={myPlayer.hand.length === 10 ? 'fan' : 'cards'} />
            {turnHint(myPlayer.hand.length, gameState.clearing.length, zh)}
        </span>)}
        {idle && handHidden && <button className="action-btn" onClick={() => setMode('fan')}>
            {zh ? '展开手牌' : 'Show hand'}
        </button>}
        {clearingPick && <div className="pending-action">
            <span className="step-count">{zh ? '抽牌' : 'Draw'} {drawStep}/{drawTotal}</span>
            <strong>{cardNames(clearingPick)}</strong>
            <button className="action-btn primary" onClick={() => draw('clearing')}>
                {t('takeIntoHand')}
            </button>
            <button className="action-btn" onClick={() => setClearingCardIds([])}>{zh ? '取消选择' : 'Deselect'}</button>
        </div>}
        {isMyTurn && mulliganAction && (
            <div className="pending-action">
                <strong>{zh ? '起手没有树牌，要重抽吗？' : 'No trees in hand. Draw a new hand?'}</strong>
                <span>{t('currentSixRemoved')}</span>
                <button className="action-btn primary" onClick={() => handlePendingAction(false)}>
                    {t('replacementHand')}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('keepHand')}
                </button>
            </div>
        )}
        {isMyTurn && drawSourceAction && !clearingPick && (
            <div className="pending-action">
                <div className="draw-step">
                    <span className="step-count">{zh ? '抽牌' : 'Draw'} {drawStep}/{drawTotal}</span>
                    {lesson ? guide ? null : lesson.hint : <strong>{gameState.clearing.length ? t('chooseTurnAction')
                        : zh ? '空地没有牌，从牌库抽 1 张' : 'Clearing empty. Draw 1 from the deck.'}</strong>}
                </div>
                {drawSourceAction.canCancel && (
                    <button className="action-btn" onClick={() => handlePendingAction(true)}>
                        {t('backTurn')}
                    </button>
                )}
            </div>
        )}
        {revealClearing && <button className="action-btn" onClick={() => setClearingOpen(true)}>
            {zh ? '展开空地' : 'Show clearing'}
        </button>}
        {isMyTurn && clearingPendingAction && (
            <div className="pending-action">
                <span className="step-count">{clearingCardIds.length}/{clearingPendingAction.count}</span>
                <strong>{clearingCardIds.length === clearingPendingAction.count
                    ? zh ? '再点已选牌可取消' : 'Select again to undo'
                    : zh ? '从空地再选 ' + (clearingPendingAction.count - clearingCardIds.length) + ' 张'
                    : 'Choose ' + (clearingPendingAction.count - clearingCardIds.length) + ' more from the clearing'}</strong>
                <button className="action-btn primary" disabled={clearingCardIds.length !== clearingPendingAction.count}
                    onClick={() => handlePendingAction(false)}>
                    {clearingPendingAction.destination === 'cave' ? (zh ? '放入洞穴' : 'Move to cave') : t('takeIntoHand')}
                </button>
                {clearingPendingAction.optional && (
                    <button className="action-btn" onClick={() => handlePendingAction(true)}>
                        {t('decline')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && freePlayPendingAction && !selectedCard && (
            <div className="pending-action">
                <strong>{freePlayLabel(freePlayPendingAction)}</strong>
                <span>{freeChoice ? t('selectEligible') + ' · ' + (zh ? freeCards.length + ' 张可选' : freeCards.length + ' available') : (zh ? '没有可以放置的牌' : 'No legal play available')}</span>
                {freeChoice && freePlayPendingAction.suppressEffectsAndBonus && detailed &&
                    <span>{zh ? '本次不触发效果或奖励' : 'No effect or bonus on this play'}</span>}
                {freePlayPendingAction.optional && (
                    <button className={freeChoice ? 'action-btn' : 'action-btn primary'} onClick={() => handlePendingAction(true)}>
                        {!freeChoice ? (zh ? '继续' : 'Continue') : freePlayPendingAction.repeatable ? t('done') : t('decline')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && moleAction && !selectedCard && (
            <MoleActions action={moleAction} player={myPlayer} choose={choiceId =>
                send('resolve_pending_action', { roomCode, choiceId, decline: choiceId === undefined })} />
        )}
        {isMyTurn && handSelectionPendingAction && (
            <div className="pending-action">
                <strong>{handExchangePendingAction
                    ? zh ? '选几张手牌放入洞穴，就从牌库补抽几张' : 'Move cards to your cave and draw as many from the deck'
                    : zh ? '选手牌，背面朝上免费种成树苗' : 'Select cards to plant face down for free'}</strong>
                <button className="action-btn primary" disabled={!costCardIds.length} onClick={() => handlePendingAction(false)}>
                    {!costCardIds.length ? (zh ? '先选手牌' : 'Select cards') : handExchangePendingAction
                        ? zh ? '换 ' + costCardIds.length + ' 张' : 'Exchange ' + costCardIds.length
                        : zh ? '种 ' + costCardIds.length + ' 棵树苗' : 'Plant ' + costCardIds.length + (costCardIds.length === 1 ? ' sapling' : ' saplings')}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>{t('decline')}</button>
            </div>
        )}
        {isMyTurn && takeAllPendingAction && (
            <div className="pending-action">
                <strong>{zh ? '拿取空地中所有带「' + translateCardTag(takeAllPendingAction.eligibleTag) + '」符号的牌'
                    : 'Take all clearing cards with the ' + takeAllPendingAction.eligibleTag + ' symbol'}</strong>
                {myPlayer.hand.length + takeAllPendingAction.count > 10 && <span>
                    {zh ? '手牌会超过 10 张，只能跳过' : 'Over the 10-card limit. Skip this action.'}
                </span>}
                <button
                    className="action-btn primary"
                    disabled={myPlayer.hand.length + takeAllPendingAction.count > 10}
                    onClick={() => handlePendingAction(false)}
                >
                    {zh ? '拿取 ' + takeAllPendingAction.count + ' 张' : 'Take all ' + takeAllPendingAction.count}
                </button>
                <button className="action-btn" onClick={() => handlePendingAction(true)}>
                    {t('decline')}
                </button>
            </div>
        )}
        {isMyTurn && triggeredDrawAction && (
            <div className="pending-action">
                <span className="step-count">{zh ? '剩余 ' + triggeredDrawAction.triggers.length + ' 次' : triggeredDrawAction.triggers.length + ' left'}</span>
                <strong>{zh ? '选择效果，每次抽 1 张' : 'Choose an effect to draw 1'}</strong>
                {triggeredDrawAction.triggers.map(trigger => (
                    <button
                        key={trigger.id}
                        className="action-btn tour-trigger"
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
            <strong>{zh ? '预览 · 树苗免费种下，无树种和能力' : 'Preview · Free sapling. No species or abilities.'}</strong>
            <button className="action-btn primary" onClick={lesson && !guide ? resetCardSelection : handlePlayCard}>
                {lesson && !guide ? (zh ? '本课先选白桦' : 'Choose the birch instead')
                    : paidPlayPendingAction ? t('moleSapling') : zh ? '确认种树苗' : 'Plant sapling'}
            </button>
            <button className="action-btn" onClick={stepBack}>{zh ? '返回选牌' : 'Back to card'}</button>
        </> : <>
            {showPlacement ? <div className="slot-guide">
                <strong>{openSlots.length ? (zh ? '预览 · 选高亮位置，确定打出哪一侧' : 'Preview · Choose a highlighted spot to pick a side')
                    : guide ? (zh ? '这次种成树苗' : 'Plant as a sapling') : lesson ? (zh ? '本课先选高亮的白桦' : 'Select the highlighted birch for this lesson')
                    : freePlayPendingAction ? (zh ? '没有合适的位置，请换一张牌' : 'No matching spot. Choose another card.')
                    : !myPlayer.forest.length ? (zh ? '先种树，或把这张牌种成树苗' : 'Plant a tree first or use this card as a sapling')
                    : (zh ? '没有合适的位置，可改种树苗或换牌' : 'No matching spot. Plant a sapling or choose another card.')}</strong>
                {detailed && (flat || unavailable) && openSlots.map(slot => {
                    const side = selectedCard.species[half(slot)];
                    return <span key={slot}>{direction[slot]} · {speciesName(side.name)} · {t('cost')} {freePlayPendingAction ? 0 : side.speciesData.cost}</span>;
                })}
            </div>
                : <>
                    <div className="hud-price">
                        <strong><span className="draft-label">{zh ? '预览' : 'Preview'}</span>{selectedName}{selectedPlacement && ' · #' + (selectedPlacement.treeIndex + 1) + ' ' + direction[selectedPlacement.slot]}</strong>
                        {(detailed || !hasEnoughPayment) && <span>
                            {freePlayPendingAction?.suppressEffectsAndBonus
                                ? zh ? '免费打出，不触发这张牌的效果或奖励' : 'Free play. This card’s effect and bonus won’t apply.'
                                : paidPlayPendingAction && costCardIds.length && hasEnoughPayment ? t('molePayment')
                                : paymentHint(effectiveCost, costCardIds.length, myPlayer.hand.length - 1, zh)}
                        </span>}
                        {matching && symbol && <span className="payment-bonus">
                            <GameIcon name={iconForTreeSymbol(symbol)} />
                            {bonusHint(zh ? translateTreeSymbol(symbol) : symbol, enoughMatches, allMatch, hasEnoughPayment, zh)}
                        </span>}
                    </div>
                    {effectiveCost > 0 && (guide
                        ? <PaymentSlots paid={costCardIds} cards={myPlayer.hand} cost={effectiveCost} matches={matching} />
                        : <span className="step-count">{t('cost')} {costCardIds.length}/{effectiveCost}</span>)}
                    {suggestion && <button className="action-btn" key="suggest" onClick={event => {
                        focusConfirmation.current = event.detail === 0;
                        setConfirmationGuard(event.detail === 0 ? undefined : event.timeStamp);
                        setCostCardIds(suggestion);
                    }}>
                        {zh ? '选齐匹配牌' : 'Select matches'}
                    </button>}
                    {hasEnoughPayment && <button className="action-btn primary" key="confirm"
                        ref={node => {
                            if (node && focusConfirmation.current) {
                                focusConfirmation.current = false;
                                node.focus();
                            }
                        }}
                        disabled={cue?.correction || !canConfirm || confirmationGuard !== undefined} onClick={handlePlayCard}>
                        {playLabel}
                    </button>}
                </>}
            {!selectedPlacement && !costCardIds.length && <button className="action-btn help-step" aria-label={t('rules')} onClick={() => onOpenRules(rulesContext)}>?</button>}
            {(selectedPlacement || costCardIds.length > 0) && <button className="action-btn" onClick={stepBack}>
                <HudIcon name="back" />{costCardIds.length ? (zh ? '撤回 1 张' : 'Undo 1') : (zh ? '重选位置' : 'Change spot')}
            </button>}
            {(!pendingAction || paidPlayPendingAction) && !costCardIds.length && (!selectedPlacement || insufficient) && (!lesson || guide?.step.choices[0]?.data.asSapling || (lesson.chapter === 1 && showPlacement)) && <button className="action-btn tour-sapling" onClick={() => setSapling(true)}>{t('playSapling')}</button>}
            <button className="action-btn subtle" onClick={resetCardSelection}>{t('cancelPlay')}</button>
        </>)}
    </>);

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
                    isSelected={takeAllPendingAction
                        ? item.species.some(side => side.speciesData.tags.includes(takeAllPendingAction.eligibleTag))
                        : canClickClearing ? clearingCardIds.includes(item.cardId) : undefined}
                    onClick={canClickClearing && (!guide || guide.step.choices.some(({data}) =>
                        (data.source === 'clearing' && data.cardId === item.cardId) || data.cardIds?.includes(item.cardId))) && (!clearingPendingAction || clearingPendingAction.count === 1 ||
                        clearingCardIds.length < clearingPendingAction.count || clearingCardIds.includes(item.cardId))
                        ? () => setClearingCardIds(ids => toggleClearingCard(ids, item.cardId, clearingPendingAction?.count ?? 1)) : undefined} />)}
            </div>
        </section>
    );
    const drawLabel = (canDrawDeck ? t('takeDeckNow') + ' · ' : '') + t('deckCount', { count: gameState.deckCount });
    const controls = <>
        <button className="hud-accent hud-draw" aria-label={drawLabel} title={drawLabel}
            onClick={() => draw('deck')} disabled={!canDrawDeck}>
            <HudIcon name="cards" />
            {canDrawDeck ? <>
                <span className="hud-wide">{zh ? '牌库抽 1 张' : 'Draw 1 from deck'}</span>
                <span className="hud-short">{zh ? '抽 1 张' : 'Draw 1'}</span>
            </> : <span>{zh ? '牌库' : 'Deck'}</span>}
            <b className="deck-left">{gameState.deckCount}</b>
        </button>
        <button className="hud-public-toggle" disabled={requireClearing}
            aria-expanded={clearing} aria-controls={clearing ? 'clearing' : undefined} aria-label={(clearing ? zh ? '收起空地' : 'Collapse clearing' : zh ? '展开空地' : 'Show clearing') + ' · ' + gameState.clearing.length}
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

    const turnLabel = isMyTurn ? t('yourTurn') : t('waitingFor', { name: activePlayer?.name ?? '' });
    const turnNumber = gameState.turnNumber + 1;
    const turnStage = pendingAction?.kind === 'initialMulligan' ? (zh ? '起手换牌' : 'Opening hand')
        : zh ? `第 ${turnNumber} 回合` : `Turn ${turnNumber}`;
    const historyLabel = zh ? '回合记录' : 'Turn history';
    const titles = {
        cave: t('myCave', { count: myPlayer.cave.length }),
        score: t('scoreBreakdown'), players: t('chooseForest'),
        menu: zh ? '游戏菜单' : 'Game menu',
        leave: zh ? '离开本局？' : 'Leave this game?',
        hand: zh ? '卡牌速查' : 'Inspect cards',
    };
    const inspect = () => clearingPick ? setReading({ card: clearingPick, side: 0 }) : selectedCard
        ? setReading({ card: selectedCard, side: selectedSpeciesIndex })
        : setPanel('hand');
    const shelf = (cards: EnhancedCard[]) => <div className="field-cards">
        {!cards.length && <span>{t('empty')}</span>}
        {cards.map(card => <button key={card.cardId} onClick={() => setReading({ card, side: 0 })}>
            <span className="field-art" style={getCardArtwork(card)} />
            {cardNames(card)}
        </button>)}
    </div>;
    const takeOver = (event: { target: EventTarget }) => {
        if (isMyTurn && playback.play && event.target instanceof Element && event.target.closest('.hud-dock')) playback.skip();
    };
    return <CardHelp.Provider value={onOpenRules}><main ref={board} className="game-board forest-play forest-hud" data-hand={visibleMode} data-lesson={lesson?.chapter} data-tutorial={guide?.step.key} lang={language}
        onPointerDownCapture={takeOver} onClickCapture={takeOver}
        onKeyDownCapture={event => {
            if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) takeOver(event);
            // A held Enter must not activate the next ability when focus moves.
            if (event.repeat && event.key === 'Enter' && event.target instanceof HTMLButtonElement) event.preventDefault();
        }}>
        <HudHeader>
            <div className="hud-cluster">
                {lesson ? <button className="learn-index" onClick={lesson.courses}>
                    <HudIcon name="back" />{guide ? (zh ? '教学 ' : 'Act ') + guide.step.act + '/5' : (zh ? '课程 ' : 'Lessons ') + lesson.chapter + '/3'}
                </button> : <button className="journal-button" aria-haspopup="dialog"
                    data-mine={isMyTurn} title={turnStage + ' · ' + turnLabel + ' · ' + historyLabel} aria-label={turnLabel + ' · ' + historyLabel} onClick={() => setJournal(true)}>
                    <span className="hud-wide turn-stage">{turnStage}</span>
                    <span className={'hud-turn' + (isMyTurn ? ' active' : '')}>
                        {turnLabel}
                    </span>
                    {!isMyTurn && <span className="turn-seat" aria-hidden="true">{activePlayer?.name}</span>}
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
                {lesson && !guide ? <button onClick={lesson.replay} aria-label={zh ? '再练一次' : 'Restart lesson'}>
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
        {!lesson && connected && <TurnNotice key={roomCode} state={gameState} playerId={myPlayer.id}
            stage={turnStage} label={turnLabel} />}
        {panel && <FieldPanel kind={panel === 'cave' ? 'my-cave' : 'field-' + panel}
            title={titles[panel]} onClose={close}>
            {panel === 'score' && <>
                {scoreDetails(gameState.myScoreBreakdown, gameState.myScore)}
                <button onClick={() => onOpenRules('scoring')}>{zh ? '计分规则' : 'Scoring rules'} →</button>
            </>}
            {panel === 'hand' && <>
                <small>{zh ? '长按卡牌或按 I 查看详情。等待时也可直接点牌查看。' : 'Hold a card or press I to inspect. Between turns you can tap any card here.'}</small>
                <h3>{t('myHand', { count: myPlayer.hand.length })}</h3>
                {shelf(handOrder.cards)}
                <h3>{clearingLabel}</h3>
                {shelf(gameState.clearing)}
            </>}
            {panel === 'cave' && <>
                {shelf(myPlayer.cave)}
                <button onClick={() => onOpenRules('scoring')}>{zh ? '计分规则' : 'Scoring rules'} →</button>
            </>}
            {panel === 'players' && gameState.players.map(player => (
                <button key={player.id} aria-pressed={scenePlayer?.id === player.id}
                    onClick={() => { playback.skip(); setViewedForestPlayerId(!lesson && player === activePlayer ? undefined : player.id); close(); }}>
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
                <div className="field-sides">{[true, false].map(value => <button key={String(value)} aria-pressed={detailed === value}
                    onClick={() => {
                        setDetailed(value);
                        localStorage.setItem('forest-hints', value ? 'detailed' : 'compact');
                    }}>{value ? zh ? '详细提示' : 'Full hints' : zh ? '精简提示' : 'Brief hints'}</button>)}</div>
                {guide && <>
                    <button onClick={guide.manual}>{zh ? '重温序章' : 'Review basics'}</button>
                    <button disabled={!guide.back} onClick={guide.back}>{zh ? '回到上一步' : 'Undo last move'}</button>
                </>}
                {(!lesson || guide) && <button onClick={() => setJournal(true)}>{historyLabel}</button>}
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
        {reading && <CardDetails {...reading} close={() => setReading(undefined)} />}
        {journal && <Journal state={gameState} playerId={myPlayer.id} close={() => setJournal(false)} />}
        {submitting && <div className="turn-submitting" role="status">{zh ? '正在提交…' : 'Submitting…'}</div>}
        <PlanningForest watching={watching} forest={myPlayer.forest}
            inspect={(card, side, slot) => setReading({ card, side, slot })}>
            {syncHint ? <div className="turn-feedback sync-hint" role="status">{syncHint}</div>
                : playback.play ? <TablePlayback play={playback.play} state={gameState} playerId={myPlayer.id} skip={playback.skip} />
                : connected && <TurnFeedback key={roomCode} state={gameState} playerId={myPlayer.id} />}
            <section className="hud-scene" data-owner={scenePlayer?.id}>
                <ForestBoard winter={gameState.winterCardsDrawn} flat={flat || unavailable} key={JSON.stringify([roomCode, playerId, scenePlayer?.id])}
                    bookmark={bookmarks(scenePlayer?.id)} forest={sceneForest} arrival={arrival} watching={watching}
                    focusOnDrop={drag.focus} dragging={drag.card?.isSplitCard ? drag.card : undefined}
                    selected={isViewingMyForest && !sapling ? selectedCard : undefined}
                    placement={isViewingMyForest && !drag.card ? selectedPlacement : undefined}
                    available={(tree, side) => !sapling && isViewingMyForest && canPlaceInSlot(tree, side, drag.card)} onPlace={handleSelectPlacement}
                    onPlant={canConfirm && !cue?.correction && !sapling && confirmationGuard === undefined ? handlePlayCard : undefined}
                    plantLabel={paidPlayPendingAction ? t('moleAddTree', { name: selectedName }) : undefined}
                    free={Boolean(freePlayPendingAction)} readOnly={watching || locked || !isViewingMyForest || !isMyTurn}
                    onFailed={() => setUnavailable(true)} />
            </section>
        </PlanningForest>
        {cue && !panel && !journal && !reading && !drag.card && <TutorialOverlay
            {...(isViewingMyForest ? cue : { target: '.tour-return', text: '' })}
            state={gameState} />}
        {drag.overlay(drop, !!freePlayPendingAction, noSpot)}
        <HandDock onLift={canDrag ? drag.start : undefined}
            sortable={!lesson && connected && !isMyTurn && !locked && !gameState.gameEnded} onReorder={handOrder.move}
            cards={handOrder.cards} selected={selectedCard} payments={sapling ? [] : costCardIds} busy={locked} canPick={canPick}
            goal={guide ? undefined : lesson?.goal}
            tutorialSymbol={guide?.step.key === 'deer' && matching && symbol ? iconForTreeSymbol(symbol) : undefined}
            matches={guide && selectedCard && !showPlacement && !hasEnoughPayment
                ? guide.step.choices.flatMap(option => option.data.costCardIds ?? []) : enoughMatches && allMatch && !hasEnoughPayment ? matching : freeCards}
            speciesIndex={showPlacement || sapling ? undefined : selectedSpeciesIndex}
            onPick={canClickHand ? handleCardClick : undefined} mode={visibleMode} onMode={setMode}
            actions={actions} controls={controls}
            trays={{ clearing: publicCards, requireHand }} />
    </main></CardHelp.Provider>;
}
