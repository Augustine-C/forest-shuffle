import { useEffect, useState } from 'react';
import type { PublicMove, SerializedGameState } from '../../../shared/types';
import { speciesLabel } from '../data/cardTranslations.zh-CN';
import { useI18n } from '../i18n';
import { latestAction } from './turnFlow';
import FieldPanel from './FieldPanel';

type Props = { state: SerializedGameState; playerId: string };

function Entry({ move, state, playerId }: Props & { move: PublicMove }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const name = move.playerId === playerId ? t('you') : state.players.find(p => p.id === move.playerId)?.name;
  const species = 'species' in move && move.species
    ? speciesLabel(move.species, zh) : t('sapling');
  const count = 'count' in move ? move.count : 1;
  const cards = zh ? count + ' 张牌' : count + (count === 1 ? ' card' : ' cards');
  const payment = 'paid' in move && move.paid
    ? zh ? ' · 支付 ' + move.paid + ' 张' : ' · Paid ' + move.paid + (move.paid === 1 ? ' card' : ' cards')
    : '';
  const slot = move.kind === 'place' && (zh
    ? { top: '上方', bottom: '下方', left: '左侧', right: '右侧' }[move.slot] : move.slot);
  const summary = () => {
    switch (move.kind) {
      case 'draw': return (zh ? '拿取了 ' : 'drew ') + cards;
      case 'cave': return zh ? '将 ' + cards + ' 移入洞穴' : 'moved ' + cards + ' to the cave';
      case 'plant': return (zh ? '种下了' : 'planted ') + species + (count > 1 ? ' × ' + count : '') + payment;
      case 'place': return (zh ? '打出了' : 'played ') + species + ' · #' + move.tree + ' ' + slot + payment;
      case 'effect': return zh ? '使用了' + species + '的效果' : 'used the effect of ' + species;
      case 'bonus': return zh ? '使用了' + species + '的奖励' : 'used the bonus of ' + species;
      case 'winter': return zh ? '翻出第 ' + count + ' 张冬季牌' : 'revealed winter card ' + count + ' of 3';
    }
  };
  return <><b>{name}</b> {summary()}</>;
}

export function Journal({ state, playerId, close }: Props & { close: () => void }) {
  const zh = useI18n().language === 'zh-CN';
  const entries = state.history ?? [];
  return <FieldPanel title={zh ? '回合记录' : 'Turn history'} kind="field-history" onClose={close}>
    <small>{zh ? '最近 20 条公开行动，最新的在前。' : 'Last 20 public actions, newest first.'}</small>
    {!entries.length && <p>{zh ? '暂无可回看的记录。' : 'No recorded moves yet.'}</p>}
    {entries.slice().reverse().map(move => <p key={move.seq}>
      <small>{zh ? '回合 ' : 'Turn '}{move.turn + 1}</small>
      <Entry move={move} state={state} playerId={playerId} />
    </p>)}
    {(entries[0]?.seq > 1 || (entries.length > 0 && entries[0].turn > 0)) &&
      <small>{zh ? '更早的行动未保留。' : 'Earlier play is not available.'}</small>}
  </FieldPanel>;
}

export default function TurnFeedback({ state, playerId }: Props) {
  const { language } = useI18n();
  const zh = language === 'zh-CN';
  const last = state.history?.at(-1)?.seq ?? 0;
  const [seen, setSeen] = useState(last);
  const [move, setMove] = useState<PublicMove>();
  if (last !== seen) {
    // Never replay an entire missed turn after reconnecting.
    setSeen(last);
    setMove(latestAction(state.history, seen));
  }
  useEffect(() => {
    if (!move) return;
    const timeout = window.setTimeout(() => setMove(undefined), 3200);
    return () => window.clearTimeout(timeout);
  }, [move]);
  if (!move) return null;
  const confirmed = move.playerId === playerId && move.kind !== 'winter';
  return <div className="turn-feedback" role="status" key={move.seq}>
    {confirmed && <span className="confirmed-mark" aria-label={zh ? '已确认' : 'Confirmed'} role="img">✓</span>}
    <Entry move={move} state={state} playerId={playerId} />
    {move.kind === 'winter' && <span>{move.count === 2 ? (zh ? ' · 下张冬季牌将结束对局' : ' · Next winter ends the game')
      : zh ? ' · 还剩 ' + (3 - move.count) + ' 张' : ' · ' + (3 - move.count) + ' left'}</span>}
  </div>;
}
