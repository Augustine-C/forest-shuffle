import { previewMole } from './playPlan';
import type { GameState } from './gameState';
import { calculatePlayerScoreBreakdown } from './scoringEngine';
import type { EnhancedCard } from './cards';

// The physical identity of a face-down card must not cross the wire. Tree
// positions are stable and negative IDs cannot collide with physical cards.
const faceDown = (index: number): EnhancedCard => ({
    cardId: -(index + 1),
    cardData: { type: 'Tree', deck: 'basic', species: [] },
    species: [],
    deck: 'basic',
    orientation: 'Tree',
    isWinterCard: false,
    isSplitCard: false
});

export function serializeGameState(game: GameState, viewerId: string) {
    const viewer = game.players.get(viewerId);
    if (!viewer) throw new Error('Cannot serialize game state for an unknown player');
    // Only the finished game publishes a breakdown for every seat. Hands and cave cards stay private.
    const finalBreakdowns = game.gameEnded ? Object.fromEntries(
        Array.from(game.players, ([id, player]) => [id, calculatePlayerScoreBreakdown(player, game)] as const)
    ) : undefined;
    const myScoreBreakdown = finalBreakdowns?.[viewerId] ?? calculatePlayerScoreBreakdown(viewer, game);

    let pendingAction = game.pendingAction;
    let ownView = viewer;
    if (pendingAction?.kind === 'playPaidCards') {
        if (pendingAction.playerId === viewerId) {
            ownView = previewMole(viewer, pendingAction.plans ?? [], game.turnNumber).preview;
        } else {
            const { kind, playerId, optional, prompt } = pendingAction;
            pendingAction = { kind, playerId, optional, prompt };
        }
    }

    return {
        revision: game.revision,
        history: game.history,
        players: Array.from(game.players.values(), player => player === viewer ? ownView : player).map(player => ({
            id: player.id,
            name: player.name,
            isHost: player.isHost,
            hand: player.id === viewerId ? player.hand : [],
            handCount: player.hand.length,
            forest: player.forest.map((tree, index) => tree.isSapling ? { ...tree, tree: faceDown(index) } : tree),
            cave: player.id === viewerId ? player.cave : [],
            caveCount: player.cave.length
        })),
        myScore: myScoreBreakdown.total,
        myScoreBreakdown,
        clearing: game.clearing,
        activePlayerIndex: game.activePlayerIndex,
        deckCount: game.deck.length,
        winterCardsDrawn: game.winterCardsDrawn,
        gameEnded: game.gameEnded,
        turnNumber: game.turnNumber,
        startingPlayerId: game.startingPlayerId,
        includedDecks: game.includedDecks,
        pendingAction,
        finalBreakdowns,
        finalScores: finalBreakdowns ? Object.fromEntries(
            Object.entries(finalBreakdowns).map(([id, breakdown]) => [id, breakdown.total])
        ) : undefined
    };
}
