import assert from 'node:assert/strict';
import { lessonStep, lessonView, startLesson, takeLessonAction } from './lessons';

for (const first of ['deck', 'clearing'] as const) {
    const game = startLesson(1);
    const before = lessonView(game);
    assert.equal(takeLessonAction(game, 1, 'draw_card', { source: first }), false);
    assert.equal(takeLessonAction(game, 1, 'play_card', { cardId: 24 }), true);
    assert.equal(before.players[0].forest.length, 0);
    assert.equal(lessonView(game).clearing[0].cardId, 10);
    takeLessonAction(game, 1, 'resolve_pending_action', { useEffect: true });
    assert.equal(lessonView(game).players[0].hand.length, 6);
    takeLessonAction(game, 1, 'draw_card', { source: first, cardId: first === 'clearing' ? 10 : undefined });
    const second = first === 'deck' ? 'clearing' : 'deck';
    assert.equal(lessonStep(1, lessonView(game)), second);
    assert.equal(takeLessonAction(game, 1, 'resolve_pending_action', { choiceId: first }), false);
    takeLessonAction(game, 1, 'resolve_pending_action', { choiceId: second, cardIds: second === 'clearing' ? [10] : [] });
    assert.equal(lessonStep(1, lessonView(game)), 'done');
    assert.equal(lessonView(game).players[0].hand.length, 8);
}

for (const matching of [false, true]) {
    const game = startLesson(2);
    const event = { cardId: 90, targetTreeIndex: 0, speciesIndex: 0, targetSlot: 'left' as const, costCardIds: [72, matching ? 124 : 33] };
    assert.equal(takeLessonAction(game, 2, 'play_card', { ...event, targetTreeIndex: 1 }), false);
    takeLessonAction(game, 2, 'play_card', event);
    assert.equal(lessonStep(2, lessonView(game)), matching ? 'ability' : 'retry');
    if (matching) {
        takeLessonAction(game, 2, 'resolve_pending_action', { useBonus: true });
        assert.equal(lessonStep(2, lessonView(game)), 'free');
        takeLessonAction(game, 2, 'play_pending_card', { cardId: 89, targetTreeIndex: 1, targetSlot: 'left' });
        assert.equal(lessonStep(2, lessonView(game)), 'done');
        assert.equal(lessonView(game).players[0].hand.length, 2);
    }
}

for (const useEffect of [false, true]) {
    const game = startLesson(3);
    const before = lessonView(game);
    takeLessonAction(game, 3, 'play_card', { cardId: 72, speciesIndex: 1, targetTreeIndex: 0, targetSlot: 'right', costCardIds: [124, 33] });
    takeLessonAction(game, 3, 'resolve_pending_action', { useEffect });
    assert.equal(lessonView(game).myScore, before.myScore + 2);
    takeLessonAction(game, 3, 'draw_card', { source: 'deck' });
    if (!useEffect) takeLessonAction(game, 3, 'resolve_pending_action', { choiceId: 'deck' });
    assert.equal(lessonStep(3, lessonView(game)), 'winter');
    assert.equal(lessonView(game).winterCardsDrawn, 3);
}
console.log('Verified guided lessons, alternative choices and winter scoring.');
