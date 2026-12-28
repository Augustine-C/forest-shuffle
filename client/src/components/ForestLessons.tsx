import { useMemo, useState, type ReactNode } from 'react';
import { goals, learner, lessonStep, lessonView, startLesson, takeLessonAction,
  type Chapter, type TurnEvent, type TurnPayload } from '../../../server/src/game/lessons';
import { GameState } from '../../../server/src/game/gameState';
import type { ForestSlot } from '../../../server/src/game/cardMatching';
import { LanguageSwitcher, useI18n } from '../i18n';
import { HudIcon } from './forest/ForestHud';
import Game from './Game';
import RulesPage, { type RulesContext } from './RulesPage';
import './ForestLessons.css';
import { useTutorial, type Guide } from './TutorialRun';

const chapters = [1, 2, 3] as const;
const lessons = (zh: boolean) => ({
  1: zh ? ['种下白桦', '种树 · 牌库 · 林间空地'] : ['Plant a birch', 'Trees, deck & clearing'],
  2: zh ? ['马鹿来访', '放置 · 支付 · 同符号奖励'] : ['Welcome a red deer', 'Placement, costs & bonuses'],
  3: zh ? ['冬季将至', '赤狐与野兔 · 得分 · 结算'] : ['Winter approaches', 'Foxes, hares & scoring'],
});
interface Progress { current?: Chapter; finished: Chapter[] }
function readProgress(key: string): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    return {
      current: chapters.find(chapter => chapter === data?.current),
      finished: chapters.filter(chapter => Array.isArray(data?.finished) && data.finished.includes(chapter)),
    };
  } catch { return { finished: [] }; }
}

interface Props {
  accountId?: string;
  onExit: () => void;
  onPractice: () => void;
}

export interface LessonControls {
  chapter?: Chapter;
  guide?: Guide;
  home: string;
  hint: ReactNode;
  goal?: number;
  deck: boolean;
  clearing: boolean;
  slotAvailable: (treeId: number, side: ForestSlot) => boolean;
  submit: (event: TurnEvent, data: TurnPayload) => boolean;
  replay: () => void;
  freePlay: () => void;
  courses: () => void;
}

