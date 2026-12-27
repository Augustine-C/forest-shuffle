/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export type Language = 'en' | 'zh-CN';

const en = {
  language: 'Language', status: 'Status', connected: 'Connected', disconnected: 'Disconnected', rules: 'Rules', backToGame: 'Back to game', backToLobby: 'Back to lobby', gameInfo: 'Game information',
  enterName: 'Enter name', enterNameAndCode: 'Enter name and room code', copyRoomCode: 'Copy this room code:', forestGathering: 'The forest is gathering', gameLobby: 'Game Lobby', lobbyIntro: 'Choose the decks, invite your table, then begin.',
  roomCode: 'Room code', copied: 'Room code copied', copyCode: 'Copy room code', atTable: 'At the table', players: 'Players', host: 'Host', you: 'You', invite: 'Share {code} to invite up to {count} more player(s).', hostControls: 'Host controls', gameSetup: 'Game setup',
  startingPlayer: 'Who most recently walked in a forest?', playableDecks: 'Playable decks', baseGame: 'Base game', baseDesc: 'The heart of the forest', alpine: 'Alpine', alpineDesc: 'Mountain species and trees', edge: 'Woodland Edge', edgeDesc: 'Shrubs and edge dwellers',
  deckNote: 'Exploration and promotional cards remain reference-only.', startGame: 'Start game', readyToGrow: 'Ready to grow', waitingHost: 'Waiting for the host to start', waitingHostDesc: 'The host chooses decks and the first player. Your cards will appear here when play begins.',
  buildWoodland: 'Build a thriving woodland', forestShuffle: 'Forest Shuffle', homeIntro: 'Plant trees, welcome wildlife, and create the most valuable forest before winter arrives.', playerCount: '2–5 players', minutes: '60 min', strategy: 'Strategy', onlineTable: 'Online table', enterForest: 'Enter the forest',
  joinIntro: 'Create a new room or join friends with their four-letter code.', yourName: 'Your name', namePlaceholder: 'How should the forest know you?', createGame: 'Create a new game', orJoin: 'or join a room', joinGame: 'Join game', exploreGallery: 'Explore the card gallery', galleryDesc: 'Browse all 233 cards before playing', readRules: 'Read the rules', rulesDesc: 'Full reference in English and 中文',
  cardReference: 'Card reference', galleryTitle: 'Forest Shuffle Card Gallery', galleryIntro: 'Browse all physical cards and inspect both halves of split cards.', cardFilters: 'Card filters', search: 'Search', searchPlaceholder: 'Species name or card number', deck: 'Deck', allDecks: 'All decks', cardType: 'Card type', allTypes: 'All types', trees: 'Trees', leftRight: 'Left / right', topBottom: 'Top / bottom', winter: 'Winter',
  hideDuplicates: 'Hide duplicate artwork', physicalCards: '{shown} of {total} physical cards', cards: 'Cards', noCards: 'No cards match these filters.', cardNumber: 'Card #{number}', winterCard: 'Winter card', closeNotice: 'Dismiss message', closeDetails: 'Close card details', cost: 'Cost', treeSymbol: 'Tree symbol', effect: 'Effect', bonus: 'Bonus', points: 'Points', selectCardDetails: 'Select a card to keep its details open.', symbol: 'Symbol',
  gameOver: 'Game Over!', pointCount: '{count} points', viewRules: 'View Rules', backHome: 'Back to Home', yourTurn: 'Your turn', waitingFor: '{name} is playing', myScore: 'My score', currentScore: 'Your current score is {score}', scoreBreakdown: 'Score breakdown', breakdownUnavailable: 'Breakdown will appear after the game server updates.', butterflySet: 'Butterfly set {number}', differentButterflies: '{count} different species', scoringCards: '{count} scoring card(s)', collectionCards: '{count} card(s) in this set', caveCards: '{count} card(s) × 1 point', totalScore: 'Total', deckCount: '{count} left in deck', winterCount: 'Winter cards {count}/3',
  replacementHand: 'Replace all 6', keepHand: 'Keep hand', currentSixRemoved: 'Replacing removes all six cards from play.', drawDeck: 'Draw from deck', takeIntoHand: 'Add to hand', backTurn: 'Cancel draw', selectExact: 'Select exactly {count} card(s) from the clearing.', confirmSelection: 'Confirm selection', decline: 'Skip',
  selectEligible: 'Choose a highlighted card', playFree: 'Play for free', chooseHalf: 'Choose a highlighted forest slot to select the card half.', chooseHalfCost: 'Choose a highlighted forest slot to select the card half and its cost.', plantPay: 'Pay {cost} & plant', playPay: 'Pay {cost} & play', done: 'Finish playing', paidPlayHelp: 'Choose cards and reserve payment. Play them together before resolving abilities.',
  molePlan: 'Mole plan', moleCost: 'Total cost {cost}', moleAdd: 'Add to plan', moleAddTree: 'Plan {name}', moleSapling: 'Add sapling',
  moleCommit: 'Play all ({count})', moleUndo: 'Undo last', moleCancel: 'Cancel plan', moleOrder: 'Choose the next card to resolve',
  molePayment: 'Payment goes to the clearing when you play all.', moleMore: 'Add another card or play all.', moleEmpty: 'No cards left in hand.',
  selectedHandCards: '{count} hand card(s) selected.', exchangeSelected: 'Exchange selected cards', playSaplings: 'Play selected saplings', matchingMove: 'The matching cards will all move to your hand.', takeMatching: 'Take all matching cards', triggerOrder: 'Resolve any triggers you want in your chosen order.', drawFor: '{name} +1', finishTriggers: 'Skip remaining draws', chooseAbilities: '{name} · Choose abilities', useBoth: 'Effect, then bonus', useEffectOnly: 'Use effect', useBonusOnly: 'Use bonus', useNeither: 'Skip all',
  drawOne: 'Draw 1 Card', drawTwo: 'Draw 2 Cards', takeAndDraw: 'Take {take} + Draw {draw}', takeDeckNow: 'Draw 1 from deck', chooseTurnAction: 'Draw from the deck or select a clearing card', clickClearingToTake: 'Select a clearing card, then confirm to take it', selectedPlay: 'Playing {name}', paymentProgress: 'Payment: {selected} of {required} cards', cancelPlay: 'Cancel play', playSapling: 'Plant as sapling', waitingPending: 'Waiting for another player to choose.', myHand: 'My Hand ({count})', myForest: 'My Forest', playerForest: "{name}'s Forest", chooseForest: 'Choose a forest to view', myForestTab: 'My forest', viewingOnly: 'Viewing only — switch to My forest to place cards.', noTrees: 'Play a tree or plant any card face down as a sapling.', emptyForest: 'This forest is empty.', sapling: 'Sapling',
  clearing: 'Clearing (Market)', empty: 'Empty', myCave: 'My Cave ({count})', opponents: 'Opponents', handCount: 'Hand: {count} cards', forestCount: 'Forest: {count} trees', caveCount: 'Cave: {count} cards', viewForest: 'Explore forest', needCost: 'Need {required} cards for cost. Selected {selected}.', rulesDialog: 'Forest Shuffle rules', rulesLanguage: 'Rules language'
} as const;

