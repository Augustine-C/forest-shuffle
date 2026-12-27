import { createEnhancedCard } from './cards';
import { GameState } from './gameState';
import { serializeGameState } from './serialization';
import type { ForestSlot } from './cardMatching';
import type { SerializedGameState } from '../../../shared/types';

export type Chapter = 1 | 2 | 3;
export type TurnEvent = 'draw_card' | 'play_card' | 'resolve_pending_action' | 'play_pending_card' | 'play_pending_paid_card';
export interface TurnPayload {
    roomCode?: string;
    cardId?: number;
    costCardIds?: number[];
    speciesIndex?: number;
    targetTreeIndex?: number;
    targetSlot?: ForestSlot;
    asSapling?: boolean;
    cardIds?: number[];
    decline?: boolean;
    choiceId?: string;
    useEffect?: boolean;
    useBonus?: boolean;
    source?: 'deck' | 'clearing';
}

export const learner = 'learner';
export const goals = { 1: 24, 2: 90, 3: 72 } as const;
const card = (id: number) => createEnhancedCard(id)!;

// A single seat keeps its turn after each exercise. Use the multiplayer rules
// for every decision, including ability choices, extra draws and winter.
export function startLesson(chapter: Chapter) {
    const game = new GameState();
    game.addPlayer(learner, '', 'Forest Shuffle', true);
    game.startingPlayerId = learner;
    const player = game.players.get(learner)!;
    if (chapter === 1) {
        player.hand = [72, 132, 24, 89, 124, 90].map(card);
        game.deck = [10, 110, 33, 125, 127, 129, 130, 45].map(card);
    } else if (chapter === 2) {
        player.hand = [72, 33, 90, 124, 89, 25].map(card);
        player.forest = [
            { tree: card(24), right: [{ card: card(73), speciesIndex: 1 }] },
            { tree: card(10) }
        ];
        game.deck = [45, 125, 127, 129].map(card);
    } else {
        player.hand = [90, 33, 72, 124, 89, 25].map(card);
        player.forest = [{ tree: card(24), left: [{ card: card(103), speciesIndex: 0 }] }];
        game.winterCardsDrawn = 2;
        game.deck = [10, 69, 125, 127].map(card);
    }
    return game;
}

export function lessonView(game: GameState): SerializedGameState {
    // Local serialization must detach mutable arrays just like a network round trip.
    // The fixed cards all have valid tree symbols (the server also permits empty strings).
    return JSON.parse(JSON.stringify(serializeGameState(game, learner))) as SerializedGameState;
}

export function lessonStep(chapter: Chapter, state: SerializedGameState) {
    if (state.gameEnded) return 'winter';
    switch (state.pendingAction?.kind) {
        case 'chooseCardEffectAndBonus': return 'ability';
        case 'playFreeCard': return 'free';
        case 'chooseDrawSource': return state.clearing.length && chapter === 1 ? 'clearing' : 'deck';
    }
    if (state.turnNumber === 0) return 'play';
    if (chapter === 2) {
        const second = state.players[0].forest[1];
        return second.left?.length || second.right?.length ? 'done' : 'retry';
    }
    if (chapter === 3) return 'winterDraw';
    return state.turnNumber === 1 ? 'draw' : 'done';
}

// These constraints choose the task, not the cost, scoring or resolution.
// Return false for off-path commands and keep the existing draft editable.
export function takeLessonAction(game: GameState, chapter: Chapter, event: TurnEvent, data: TurnPayload) {
    const step = lessonStep(chapter, lessonView(game));
    if (event === 'draw_card') {
        if (step !== 'draw' && !(step === 'winterDraw' && data.source === 'deck')) return false;
        game.playerDrawsTwo(learner, data.source, data.cardId);
    } else if (event === 'resolve_pending_action') {
        if (step === 'deck' || step === 'clearing') {
            if (data.choiceId !== step) return false;
        } else if (step !== 'ability' && step !== 'free') return false;
        game.resolvePendingAction(learner, data.cardIds, data.decline, data.choiceId, data.useEffect, data.useBonus);
    } else if (event === 'play_card') {
        if (step !== 'play' || data.cardId !== goals[chapter] || data.asSapling) return false;
        if (chapter !== 1 && (data.targetTreeIndex !== 0 || data.targetSlot !== (chapter === 2 ? 'left' : 'right'))) return false;
        game.playCard(learner, data.cardId, data.costCardIds ?? [], data.speciesIndex, data.targetTreeIndex, data.targetSlot);
    } else if (event === 'play_pending_card') {
        if (step !== 'free' || data.cardId !== 89 || data.targetTreeIndex !== 1) return false;
        game.playPendingFreeCard(learner, data.cardId, data.speciesIndex, data.targetTreeIndex, data.targetSlot);
    } else return false;
    return true;
}
