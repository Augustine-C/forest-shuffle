import { GameState } from './gameState';
import { calculatePlayerScoreBreakdown } from './scoringEngine';

export function serializeGameState(game: GameState, viewerId: string) {
    const viewer = game.players.get(viewerId);
    if (!viewer) throw new Error('Cannot serialize game state for an unknown player');
    // Only the finished game publishes a breakdown for every seat. Hands and cave cards stay private.
    const finalBreakdowns = game.gameEnded ? Object.fromEntries(
        Array.from(game.players, ([id, player]) => [id, calculatePlayerScoreBreakdown(player, game)] as const)
    ) : undefined;
    const myScoreBreakdown = finalBreakdowns?.[viewerId] ?? calculatePlayerScoreBreakdown(viewer, game);

    return {
        players: Array.from(game.players.values()).map(player => ({
            id: player.id,
            name: player.name,
            isHost: player.isHost,
            hand: player.id === viewerId ? player.hand : [],
            handCount: player.hand.length,
            forest: player.forest,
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
        pendingAction: game.pendingAction,
        finalBreakdowns,
        finalScores: finalBreakdowns ? Object.fromEntries(
            Object.entries(finalBreakdowns).map(([id, breakdown]) => [id, breakdown.total])
        ) : undefined
    };
}
