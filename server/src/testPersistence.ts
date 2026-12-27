import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { GameState } from './game/gameState';
import { Persistence, summarizeGame, type StoredGame } from './persistence';
import { createAccountSession, hashSessionToken, registerAccount, verifyPassword } from './auth';
import type { PendingAction } from '../../shared/types';

function checkDeferredSnapshotRoundTrip() {
    const game = new GameState();
    game.addPlayer('snapshot-player', '', 'Snapshot Player', true);
    const player = game.players.get('snapshot-player')!;
    const card = game.deck.shift()!;
    const placedTree = { tree: card };
    player.forest.push(placedTree);
    const resolution = {
        player,
        card,
        speciesIndex: 0,
        placedTree,
        bonusActive: true,
        freePlay: false,
        pendingPaidPlay: false,
        suppressEffectsAndBonus: false
    };
    const queuedActions: PendingAction[] = [
        { kind: 'initialMulligan', playerId: player.id, optional: true, prompt: 'mulligan' },
        { kind: 'chooseDrawSource', playerId: player.id, remaining: 2, canCancel: true, optional: false, prompt: 'draw' },
        { kind: 'selectClearingCards', playerId: player.id, destination: 'hand', count: 1, optional: true, prompt: 'clearing' },
        { kind: 'playFreeCard', playerId: player.id, repeatable: true, suppressEffectsAndBonus: false, optional: true, prompt: 'free' },
        { kind: 'playPaidCards', playerId: player.id, optional: true, prompt: 'paid' },
        {
            kind: 'chooseMoleCard', playerId: player.id, optional: false, prompt: 'order',
            choices: [{ id: 'choice', cardName: 'Test', treeIndex: 0, bonusActive: true }]
        },
        { kind: 'exchangeHandForDeck', playerId: player.id, optional: true, prompt: 'exchange' },
        { kind: 'playSaplings', playerId: player.id, optional: true, prompt: 'saplings' },
        { kind: 'takeAllMatching', playerId: player.id, eligibleTag: 'Bird', count: 1, optional: true, prompt: 'matching' },
        { kind: 'triggeredDraws', playerId: player.id, triggers: [], optional: true, prompt: 'triggers' },
        { kind: 'chooseCardEffectAndBonus', playerId: player.id, resolutionId: 'choice', cardName: 'Test', optional: false, prompt: 'choice' },
        { kind: 'continueCardBonus', playerId: player.id, resolutionId: 'bonus', optional: false, prompt: 'bonus' }
    ];
    const internals = game as unknown as {
        pendingActions: PendingAction[];
        extraTurnsPending: number;
        deferredCardResolution: typeof resolution;
        triggeredDrawCompletion: 'resumeCard';
        deferredChoiceResolutions: Map<string, typeof resolution>;
        deferredBonusResolutions: Map<string, { resolution: typeof resolution; useBonus: boolean }>;
        resolutionSequence: number;
        mulliganResolved: Set<string>;
    };
    game.pendingAction = queuedActions[0];
    internals.pendingActions = queuedActions.slice(1);
    internals.extraTurnsPending = 2;
    internals.deferredCardResolution = resolution;
    internals.triggeredDrawCompletion = 'resumeCard';
    internals.deferredChoiceResolutions = new Map([['choice', resolution]]);
    internals.deferredBonusResolutions = new Map([['bonus', { resolution, useBonus: true }]]);
    internals.resolutionSequence = 7;
    internals.mulliganResolved = new Set([player.id]);

    const restored = GameState.fromSnapshot(game.toSnapshot());
    assert.deepEqual(restored.toSnapshot(), game.toSnapshot(), 'every pending-action family and deferred field round-trips');
    const restoredInternals = restored as unknown as { deferredCardResolution: typeof resolution };
    assert.equal(restoredInternals.deferredCardResolution.player, restored.players.get(player.id));
    assert.equal(restoredInternals.deferredCardResolution.placedTree, restored.players.get(player.id)!.forest[0]);
}

