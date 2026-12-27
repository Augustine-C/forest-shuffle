import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { GameState } from './game/gameState';
import { Persistence } from './persistence';

// Time both seats together, without network or setup. Report rather than gate CI on machine speed.
function measure(operation: () => void) {
    for (let i = 0; i < 5; i++) operation();
    const samples = Array.from({ length: 40 }, () => {
        const start = performance.now();
        operation();
        return performance.now() - start;
    }).sort((a, b) => a - b);
    return { median: ((samples[19] + samples[20]) / 2).toFixed(3), p95: samples[37].toFixed(3) };
}

const db = new Persistence(':memory:');
try {
    const game = new GameState(2);
    const memberships = new Map([['Alice', 'alice-seat'], ['Bob', 'bob-seat']]);
    for (const [id, seat] of memberships) {
        db.createAccount({ id, username: id, displayName: id, passwordSalt: '', passwordHash: '' });
        game.addPlayer(seat, '', id, id === 'Alice');
    }
    game.startGame('alice-seat', ['basic']);
    game.gameEnded = true;
    let count = 0;
    for (const size of [1, 10, 50, 100, 200]) {
        while (count < size) {
            const time = new Date(++count * 1000).toISOString();
            db.saveGame({
                roomCode: 'R' + String(100 + count), status: 'ENDED', game, memberships,
                createdAt: time, updatedAt: time, completedAt: time
            });
        }
        const all = measure(() => {
            for (const id of memberships.keys()) assert.equal(db.listGames(id).length, size);
        });
        const page = measure(() => {
            for (const id of memberships.keys()) {
                const history = db.listHistory(id, 0, '');
                assert.equal(history.total, size);
                assert.equal(history.games.length, Math.min(size, 3));
            }
        });
        console.log({ gamesPerPlayer: size, bothFullListsMs: all, bothFirstPagesMs: page });
    }
} finally {
    db.close();
}
