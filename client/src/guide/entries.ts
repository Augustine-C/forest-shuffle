import { translateSpeciesName } from '../data/cardTranslations.zh-CN';
import flora from '../../../scripts/forest/flora.json';
import mammals from '../../../scripts/forest/mammals.json';
import wildlife from '../../../scripts/forest/wildlife.json';
import floraZh from './flora.zh-CN.json';
import mammalsZh from './mammals.zh-CN.json';
import wildlifeZh from './wildlife.zh-CN.json';
import { getCardArtwork } from '../components/cardArtwork';
import { cardCatalog } from '../data/cardCatalog';
import back from '../../../help/assets/back-main_games.jpg';

const commonNames: Record<string, string> = {
  LarixDecidua: 'European Larch', PinusCembra: 'Stone Pine', CraterellusCornucopiodes: 'Black Trumpet',
  ParnassiusPhoebus: 'Phoebus Apollo', Gentiana: 'Gentian', VacciniumMyrtillus: 'Blueberry',
  IchthyosauraAlpestris: 'Alpine Newt', AquilaChrysaetos: 'Golden Eagle', CorvusCorax: 'Common Raven',
  LeontopodiumNivale: 'Edelweiss', GypaetusBarbatus: 'Bearded Vulture', CapraIbex: 'Steinbock',
  LepusTimidus: 'Mountain Hare', MarmotaMarmota: 'Alpine Marmot', RupicapraRupicapra: 'Chamois',
  TetraoUrogallus: 'Capercaillie', HypsugoSavii: 'Savi’s Pipistrelle', Digitalis: 'Foxglove'
};

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const cards = cardCatalog.flatMap(card =>
  card.species.map((species, side) => ({ species, id: normalize(species.name), card, side }))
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
  const source = cards.find(item => item.id === normalize(key));
  const data = source?.species.speciesData;
  const card = source?.card;
  const art = card ? getCardArtwork(card) : {
    backgroundImage: 'url(' + back + ')', backgroundPosition: 'center', backgroundSize: 'cover'
  };
  return {
    key, notes, notesZh: notesZh[key as keyof typeof notesEn], art,
    chinese: data ? translateSpeciesName(data.name) : '树苗',
    name: commonNames[key] ?? data?.name ?? 'Sapling',
    group: category(key, data?.tags ?? []),
    side: source?.side,
    type: card?.orientation,
    number: card?.cardId,
    deck: card?.deck === 'alpine' ? 'Alpine' : card?.deck === 'edge' ? 'Woodland Edge' : 'Base game',
  };
}).sort((a,b) => categories.indexOf(a.group) - categories.indexOf(b.group) || a.name.localeCompare(b.name));

export type Entry = typeof entries[number];
export const groups = [...new Set(entries.map(entry => entry.group))];
