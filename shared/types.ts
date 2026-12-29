/**
 * Shared types for Forest Shuffle (Client and Server)
 */

export type CardOrientation = 'Tree' | 'hCard' | 'vCard' | 'wCard';

export type CardTag =
    | 'Tree' | 'Bird' | 'Plant' | 'Butterfly' | 'Mammal' | 'Amphibian' | 'Insect'
    | 'Arachnid' | 'Mushroom' | 'Alpine' | 'Bat' | 'Deer' | 'Beetle' | 'Paw' | 'Wing'
    | 'Cloven-hoofed animal' | 'Mountain' | 'Woodland Edge' | 'Shrub';

export type DeckType = 'basic' | 'alpine' | 'edge';

export type GameStatus = 'LOBBY' | 'PLAYING' | 'ENDED';

export interface AccountProfile {
    id: string;
    username: string;
    displayName: string;
}

export interface GameHistoryPage {
    games: GameSummary[];
    total: number;
    page: number;
}

export interface GameSummary {
    roomCode: string;
    status: GameStatus;
    players: Pick<Player, 'id' | 'name' | 'isHost'>[];
    currentPlayerId: string;
    activePlayerId?: string;
    isHost: boolean;
    updatedAt: string;
    completedAt?: string;
}

export type TreeSymbol =
    | 'Birch' | 'Beech' | 'Linden' | 'Oak' | 'Horse Chestnut'
    | 'Douglas Fir' | 'Silver Fir' | 'Sycamore' | 'Larix' | 'Pinus';

export interface SpeciesData {
    name: string;
    nb: number;
    tags: CardTag[];
    cost: number;
    type: string;
    effect: string;
    bonus: string;
    points: string;
}

export interface CardData {
    id?: number; // Optional on server sometimes
    type: string;
    deck: DeckType;
    species: string[];
    tree_symbol?: TreeSymbol[];
}

export interface EnhancedSpecies {
    name: string;
    speciesData: SpeciesData;
    treeSymbol?: TreeSymbol;
}

export interface EnhancedCard {
    cardId: number;
    cardData: CardData;
    orientation: CardOrientation;
    deck: DeckType;
    species: EnhancedSpecies[];
    isWinterCard: boolean;
    isSplitCard: boolean;
}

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

export interface Player {
    id: string;
    name: string;
    isHost?: boolean;
    hand: EnhancedCard[];
    handCount?: number;
    forest: PlacedTree[];
    cave: EnhancedCard[];
    caveCount?: number;
}

export interface PendingClearingSelection {
    kind: 'selectClearingCards';
    playerId: string;
    destination: 'hand' | 'cave';
    count: number;
    optional: boolean;
    prompt: string;
}

export interface PendingFreeCardPlay {
    kind: 'playFreeCard';
    playerId: string;
    eligibleTag?: CardTag;
    eligibleSpecies?: string;
    repeatable?: boolean;
    suppressEffectsAndBonus: boolean;
    optional: boolean;
    prompt: string;
}

export interface MolePlay {
    cardId: number;
    costCardIds: number[];
    speciesIndex: number;
    targetTreeIndex?: number;
    targetSlot?: 'top' | 'bottom' | 'left' | 'right';
    asSapling: boolean;
    bonusActive: boolean;
}

export interface PendingMoleOrder {
    kind: 'chooseMoleCard';
    playerId: string;
    optional: false;
    prompt: string;
    choices: {
        id: string;
        cardName: string;
        treeIndex: number;
        slot?: 'top' | 'bottom' | 'left' | 'right';
        bonusActive: boolean;
    }[];
}

export interface PendingPaidCardPlays {
    /** Private to the acting player. Older saves may omit the draft. */
    plans?: MolePlay[];
    kind: 'playPaidCards';
    playerId: string;
    optional: boolean;
    prompt: string;
}

export interface PendingHandExchange {
    kind: 'exchangeHandForDeck';
    playerId: string;
    optional: boolean;
    prompt: string;
}

export interface PendingSaplingSelection {
    kind: 'playSaplings';
    playerId: string;
    optional: boolean;
    prompt: string;
}

