import { speciesKey, speciesLabel } from '../data/species';
import flora from '../../../scripts/forest/flora.json';
import mammals from '../../../scripts/forest/mammals.json';
import wildlife from '../../../scripts/forest/wildlife.json';
import floraZh from './flora.zh-CN.json';
import mammalsZh from './mammals.zh-CN.json';
import wildlifeZh from './wildlife.zh-CN.json';
import { getCardArtwork } from '../components/cardArtwork';
import { cardCatalog } from '../data/cardCatalog';
import back from '../../../help/assets/back-main_games.jpg';

const cards = cardCatalog.flatMap(card =>
  card.species.map((species, side) => ({ species, id: speciesKey(species.name), card, side }))
);
const categories = ['Mammals', 'Birds', 'Bats', 'Amphibians & reptiles', 'Butterflies',
  'Insects', 'Trees', 'Shrubs', 'Plants', 'Mushrooms'];
function category(key: string, tags: string[]) {
  if (key in mammals) return categories[0];
  if (tags.includes('Amphibian')) return categories[3];
  if (tags.includes('Butterfly')) return categories[4];
  return categories.find(label => tags.includes(label.slice(0, -1))) ?? 'Trees';
}

const notesEn = { ...flora, ...mammals, ...wildlife };
const notesZh: typeof notesEn = { ...floraZh, ...mammalsZh, ...wildlifeZh };
export const entries = Object.entries(notesEn).map(([key, notes]) => {
  const appearances = cards.filter(item => item.id === key);
  const source = appearances[0];
  const data = source?.species.speciesData;
  const card = source?.card;
  const art = card ? getCardArtwork(card) : {
    backgroundImage: 'url(' + back + ')', backgroundPosition: 'center', backgroundSize: 'cover'
  };
  return {
    key, notes, appearances, notesZh: notesZh[key as keyof typeof notesEn], art,
    chinese: speciesLabel(key, true),
    name: speciesLabel(key, false),
    group: category(key, data?.tags ?? []),
    side: source?.side,
    type: card?.orientation,
    number: card?.cardId,
    deck: card?.deck === 'alpine' ? 'Alpine' : card?.deck === 'edge' ? 'Woodland Edge' : 'Base game',
  };
}).sort((a,b) => categories.indexOf(a.group) - categories.indexOf(b.group) || a.name.localeCompare(b.name));

export type Entry = typeof entries[number];
export const groups = [...new Set(entries.map(entry => entry.group))];

const byName = new Map(entries.map(entry => [entry.key, entry]));
export const entryFor = (name: string) => byName.get(speciesKey(name));

const groupsZh: Record<string, string> = {
  Mammals: '哺乳动物', Birds: '鸟类', Bats: '蝙蝠', 'Amphibians & reptiles': '两栖与爬行动物',
  Butterflies: '蝴蝶', Insects: '昆虫', Trees: '树木', Shrubs: '灌木', Plants: '植物', Mushrooms: '菌菇',
  Alpine: '阿尔卑斯', 'Woodland Edge': '林缘', 'Base game': '基础版',
};
export const groupLabel = (name: string, zh: boolean) => zh ? groupsZh[name] ?? name : name;
export const entryName = (entry: Entry, zh: boolean) => zh ? entry.chinese : entry.name;
