import { placeCard, previewMole, type Placement, type PlayRequest } from './playPlan';
import { type EnhancedCard, createEnhancedCard, getCardBonus, getCardEffect, isTreeCard } from './cards';
import { createDeck } from './deck';
import { abilitiesFor, executeEffect, executeBonus, isSelectableEffect, drawCardsOneByOne, revealCardToClearing } from './effectsEngine';
import { calculatePlayerScore } from './scoringEngine';
import type { PendingMoleOrder, PendingPaidCardPlays, PendingAction, PublicAction, PublicMove, TriggeredDrawChoice } from '../../../shared/types';
import type { CardTag } from './cardDefinitions';
import type { DeckType } from './cardDefinitions';

export interface PlacedCard {
    card: EnhancedCard;
    speciesIndex: number;
    playedTurn?: number;
}

export interface PlacedTree {
    tree: EnhancedCard;
    isSapling?: boolean;
    isShrub?: boolean;
    treePlayedTurn?: number;
    top?: PlacedCard[];
    bottom?: PlacedCard[];
    left?: PlacedCard[];
    right?: PlacedCard[];
}

interface DeferredCardResolution {
    player: Player;
    card: EnhancedCard;
    speciesIndex: number;
    placedTree: PlacedTree;
    targetSlot?: 'top' | 'bottom' | 'left' | 'right';
    bonusActive: boolean;
    resolvingPendingAction?: PendingAction;
    freePlay: boolean;
    pendingPaidPlay: boolean;
    suppressEffectsAndBonus: boolean;
}

interface DeferredCardResolutionSnapshot {
    playerId: string;
    cardId: number;
    speciesIndex: number;
    treeIndex: number;
    targetSlot?: 'top' | 'bottom' | 'left' | 'right';
    bonusActive: boolean;
    resolvingPendingAction?: PendingAction;
    freePlay: boolean;
    pendingPaidPlay: boolean;
    suppressEffectsAndBonus: boolean;
}

export interface GameSnapshotV1 {
    version: 1;
    revision?: number;
    history?: PublicMove[];
    players: Omit<Player, 'socketId'>[];
    deck: EnhancedCard[];
    clearing: EnhancedCard[];
    activePlayerIndex: number;
    winterCardsDrawn: number;
    gameEnded: boolean;
    cardsRemovedFromGame: EnhancedCard[];
    pendingAction?: PendingAction;
    pendingActions: PendingAction[];
    extraTurnsPending: number;
    turnNumber: number;
    startingPlayerId: string;
    includedDecks: DeckType[];
    deferredCardResolution?: DeferredCardResolutionSnapshot;
    triggeredDrawCompletion?: 'resumeCard' | 'completeAction';
    deferredChoiceResolutions: [string, DeferredCardResolutionSnapshot][];
    deferredBonusResolutions: [string, {
        resolution: DeferredCardResolutionSnapshot;
        useBonus: boolean;
    }][];
    resolutionSequence: number;
    mulliganResolved: string[];
}

export interface Player {
    id: string;      // Stable persistent ID (UUID)
    socketId: string; // Current temporary socket ID
    name: string;
    isHost: boolean;
    hand: EnhancedCard[];
    forest: PlacedTree[];
    cave: EnhancedCard[]; // Cards in cave (score 1 point each)
}

const publicHistoryLimit = 20;

export class GameState {
    revision = 0;
    history: PublicMove[] = [];
    players: Map<string, Player>;
    deck: EnhancedCard[];
    clearing: EnhancedCard[];
    activePlayerIndex: number;
    winterCardsDrawn: number;
    gameEnded: boolean;
    cardsRemovedFromGame: EnhancedCard[];
    pendingAction?: PendingAction;
    private pendingActions: PendingAction[];
    private extraTurnsPending: number;
    turnNumber: number;
    startingPlayerId: string;
    includedDecks: DeckType[];
    private deferredCardResolution?: DeferredCardResolution;
    private triggeredDrawCompletion?: 'resumeCard' | 'completeAction';
    private deferredChoiceResolutions: Map<string, DeferredCardResolution>;
    private deferredBonusResolutions: Map<string, { resolution: DeferredCardResolution; useBonus: boolean }>;
    private resolutionSequence: number;
    private mulliganResolved: Set<string>;

    constructor(playerCount: number = 2) {
        this.players = new Map();
        this.deck = createDeck(playerCount);
        this.clearing = [];
        this.activePlayerIndex = 0;
        this.winterCardsDrawn = 0;
        this.gameEnded = false;
        this.cardsRemovedFromGame = [];
        this.pendingActions = [];
        this.extraTurnsPending = 0;
        this.turnNumber = 0;
        this.startingPlayerId = '';
        this.includedDecks = ['basic'];
        this.deferredChoiceResolutions = new Map();
        this.deferredBonusResolutions = new Map();
        this.resolutionSequence = 0;
        this.mulliganResolved = new Set();
    }

    toSnapshot(): GameSnapshotV1 {
        const snapshot: GameSnapshotV1 = {
            version: 1,
            revision: this.revision,
            history: this.history,
            players: Array.from(this.players.values()).map(({ socketId: _socketId, ...player }) => player),
            deck: this.deck,
            clearing: this.clearing,
            activePlayerIndex: this.activePlayerIndex,
            winterCardsDrawn: this.winterCardsDrawn,
            gameEnded: this.gameEnded,
            cardsRemovedFromGame: this.cardsRemovedFromGame,
            pendingAction: this.pendingAction,
            pendingActions: this.pendingActions,
            extraTurnsPending: this.extraTurnsPending,
            turnNumber: this.turnNumber,
            startingPlayerId: this.startingPlayerId,
            includedDecks: this.includedDecks,
            deferredCardResolution: this.deferredCardResolution
                ? this.snapshotResolution(this.deferredCardResolution)
                : undefined,
            triggeredDrawCompletion: this.triggeredDrawCompletion,
            deferredChoiceResolutions: Array.from(this.deferredChoiceResolutions, ([id, resolution]) => [
                id,
                this.snapshotResolution(resolution)
            ]),
            deferredBonusResolutions: Array.from(this.deferredBonusResolutions, ([id, deferred]) => [
                id,
                { resolution: this.snapshotResolution(deferred.resolution), useBonus: deferred.useBonus }
            ]),
            resolutionSequence: this.resolutionSequence,
            mulliganResolved: Array.from(this.mulliganResolved)
        };
        return JSON.parse(JSON.stringify(snapshot)) as GameSnapshotV1;
    }