export interface PendingTakeAllMatching {
    kind: 'takeAllMatching';
    playerId: string;
    eligibleTag: CardTag;
    count: number;
    optional: boolean;
    prompt: string;
}

export interface TriggeredDrawChoice {
    id: string;
    sourceCardId: number;
    sourceName: string;
}

export interface PendingTriggeredDraws {
    kind: 'triggeredDraws';
    playerId: string;
    triggers: TriggeredDrawChoice[];
    optional: boolean;
    prompt: string;
}

export interface PendingCardChoices {
    kind: 'chooseCardEffectAndBonus';
    playerId: string;
    resolutionId: string;
    cardName: string;
    effectText?: string;
    bonusText?: string;
    optional: false;
    prompt: string;
}

export interface PendingInitialMulligan {
    kind: 'initialMulligan';
    playerId: string;
    optional: true;
    prompt: string;
}

export interface PendingDrawSource {
    kind: 'chooseDrawSource';
    playerId: string;
    remaining: number;
    canCancel: boolean;
    optional: false;
    prompt: string;
}

export interface PendingBonusContinuation {
    kind: 'continueCardBonus';
    playerId: string;
    resolutionId: string;
    optional: false;
    prompt: string;
}

export type PendingAction =
    | PendingInitialMulligan
    | PendingDrawSource
    | PendingClearingSelection
    | PendingFreeCardPlay
    | PendingPaidCardPlays
    | PendingMoleOrder
    | PendingHandExchange
    | PendingSaplingSelection
    | PendingTakeAllMatching
    | PendingTriggeredDraws
    | PendingCardChoices
    | PendingBonusContinuation;

export type ScoreBreakdownItem =
    | {
        kind: 'cards';
        speciesName: string;
        count: number;
        points: number;
    }
    | {
        kind: 'butterflySet';
        setNumber: number;
        speciesNames: string[];
        points: number;
    }
    | {
        kind: 'collection';
        speciesName: string;
        count: number;
        points: number;
    }
    | {
        kind: 'cave';
        count: number;
        points: number;
    };

export interface ScoreBreakdown {
    total: number;
    items: ScoreBreakdownItem[];
}

// Only face-up cards may carry catalogue IDs. Older snapshots lack the optional details.
type PublicPlacement = { tree: number; paid: number; cardId?: number; paymentCardIds?: number[] };
type PublicSlot = 'top' | 'bottom' | 'left' | 'right';

export type PublicAction =
    | (PublicPlacement & { kind: 'plant'; count: number; species?: string })
    | (PublicPlacement & { kind: 'place'; slot: PublicSlot; species: string })
    | { kind: 'draw'; count: number; source?: 'deck' }
    | { kind: 'draw'; count: number; source: 'clearing'; cardIds: number[] }
    | { kind: 'cave'; count: number; source?: 'hand' | 'clearing' }
    | { kind: 'effect'; species: string; cardId?: number; slot?: PublicSlot }
    | { kind: 'bonus'; species: string; cardId?: number; slot?: PublicSlot }
    | { kind: 'reveal'; cardId: number }
    | { kind: 'clear'; reason: 'limit' | 'effect'; cardIds: number[] }
    | { kind: 'winter'; count: number };

export type PublicMove = PublicAction & {
    seq: number; // One-based, increasing within a game even as older entries expire.
    turn: number; // Same zero-based value as turnNumber at the time of the action.
    playerId: string;
};

export interface SerializedGameState {
    revision?: number;
    history?: PublicMove[];
    players: Player[];
    myScore: number;
    myScoreBreakdown?: ScoreBreakdown;
    clearing: EnhancedCard[];
    activePlayerIndex: number;
    deckCount: number;
    winterCardsDrawn: number;
    gameEnded: boolean;
    turnNumber: number;
    startingPlayerId: string;
    includedDecks: DeckType[];
    pendingAction?: PendingAction;
    finalScores?: Record<string, number>;
    finalBreakdowns?: Record<string, ScoreBreakdown>;
}
