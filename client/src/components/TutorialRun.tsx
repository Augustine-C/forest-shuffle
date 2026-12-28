import { useMemo, useState } from 'react';
import { GameState } from '../../../server/src/game/gameState';
import { learner, lessonView, type TurnEvent, type TurnPayload } from '../../../server/src/game/lessons';
import { startTutorial, takeTutorialAction, tutorialChoiceIndex, tutorialStep, type TutorialStep } from '../../../server/src/game/tutorial';
import { useI18n } from '../i18n';
import type { LessonControls } from './ForestLessons';
import Game from './Game';
import RulesPage, { type RulesContext } from './RulesPage';
import TutorialIntro from './TutorialIntro';
import './Tutorial.css';

interface Bookmark {
  page: number;
  path: number[];
  finished: boolean;
}

const actNames = (zh: boolean) => zh
  ? ['森林的起点', '森林居民', '生态系统', '林间竞争', '冬季将至']
  : ['First trees', 'Residents', 'Ecosystem', 'Competition', 'Winter'];

export interface Guide {
  step: TutorialStep;
  back?: () => void;
  rival: boolean;
  advance: () => void;
  error: boolean;
  manual: () => void;
}

function readBookmark(key: string): Bookmark {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Number.isInteger(value?.page) && value.page >= 0 && value.page <= 6 &&
      Array.isArray(value.path) && value.path.length < 256 && value.path.every(Number.isInteger)) return value;
  } catch { /* No persistent storage. */ }
  return { page: 0, path: [], finished: false };
}

// Only record decisions. Replay reconstructs private hands, deferred effects and the deck
// from the versioned scenario without trusting a stored game snapshot.
function restore(path: number[]) {
  const game = startTutorial();
  const checkpoints: number[] = [];
  const acts = new Map<number, number>();
  let length = 0;
  for (const index of path) {
    const step = tutorialStep(game);
    const choice = step.choices[index];
    if (!choice) break;
    const mine = (game.pendingAction?.playerId ?? [...game.players.keys()][game.activePlayerIndex]) === learner;
    if (!takeTutorialAction(game, choice.event, choice.data)) break;
    if (!acts.has(step.act)) acts.set(step.act, length);
    if (mine) checkpoints.push(length);
    length++;
  }
  return { game, step: tutorialStep(game), length, checkpoints, acts };
}