    static fromSnapshot(snapshot: GameSnapshotV1): GameState {
        if (!snapshot || snapshot.version !== 1) {
            throw new Error(`Unsupported game snapshot version: ${String(snapshot?.version)}`);
        }
        const game = new GameState(Math.max(snapshot.players.length, 2));
        game.players = new Map(snapshot.players.map(player => [player.id, {
            ...player,
            socketId: ''
        }]));
        game.revision = snapshot.revision ?? 0;
        game.history = snapshot.history ?? [];
        game.deck = snapshot.deck;
        game.clearing = snapshot.clearing;
        game.activePlayerIndex = snapshot.activePlayerIndex;
        game.winterCardsDrawn = snapshot.winterCardsDrawn;
        game.gameEnded = snapshot.gameEnded;
        game.cardsRemovedFromGame = snapshot.cardsRemovedFromGame;
        game.pendingAction = snapshot.pendingAction;
        game.pendingActions = snapshot.pendingActions;
        game.extraTurnsPending = snapshot.extraTurnsPending;
        game.turnNumber = snapshot.turnNumber;
        game.startingPlayerId = snapshot.startingPlayerId;
        game.includedDecks = snapshot.includedDecks;
        game.triggeredDrawCompletion = snapshot.triggeredDrawCompletion;
        game.resolutionSequence = snapshot.resolutionSequence;
        game.mulliganResolved = new Set(snapshot.mulliganResolved);
        game.deferredCardResolution = snapshot.deferredCardResolution
            ? game.restoreResolution(snapshot.deferredCardResolution)
            : undefined;
        game.deferredChoiceResolutions = new Map(snapshot.deferredChoiceResolutions.map(([id, resolution]) => [
            id,
            game.restoreResolution(resolution)
        ]));
        game.deferredBonusResolutions = new Map(snapshot.deferredBonusResolutions.map(([id, deferred]) => [
            id,
            { resolution: game.restoreResolution(deferred.resolution), useBonus: deferred.useBonus }
        ]));
        return game;
    }

    private snapshotResolution(resolution: DeferredCardResolution): DeferredCardResolutionSnapshot {
        const treeIndex = resolution.player.forest.indexOf(resolution.placedTree);
        if (treeIndex < 0) throw new Error('Cannot snapshot a deferred resolution with an unknown tree');
        return {
            playerId: resolution.player.id,
            cardId: resolution.card.cardId,
            speciesIndex: resolution.speciesIndex,
            treeIndex,
            targetSlot: resolution.targetSlot,
            bonusActive: resolution.bonusActive,
            resolvingPendingAction: resolution.resolvingPendingAction,
            freePlay: resolution.freePlay,
            pendingPaidPlay: resolution.pendingPaidPlay,
            suppressEffectsAndBonus: resolution.suppressEffectsAndBonus
        };
    }

    private restoreResolution(snapshot: DeferredCardResolutionSnapshot): DeferredCardResolution {
        const player = this.players.get(snapshot.playerId);
        if (!player) throw new Error(`Snapshot references unknown player ${snapshot.playerId}`);
        const placedTree = player.forest[snapshot.treeIndex];
        if (!placedTree) throw new Error(`Snapshot references unknown tree ${snapshot.treeIndex}`);
        const card = this.findCard(snapshot.cardId) ?? createEnhancedCard(snapshot.cardId);
        if (!card) throw new Error(`Snapshot references unknown card ${snapshot.cardId}`);
        return {
            player,
            card,
            speciesIndex: snapshot.speciesIndex,
            placedTree,
            targetSlot: snapshot.targetSlot,
            bonusActive: snapshot.bonusActive,
            resolvingPendingAction: snapshot.resolvingPendingAction,
            freePlay: snapshot.freePlay,
            pendingPaidPlay: snapshot.pendingPaidPlay,
            suppressEffectsAndBonus: snapshot.suppressEffectsAndBonus
        };
    }

    private findCard(cardId: number): EnhancedCard | undefined {
        const directCards = [this.deck, this.clearing, this.cardsRemovedFromGame];
        for (const cards of directCards) {
            const found = cards.find(card => card.cardId === cardId);
            if (found) return found;
        }
        for (const player of this.players.values()) {
            const found = [...player.hand, ...player.cave].find(card => card.cardId === cardId);
            if (found) return found;
            for (const tree of player.forest) {
                if (tree.tree.cardId === cardId) return tree.tree;
                for (const slot of ['top', 'bottom', 'left', 'right'] as const) {
                    const placed = tree[slot]?.find(candidate => candidate.card.cardId === cardId);
                    if (placed) return placed.card;
                }
            }
        }
        return undefined;
    }

    addPlayer(id: string, socketId: string, name: string, isHost: boolean = false) {
        this.players.set(id, {
            id,
            socketId,
            name,
            isHost,
            hand: [],
            forest: [],
            cave: []
        });
    }

    removePlayer(id: string) {
        this.players.delete(id);
    }

    reconnectPlayer(id: string, socketId: string) {
        const player = this.players.get(id);
        if (!player) throw new Error('Player not found');
        player.socketId = socketId;
    }

    // Keep the cursor independent of revision. A single request can cause several
    // public events, and actions like cancelling a draw produce none.
    recordMove(playerId: string, action: PublicAction) {
        const seq = (this.history[this.history.length - 1]?.seq ?? 0) + 1;
        this.history = [...this.history.slice(1 - publicHistoryLimit), { ...action, playerId, seq, turn: this.turnNumber }];
    }

