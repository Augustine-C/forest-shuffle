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
  'Not your turn': ['还没轮到你，可以先查看手牌。', 'Wait for your turn. You can still inspect cards.'],
  'Invalid Mole choice': ['请重新选择鼹鼠行动。', 'Choose a Mole action again.'],
  'Choose a valid Mole plan action': ['请检查当前出牌计划，再选择操作。', 'Review the current plan and choose again.'],
  'Choose a card to resolve': ['请选择下一张要结算的牌。', 'Choose the next card to resolve.'],
  'That card is not available for resolution': ['这张牌无法结算，请从剩余卡牌中选择。', 'Choose one of the remaining cards to resolve.'],
  'Resolve the pending action first': ['请先完成当前选择。', 'Finish the current choice first.'],
};

export function roomMessage(message: string, zh: boolean) {
  return roomMessages[message]?.[zh ? 0 : 1] ?? message;
}