function checkSummaries(databasePath: string) {
    let db = new Persistence(databasePath);
    for (const id of ['a', 'b', 'other']) {
        db.createAccount({ id, username: id, displayName: id, passwordSalt: '', passwordHash: '' });
    }
    const game = new GameState(2);
    game.addPlayer('host', '', 'Oak', true);
    game.addPlayer('guest', '', 'Pine');
    game.startGame('host');
    const now = new Date().toISOString();
    const active: StoredGame = {
        roomCode: 'LIVE', status: 'PLAYING', createdAt: now, updatedAt: now,
        game, memberships: new Map([['a', 'host'], ['b', 'guest']])
    };
    db.saveGame(active);
    assert.deepStrictEqual(db.listActiveGames('b'), [summarizeGame(active, 'b')]);
    assert.throws(() => summarizeGame(active, 'other'));
    assert.deepStrictEqual(Object.keys(summarizeGame(active, 'a').players[0]).sort(), ['id', 'isHost', 'name']);

    // An invalid seat fails after the game and memberships were written. Roll back all three.
    const ended: StoredGame = { ...active, status: 'ENDED', completedAt: now };
    assert.throws(() => db.saveGame({ ...ended, memberships: new Map([['a', 'missing']]) }), /not a player/);
    assert.equal(db.loadGame('LIVE')?.status, 'PLAYING');
    assert.equal(db.loadGame('LIVE')?.memberships.size, 2);
    assert.deepStrictEqual(db.listActiveGames('a'), [summarizeGame(active, 'a')]);
    assert.equal(db.countHistory('a'), 0);

    game.gameEnded = true;
    // All rooms share a timestamp. Ensure page boundaries are stable across restarts.
    for (const roomCode of ['F003', 'F001', 'F005', 'F002', 'F004', 'BROK', 'NEXT']) {
        game.players.get('guest')!.name = roomCode === 'F005' ? '白桦%_É' : 'Pine';
        db.saveGame({ ...ended, roomCode });
    }
    db.saveGame({ ...ended, roomCode: 'HIDE', memberships: new Map([['other', 'host']]) });
    db.close();

    // Simulate the previous schema, including two unreadable histories.
    const legacy = new DatabaseSync(databasePath);
    legacy.exec(`
        DROP TABLE game_summaries;
        UPDATE games SET snapshot_json = 'invalid' WHERE room_code = 'BROK';
        UPDATE games SET snapshot_version = 2 WHERE room_code = 'NEXT';
    `);
    legacy.close();
    db = new Persistence(databasePath);
    try {
        assert.throws(() => db.loadGame('BROK'), /Could not restore/);
        assert.throws(() => db.loadGame('NEXT'), /unsupported snapshot/);
        assert.equal(db.countHistory('a'), 5);
        assert.equal(db.countHistory('b'), 5);
        assert.equal(db.countHistory('other'), 1);
        assert.equal(db.listActiveGames('a')[0].roomCode, 'LIVE');
        assert.equal(db.listGames('a').length, 6);
        const first = db.listHistory('a', -1, '');
        assert.equal(first.total, 5);
        assert.equal(first.page, 0);
        assert.deepStrictEqual(first.games.map(item => item.roomCode), ['F001', 'F002', 'F003']);
        const last = db.listHistory('b', 999, '');
        assert.equal(last.page, 1);
        assert.deepStrictEqual(last.games.map(item => item.roomCode), ['F004', 'F005']);
        assert(last.games.every(item => item.currentPlayerId === 'guest' && !item.isHost));
        for (const query of [' 白桦 ', '%', '_', 'é', 'f005']) {
            const matches = db.listHistory('a', 1, query);
            assert.equal(matches.total, 1);
            assert.equal(matches.games[0].roomCode, 'F005');
        }
        assert.equal(db.listHistory('a', 1, 'pine').total, 4);
        assert.deepStrictEqual(db.listHistory('a', 1, 'hide'), { total: 0, page: 0, games: [] });
        // New list reads must not depend on availability of the underlying snapshot.
        const damage = new DatabaseSync(databasePath);
        damage.exec(`UPDATE games SET snapshot_json = 'invalid' WHERE room_code = 'F001'`);
        damage.close();
        assert.throws(() => db.loadGame('F001'), /Could not restore/);
        assert.deepStrictEqual(db.listHistory('a', 0, ''), first);
        assert.equal(db.listGames('a').length, 6);
    } finally {
        db.close();
    }
}