    startGame(startingPlayerId?: string, includedDecks: DeckType[] = ['basic']) {
        if (this.players.size < 2 || this.players.size > 5) {
            throw new Error('Forest Shuffle requires 2-5 players');
        }
        const selectedStartingPlayerId = startingPlayerId ?? Array.from(this.players.keys())[0];
        if (!this.players.has(selectedStartingPlayerId)) {
            throw new Error('Starting player must be in the game');
        }
        const uniqueDecks = [...new Set(includedDecks)];
        if (!uniqueDecks.includes('basic') || uniqueDecks.some(deck =>
            deck !== 'basic' && deck !== 'alpine' && deck !== 'edge'
        )) {
            throw new Error('The base deck is required and every selected deck must be supported');
        }
        this.history = [];
        this.startingPlayerId = selectedStartingPlayerId;
        this.includedDecks = uniqueDecks;
        this.deck = createDeck(this.players.size, this.includedDecks);
        this.clearing = [];
        this.winterCardsDrawn = 0;
        this.gameEnded = false;
        this.cardsRemovedFromGame = [];
        this.pendingAction = undefined;
        this.pendingActions = [];
        this.extraTurnsPending = 0;
        this.turnNumber = 0;
        this.deferredCardResolution = undefined;
        this.triggeredDrawCompletion = undefined;
        this.deferredChoiceResolutions.clear();
        this.deferredBonusResolutions.clear();
        this.resolutionSequence = 0;
        this.mulliganResolved.clear();
        this.activePlayerIndex = 0;
        this.players.forEach(player => {
            player.hand = [];
            player.forest = [];
            player.cave = [];
            // Draw 6 cards for each player
            drawCardsOneByOne(this, player, 6, false);
        });
        this.prepareInitialMulligans();
    }

    drawCards(count: number, targetPlayer?: Player): EnhancedCard[] {
        // Use provided player, or find the active player for context
        let player = targetPlayer;
        if (!player) {
            const activePlayerId = Array.from(this.players.keys())[this.activePlayerIndex];
            player = this.players.get(activePlayerId);
        }

        if (player) {
            return drawCardsOneByOne(this, player, count);
        } else {
            // Fallback for draws before game start
            const drawn: EnhancedCard[] = [];
            for (let i = 0; i < count; i++) {
                const card = this.deck.shift();
                if (card) {
                    drawn.push(card);
                    if (card.isWinterCard) {
                        this.winterCardsDrawn++;
                        if (this.winterCardsDrawn >= 3) this.gameEnded = true;
                    }
                }
            }
            return drawn;
        }
    }

    // Actions
    playerDrawsTwo(
        playerId: string,
        firstSource?: 'deck' | 'clearing',
        firstCardId?: number
    ) {
        this.assertActionAllowed(playerId);
        const activePlayerId = Array.from(this.players.keys())[this.activePlayerIndex];
        const player = this.players.get(activePlayerId);
        if (!player) return;

        const drawCapacity = 10 - player.hand.length;
        if (drawCapacity <= 0) {
            throw new Error('A player with 10 cards must play a card');
        }
        if (firstSource !== undefined && firstSource !== 'deck' && firstSource !== 'clearing') {
            throw new Error('Choose either the deck or the clearing');
        }
        const cardsToDraw = Math.min(2, drawCapacity);
        if (firstSource === 'clearing') {
            if (firstCardId === undefined || !this.clearing.some(card => card.cardId === firstCardId)) {
                throw new Error('The selected card is no longer in the clearing');
            }
        }
        this.pendingAction = {
            kind: 'chooseDrawSource',
            playerId,
            remaining: cardsToDraw,
            canCancel: true,
            optional: false,
            prompt: `Choose the source for card 1 of ${cardsToDraw}`
        };

        if (firstSource) {
            this.resolveDrawSource(
                this.pendingAction,
                firstSource === 'clearing' && firstCardId !== undefined ? [firstCardId] : [],
                firstSource
            );
        }
    }

    /**
     * Play a card - refactored for EnhancedCard
     * @param playerId Player ID
     * @param cardIdNum Numeric card ID from card database
     * @param costCardIds Array of card IDs to pay as cost
     * @param speciesIndex Which species on the card to play (0 or 1 for split cards)
     * @param targetTreeIndex Index of tree in forest to attach to (for non-tree cards)
     * @param targetSlot Which slot to place in
     */
    playCard(
        playerId: string,
        cardIdNum: number,
        costCardIds: number[],
        speciesIndex: number = 0,
        targetTreeIndex?: number,
        targetSlot?: 'top' | 'bottom' | 'left' | 'right',
        asSapling: boolean = false
    ) {
        this.assertActionAllowed(playerId);
        this.playCardInternal(playerId, {
            cardId: cardIdNum, costCardIds, speciesIndex, targetTreeIndex, targetSlot, asSapling
        });
    }

    private playCardInternal(
        playerId: string, play: PlayRequest,
        freeAction?: Extract<PendingAction, { kind: 'playFreeCard' }>
    ) {
        const player = this.players.get(playerId);
        if (!player) throw new Error('Player not found');
        const placement = placeCard(player, play, this.turnNumber, freeAction ? 'free' : 'normal');
        this.publishPlacements(player, [placement]);
        if (this.gameEnded) return;
        if (placement.asSapling) {
            this.finishTurn();
            return;
        }
        this.beginResolution(this.cardResolution(player, placement, freeAction));
    }

    private publishPlacements(player: Player, placements: Placement[]) {
        for (const { card, paymentCards, placedTree, targetSlot, speciesIndex, asSapling } of placements) {
            this.clearing.push(...paymentCards);
            const tree = player.forest.indexOf(placedTree) + 1;
            const paid = paymentCards.length;
            const species = card.species[speciesIndex].name;
            if (asSapling) this.recordMove(player.id, { kind: 'plant', tree, count: 1, paid });
            else {
                const face = { tree, species, cardId: card.cardId, paid, paymentCardIds: paymentCards.map(item => item.cardId) };
                this.recordMove(player.id, targetSlot
                    ? { kind: 'place', slot: targetSlot, ...face }
                    : { kind: 'plant', count: 1, ...face });
            }
        }
        for (const { card, asSapling } of placements) {
            if (asSapling || !isTreeCard(card)) continue;
            revealCardToClearing(this, player.id);
            if (this.gameEnded) {
                this.clearPendingActions();
                return;
            }
        }
    }

