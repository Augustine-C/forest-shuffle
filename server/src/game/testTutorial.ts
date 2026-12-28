import assert from 'node:assert/strict';
import { GameState } from './gameState';
import { learner, lessonView, type TurnEvent, type TurnPayload } from './lessons';
import { startTutorial, takeTutorialAction, tutorialChoiceIndex, tutorialStep } from './tutorial';

function reject(game: GameState, event: TurnEvent, data: TurnPayload) {
    const before = game.toSnapshot();
    assert.equal(tutorialChoiceIndex(game, event, data), -1);
    assert.equal(takeTutorialAction(game, event, data), false);
    assert.deepEqual(game.toSnapshot(), before);
}

// Explore every legal branch, restoring each pending decision as on resume.
let endings = 0;
function visit(game: GameState, keys: string[] = []) {
    const step = tutorialStep(game);
    const state = lessonView(game);
    const actor = state.players[state.activePlayerIndex].id;
    assert.ok(step.zh && step.en);
    assert.equal(state.revision, keys.length);
    assert.equal(state.players[1].hand.length, 0);
    assert.ok(keys.length < 60, 'The tutorial must terminate');
    reject(game, 'play_pending_paid_card', { cardId: 24 });

    if (state.gameEnded) {
        assert.equal(step.key, 'done');
        assert.equal(step.choices.length, 0);
        assert.equal(state.winterCardsDrawn, 3);
        assert.equal(state.pendingAction, undefined);
        assert.equal(state.players[0].caveCount, 3);
        assert.deepEqual(state.finalScores, { learner: keys.includes('moreHares') ? 28 : 22, rival: 19 });
        assert.equal(keys.includes('moreHares'), !keys.includes('butterfly'));
        assert.equal(keys.includes('winterSecond'), keys.includes('butterfly'));
        assert.equal(keys.includes('hareTrigger'), keys.includes('moreHares'));
        assert.ok(['birchEffect', 'sapling', 'deerBonus', 'freeDeer', 'foxTrigger', 'foxEffect',
            'bearTrigger', 'bearEffect', 'payment', 'winter'].every(key => keys.includes(key)));
        reject(game, 'draw_card', { source: 'deck' });
        endings++;
        return;
    }
    assert.equal(step.key.startsWith('rival'), actor !== learner);
    assert.equal(step.choices.length, ['draw', 'payment'].includes(step.key) ? 2 : 1);
    if (state.pendingAction) {
        assert.equal(state.pendingAction.playerId, actor);
        reject(game, 'resolve_pending_action', { decline: true });
    }
    if (step.key === 'deer') {
        const { data } = step.choices[0];
        reject(game, 'play_card', { ...data, costCardIds: [124, 124] });
        reject(game, 'play_card', { ...data, costCardIds: [124, 72] });
        reject(game, 'play_card', { ...data, targetSlot: 'right' });
        reject(game, 'play_card', { ...data, asSapling: true });
    }
    if (step.key === 'bear') assert.equal(state.clearing.length, 0);
    if (step.key === 'payment') assert.equal(state.winterCardsDrawn, 1);
    if (step.key === 'winter') assert.equal(state.winterCardsDrawn, 2);

    for (const [index, { event, data }] of step.choices.entries()) {
        const restored = GameState.fromSnapshot(game.toSnapshot());
        assert.deepEqual(tutorialStep(restored), step);
        const payload = { ...data, roomCode: 'local', costCardIds: data.costCardIds?.slice().reverse() };
        assert.equal(tutorialChoiceIndex(restored, event, payload), index);
        assert.equal(takeTutorialAction(restored, event, payload), true);
        assert.notEqual(tutorialStep(restored).key, step.key);
        const replay = GameState.fromSnapshot(game.toSnapshot());
        assert.ok(takeTutorialAction(replay, event, data));
        assert.deepEqual(replay.toSnapshot(), restored.toSnapshot());
        visit(restored, [...keys, step.key]);
    }
}

const start = startTutorial();
const deck = [...start.deck, ...Array.from(start.players.values()).flatMap(player => player.hand)];
assert.equal(new Set(deck.map(card => card.cardId)).size, deck.length);
assert.equal(start.players.size, 2);
assert.equal(start.startingPlayerId, learner);
assert.deepEqual(start.toSnapshot(), startTutorial().toSnapshot());
visit(start);
assert.equal(endings, 4);
console.log('Verified both draw orders, both payment paths, rollback and winter scoring in the guided match.');
