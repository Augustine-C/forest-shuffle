import { useEffect, useRef, useState } from 'react';
import { socket } from '../services/socket';
import Card from './Card';
import { useForestStyle } from './forest/useForestStyle';
import CardForest from './forest/CardForest';
import { ArtSwitch, HandDock, HudHeader, HudIcon, ViewSwitch, type HandMode } from './forest/ForestHud';
import ForestView from './forest/ForestView';
import { half, matchesSide, type Slot as ForestSlot } from './forest/composition';
import type {
    SerializedGameState,
    Player,
    EnhancedCard,
    PlacedTree,
    PendingAction,
    ScoreBreakdownItem
} from '../../../shared/types';
import { LanguageSwitcher, useI18n } from '../i18n';
import { translateCardText, translateSpeciesName } from '../data/cardTranslations.zh-CN';
import GameIcon from './GameIcon';
import { iconForDeck } from './gameIconData';

interface SelectedPlacement {
    treeIndex: number;
    slot: ForestSlot;
}

interface GameProps {
    gameState: SerializedGameState;
    playerId: string | undefined;
    roomCode: string;
    onOpenRules: () => void;
    onBackToGames: () => void;
}

export default function Game({ gameState, playerId, roomCode, onOpenRules, onBackToGames }: GameProps) {
    const { language, t } = useI18n();
    const [selectedCardId, setSelectedCardId] = useState<number | null>(null);
    const [selectedSpeciesIndex, setSelectedSpeciesIndex] = useState<number>(0);
    const [selectedPlacement, setSelectedPlacement] = useState<SelectedPlacement | null>(null);
    const [costCardIds, setCostCardIds] = useState<number[]>([]);
    const [submitting, setSubmitting] = useState(false);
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
        const unlock = () => setSubmitting(false);
        socket.on('error', unlock);
        socket.on('disconnect', unlock);
        return () => {
            socket.off('error', unlock);
            socket.off('disconnect', unlock);
        };
    }, []);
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
    const cave = caveOpen && !clearingPendingAction && !handSelectionPendingAction;
    const clearing = !cave && (Boolean(clearingPendingAction) || (clearingOpen ?? gameState.clearing.length > 0));
    const visibleMode = cave || (handSelectionPendingAction && mode === 'hidden') ? 'fan' : mode;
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
        if (action.kind === 'chooseDrawSource') return t('chooseTurnAction');
        if (language === 'en') return action.prompt;
        switch (action.kind) {
            case 'initialMulligan': return '起始手牌中没有树，是否重抽？';
            case 'selectClearingCards': return '从林间空地选择卡牌';
            case 'playFreeCard': return '免费打出一张符合条件的卡牌';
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
        setSubmitting(false);
    };

    // Keep the preview until the accepted move and updated hand arrive together.
    if (selectedCardId !== null && myPlayer && !selectedCard) {
        resetCardSelection();
        setClearingCardIds([]);
    }

    const handleCardClick = (card: EnhancedCard) => {
        if (!isMyTurn || submitting) return;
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
        } else if (selectedCardId && costCardIds.includes(card.cardId)) {
            // Remove from cost
            setCostCardIds(prev => prev.filter(id => id !== card.cardId));
        } else if (selectedCardId) {
            // A split card's forest position determines its played species and cost.
            if (selectedCard?.isSplitCard && !selectedPlacement) return;
            // Add to cost if we still need to pay
            const requiredCost = freePlayPendingAction ? 0 : selectedCard?.species[selectedSpeciesIndex]?.speciesData.cost || 0;
            if (costCardIds.length < requiredCost) {
                setCostCardIds(prev => [...prev, card.cardId]);
            }
        } else {
            // Select as card to play
            setViewedForestPlayerId(playerId);
            setSelectedCardId(card.cardId);
            setSelectedSpeciesIndex(0);
            setSelectedPlacement(null);
            setCostCardIds([]);
        }
    };

    const handleStartDraw = (source: 'deck' | 'clearing', cardId?: number) => {
        socket.emit('draw_card', { roomCode, source, cardId });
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
            socket.emit('resolve_pending_action', { roomCode, cardIds: [cardId] });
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
        socket.emit('resolve_pending_action', {
            roomCode,
            cardIds: decline ? [] : handSelectionPendingAction ? costCardIds : clearingCardIds,
            decline
        });
        setClearingCardIds([]);
        resetCardSelection();
    };

    const handleTriggeredDraw = (choiceId?: string) => {
        if (!triggeredDrawAction || !playerId) return;
        socket.emit('resolve_pending_action', {
            roomCode,
            choiceId,
            decline: choiceId === undefined
        });
    };

    const handleDrawSource = (choiceId: 'deck' | 'clearing', cardId?: number) => {
        if (!drawSourceAction || !playerId) return;
        socket.emit('resolve_pending_action', {
            roomCode,
            choiceId,
            cardIds: choiceId === 'clearing' ? [cardId ?? clearingCardIds[0]].filter((id): id is number => id !== undefined) : []
        });
        setClearingCardIds([]);
        setCaveOpen(false);
    };

    const handleCardChoices = (useEffect: boolean, useBonus: boolean) => {
        if (!cardChoiceAction || !playerId) return;
        socket.emit('resolve_pending_action', {
            roomCode,
            useEffect,
            useBonus
        });
    };

    const handleSelectPlacement = (treeIndex: number, slot: ForestSlot) => {
        if (!selectedCard || submitting) return;
        setCaveOpen(false);
        const speciesIndex = half(slot);
        if (speciesIndex !== selectedSpeciesIndex) setCostCardIds([]);
        setSelectedSpeciesIndex(speciesIndex);
        setSelectedPlacement({ treeIndex, slot });
    };

    const handlePlayCard = (treeIndex?: number, slot?: ForestSlot, asSapling = false) => {
        if (selectedCardId === null || !selectedCard || submitting || !socket.connected) return;

        const targetTreeIndex = asSapling ? undefined : treeIndex ?? selectedPlacement?.treeIndex;
        const targetSlot = asSapling ? undefined : slot ?? selectedPlacement?.slot;
        if (selectedCard.isSplitCard && !asSapling && (targetTreeIndex === undefined || !targetSlot)) {
            return;
        }

        const speciesIndex = targetSlot ? half(targetSlot) : selectedSpeciesIndex;
        const requiredCost = asSapling || freePlayPendingAction
            ? 0
            : selectedCard.species[speciesIndex]?.speciesData.cost || 0;
        if (costCardIds.length < requiredCost) {
            alert(t('needCost', { required: requiredCost, selected: costCardIds.length }));
            return;
        }

        const playEvent = freePlayPendingAction
            ? 'play_pending_card'
            : paidPlayPendingAction ? 'play_pending_paid_card' : 'play_card';
        setSubmitting(true);
        socket.emit(playEvent, {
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
        if (freePlayPendingAction?.eligibleTag && !species.speciesData.tags.includes(freePlayPendingAction.eligibleTag)) return false;
        if (freePlayPendingAction?.eligibleSpecies &&
            species.speciesData.name.toLowerCase() !== freePlayPendingAction.eligibleSpecies.toLowerCase()) return false;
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
    const canClickClearing = isMyTurn && selectedCardId === null && Boolean(
        drawSourceAction || clearingPendingAction || (!pendingAction && myPlayer && myPlayer.hand.length < 10)
    );
    const canClickHand = isMyTurn && Boolean(
        handSelectionPendingAction || freePlayPendingAction || paidPlayPendingAction || !gameState.pendingAction
    );

    if (!myPlayer) return <div>{language === 'zh-CN' ? '错误：游戏状态中找不到该玩家' : 'Error: Player not found in game state'}</div>;

    if (gameState.gameEnded) {
        return (
            <div className="game-over">
                <h1>{t('gameOver')}</h1>
                <div className="final-scores">
                    {gameState.players.map(p => (
                        <div key={p.id}>
                            {p.name}: {t('pointCount', { count: gameState.finalScores?.[p.id] ?? 0 })} {p.id === playerId ? `(${t('you')})` : ''}
                        </div>
                    ))}
                </div>
                <button onClick={onOpenRules}>{t('viewRules')}</button>
                <button onClick={onBackToGames}>{t('backHome')}</button>
            </div>
        );
    }

    const Board = flat || unavailable ? CardForest : ForestView;
    const showPlacement = selectedCard?.isSplitCard && !selectedPlacement;
    const canConfirm = hasEnoughPayment && !showPlacement && isViewingMyForest;
    const playLabel = freePlayPendingAction ? t('playFree', { name: selectedName })
        : selectedCard?.orientation === 'Tree' ? t('plantPay', { name: selectedName, cost: effectiveCost })
        : t('playPay', { name: selectedName, cost: effectiveCost });
    const showActions = !isViewingMyForest || (isMyTurn && (selectedCard || pendingAction));
    const actions = submitting ? <strong>{zh ? '正在出牌…' : 'Playing…'}</strong> : showActions && <>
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
                <strong>{pendingPrompt(drawSourceAction)}</strong>
                <button className="action-btn primary" onClick={() => handleDrawSource('deck')}>
                    {t('takeDeckNow')}
                </button>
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
                <span>{t('selectExact', { count: clearingPendingAction.count })}</span>
                <button
                    className="action-btn primary"
                    disabled={clearingCardIds.length !== clearingPendingAction.count}
                    onClick={() => handlePendingAction(false)}
                >
                    {t('confirmSelection')}
                </button>
                {clearingPendingAction.optional && (
                    <button className="action-btn" onClick={() => handlePendingAction(true)}>
                        {t('decline')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && freePlayPendingAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(freePlayPendingAction)}</strong>
                {!selectedCard && <span>{t('selectEligible')}</span>}
                {freePlayPendingAction.optional && (
                    <button className="action-btn" onClick={() => handlePendingAction(true)}>
                        {freePlayPendingAction.repeatable ? t('done') : t('decline')}
                    </button>
                )}
            </div>
        )}
        {isMyTurn && paidPlayPendingAction && (
            <div className="pending-action">
                <strong>{pendingPrompt(paidPlayPendingAction)}</strong>
                {!selectedCard && <span>{t('paidPlayHelp')}</span>}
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
                <span>{t('matchingMove')}</span>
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
                    <button className="action-btn" onClick={() => handleCardChoices(true, false)}>
                        {t('useEffectOnly')}
                    </button>
                )}
                {cardChoiceAction.bonusText && (
                    <button className="action-btn" onClick={() => handleCardChoices(false, true)}>
                        {t('useBonusOnly')}
                    </button>
                )}
                <button className="action-btn" onClick={() => handleCardChoices(false, false)}>
                    {t('useNeither')}
                </button>
            </div>
        )}

        {isMyTurn && pendingAction && !myPendingAction && <span>{t('waitingPending')}</span>}
        {isMyTurn && selectedCard && <>
            {showPlacement ? <strong>{zh ? '在森林中选择高亮位置' : 'Choose a highlighted spot in the forest'}</strong>
                : <>
                    <div className="hud-price">
                        <strong>{selectedName}{selectedPlacement && ' · #' + (selectedPlacement.treeIndex + 1)}</strong>
                        {effectiveCost > 0 && <span>
                            {zh ? '选择手牌支付' : 'Select cards to pay'} · {costCardIds.length}/{effectiveCost}
                        </span>}
                    </div>
                    <button className="action-btn primary" disabled={!canConfirm} onClick={() => handlePlayCard()}>
                        {playLabel}
                    </button>
                </>}
            {!pendingAction && <button className="action-btn" onClick={() => handlePlayCard(undefined, undefined, true)}>
                {t('playSapling')}
            </button>}
            <button className="action-btn subtle" onClick={resetCardSelection}>{t('cancelPlay')}</button>
        </>}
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
                    isCostSelected={clearingCardIds.includes(item.cardId)}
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
    const lockDrawer = Boolean(clearingPendingAction || handSelectionPendingAction || submitting);
    const drawLabel = drawSourceAction ? t('takeDeckNow') : t('drawDeck');
    const controls = <>
        <button className="hud-accent hud-draw" aria-label={drawLabel}
            title={t('deckCount', { count: gameState.deckCount })}
            onClick={() => drawSourceAction ? handleDrawSource('deck') : handleStartDraw('deck')}
            disabled={!isMyTurn || myPlayer.hand.length >= 10 || Boolean(selectedCard || (pendingAction && !drawSourceAction))}>
            <HudIcon name="cards" /><span className="hud-wide">{zh ? '抽牌' : 'Draw'}</span> {gameState.deckCount}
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
                <span className={'hud-turn' + (isMyTurn ? ' active' : '')}>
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
                        <button onClick={onOpenRules}>{t('rules')}</button>
                        <button onClick={onBackToGames}>{t('backHome')}</button>
                    </div>
                </details>
            </div>
        </HudHeader>
        <section className="hud-scene">
            <Board painted={painted} key={viewedForestPlayer?.id} forest={viewedForestPlayer?.forest ?? []}
                selected={isViewingMyForest ? selectedCard : undefined}
                placement={isViewingMyForest ? selectedPlacement : undefined}
                available={canPlaceInSlot} onPlace={handleSelectPlacement}
                onPlant={isViewingMyForest && hasEnoughPayment && !submitting ? () => handlePlayCard() : undefined}
                free={Boolean(freePlayPendingAction)} readOnly={!isViewingMyForest}
                onFailed={() => setUnavailable(true)} />
        </section>
        <HandDock cards={myPlayer.hand} selected={selectedCard} payments={costCardIds}
            speciesIndex={showPlacement ? undefined : selectedSpeciesIndex}
            onPick={canClickHand && !submitting ? handleCardClick : undefined} mode={visibleMode} onMode={openHand}
            actions={actions} controls={controls}
            trays={{ clearing: publicCards, cave: drawer, requireHand: Boolean(handSelectionPendingAction) }} />
    </main>;
}
