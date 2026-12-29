import { useEffect, useState } from 'react';
import { half, type Slot } from '../../../shared/slots';
import type { EnhancedCard, PublicMove, SerializedGameState } from '../../../shared/types';
import { speciesLabel } from '../data/cardTranslations.zh-CN';
import { useI18n } from '../i18n';
import { latestAction } from './turnFlow';
import { HudIcon } from './forest/ForestHud';
import FieldPanel from './FieldPanel';
import CardDetails, { InspectionArt } from './CardDetails';
import { getCardArtwork, publicCard } from './cardArtwork';

type Props = { state: SerializedGameState; playerId: string };

// A revision can be just one draw or a resolved ability. Only a change of
// seat, opening phase or turn number starts a new announcement.
export function TurnNotice({ state, playerId, stage, label }: Props & { stage: string; label: string }) {
  const zh = useI18n().language === 'zh-CN';
  const { id: seat, name } = state.players[state.activePlayerIndex];
  const turn = state.turnNumber;
  const opening = state.pendingAction?.kind === 'initialMulligan';
  const [previous, setPrevious] = useState({ seat, turn, opening });
  const [notice, setNotice] = useState<'normal' | 'extra'>();
  if (previous.seat !== seat || previous.turn !== turn || previous.opening !== opening) {
    setPrevious({ seat, turn, opening });
    setNotice(previous.seat === seat && turn === previous.turn + 1 ? 'extra' : 'normal');
  }
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(undefined), 2600);
    return () => window.clearTimeout(timer);
  }, [notice, previous]);

  const mine = seat === playerId;
  const title = notice !== 'extra' ? label : mine ? (zh ? '你的额外回合' : 'Your extra turn')
    : zh ? name + ' 的额外回合'
      : name + ' takes an extra turn';
  return <div role="status" aria-atomic="true">
    {notice && <div className="turn-notice" data-mine={mine} key={turn + ':' + seat + ':' + opening}>
      <HudIcon name={notice === 'extra' ? 'reset' : mine ? 'forest' : 'players'} />
      <span>{stage}</span>
      <strong>{title}</strong>
    </div>}
  </div>;
}

export function Entry({ move, state, playerId }: Props & { move: PublicMove }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const name = move.playerId === playerId ? t('you') : state.players.find(p => p.id === move.playerId)?.name;
  const species = 'species' in move && move.species
    ? speciesLabel(move.species, zh) : t('sapling');
  const count = 'count' in move ? move.count : move.kind === 'clear' ? move.cardIds.length : 1;
  const cards = zh ? count + ' 张牌' : count + (count === 1 ? ' card' : ' cards');
  const payment = 'paid' in move && move.paid
    ? zh ? ' · 支付 ' + move.paid + ' 张' : ' · Paid ' + move.paid + (move.paid === 1 ? ' card' : ' cards')
    : '';
  const slot = move.kind === 'place' && (zh
    ? { top: '上方', bottom: '下方', left: '左侧', right: '右侧' }[move.slot] : move.slot);
  const summary = () => {
    switch (move.kind) {
      case 'draw':
        if (move.source === 'deck') return zh ? '从牌库抽了 ' + cards : 'drew ' + cards + ' from the deck';
        if (move.source === 'clearing') return zh ? '从空地拿取了 ' + cards : 'took ' + cards + ' from the clearing';
        return (zh ? '拿取了 ' : 'drew ') + cards;
      case 'cave': {
        const from = move.source === 'hand' ? (zh ? '从手牌' : ' from hand')
          : move.source === 'clearing' ? (zh ? '从空地' : ' from the clearing') : '';
        return zh ? '将 ' + cards + from + '移入洞穴' : 'moved ' + cards + from + ' to the cave';
      }
      case 'plant': return (zh ? '种下了' : 'planted ') + species + ' · #' + move.tree
        + (count > 1 ? '–' + (move.tree + count - 1) : '') + payment;
      case 'reveal': return zh ? '从牌库翻开 1 张牌放入空地' : 'revealed 1 card from the deck into the clearing';
      case 'clear': return (move.reason === 'limit'
        ? (zh ? '回合结束，空地已清空' : 'emptied the clearing at the end of the turn')
        : (zh ? '通过效果清空空地' : 'emptied the clearing with an effect')) + ' · ' + cards;
      case 'place': return (zh ? '打出了' : 'played ') + species + ' · #' + move.tree + ' ' + slot + payment;
      case 'effect': return zh ? '使用了' + species + '的效果' : 'used the effect of ' + species;
      case 'bonus': return zh ? '使用了' + species + '的奖励' : 'used the bonus of ' + species;
      case 'winter': return zh ? '翻出第 ' + count + ' 张冬季牌' : 'revealed winter card ' + count + ' of 3';
    }
  };
  return <><b>{name}</b> {summary()}</>;
}

type Reading = { card: EnhancedCard; slot?: Slot };

function PublicCards({ move, inspect }: { move: PublicMove; inspect: (reading: Reading) => void }) {
  const zh = useI18n().language === 'zh-CN';
  const faces: { id: number; slot?: Slot; label?: string }[] = [];
  if ('paymentCardIds' in move) {
    move.paymentCardIds?.forEach((id, i) => faces.push({ id, label: (zh ? '支付 ' : 'Paid ') + (i + 1) }));
  }
  if ('cardId' in move && move.cardId !== undefined) {
    faces.push({ id: move.cardId, slot: 'slot' in move ? move.slot : undefined });
  }
  if ('cardIds' in move) move.cardIds.forEach(id => faces.push({ id }));
  if (!faces.length) return null;
  return <div className="journal-cards">
    {faces.map(({ id, slot, label }) => {
      const card = publicCard(id);
      if (!card) return null;
      const names = slot ? [card.species[half(slot)]] : card.species;
      const title = names.map(species => speciesLabel(species.name, zh)).join(' / ');
      return <button key={id} onClick={() => inspect({ card, slot })}
        aria-label={[label, zh ? '查看' : 'Inspect', title].filter(Boolean).join(' · ')}>
        <InspectionArt className="field-art" artwork={getCardArtwork(card)} slot={slot} />
        {label ?? title}
      </button>;
    })}
  </div>;
}

export function Journal({ state, playerId, close }: Props & { close: () => void }) {
  const zh = useI18n().language === 'zh-CN';
  const entries = state.history ?? [];
  const [reading, setReading] = useState<Reading>();
  return <>
    <FieldPanel title={zh ? '回合记录' : 'Turn history'} kind="field-history" onClose={close}>
      <small>{zh ? '最近 20 条公开行动，最新的在前。' : 'Last 20 public actions, newest first.'}</small>
      {!entries.length && <p>{zh ? '暂无可回看的记录。' : 'No recorded moves yet.'}</p>}
      {entries.slice().reverse().map(move => <article key={move.seq}>
        <p><small>{zh ? '回合 ' : 'Turn '}{move.turn + 1}</small>
          <Entry move={move} state={state} playerId={playerId} />
        </p>
        <PublicCards move={move} inspect={setReading} />
      </article>)}
      {(entries[0]?.seq > 1 || (entries.length > 0 && entries[0].turn > 0)) &&
        <small>{zh ? '更早的行动未保留。' : 'Earlier play is not available.'}</small>}
    </FieldPanel>
    {reading && <CardDetails {...reading} side={reading.slot ? half(reading.slot) : 0} close={() => setReading(undefined)} />}
  </>;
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
