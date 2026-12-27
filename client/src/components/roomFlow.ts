import type { GameSummary } from '../../../shared/types';

export function myTurn(game: GameSummary) {
  return game.status === 'PLAYING' && game.activePlayerId === game.currentPlayerId;
}

export function inviteCode(value: string) {
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{4}$/.test(code) ? code : '';
}

export function pastedCode(value: string) {
  try {
    return inviteCode(new URL(value).searchParams.get('room') ?? '');
  } catch {
    return inviteCode(value);
  }
}

const roomMessages: Record<string, [string, string]> = {
  'Room not found': ['找不到房间，请核对 4 位房间码。', 'Room not found. Check the four-character code.'],
  'Room is full': ['房间已满，请向房主要新房间码。', 'Room full. Ask the host for a new room code.'],
  'Game already started': ['这局已开场，只有原玩家可以返回。', 'This game has started. Only seated players can rejoin.'],
  'Game session not found': ['找不到这局游戏，请返回首页重新选择。', 'Game unavailable. Choose another game from home.'],
  'You are not a player in this game': ['你还没入座，请在首页输入房间码加入。', 'Enter the room code on the home screen to join first.'],
  'Game state changed. Review your next action.': ['对局已更新，请按当前提示重新选择。', 'The board changed. Check the current action and choose again.'],
  'The selected card is no longer in the clearing': ['这张牌已被拿走，请从空地重新选牌。', 'That card is gone. Choose another card in the clearing.'],
  'A selected card is no longer in the clearing': ['有牌已被拿走，请从空地重新选牌。', 'A card is gone. Choose again from the clearing.'],
  'The selected card cannot share this occupied slot': ['这里已有物种，请换一个高亮位置。', 'Spot taken. Choose another highlighted spot.'],
  'A player with 10 cards must play a card': ['手牌已满，请打出 1 张。', 'Hand full. Play a card.'],
  'Game is not active': ['这局已不在进行中，请返回首页查看。', 'This game is no longer active. Check it from home.'],
  'The game has ended': ['对局已结束，请查看结算。', 'Game over. Check the results.'],
  'Forest Shuffle requires 2-5 players': ['需要 2 至 5 位玩家才能开局。', 'You need 2–5 players to start.'],
  'Starting player must be in the game': ['请从已入座的玩家中选择先手。', 'Choose a seated player to go first.'],
  'Only the host can start a lobby game': ['请等待房主开始游戏。', 'Wait for the host to start.'],
  'The hand limit has been reached': ['手牌已满，最多保留 10 张。', 'You already have 10 cards in hand.'],
  'The played card cannot pay for itself': ['请用其他手牌支付费用。', 'Pay with other cards from your hand.'],
  'Payment contains duplicate cards': ['每张手牌只能支付一次。', 'Use each payment card only once.'],
  'A draw cannot be cancelled after taking a card': ['已摸第一张牌，请继续摸第二张。', 'You already drew one card. Finish your draw.'],
  'Cuckoo must share a top slot with exactly one bird': ['请选择上方恰有一只鸟的树。', 'Choose a tree with exactly one bird on top.'],
  'Not your turn': ['还没轮到你，可以先查看手牌。', 'Wait for your turn. You can still inspect cards.'],
  'Invalid Mole choice': ['请重新选择鼹鼠行动。', 'Choose a Mole action again.'],
  'Choose a valid Mole plan action': ['请检查当前出牌计划，再选择操作。', 'Review the current plan and choose again.'],
  'Choose a card to resolve': ['请选择下一张要结算的牌。', 'Choose the next card to resolve.'],
  'That card is not available for resolution': ['这张牌无法结算，请从剩余卡牌中选择。', 'Choose one of the remaining cards to resolve.'],
  'Resolve the pending action first': ['请先完成当前选择。', 'Finish the current choice first.'],
};

export function roomMessage(message: string, zh: boolean) {
  if (Object.hasOwn(roomMessages, message)) return roomMessages[message][zh ? 0 : 1];
  const payment = /^(?:Payment must contain exactly |Not enough cards! Need )(\d+)/.exec(message);
  if (payment) return zh ? '请用 ' + payment[1] + ' 张其他手牌支付。' : 'Choose exactly ' + payment[1] + (payment[1] === '1' ? ' payment card.' : ' payment cards.');
  if (/hand limit/.test(message)) return zh ? '手牌最多 10 张，请减少选择或跳过。' : 'Hand limit is 10. Select fewer cards or skip.';
  if (/target tree|target slot|slot|Invalid card side/.test(message)) {
    return zh ? '请为这半张牌重新选择高亮位置。' : 'Choose a highlighted spot for this half of the card.';
  }
  if (/hand|played card|selected card side/.test(message)) {
    return zh ? '请检查剩余手牌和支付牌，重新选择。' : 'Check your remaining hand and payment, then choose again.';
  }
  if (/pending|choice|selectable|declined|bonus|permanent effect/.test(message)) {
    return zh ? '请按当前提示重新选择。' : 'Review the current action and choose again.';
  }
  return zh ? '未能完成操作，请检查当前对局后重试。' : message;
}