    private cardResolution(
        player: Player, placement: Placement,
        freeAction?: Extract<PendingAction, { kind: 'playFreeCard' }>
    ): DeferredCardResolution {
        const { card, speciesIndex, placedTree, targetSlot, bonusActive } = placement;
        return {
            player, card, speciesIndex, placedTree, targetSlot, bonusActive,
            resolvingPendingAction: freeAction,
            freePlay: Boolean(freeAction),
            pendingPaidPlay: false,
            suppressEffectsAndBonus: freeAction?.suppressEffectsAndBonus ?? false
        };
    }

    private beginResolution(resolution: DeferredCardResolution) {
        const { player, card, speciesIndex, placedTree, targetSlot } = resolution;
        const triggers = this.getPermanentTriggers(player, card, speciesIndex, placedTree, targetSlot);
        if (triggers.length > 0) {
            this.deferredCardResolution = resolution;
            this.triggeredDrawCompletion = 'resumeCard';
            this.pendingAction = {
                kind: 'triggeredDraws',
                playerId: player.id,
                triggers,
                optional: true,
                prompt: 'Choose the order of permanent-effect draws'
            };
            return;
        }
        this.resolveCardEffects(resolution);
    }

    resolvePendingAction(
        playerId: string,
        cardIds: number[] = [],
        decline: boolean = false,
        choiceId?: string,
        useEffect: boolean = false,
        useBonus: boolean = false
    ) {
        if (this.gameEnded) throw new Error('The game has ended');
        const action = this.pendingAction;
        if (!action) throw new Error('There is no pending action');
        if (action.playerId !== playerId) throw new Error('This pending action belongs to another player');

        if (action.kind === 'initialMulligan') {
            if (cardIds.length > 0) throw new Error('Do not select cards for a mulligan');
            if (choiceId !== undefined || useEffect || useBonus) {
                throw new Error('A mulligan does not accept another choice type');
            }
            this.resolveInitialMulligan(playerId, decline);
            return;
        }

        const activePlayerId = Array.from(this.players.keys())[this.activePlayerIndex];
        if (activePlayerId !== playerId) throw new Error('Not your turn');
        if (action.kind === 'playPaidCards' || action.kind === 'chooseMoleCard') {
            if (cardIds.length || useEffect || useBonus || (decline && choiceId !== undefined)) {
                throw new Error('Invalid Mole choice');
            }
            if (action.kind === 'chooseMoleCard') {
                if (decline || !choiceId) throw new Error('Choose a card to resolve');
                this.resolveMoleCard(action, choiceId);
            } else if (decline && action.optional) {
                this.completePendingAction();
            } else if (choiceId === 'undo' && action.plans?.length) {
                action.plans.pop();
            } else if (choiceId === 'commit' && action.plans?.length) {
                this.commitMole(action);
            } else {
                throw new Error('Choose a valid Mole plan action');
            }
            return;
        }
        if (action.kind === 'chooseDrawSource') {
            if (decline) {
                if (!action.canCancel) throw new Error('A draw cannot be cancelled after taking a card');
                if (cardIds.length > 0) throw new Error('Do not select cards when cancelling a draw');
                this.pendingAction = undefined;
                return;
            }
            if (useEffect || useBonus) throw new Error('A draw-source choice does not accept ability choices');
            this.resolveDrawSource(action, cardIds, choiceId);
            return;
        }
        if (action.kind === 'chooseCardEffectAndBonus') {
            if (cardIds.length > 0 || decline || choiceId !== undefined) {
                throw new Error('Card ability choices do not accept cards, decline, or another choice ID');
            }
            this.resolveCardChoices(action, useEffect, useBonus);
            return;
        }
        if (action.kind === 'triggeredDraws') {
            this.resolveTriggeredDraw(action, cardIds, decline, choiceId);
            return;
        }
        if (decline) {
            if (!action.optional) throw new Error('This action cannot be declined');
            if (cardIds.length > 0) throw new Error('Do not select cards when declining an action');
            this.completePendingAction();
            return;
        }

        if (action.kind !== 'selectClearingCards') {
            if (action.kind === 'exchangeHandForDeck') {
                this.resolveHandExchange(playerId, cardIds);
                return;
            }
            if (action.kind === 'playSaplings') {
                this.resolveSaplingSelection(playerId, cardIds);
                return;
            }
            if (action.kind === 'takeAllMatching') {
                this.resolveTakeAllMatching(playerId, cardIds, action.eligibleTag);
                return;
            }
            throw new Error('This pending action must be completed by playing a card');
        }

        if (new Set(cardIds).size !== cardIds.length) {
            throw new Error('Selection contains duplicate cards');
        }
        if (cardIds.length !== action.count) {
            throw new Error(`Select exactly ${action.count} card(s)`);
        }

        const player = this.players.get(playerId)!;
        if (action.destination === 'hand' && player.hand.length + cardIds.length > 10) {
            throw new Error('Selected cards exceed the hand limit');
        }
        const indexes = cardIds.map(cardId => this.clearing.findIndex(card => card.cardId === cardId));
        if (indexes.some(index => index < 0)) {
            throw new Error('A selected card is no longer in the clearing');
        }

        const selectedCards = indexes.map(index => this.clearing[index]);
        indexes.sort((a, b) => b - a).forEach(index => this.clearing.splice(index, 1));
        if (action.destination === 'hand') {
            player.hand.push(...selectedCards);
            this.recordClearingDraw(playerId, selectedCards);
        } else {
            player.cave.push(...selectedCards);
            this.recordMove(playerId, { kind: 'cave', source: 'clearing', count: selectedCards.length });
        }

        this.completePendingAction();
    }

    private recordClearingDraw(playerId: string, cards: EnhancedCard[]) {
        this.recordMove(playerId, {
            kind: 'draw', source: 'clearing', count: cards.length, cardIds: cards.map(card => card.cardId)
        });
    }