type TranslationKey = keyof typeof en;
type TranslationValues = Record<string, string | number>;

const zh: Record<TranslationKey, string> = {
  language: '语言', status: '状态', connected: '已连接', disconnected: '未连接', rules: '规则', backToGame: '返回游戏', backToLobby: '返回大厅', gameInfo: '游戏信息',
  enterName: '请输入名字', enterNameAndCode: '请输入名字和房间代码', copyRoomCode: '复制此房间代码：', forestGathering: '森林伙伴正在集结', gameLobby: '游戏大厅', lobbyIntro: '选择牌组，邀请伙伴，然后开始游戏。',
  roomCode: '房间码', copied: '已复制房间码', copyCode: '复制房间码', atTable: '已入座', players: '玩家', host: '房主', you: '你', invite: '分享 {code}，还可邀请 {count} 位玩家。', hostControls: '房主设置', gameSetup: '游戏设置',
  startingPlayer: '谁最近在森林里散过步？', playableDecks: '可用牌组', baseGame: '基础游戏', baseDesc: '森林的核心牌组', alpine: '高山扩展', alpineDesc: '高山物种与树木', edge: '林缘扩展', edgeDesc: '灌木与林缘生物',
  deckNote: '探索与推广卡牌目前仅供参考。', startGame: '开始游戏', readyToGrow: '准备生长', waitingHost: '已入座，等待房主开局', waitingHostDesc: '房主会选择牌组和先手。开局后，你会自动进入牌桌。',
  buildWoodland: '打造生机勃勃的森林', forestShuffle: '森森不息', homeIntro: '种植树木，迎接野生动物，在冬天来临前打造最具价值的森林。', playerCount: '2–5 名玩家', minutes: '约 60 分钟', strategy: '策略游戏', onlineTable: '在线牌桌', enterForest: '进入森林',
  joinIntro: '创建新房间，或使用四位代码加入好友。', yourName: '你的名字', namePlaceholder: '森林该如何称呼你？', createGame: '创建新游戏', orJoin: '或加入房间', joinGame: '加入游戏', exploreGallery: '浏览卡牌图鉴', galleryDesc: '游戏前查看全部 233 张卡牌', readRules: '阅读规则', rulesDesc: '查看完整中文版与英文版规则',
  cardReference: '卡牌资料', galleryTitle: '《森森不息》卡牌图鉴', galleryIntro: '浏览所有实体卡牌，并查看双拼卡的两侧信息。', cardFilters: '卡牌筛选', search: '搜索', searchPlaceholder: '物种英文名或卡牌编号', deck: '牌组', allDecks: '全部牌组', cardType: '卡牌类型', allTypes: '全部类型', trees: '树木', leftRight: '左 / 右', topBottom: '上 / 下', winter: '冬季',
  hideDuplicates: '隐藏重复图案', physicalCards: '显示 {shown} / {total} 张实体卡牌', cards: '卡牌', noCards: '没有符合筛选条件的卡牌。', cardNumber: '卡牌 #{number}', winterCard: '冬季卡', closeNotice: '关闭提示', closeDetails: '关闭卡牌详情', cost: '费用', treeSymbol: '树木符号', effect: '效果', bonus: '奖励', points: '分数', selectCardDetails: '选择一张卡牌以持续查看详情。', symbol: '符号',
  gameOver: '游戏结束！', pointCount: '{count} 分', viewRules: '查看规则', backHome: '返回首页', yourTurn: '轮到你', waitingFor: '{name} 行动中', myScore: '我的分数', currentScore: '你当前的分数为 {score}', scoreBreakdown: '分数明细', breakdownUnavailable: '游戏服务更新后将显示分数明细。', butterflySet: '蝴蝶套组 {number}', differentButterflies: '{count} 种不同蝴蝶', scoringCards: '{count} 张计分牌', collectionCards: '套组中共 {count} 张', caveCards: '{count} 张牌 × 1 分', totalScore: '总分', deckCount: '牌库剩余 {count} 张', winterCount: '冬季牌 {count}/3',
  replacementHand: '重抽 6 张', keepHand: '保留手牌', currentSixRemoved: '重抽后，原来的 6 张牌将移出游戏。', drawDeck: '从牌库抽取', takeIntoHand: '加入手牌', backTurn: '取消抽牌', selectExact: '请从林间空地选择恰好 {count} 张牌。', confirmSelection: '确认选择', decline: '跳过',
  selectEligible: '选一张高亮手牌', playFree: '免费打出', chooseHalf: '选择高亮的森林卡槽以确定打出哪一侧。', chooseHalfCost: '选择高亮的森林卡槽以确定卡牌侧面和费用。', plantPay: '支付 {cost} 张并种下', playPay: '支付 {cost} 张并打出', done: '结束出牌', paidPlayHelp: '从手牌选牌并预留费用，一起打出后再按自选顺序结算。',
  molePlan: '鼹鼠出牌计划', moleCost: '总费用 {cost}', moleAdd: '加入计划', moleAddTree: '加入计划 · {name}', moleSapling: '加入树苗',
  moleCommit: '一起打出（{count} 张）', moleUndo: '撤销上一张', moleCancel: '取消计划', moleOrder: '选择下一张要结算的牌',
  molePayment: '一起打出时，支付牌才会放入空地。', moleMore: '继续选牌，或一起打出。', moleEmpty: '已没有剩余手牌。',
  selectedHandCards: '已选择 {count} 张手牌。', exchangeSelected: '交换所选卡牌', playSaplings: '将所选卡牌作为树苗打出', matchingMove: '所有符合条件的牌都会移入你的手牌。', takeMatching: '拿取所有符合条件的牌', triggerOrder: '按你选择的顺序结算任意触发效果。', drawFor: '{name} +1', finishTriggers: '跳过剩余抽牌', chooseAbilities: '{name} · 选择要用的能力', useBoth: '先用效果，再用奖励', useEffectOnly: '使用效果', useBonusOnly: '使用奖励', useNeither: '全部跳过',
  drawOne: '抽 1 张牌', drawTwo: '抽 2 张牌', takeAndDraw: '拿取 {take} 张 + 抽取 {draw} 张', takeDeckNow: '从牌库抽 1 张', chooseTurnAction: '从牌库抽 1 张，或从空地拿 1 张', clickClearingToTake: '选中空地牌，确认后加入手牌', selectedPlay: '准备打出：{name}', paymentProgress: '费用：已选择 {selected}/{required} 张牌', cancelPlay: '取消出牌', playSapling: '改种树苗', waitingPending: '等待其他玩家完成选择。', myHand: '我的手牌（{count}）', myForest: '我的森林', playerForest: '{name} 的森林', chooseForest: '选择要查看的森林', myForestTab: '我的森林', viewingOnly: '当前仅供查看——切换至“我的森林”才能放置卡牌。', noTrees: '打出树牌，或把任意手牌种成树苗。', emptyForest: '这片森林还是空的。', sapling: '树苗',
  clearing: '林间空地（市场）', empty: '空', myCave: '我的洞穴（{count}）', opponents: '对手', handCount: '手牌：{count} 张', forestCount: '森林：{count} 棵树', caveCount: '洞穴：{count} 张', viewForest: '回看森林', needCost: '需要 {required} 张牌支付费用，当前已选 {selected} 张。', rulesDialog: '《森森不息》规则', rulesLanguage: '规则语言'
};

interface I18nValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, values?: TranslationValues) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function initialLanguage(): Language {
  const saved = localStorage.getItem('forest_shuffle_language');
  if (saved === 'en' || saved === 'zh-CN') return saved;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const setLanguage = (next: Language) => {
    localStorage.setItem('forest_shuffle_language', next);
    setLanguageState(next);
  };
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const t = (key: TranslationKey, values: TranslationValues = {}) => {
    let text = language === 'en' ? en[key] : zh[key];
    Object.entries(values).forEach(([name, value]) => { text = text.replaceAll(`{${name}}`, String(value)); });
    return text;
  };
  return <I18nContext.Provider value={{ language, setLanguage, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useI18n();
  return (
    <div className="language-switcher" role="group" aria-label={t('language')}>
      <button type="button" className={language === 'en' ? 'active' : ''} aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
      <button type="button" className={language === 'zh-CN' ? 'active' : ''} aria-pressed={language === 'zh-CN'} onClick={() => setLanguage('zh-CN')}>中文</button>
    </div>
  );
}