export function useTutorial(accountId?: string) {
  const storage = 'forest-shuffle:guided:v1:' + (accountId || 'guest');
  const [mark, setMark] = useState(() => readBookmark(storage));
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState(false);
  const [rules, setRules] = useState<RulesContext>();
  const [epoch, reset] = useState(0);
  const zh = useI18n().language === 'zh-CN';
  const [run, setRun] = useState(() => restore(mark.path));
  const { game, step, length, checkpoints, acts } = run;
  const state = useMemo(() => {
    const view = lessonView(game);
    for (const player of view.players) player.name = player.id === learner
      ? (zh ? '我的森林' : 'My forest') : (zh ? '林友' : 'Rowan');
    return view;
  }, [game, zh]);
  const save = (next: Bookmark) => {
    setError(false);
    setMark(next);
    try { localStorage.setItem(storage, JSON.stringify(next)); }
    catch { setSaved(false); }
  };
  const enter = (page: number, path = mark.path) => {
    if (path !== mark.path) setRun(restore(path));
    save({ ...mark, page, path });
    setOpen(true);
    reset(n => n + 1);
  };
  const courses = () => { setRules(undefined); setOpen(false); };
  const rewind = (n: number) => enter(6, mark.path.slice(0, n));
  const rival = (state.pendingAction?.playerId ?? state.players[state.activePlayerIndex].id) !== learner;
  const submit = (event: TurnEvent, data: TurnPayload) => {
    const index = tutorialChoiceIndex(game, event, data);
    if (index < 0) { setError(true); return false; }
    const next = GameState.fromSnapshot(game.toSnapshot());
    if (!takeTutorialAction(next, event, data)) return false;
    const path = [...mark.path.slice(0, length), index];
    setRun({
      game: next, step: tutorialStep(next), length: path.length,
      checkpoints: rival ? checkpoints : [...checkpoints, length],
      acts: acts.has(step.act) ? acts : new Map(acts).set(step.act, length),
    });
    save({ ...mark, path, finished: mark.finished || next.gameEnded });
    return true;
  };
  const first = step.choices[0];
  const mine = rival ? [] : step.choices;
  const guide: Guide = {
    step, rival, error,
    back: checkpoints.length ? () => rewind(checkpoints.at(-1)!) : undefined,
    advance: () => { if (rival && first) submit(first.event, first.data); },
    manual: () => enter(0),
  };
  const lesson: LessonControls = {
    guide, home: zh ? '退出教学' : 'Leave tutorial', courses, replay: () => rewind(0), freePlay: courses,
    hint: zh ? step.zh : step.en,
    goal: mine.find(c => c.event.startsWith('play_'))?.data.cardId,
    deck: mine.some(c => (c.data.source ?? c.data.choiceId) === 'deck'),
    clearing: mine.some(c => (c.data.source ?? c.data.choiceId) === 'clearing'),
    slotAvailable: (treeId, side) => mine.some(({data}) => data.targetTreeIndex !== undefined &&
      state.players[0].forest[data.targetTreeIndex]?.tree.cardId === treeId && data.targetSlot === side),
    submit,
  };
  const label = state.gameEnded && mark.page === 6 ? (zh ? '查看结算' : 'Review results') :
    mark.page === 6 ? (zh ? '继续教学对局' : 'Continue match') :
    mark.page ? (zh ? '继续序章' : 'Resume introduction') : (zh ? '开始序章' : 'Learn the basics');
  const screen = !open ? null : mark.page < 6 ?
    <TutorialIntro resume={length > 0} page={mark.page} onPage={page => enter(page)} onExit={courses} onStart={() => enter(6)} /> :
    <>
      <Game key={epoch} connected gameState={state} playerId={learner} roomCode={zh ? '林间学堂' : 'Forest school'}
        lesson={lesson} onOpenRules={setRules} onBackToGames={courses} onRematch={lesson.replay} />
      {rules && <RulesPage context={rules} returnLabel={zh ? '返回练习' : 'Back to lesson'} onClose={() => setRules(undefined)} />}
    </>;
  const entry = <section className="tour-entry">
    <div>
      <small>{zh ? '序章  /  五幕双人教学' : 'INTRODUCTION  /  FIVE ACTS'} {mark.finished && ' ✓'}</small>
      <h2>{zh ? '我的第一片森林' : 'My first forest'}</h2>
      <p>{zh ? '用精简的固定牌库，与林友从第一棵树玩到第三场冬雪。' : 'Play a short, scripted match with Rowan, from the first tree to the third winter.'}</p>
    </div>
    <div className="tour-links">
      <button className="tour-start" onClick={() => enter(mark.page)}>{label} →</button>
      <button onClick={() => enter(mark.page === 6 ? 0 : 6)}>{mark.page === 6
        ? (zh ? '重温序章' : 'Review basics') : length ? (zh ? '返回对局' : 'Return to match') : (zh ? '跳过序章' : 'Skip introduction')}</button>
    </div>
    {acts.size > 0 && <details>
      <summary>{zh ? '从章节开头重练（将替换当前进度）' : 'Replay an act (replaces current progress)'}</summary>
      <div>{Array.from(acts, ([act, n]) => <button key={act} onClick={() => rewind(n)}>{act} · {actNames(zh)[act - 1]}</button>)}</div>
    </details>}
    {!saved && <small role="alert">{zh ? '仅本次会话保存进度' : 'Progress is saved for this session only'}</small>}
  </section>;
  return { screen, entry };
}