    playPendingFreeCard(
        playerId: string,
        cardIdNum: number,
        speciesIndex: number = 0,
        targetTreeIndex?: number,
        targetSlot?: 'top' | 'bottom' | 'left' | 'right'
    ) {
        const action = this.pendingAction;
        if (!action || action.kind !== 'playFreeCard') {
            throw new Error('There is no pending free-card action');
        }
        this.assertPendingFreePlayAllowed(playerId, cardIdNum, speciesIndex);
        this.playCardInternal(playerId, {
            cardId: cardIdNum, costCardIds: [], speciesIndex, targetTreeIndex, targetSlot, asSapling: false
        }, action);
    }

    playPendingPaidCard(
        playerId: string,
        cardIdNum: number,
        costCardIds: number[],
        speciesIndex: number = 0,
        targetTreeIndex?: number,
        targetSlot?: 'top' | 'bottom' | 'left' | 'right',
        asSapling: boolean = false
    ) {
        const action = this.assertPendingPaidPlayAllowed(playerId);
        const player = this.players.get(playerId)!;
        const play = { cardId: cardIdNum, costCardIds, speciesIndex, targetTreeIndex, targetSlot, asSapling };
        const plans = action.plans ?? [];
        const { placements } = previewMole(player, [...plans, play], this.turnNumber);
        const bonusActive = placements[plans.length].bonusActive;
        action.plans = [...plans, { ...play, costCardIds: [...costCardIds], bonusActive }];
    }

    private commitMole(action: PendingPaidCardPlays) {
        const player = this.players.get(action.playerId)!;
        const plans = action.plans!;
        // Revalidate the whole saved plan first. Replay on the actual trees to preserve
        // references held by earlier cards in the same (possibly nested) turn.
        previewMole(player, plans, this.turnNumber);
        const placements = plans.map(plan => placeCard(player, plan, this.turnNumber, 'mole'));
        this.publishPlacements(player, placements);
        if (this.gameEnded) return;

        const choices: PendingMoleOrder['choices'] = [];
        for (const placement of placements) {
            if (placement.asSapling) continue;
            const { card, speciesIndex, placedTree, targetSlot, bonusActive } = placement;
            const species = card.species[speciesIndex];
            const { effect } = abilitiesFor(species.name);
            if ((!effect || effect === 'passive') && !bonusActive &&
                !this.getPermanentTriggers(player, card, speciesIndex, placedTree, targetSlot).length) continue;

            const id = `mole-${++this.resolutionSequence}`;
            this.deferredChoiceResolutions.set(id, this.cardResolution(player, placement));
            choices.push({
                id, cardName: species.speciesData.name, treeIndex: player.forest.indexOf(placedTree),
                slot: targetSlot, bonusActive
            });
        }
        if (choices.length) {
            this.pendingActions.unshift({
                kind: 'chooseMoleCard', playerId: player.id, optional: false, choices,
                prompt: 'Choose the next card to resolve'
            });
        }
        this.completePendingAction();
    }

    private resolveMoleCard(action: PendingMoleOrder, choiceId: string) {
        const resolution = this.deferredChoiceResolutions.get(choiceId);
        if (!resolution || !action.choices.some(choice => choice.id === choiceId)) {
            throw new Error('That card is not available for resolution');
        }
        this.deferredChoiceResolutions.delete(choiceId);
        const remaining = action.choices.filter(choice => choice.id !== choiceId);
        if (remaining.length) this.pendingActions.unshift({ ...action, choices: remaining });
        this.pendingAction = undefined;
        this.beginResolution(resolution);
    }

    private assertActionAllowed(playerId: string) {
        if (this.gameEnded) throw new Error('The game has ended');
        const activePlayerId = Array.from(this.players.keys())[this.activePlayerIndex];
        if (activePlayerId !== playerId) throw new Error('Not your turn');
        if (this.pendingAction) throw new Error('Resolve the pending action first');
    }

    private resolveCardEffects(resolution: DeferredCardResolution) {
        if (resolution.suppressEffectsAndBonus) {
            if (resolution.freePlay && resolution.resolvingPendingAction?.kind === 'playFreeCard') {
                this.pendingAction = resolution.resolvingPendingAction;
                if (!resolution.resolvingPendingAction.repeatable) this.completePendingAction();
                return;
            }
            if (resolution.resolvingPendingAction) {
                this.pendingAction = resolution.resolvingPendingAction;
                return;
            }
            this.finishTurn();
            return;
        }
        const effectText = getCardEffect(resolution.card, resolution.speciesIndex);
        const bonusText = resolution.bonusActive
            ? getCardBonus(resolution.card, resolution.speciesIndex)
            : '';
        const selectableEffectText = isSelectableEffect(resolution.card, resolution.speciesIndex, resolution.player) ? effectText : undefined;
        const selectableBonusText = bonusText || undefined;
        if (!selectableEffectText && !selectableBonusText) {
            this.applyCardChoices(resolution, false, false);
            return;
        }

        const resolutionId = `resolution-${++this.resolutionSequence}`;
        this.deferredChoiceResolutions.set(resolutionId, resolution);
        this.pendingAction = {
            kind: 'chooseCardEffectAndBonus',
            playerId: resolution.player.id,
            resolutionId,
            cardName: resolution.card.species[resolution.speciesIndex].speciesData.name,
            effectText: selectableEffectText,
            bonusText: selectableBonusText,
            optional: false,
            prompt: 'Choose which card abilities to use'
        };
    }

    private resolveCardChoices(
        action: Extract<PendingAction, { kind: 'chooseCardEffectAndBonus' }>,
        useEffect: boolean,
        useBonus: boolean
    ) {
        if (useEffect && !action.effectText) throw new Error('This card has no selectable effect');
        if (useBonus && !action.bonusText) throw new Error('This card has no active bonus');
        const resolution = this.deferredChoiceResolutions.get(action.resolutionId);
        if (!resolution) throw new Error('Missing card ability resolution');
        this.deferredChoiceResolutions.delete(action.resolutionId);
        this.pendingAction = undefined;
        this.applyCardChoices(resolution, useEffect, useBonus);
    }

    // Only resolve a face from the public forest, including for resumed permanent triggers.
    private recordAbility(player: Player, kind: 'effect' | 'bonus', cardId: number, species: string) {
        for (const tree of player.forest) {
            if (!tree.isSapling && tree.tree.cardId === cardId) {
                this.recordMove(player.id, { kind, species, cardId });
                return;
            }
            for (const slot of ['top', 'bottom', 'left', 'right'] as const) {
                if (tree[slot]?.some(item => item.card.cardId === cardId)) {
                    this.recordMove(player.id, { kind, species, cardId, slot });
                    return;
                }
            }
        }
    }

