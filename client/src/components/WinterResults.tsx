import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LessonControls } from './ForestLessons';
import type { Player, ScoreBreakdown, SerializedGameState } from '../../../shared/types';
import { LanguageSwitcher, useI18n } from '../i18n';
import { getCardArtwork } from './cardArtwork';
import ForestBoard from './forest/ForestBoard';
import { Journal } from './TurnFeedback';
import { HudHeader, HudIcon, ViewSwitch } from './forest/ForestHud';
import { slots } from './forest/composition';
import { standings } from './turnFlow';
import './WinterResults.css';

interface Props {
  lesson?: LessonControls;
  state: SerializedGameState;
  viewer: string;
  roomCode: string;
  connected: boolean;
  animate: boolean;
  scoreDetails: (breakdown: ScoreBreakdown | undefined, total: number) => ReactNode;
  onHome: () => void;
  onRules: () => void;
  onRematch: () => void;
}

// All players finish together, counting through their own scoring groups in order.
function tally(details: ScoreBreakdown | undefined, score: number, progress: number) {
  if (progress >= 1) return score;
  const items = details?.items.filter(item => item.points);
  if (!items?.length) return Math.round(score * progress);
  const position = progress * items.length;
  return Math.round(items.reduce((sum, item, index) =>
    sum + item.points * Math.max(0, Math.min(1, position - index)), 0));
}

function ForestReview({ player, onClose }: { player: Player; onClose: () => void }) {
  const { language, t } = useI18n();
  const [flat, setFlat] = useState(false);
  const [failed, setFailed] = useState(false);
  return <main className="forest-play forest-hud winter-review" data-hand="hidden">
    <HudHeader>
      <div className="hud-cluster">
        <button className="hud-control" autoFocus onClick={onClose}>
          <HudIcon name="back" />{language === 'zh-CN' ? '返回结算' : 'Results'}
        </button>
      </div>
      <strong>{t('playerForest', { name: player.name })}</strong>
      <div className="hud-cluster">
        <ViewSwitch flat={flat} failed={failed} toggle={() => setFlat(!flat)} />
      </div>
    </HudHeader>
    <section className="hud-scene">
      <ForestBoard winter={2} flat={flat || failed} forest={player.forest} readOnly available={() => false}
        onPlace={() => undefined} onFailed={() => setFailed(true)} />
    </section>
  </main>;
}