async function run() {
    checkDeferredSnapshotRoundTrip();
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-shuffle-persistence-'));
    const databasePath = path.join(temporaryDirectory, 'test.sqlite');
    try {
        checkSummaries(path.join(temporaryDirectory, 'summaries.sqlite'));
        let persistence = new Persistence(databasePath);
        const alice = await registerAccount(persistence, 'Alice.Test', 'password-one', 'Alice');
        const bob = await registerAccount(persistence, 'bob_test', 'password-two', 'Bob');
        assert.equal(alice.username, 'alice.test');
        assert.equal(await verifyPassword('password-one', alice), true);
        assert.equal(await verifyPassword('wrong-password', alice), false);
        await assert.rejects(() => registerAccount(persistence, 'ALICE.TEST', 'another-pass', 'Other Alice'), /already registered/);

        const session = createAccountSession(persistence, alice.id);
        assert.equal(persistence.getAccountForSession(hashSessionToken(session.token))?.id, alice.id);

        const game = new GameState();
        game.addPlayer('alice-seat', '', 'Alice', true);
        game.addPlayer('bob-seat', '', 'Bob', false);
        game.startGame('alice-seat', ['basic']);
        const pendingBefore = game.pendingAction;
        const now = new Date().toISOString();
        const record: StoredGame = {
            roomCode: 'TEST',
            status: 'PLAYING',
            game,
            memberships: new Map([[alice.id, 'alice-seat'], [bob.id, 'bob-seat']]),
            createdAt: now,
            updatedAt: now
        };
        persistence.saveGame(record);
        persistence.close();

        persistence = new Persistence(databasePath);
        assert.equal(persistence.getAccountForSession(hashSessionToken(session.token))?.id, alice.id, 'session survives restart');
        const restored = persistence.loadGame('TEST');
        assert(restored);
        assert.equal(restored.status, 'PLAYING');
        assert.equal(restored.memberships.get(alice.id), 'alice-seat');
        assert.deepEqual(restored.game.toSnapshot(), game.toSnapshot(), 'game snapshot survives restart exactly');
        assert.deepEqual(restored.game.pendingAction, pendingBefore);
        const summaries = persistence.listGames(alice.id);
        assert.equal(summaries.length, 1);
        assert.equal(summaries[0].currentPlayerId, 'alice-seat');
        assert.equal(summaries[0].players[0].name, 'Alice');
        const activeSeat = Array.from(game.players.keys())[game.activePlayerIndex];
        assert.equal(summaries[0].activePlayerId, activeSeat);
        assert.equal(persistence.listGames(bob.id)[0].activePlayerId, activeSeat);

        persistence.updateDisplayName(alice.id, 'New Alice');
        assert.equal(persistence.listGames(alice.id)[0].players[0].name, 'Alice', 'existing seat keeps its name');
        restored.game.gameEnded = true;
        restored.status = 'ENDED';
        restored.completedAt = new Date().toISOString();
        restored.updatedAt = restored.completedAt;
        persistence.saveGame(restored);
        const completed = persistence.listGames(alice.id)[0];
        assert.equal(completed.status, 'ENDED');
        assert.equal(completed.activePlayerId, undefined);
        assert.equal(completed.completedAt, restored.completedAt);
        persistence.deleteSession(hashSessionToken(session.token));
        assert.equal(persistence.getAccountForSession(hashSessionToken(session.token)), undefined);
        persistence.close();
        console.log('✅ Account, session, game snapshot, and restart persistence checks passed');
    } finally {
        fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