    private applyCardChoices(
        resolution: DeferredCardResolution,
        useEffect: boolean,
        useBonus: boolean
    ) {
        const { player, card, speciesIndex, placedTree, targetSlot } = resolution;
        if (useEffect) this.recordAbility(player, 'effect', card.cardId, card.species[speciesIndex].name);
        const effectResult = useEffect ? executeEffect({
            gameState: this,
            player,
            card,
            speciesIndex,
            targetTree: placedTree,
            targetSlot
        }) : { cardsDrawn: 0, cardsMoved: [], extraTurn: false, bonusActions: [] };
        if (effectResult.cardsDrawn > 0) drawCardsOneByOne(this, player, effectResult.cardsDrawn);
        if (this.gameEnded) {
            this.clearPendingActions();
            return;
        }

        this.extraTurnsPending += Number(effectResult.extraTurn);
        const effectActions = effectResult.bonusActions;
        if (effectActions.length > 0) {
            const resolutionId = `bonus-${++this.resolutionSequence}`;
            this.deferredBonusResolutions.set(resolutionId, { resolution, useBonus });
            const continuation: PendingAction = {
                kind: 'continueCardBonus',
                playerId: player.id,
                resolutionId,
                optional: false,
                prompt: ''
            };
            this.pendingActions = [
                ...effectActions.slice(1),
                continuation,
                ...this.pendingActions
            ];
            this.pendingAction = effectActions[0];
            return;
        }
        this.applyCardBonus(resolution, useBonus);
    }

    private applyCardBonus(resolution: DeferredCardResolution, useBonus: boolean) {
        const { player, card, speciesIndex, placedTree, targetSlot } = resolution;
        if (useBonus) this.recordAbility(player, 'bonus', card.cardId, card.species[speciesIndex].name);
        const bonusResult = useBonus ? executeBonus({
            gameState: this,
            player,
            card,
            speciesIndex,
            targetTree: placedTree,
            targetSlot
        }) : undefined;
        if (bonusResult?.cardsDrawn) drawCardsOneByOne(this, player, bonusResult.cardsDrawn);
        if (this.gameEnded) {
            this.clearPendingActions();
            return;
        }

        const bonusActions = bonusResult?.bonusActions ?? [];
        this.extraTurnsPending += Number(Boolean(bonusResult?.extraTurn));
        if (bonusActions.length > 0) {
            const resumeActions = resolution.resolvingPendingAction
                ? [resolution.resolvingPendingAction, ...this.pendingActions]
                : this.pendingActions;
            this.pendingActions = [...bonusActions, ...resumeActions];
            this.pendingAction = this.pendingActions.shift();
            return;
        }

        if (resolution.resolvingPendingAction) {
            this.pendingAction = resolution.resolvingPendingAction;
            return;
        }
        this.completePendingAction();
    }

    private resolveDeferredBonus(resolutionId: string) {
        const deferred = this.deferredBonusResolutions.get(resolutionId);
        if (!deferred) throw new Error('Missing deferred bonus resolution');
        this.deferredBonusResolutions.delete(resolutionId);
        this.applyCardBonus(deferred.resolution, deferred.useBonus);
    }

    private resolveTriggeredDraw(
        action: Extract<PendingAction, { kind: 'triggeredDraws' }>,
        cardIds: number[],
        decline: boolean,
        choiceId?: string
    ) {
        if (cardIds.length > 0) throw new Error('Triggered draws do not accept card selections');
        if (!decline) {
            if (!choiceId) throw new Error('Choose a permanent effect to resolve');
            const triggerIndex = action.triggers.findIndex(trigger => trigger.id === choiceId);
            if (triggerIndex < 0) throw new Error('The selected permanent effect is not available');
            const player = this.players.get(action.playerId)!;
            const { sourceName, sourceCardId } = action.triggers[triggerIndex];
            this.recordAbility(player, 'effect', sourceCardId, sourceName);
            drawCardsOneByOne(this, player, 1);
            if (this.gameEnded) {
                this.clearPendingActions();
                return;
            }
            action.triggers.splice(triggerIndex, 1);
            if (action.triggers.length > 0) return;
        }
        const completion = this.triggeredDrawCompletion;
        this.triggeredDrawCompletion = undefined;
        if (completion === 'completeAction') {
            this.pendingAction = undefined;
            this.completePendingAction();
            return;
        }
        this.resumeDeferredCardResolution();
    }

    private resumeDeferredCardResolution() {
        const resolution = this.deferredCardResolution;
        if (!resolution) throw new Error('Missing deferred card resolution');
        this.deferredCardResolution = undefined;
        this.pendingAction = undefined;
        this.resolveCardEffects(resolution);
    }

    private getPermanentTriggers(
        player: Player,
        playedCard: EnhancedCard,
        speciesIndex: number,
        targetTree: PlacedTree,
        targetSlot?: 'top' | 'bottom' | 'left' | 'right'
    ): TriggeredDrawChoice[] {
        const playedSpecies = playedCard.species[speciesIndex];
        const playedTags = playedSpecies.speciesData.tags;
        const targetIsShrub = targetTree.isShrub === true;
        const delayedTriggers = new Set(['Chanterelle', 'Fly Agaric', 'Parasol Mushroom', 'Penny Bun']);
        const triggers: TriggeredDrawChoice[] = [];
        const addTrigger = (card: EnhancedCard, placedSpeciesIndex: number, playedTurn?: number) => {
            if (card.cardId === playedCard.cardId) return;
            const species = card.species[placedSpeciesIndex];
            if (!species) return;
            const name = species.speciesData.name;
            if (delayedTriggers.has(name) && playedTurn === this.turnNumber) return;

            const matches =
                (name === 'Chanterelle' && isTreeCard(playedCard) && !targetIsShrub) ||
                (name === 'Fly Agaric' && playedTags.includes('Paw')) ||
                (name === 'Parasol Mushroom' && targetSlot === 'bottom' && !targetIsShrub) ||
                (name === 'Penny Bun' && targetSlot === 'top' && !targetIsShrub) ||
                (name === 'Craterellus Cornucopiodes' && playedTags.includes('Mountain')) ||
                (name === 'Blackthorn' && playedTags.includes('Butterfly')) ||
                (name === 'Common Hazel' && playedTags.includes('Bat')) ||
                (name === 'Elderberry' && playedTags.includes('Plant'));
            if (!matches) return;
            const sourceName = name === 'Craterellus Cornucopiodes' ? 'Black Trumpet' : name;
            triggers.push({
                id: `${card.cardId}:${placedSpeciesIndex}`,
                sourceCardId: card.cardId,
                sourceName
            });
        };

        player.forest.forEach(tree => {
            if (!tree.isSapling) addTrigger(tree.tree, 0, tree.treePlayedTurn);
            (['top', 'bottom', 'left', 'right'] as const).forEach(slot => {
                (tree[slot] ?? []).forEach(placedCard => {
                    addTrigger(placedCard.card, placedCard.speciesIndex, placedCard.playedTurn);
                });
            });
        });
        return triggers;
    }

