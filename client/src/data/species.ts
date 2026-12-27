import definitions from '../../../server/src/game/data/speciesData.json' with { type: 'json' };
import type { SpeciesData } from '../../../shared/types';

export const speciesNames: Record<string, string> = {
  'Blackberries': '黑莓', 'Bullfinch': '红腹灰雀', 'Camberwell Beauty': '黑脉蛱蝶', 'Chaffinch': '苍头燕雀',
  'Chanterelle': '鸡油菌', 'Common Toad': '欧洲蟾蜍', 'Eurasian Jay': '松鸦', 'Fire Salamander': '火蝾螈',
  'Fireflies': '萤火虫', 'Fly Agaric': '毒蝇伞', 'Goshawk': '苍鹰', 'Great Spotted Woodpecker': '大斑啄木鸟',
  'Hedgehog': '欧洲刺猬', 'Large Tortoiseshell': '大蛱蝶', 'Mole': '欧洲鼹鼠', 'Moss': '苔藓',
  'Parasol Mushroom': '高大环柄菇', 'Peacock Butterfly': '孔雀蛱蝶', 'Penny Bun': '牛肝菌', 'Pond Turtle': '欧洲泽龟',
  'Purple Emperor': '紫闪蛱蝶', 'Red Squirrel': '红松鼠', 'Silver-Washed Fritillary': '银纹豹蛱蝶', 'Stag Beetle': '锹形虫',
  'Tawny Owl': '灰林鸮', 'Tree Ferns': '桫椤', 'Tree Frog': '欧洲树蛙', 'Wild Strawberries': '野草莓',
  'Wood Ant': '红林蚁', 'Barbastelle Bat': '宽耳蝠', "Bechstein's Bat": '大耳蝠', 'Beech Marten': '石貂',
  'Brown Bear': '棕熊', 'Brown Long-Eared Bat': '褐长耳蝠', 'European Badger': '欧洲獾', 'European Fat Dormouse': '欧洲睡鼠',
  'European Hare': '欧洲野兔', 'Fallow Deer': '黇鹿', 'Gnat': '蚋', 'Greater Horseshoe Bat': '大菊头蝠',
  'Lynx': '欧亚猞猁', 'Raccoon': '浣熊', 'Red Deer': '马鹿', 'Red Fox': '赤狐', 'Roe Deer': '欧洲狍',
  'Squeaker': '野猪幼崽', 'Violet Carpenter Bee': '紫木蜂', 'Wild Boar': '野猪', 'Wolf': '狼',
  'Linden': '椴树', 'Oak': '橡树', 'Silver Fir': '欧洲银冷杉', 'Birch': '白桦', 'Beech': '山毛榉',
  'Sycamore': '欧洲槭', 'Douglas Fir': '花旗松', 'Horse Chestnut': '欧洲七叶树', 'Hypsugo savii': '萨氏伏翼',
  'Larix decidua': '欧洲落叶松', 'Pinus cembra': '瑞士五针松', 'Craterellus Cornucopiodes': '号角菌',
  'Parnassius phoebus': '福布斯绢蝶', 'Gentiana': '龙胆', 'Vaccinium myrtillus': '欧洲越橘',
  'Ichthyosaura Alpestris': '高山蝾螈', 'Aquila chrysaetos': '金雕', 'Corvus corax': '渡鸦',
  'Leontopodium nivale': '高山火绒草', 'Gypaetus barbatus': '胡兀鹫', 'Capra ibex': '阿尔卑斯山羊',
  'Lepus timidus': '雪兔', 'Marmota marmota': '阿尔卑斯旱獭', 'Rupicapra rupicapra': '岩羚羊',
  'Tetrao urogallus': '西方松鸡', 'Elderberry': '接骨木', 'Common Hazel': '欧洲榛', 'Blackthorn': '黑刺李',
  'Wild Boar (Female)': '雌野猪', 'Bee Swarm': '蜂群', 'European Bison': '欧洲野牛', 'European Wildcat': '欧洲野猫',
  'Common Pipistrelle': '普通伏翼', 'Crane Fly': '大蚊', 'European Polecat': '欧洲艾鼬', 'Map Butterfly': '地图蝶',
  'Digitalis': '毛地黄', 'Stinging Nettle': '大荨麻', 'Great Green Bush-Cricket': '绿螽斯', 'Water Vole': '水䶄',
  'Eurasian Magpie': '喜鹊', 'Nightingale': '夜莺', 'Barn Owl': '仓鸮'
};

const commonNames: Record<string, string> = {
  LarixDecidua: 'European Larch', PinusCembra: 'Stone Pine', CraterellusCornucopiodes: 'Black Trumpet',
  ParnassiusPhoebus: 'Phoebus Apollo', Gentiana: 'Gentian', VacciniumMyrtillus: 'Blueberry',
  IchthyosauraAlpestris: 'Alpine Newt', AquilaChrysaetos: 'Golden Eagle', CorvusCorax: 'Common Raven',
  LeontopodiumNivale: 'Edelweiss', GypaetusBarbatus: 'Bearded Vulture', CapraIbex: 'Steinbock',
  LepusTimidus: 'Mountain Hare', MarmotaMarmota: 'Alpine Marmot', RupicapraRupicapra: 'Chamois',
  TetraoUrogallus: 'Capercaillie', HypsugoSavii: 'Savi’s Pipistrelle', Digitalis: 'Foxglove'
};

// Physical cards, model filenames and printed names can all differ. Only the
// original key identifies a model. In particular both Squeakers share a label.
interface SpeciesIdentity {
  key: string;
  english: string;
  chinese: string;
  terms: string[];
}

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9\p{Script=Han}]/gu, '');
const byName = new Map<string, SpeciesIdentity>();
for (const [key, { name }] of Object.entries({ ...definitions, Sapling: { name: 'Sapling' } })) {
  const english = commonNames[key] ?? name;
  const chinese = key === 'Sapling' ? '树苗' : speciesNames[name] ?? name;
  const terms = [key, name, english, chinese].map(normalize);
  const item = { key, english, chinese, terms };
  byName.set(terms[0], item);
  for (const alias of terms.slice(1)) {
    if (!byName.has(alias)) byName.set(alias, item);
  }
}

export function speciesKey(name: string): string {
  return byName.get(normalize(name))?.key ?? name;
}

export function speciesDataFor(name: string): SpeciesData {
  const key = speciesKey(name);
  if (!Object.hasOwn(definitions, key)) throw new Error('Missing species data for ' + name);
  return definitions[key as keyof typeof definitions] as SpeciesData;
}

export function speciesLabel(name: string, zh: boolean): string {
  const item = byName.get(normalize(name));
  return item ? zh ? item.chinese : item.english : name;
}

export function matchesSpecies(name: string, query: string): boolean {
  if (!query.trim()) return true;
  const needle = normalize(query);
  if (!needle) return false;
  const item = byName.get(normalize(name));
  return item ? item.terms.some(term => term.includes(needle)) : normalize(name).includes(needle);
}
