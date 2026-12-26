import { useEffect, useState } from 'react';
import type { SerializedGameState } from '../../../shared/types';
import { translateSpeciesName } from '../data/cardTranslations.zh-CN';
import { useI18n } from '../i18n';
import { lastMove } from './turnFlow';

export default function TurnFeedback({ state, playerId }: { state: SerializedGameState; playerId: string }) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const [previous, setPrevious] = useState(state);
  const [move, setMove] = useState<ReturnType<typeof lastMove>>();
  if (previous !== state) {
    setPrevious(state);
    setMove(lastMove(previous, state));
  }
  useEffect(() => {
    if (!move) return;
    const timeout = window.setTimeout(() => setMove(undefined), 3200);
    return () => window.clearTimeout(timeout);
  }, [move]);
  if (!move) return null;
  const who = move.player.id === playerId ? t('you') : move.player.name;
  let summary: string;
  if (move.kind === 'draw') {
    summary = zh ? `抽了 ${move.count} 张牌` : `drew ${move.count} ${move.count === 1 ? 'card' : 'cards'}`;
  } else {
    const name = move.species ? (zh ? translateSpeciesName(move.species) : move.species) : t('sapling');
    summary = move.kind === 'plant'
      ? (zh ? '种下了' : 'planted ') + name + (move.count > 1 ? ' × ' + move.count : '')
      : (zh ? '打出了' : 'played ') + name + ' · #' + move.tree;
  }
  return <div className="turn-feedback" role="status"><b>{who}</b> {summary}</div>;
}