    private getChanterelleSaplingTriggers(player: Player, saplingCount: number): TriggeredDrawChoice[] {
        const sources: Array<{ card: EnhancedCard; speciesIndex: number }> = [];
        player.forest.forEach(tree => {
            (['top', 'bottom', 'left', 'right'] as const).forEach(slot => {
                (tree[slot] ?? []).forEach(placedCard => {
                    if (placedCard.card.species[placedCard.speciesIndex]?.speciesData.name !== 'Chanterelle') return;
                    if (placedCard.playedTurn === this.turnNumber) return;
                    sources.push({ card: placedCard.card, speciesIndex: placedCard.speciesIndex });
                });
            });
        });

        return Array.from({ length: saplingCount }, (_, saplingIndex) =>
            sources.map(source => ({
                id: `${source.card.cardId}:${source.speciesIndex}:sapling:${saplingIndex}`,
                sourceCardId: source.card.cardId,
                sourceName: 'Chanterelle'
            }))
        ).flat();
    }

    private resolveHandExchange(playerId: string, cardIds: number[]) {
        if (new Set(cardIds).size !== cardIds.length) {
            throw new Error('Selection contains duplicate cards');
        }
        const player = this.players.get(playerId)!;
        const indexes = cardIds.map(cardId => player.hand.findIndex(card => card.cardId === cardId));
        if (indexes.some(index => index < 0)) {
            throw new Error('Every exchanged card must be in your hand');
        }

        const selectedCards = indexes.map(index => player.hand[index]);
        indexes.sort((a, b) => b - a).forEach(index => player.hand.splice(index, 1));
        player.cave.push(...selectedCards);
        if (selectedCards.length) this.recordMove(playerId, { kind: 'cave', source: 'hand', count: selectedCards.length });
        drawCardsOneByOne(this, player, selectedCards.length);

        if (this.gameEnded) {
            this.clearPendingActions();
            return;
        }
        this.completePendingAction();
    }

    private resolveSaplingSelection(playerId: string, cardIds: number[]) {
        if (new Set(cardIds).size !== cardIds.length) {
            throw new Error('Selection contains duplicate cards');
        }
        const player = this.players.get(playerId)!;
        const indexes = cardIds.map(cardId => player.hand.findIndex(card => card.cardId === cardId));
        if (indexes.some(index => index < 0)) {
            throw new Error('Every sapling card must be in your hand');
        }

        const selectedCards = indexes.map(index => player.hand[index]);
        indexes.sort((a, b) => b - a).forEach(index => player.hand.splice(index, 1));
        player.forest.push(...selectedCards.map(card => ({
            tree: card,
            isSapling: true,
            treePlayedTurn: this.turnNumber
        })));

        if (selectedCards.length) this.recordMove(playerId, {
            kind: 'plant', tree: player.forest.length - selectedCards.length + 1, count: selectedCards.length, paid: 0
        });
        for (let index = 0; index < selectedCards.length && !this.gameEnded; index++) {
            revealCardToClearing(this, playerId);
        }
        if (this.gameEnded) {
            this.clearPendingActions();
            return;
        }
        const chanterelleTriggers = this.getChanterelleSaplingTriggers(player, selectedCards.length);
        if (chanterelleTriggers.length > 0) {
            this.pendingAction = {
                kind: 'triggeredDraws',
                playerId,
                triggers: chanterelleTriggers,
                optional: true,
                prompt: 'Resolve Chanterelle draws for the Water Vole saplings'
            };
            this.triggeredDrawCompletion = 'completeAction';
            return;
        }
        this.completePendingAction();
    }

    private resolveTakeAllMatching(playerId: string, cardIds: number[], eligibleTag: CardTag) {
        if (cardIds.length > 0) throw new Error('This action does not accept a card selection');
        const player = this.players.get(playerId)!;
        const matchingCards = this.clearing.filter(card => card.species.some(species =>
            species.speciesData.tags.some(tag => tag.toLowerCase() === eligibleTag.toLowerCase())
        ));
        if (player.hand.length + matchingCards.length > 10) {
            throw new Error('Taking all matching cards would exceed the hand limit');
        }

        const matchingIds = new Set(matchingCards.map(card => card.cardId));
        this.clearing = this.clearing.filter(card => !matchingIds.has(card.cardId));
        player.hand.push(...matchingCards);
        if (matchingCards.length) this.recordClearingDraw(playerId, matchingCards);
        this.completePendingAction();
    }