export default function WinterResults({ lesson, state, viewer, roomCode, connected, animate,
  scoreDetails, onHome, onRules, onRematch }: Props) {
  const { language, t } = useI18n();
  const [journal, setJournal] = useState(false);
  const zh = language === 'zh-CN';
  const [progress, setProgress] = useState(() =>
    animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1);
  const counting = progress < 1;
  const [chosen, setChosen] = useState<string>();
  const [review, setReview] = useState(false);
  const sheet = useRef<HTMLElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const results = standings(state.players, state.finalScores);
  const winners = results.filter(row => row.rank === 1);
  const winner = winners[0];
  const { player, score } = results.find(row => row.player.id === chosen) ?? winner;
  const breakdown = (id: string) => state.finalBreakdowns?.[id] ?? (id === viewer ? state.myScoreBreakdown : undefined);
  const details = breakdown(player.id);
  const residents = player.forest.reduce((sum, tree) =>
    sum + slots.reduce((count, side) => count + (tree[side]?.length ?? 0), 0), 0);
  const trees = player.forest.filter(tree => !tree.isSapling).slice(0, 3);
  const winnerNames = winners.map(row => row.player.name).join(zh ? '、' : ' & ');

  useEffect(() => {
    if (!counting) return;
    const start = performance.now();
    let handle: number;
    const advance = (now: number) => {
      const value = Math.max(0, Math.min(1, (now - start - 550) / 2350));
      setProgress(value);
      if (value < 1) handle = requestAnimationFrame(advance);
    };
    handle = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(handle);
  }, [counting]);

  if (review) return <ForestReview player={player} onClose={() => {
    setReview(false);
    requestAnimationFrame(() => reviewButton.current?.focus());
  }} />;

  const selectPlayer = (id: string) => {
    setProgress(1);
    setChosen(id);
    if (matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() => sheet.current?.scrollIntoView({ block: 'nearest' }));
    }
  };
  const back = lesson?.home ?? (zh ? '返回首页' : 'Home');
  const tied = winners.length > 1;
  const nameFor = (seat: Player) => lesson && seat.id === viewer ? (zh ? '我的森林' : 'My forest') : seat.name;
  return <main className="winter-results" lang={language} data-counting={counting}>
    {journal && <Journal state={state} playerId={viewer} close={() => setJournal(false)} />}
    <div className="winter-landscape" aria-hidden="true" />
    <header className="winter-navigation">
      <nav>
        <button onClick={onHome}><HudIcon name="back" />{back}</button>
        <button onClick={onRules}>{t('rules')}</button>
      </nav>
      <LanguageSwitcher />
    </header>
    <section className="winter-title">
      <div className="lobby-brand"><HudIcon name="winter" />{roomCode} · {t('winterCount', { count: state.winterCardsDrawn })}</div>
      <h1>{zh ? '冬日终章' : 'Winter falls'}</h1>
      <p role="status">
        {counting ? (zh ? '正在结算森林得分…' : 'Counting forest scores…') :
          lesson ? (zh ? '第三张冬季牌出现，对局立即结束。' : 'The third winter card ends the game immediately.') :
          <><span>{tied ? (zh ? '并列第一' : 'Joint winners') : (zh ? '本局冠军' : 'Winner')}</span>
            <strong title={winnerNames}>{winnerNames}</strong></>}
      </p>
    </section>
    <div className="winter-book">
      <section className="winter-ranking">
        <div className="winter-head">
          <h2>{zh ? '最终排名' : 'Standings'}</h2>
          {counting ? <button className="winter-skip" onClick={() => setProgress(1)}>{zh ? '跳过动画' : 'Skip'}</button>
            : <small>{zh ? '选择玩家查看明细' : 'Select a player for details'}</small>}
        </div>
        <ol className="winter-standings">
          {results.map(({ player: seat, rank, score: points }) => (
            <li key={seat.id} data-first={!counting && rank === 1}>
              <button aria-pressed={!counting && seat.id === player.id} aria-controls="winter-sheet"
                onClick={() => selectPlayer(seat.id)}>
                <b>{counting ? '·' : '#' + rank}</b>
                <span className="lobby-avatar" data-seat={state.players.indexOf(seat)} />
                <strong title={nameFor(seat)}>{nameFor(seat)}</strong>
                {!lesson && seat.id === viewer && <small>{zh ? '你' : 'You'}</small>}
                <em>{tally(breakdown(seat.id), points, progress)} <small>{zh ? '分' : 'pts'}</small></em>
                <HudIcon name="hide" />
              </button>
            </li>
          ))}
        </ol>
        <div className="winter-rematch">
          {lesson ? <>
            <button onClick={lesson.courses}>{zh ? '课程目录' : 'Lessons'}</button>
            {lesson.guide ? <button onClick={lesson.replay}>{zh ? '重玩教学' : 'Replay match'}</button> :
            <button onClick={lesson.freePlay}>{zh ? '自由摆放' : 'Free play'}</button>}
          </> : <>
          <button disabled={!connected || counting} onClick={onRematch}><HudIcon name="reset" />{zh ? '新建房间再玩' : 'Create another room'}</button>
          <small>{zh ? '用新房间码邀请好友入座' : 'Share the new code to invite friends'}</small>
          </>}
        </div>
      </section>
      <section id="winter-sheet" ref={sheet} className="winter-sheet">
        {counting ? <div className="winter-counting"><HudIcon name="winter" />
          {zh ? '冬雪落下，森林进入休眠。' : 'The forest settles into winter.'}</div> : <>
          <div className="winter-head">
            <h2>{t('scoreBreakdown')}</h2>
            <strong>{nameFor(player)}</strong>
          </div>
          <button className="winter-visit" ref={reviewButton} onClick={() => setReview(true)}>
            <span className="winter-cards" aria-hidden="true">
              {trees.length ? trees.map(tree => <span key={tree.tree.cardId} style={getCardArtwork(tree.tree)} />) : <HudIcon name="forest" />}
            </span>
            <span>
              <strong>{t('viewForest')} <HudIcon name="back" /></strong>
              <small>{zh ? player.forest.length + ' 棵树 · ' + residents + ' 个居民'
                : player.forest.length + (player.forest.length === 1 ? ' tree' : ' trees') + ' · ' + residents + (residents === 1 ? ' resident' : ' residents')}</small>
            </span>
          </button>
          {(!lesson || lesson.guide) && !!state.history?.length && <button className="winter-log" onClick={() => setJournal(true)}>
            <HudIcon name="journal" />{zh ? '回合记录' : 'Turn history'}
          </button>}
          <div key={player.id} className="winter-details">{scoreDetails(details, score)}</div>
        </>}
      </section>
    </div>
  </main>;
}
