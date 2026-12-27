import type { Language } from '../i18n';

export const lessons = {
  draw: {
    'zh-CN': ['抽牌', '先抽牌库顶的一张，再拿空地的白桦。每抽一张都可以重新选择来源。'],
    en: ['Draw', 'Draw once from the deck, then take the Birch from the clearing. Choose the source for each draw.'],
  },
  pay: {
    'zh-CN': ['支付', '椴树的费用是 1。将另一张手牌白桦正面朝上放入空地，再种下椴树。种树后还需翻开牌库顶的一张牌放入空地。'],
    en: ['Pay', 'Linden costs 1. Pay with another card, Birch, face up to the clearing. Plant Linden, then turn the top card of the deck into the clearing.'],
  },
  place: {
    'zh-CN': ['放置', '选中分栏牌右半边的赤狐并支付费用。把左半边塞进白桦下方，只让赤狐露在树的右侧。'],
    en: ['Place', 'Choose and pay for the Red Fox on the right. Tuck the left half under the Birch so only the fox shows on its right.'],
  },
  scoring: {
    'zh-CN': ['计分', '森林里只有白桦和苍鹰。白桦得 1 分，苍鹰按每张鸟类牌得 3 分，自己也算。洞穴下还有两张牌，合计 6 分。'],
    en: ['Score', 'A lone Birch scores 1. A Goshawk scores 3 per bird, counting itself as the only bird here. Two cards in the cave bring the total to 6.'],
  },
};

export type Lesson = keyof typeof lessons;

// Keep each localized chapter anchored to its source heading. Split placement
// from payment so that a player choosing a slot lands on the right example.
const chapters = [
  { id: 'overview', en: 'Object of the game', 'zh-CN': '游戏目标' },
  { id: 'components', en: 'Components', 'zh-CN': '游戏配件' },
  { id: 'setup', en: 'Setup', 'zh-CN': '游戏设置' },
  { id: 'draw', en: 'Game flow', 'zh-CN': '游戏流程' },
  { id: 'pay', en: 'Playing cards', 'zh-CN': '打出卡牌' },
  { id: 'place', en: 'Trees', 'zh-CN': '树木' },
  { id: 'effects', en: 'Effects and bonuses', 'zh-CN': '效果与奖励' },
  { id: 'scoring', en: 'End of the game and scoring', 'zh-CN': '游戏结束与计分' },
  { id: 'symbols', en: 'Symbol overview', 'zh-CN': '符号一览' },
  { id: 'credits', en: 'Credits', 'zh-CN': '制作人员' },
] as const;
export type Chapter = typeof chapters[number]['id'];

export function buildBook(language: Language, source: string) {
  source = source.replaceAll('\r\n', '\n');
  const zh = language === 'zh-CN';
  const headings = chapters.map(chapter => {
    const heading = (chapter.id === 'place' ? '### ' : '## ') + chapter[language] + '\n';
    return source.indexOf('\n' + heading) + 1;
  });
  const notes = source.slice(0, headings[0]);
  const pages = chapters.map((chapter, i) => {
    const id = chapter.id;
    const lesson = id in lessons ? id as Lesson : undefined;
    const title = id === 'place' ? (zh ? '树木与卡位' : 'Trees and slots')
      : id === 'draw' ? (zh ? '回合与抽牌' : 'Turns and draws')
        : id === 'pay' ? (zh ? '出牌与支付' : 'Playing and paying') : chapter[language];
    const section = source.slice(headings[i], headings[i + 1]).trim();
    const markdown = id === 'overview' ? section : section.replace('## ' + title + '\n', '').trim();
    const text = [title, lesson && lessons[lesson][language].join(' '), markdown, id === 'overview' && notes]
      .filter(Boolean).join('\n').replace(/[#*>|`]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ');
    return { id, title, markdown, text, lesson };
  });
  return { pages, notes };
}

export const exampleCards = {
  draw: { card: 23, side: 0 },
  pay: { card: 1, side: 0 },
  place: { card: 72, side: 1 },
  scoring: { card: 114, side: 0 },
} satisfies Record<Lesson, { card: number; side: number }>;