    private assertPendingFreePlayAllowed(playerId: string, cardIdNum: number, speciesIndex: number) {
        if (this.gameEnded) throw new Error('The game has ended');
        const action = this.pendingAction;
        if (!action || action.kind !== 'playFreeCard') {
            throw new Error('There is no pending free-card action');
        }
        if (action.playerId !== playerId) throw new Error('This pending action belongs to another player');
        const activePlayerId = Array.from(this.players.keys())[this.activePlayerIndex];
        if (activePlayerId !== playerId) throw new Error('Not your turn');

        const player = this.players.get(playerId);
        const card = player?.hand.find(candidate => candidate.cardId === cardIdNum);
        if (!card) throw new Error('Card is not in player hand');
        const species = card.species[speciesIndex];
        if (!species) throw new Error('Invalid card side');
        if (action.eligibleTag && !species.speciesData.tags.some(tag =>
            tag.toLowerCase() === action.eligibleTag!.toLowerCase()
        )) {
            throw new Error(`The selected card side must have a ${action.eligibleTag} symbol`);
        }
        if (action.eligibleSpecies &&
            species.speciesData.name.toLowerCase() !== action.eligibleSpecies.toLowerCase()
        ) {
            throw new Error(`The selected card side must be ${action.eligibleSpecies}`);
        }
    }

    private assertPendingPaidPlayAllowed(playerId: string) {
        if (this.gameEnded) throw new Error('The game has ended');
        const action = this.pendingAction;
        if (!action || action.kind !== 'playPaidCards') {
            throw new Error('There is no pending paid-card action');
        }
        if (action.playerId !== playerId) throw new Error('This pending action belongs to another player');
        const activePlayerId = Array.from(this.players.keys())[this.activePlayerIndex];
        if (activePlayerId !== playerId) throw new Error('Not your turn');
        return action;
    }

    private prepareInitialMulligans() {
        const actions: PendingAction[] = Array.from(this.players.values())
            .filter(player => !player.hand.some(isTreeCard))
            .map(player => ({
                kind: 'initialMulligan' as const,
                playerId: player.id,
                optional: true as const,
                prompt: 'Your opening hand has no tree. Draw a replacement hand?'
            }));
        this.pendingAction = actions.shift();
        this.pendingActions = actions;
        this.focusActivePlayerOnPendingMulligan();
    }

    private resolveDrawSource(
        action: Extract<PendingAction, { kind: 'chooseDrawSource' }>,
        cardIds: number[],
        choiceId?: string
    ) {
        const player = this.players.get(action.playerId)!;
        if (player.hand.length >= 10) throw new Error('The hand limit has been reached');

        if (choiceId === 'deck') {
            if (cardIds.length > 0) throw new Error('Do not select a clearing card when drawing from the deck');
            this.drawCards(1, player);
        } else if (choiceId === 'clearing') {
            if (cardIds.length !== 1) throw new Error('Select exactly one clearing card');
            const clearingIndex = this.clearing.findIndex(card => card.cardId === cardIds[0]);
            if (clearingIndex < 0) throw new Error('The selected card is no longer in the clearing');
            const [card] = this.clearing.splice(clearingIndex, 1);
            player.hand.push(card);
            this.recordClearingDraw(player.id, [card]);
        } else {
            throw new Error('Choose either the deck or the clearing');
        }

        if (this.gameEnded) {
            this.clearPendingActions();
            return;
        }

        const remaining = action.remaining - 1;
        if (remaining > 0 && player.hand.length < 10) {
            this.pendingAction = {
                ...action,
                remaining,
                canCancel: false,
                prompt: 'Choose the source for your second card'
            };
            return;
        }
        this.pendingAction = undefined;
        this.finishTurn();
    }

    private resolveInitialMulligan(playerId: string, keepHand: boolean) {
        if (this.mulliganResolved.has(playerId)) throw new Error('Mulligan already resolved');
        const player = this.players.get(playerId);
        if (!player) throw new Error('Player not found');

        this.mulliganResolved.add(playerId);
        if (!keepHand) {
            this.cardsRemovedFromGame.push(...player.hand);
            player.hand = [];
            drawCardsOneByOne(this, player, 6, false);
        }

        this.pendingAction = this.pendingActions.shift();
        if (this.gameEnded) {
            this.clearPendingActions();
            return;
        }
        this.focusActivePlayerOnPendingMulligan();
    }

    private focusActivePlayerOnPendingMulligan() {
        if (this.pendingAction?.kind !== 'initialMulligan') {
            const startingIndex = Array.from(this.players.keys()).indexOf(this.startingPlayerId);
            this.activePlayerIndex = startingIndex >= 0 ? startingIndex : 0;
            return;
        }
        const playerIndex = Array.from(this.players.keys()).indexOf(this.pendingAction.playerId);
        if (playerIndex >= 0) this.activePlayerIndex = playerIndex;
    }

    private completePendingAction() {
        this.pendingAction = this.pendingActions.shift();
        if (this.pendingAction?.kind === 'chooseMoleCard' && this.pendingAction.choices.length === 1) {
            this.resolveMoleCard(this.pendingAction, this.pendingAction.choices[0].id);
            return;
        }
        if (this.pendingAction?.kind === 'continueCardBonus') {
            const resolutionId = this.pendingAction.resolutionId;
            this.pendingAction = undefined;
            this.resolveDeferredBonus(resolutionId);
            return;
        }
        if (this.pendingAction) return;

        this.finishTurn();
    }

    private clearPendingActions() {
        this.pendingAction = undefined;
        this.pendingActions = [];
        this.extraTurnsPending = 0;
        this.deferredCardResolution = undefined;
        this.triggeredDrawCompletion = undefined;
        this.deferredChoiceResolutions.clear();
        this.deferredBonusResolutions.clear();
    }

    clearClearing(playerId: string, reason: 'limit' | 'effect') {
        if (!this.clearing.length) return;
        this.recordMove(playerId, { kind: 'clear', reason, cardIds: this.clearing.map(card => card.cardId) });
        this.clearing = [];
    }

    private finishTurn() {
        if (this.clearing.length >= 10) this.clearClearing(Array.from(this.players.keys())[this.activePlayerIndex], 'limit');
        this.turnNumber++;
        if (this.extraTurnsPending > 0) {
            this.extraTurnsPending--;
            return;
        }
        this.nextTurn();
    }

    nextTurn() {
        if (!this.gameEnded) {
            this.activePlayerIndex = (this.activePlayerIndex + 1) % this.players.size;
        }
    }

    calculateScores(): Map<string, number> {
        const scores = new Map<string, number>();
        this.players.forEach(player => {
            scores.set(player.id, calculatePlayerScore(player, this));
        });
        return scores;
    }
}