export default function ForestLessons({ accountId, onExit, onPractice }: Props) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const text = lessons(zh);
  const tutorial = useTutorial(accountId);
  const storageKey = 'forest-shuffle:lessons:v1:' + (accountId || 'guest');
  const [progress, setProgress] = useState(() => readProgress(storageKey));
  const [chapter, setChapter] = useState<Chapter>();
  const [round, setRound] = useState(0);
  const [game, setGame] = useState<GameState>();
  const [rules, setRules] = useState<RulesContext>();
  const state = useMemo(() => game && lessonView(game), [game]);
  const save = (next: Progress) => {
    setProgress(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Session-only if storage is disabled. */ }
  };
  const enter = (number: Chapter) => {
    save({ ...progress, current: number });
    setChapter(number);
    setRound(r => r + 1);
    setGame(startLesson(number));
  };
  const courses = () => { setChapter(undefined); setGame(undefined); };
  const home = accountId ? (zh ? '返回首页' : 'Home') : (zh ? '返回登录' : 'Sign in');
  if (tutorial.screen) return tutorial.screen;
  if (!chapter || !game || !state) {
    const current = progress.current ?? chapters.find(id => !progress.finished.includes(id)) ?? 1;
    return <main className="learn-forest" lang={language}>
      <header>
        <button onClick={onExit}><HudIcon name="back" />{home}</button>
        <LanguageSwitcher />
      </header>
      <section className="learn-intro">
        <div className="lobby-brand"><HudIcon name="forest" />Forest Shuffle</div>
        <h1>{zh ? '林间初课' : 'Forest lessons'}</h1>
        <p>{zh ? '从一棵白桦开始，亲手建起你的第一片森林。' : 'Grow your first forest, one tree at a time.'}</p>
      </section>
      {tutorial.entry}
      <div className="learn-options">
        <section className="learn-lessons">
          <header>
            <h2>{zh ? '专项练习' : 'Short lessons'}</h2>
            <small>{zh ? '已完成' : 'Completed'} {progress.finished.length} / 3</small>
          </header>
          {chapters.map(id => <button className="learn-chapter" data-lesson={id} key={id} onClick={() => enter(id)}>
            <span className="learn-stamp">{progress.finished.includes(id) ? '✓' : '0' + id}</span>
            <span><b>{text[id][0]}</b><small>{text[id][1]}</small></span><span aria-hidden="true">›</span>
          </button>)}
          <button className="learn-main" onClick={() => enter(current)}>
            {progress.current ? (zh ? '继续第 ' + current + ' 课' : 'Continue lesson ' + current)
              : progress.finished.length === 3 ? (zh ? '重温课程' : 'Play again') : (zh ? '开始练习' : 'Start learning')}
            <span aria-hidden="true">→</span>
          </button>
        </section>
        <section className="learn-free">
          <h2>{zh ? '自由摆放' : 'Free play'}</h2>
          <p>{zh ? '随意种树、放置或替换物种。这里不计费用和分数。' : 'Plant trees or replace residents as you like. No costs or scores.'}</p>
          <button onClick={onPractice}><HudIcon name="forest" />{zh ? '进入练习森林' : 'Explore the forest'}</button>
        </section>
      </div>
    </main>;
  }

  const step = lessonStep(chapter, state);
  const nextChapter = chapter === 1 ? 2 : 3;
  const matched = state.clearing.every(card => card.species.some(species => species.treeSymbol === 'Silver Fir'));
  const title = text[chapter][0];
  const hint = {
    play: chapter === 1 ? (zh ? '先选白桦。种下它不用支付手牌。' : 'Choose the birch. It costs zero cards to plant.')
      : chapter === 2 ? (zh ? '选马鹿，放在白桦左侧。' : 'Choose the red deer for the left side of the birch.')
        : (zh ? '选赤狐，放在野兔对面。' : 'Place the red fox opposite the hare.'),
    draw: zh ? '种树翻出一张空地牌。现在从空地和牌库各拿一张。' : 'Planting revealed a card. Take one from the clearing and one from the deck.',
    clearing: zh ? '选中空地牌，再点“' + t('takeIntoHand') + '”。' : 'Select a clearing card, then choose “' + t('takeIntoHand') + '”.',
    deck: zh ? '第二张从牌库抽取。' : 'Draw the second card from the deck.',
    winterDraw: zh ? '赤狐因野兔得 2 分。点左上角查看明细，再从牌库抽牌。' : 'The hare earns your fox 2 points. Check the score above, then draw from the deck.',
    retry: matched ? (zh ? '这次跳过了奖励。再试一次，免费打出另一张鹿牌。' : 'Bonus skipped. Try again and play another deer for free.')
      : (zh ? '马鹿已入住。两张支付牌都带欧洲银冷杉符号才能获得奖励。' : 'Deer placed. Both payments need a Silver Fir symbol for the bonus.'),
    done: chapter === 1 ? (zh ? '你种下了白桦，也学会了两种抽牌方式。' : 'You planted a birch and tried both ways to draw.')
      : (zh ? '同符号支付成功，第二只鹿免费入住。' : 'Matching symbols earned a second deer for free.'),
    ability: '', free: '', winter: '',
  }[step];

  const replay = () => enter(chapter);
  const lesson: LessonControls = {
    chapter, home, replay, courses, freePlay: onPractice,
    hint: <>
      <span className="learn-hint"><b>{title}</b>{hint}</span>
      {(step === 'done' || step === 'retry') && <>
        <button className={'action-btn' + (step === 'retry' ? ' primary' : '')} onClick={replay}>{zh ? '再练一次' : 'Try again'}</button>
        <button className={'action-btn' + (step === 'done' ? ' primary' : '')} onClick={() => enter(nextChapter)}>
          {step === 'done' ? (zh ? '下一课' : 'Next lesson') : (zh ? '跳过本课' : 'Skip lesson')}
        </button>
      </>}
    </>,
    goal: step === 'play' ? goals[chapter] : step === 'free' ? 89 : undefined,
    deck: step === 'draw' || step === 'deck' || step === 'winterDraw',
    clearing: step === 'draw' || step === 'clearing',
    slotAvailable: (treeId, side) => step === 'free' ? treeId === 10 : treeId === 24 && side === (chapter === 2 ? 'left' : 'right'),
    submit: (event, data) => {
      const updated = GameState.fromSnapshot(game.toSnapshot());
      if (!takeLessonAction(updated, chapter, event, data)) return false;
      setGame(updated);
      const next = lessonStep(chapter, lessonView(updated));
      if (next === 'done' || next === 'winter') {
        const finished = chapters.filter(id => progress.finished.includes(id) || id === chapter);
        save({ finished, current: chapters.find(id => !finished.includes(id)) });
      }
      return true;
    },
  };
  return <>
    <Game key={round} connected gameState={state} playerId={learner} roomCode={zh ? '林间初课' : 'Forest lessons'}
      lesson={lesson} onOpenRules={setRules} onBackToGames={onExit} onRematch={replay} />
    {rules && <RulesPage context={rules} returnLabel={zh ? '返回练习' : 'Back to lesson'} onClose={() => setRules(undefined)} />}
  </>;
}
