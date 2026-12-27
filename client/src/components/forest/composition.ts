import type { EnhancedCard, PlacedTree } from '../../../../shared/types';

import atelier from '../../data/atelier.json' with { type: 'json' };
import anchors from '../../data/habitats.json' with { type: 'json' };

export const slots = ['left', 'right', 'top', 'bottom'] as const;
export type Slot = typeof slots[number];
export type Position = [number, number, number];

export interface Figure {
  painted?: boolean;
  id: string;
  name: string;
  title?: string;
  at: Position;
  size: number;
  angle?: number;
  floating?: boolean;
  ghost?: boolean;
  treeIndex?: number;
  slot?: Slot;
  ground?: 'rock' | 'pond' | 'mound';
  arrival?: 'walk' | 'hop' | 'land' | 'emerge' | 'climb' | 'grow';
  eligible?: boolean;
}

export function matchesSide(card: EnhancedCard, slot: Slot) {
  return card.orientation === 'hCard' ? slot === 'left' || slot === 'right'
    : card.orientation === 'vCard' && (slot === 'top' || slot === 'bottom');
}

export function half(slot: Slot) {
  return slot === 'left' || slot === 'top' ? 0 : 1;
}

export type ViewMode = 'forest' | 'roots' | 'tree' | 'canopy' | 'close';
export interface CameraBookmark {
  index: number;
  mode: ViewMode;
  yaw: number;
  pitch: number;
  radius: number;
  aspect: number;
}

export interface View {
  winter?: number;
  index: number;
  mode: ViewMode;
  subject?: string;
  painted?: boolean;
}

type Habitat = { height: number; feet?: Position[]; contact?: Position; perch?: Position; trunk?: Position; batL?: Position; batR?: Position };
const metadata = anchors as unknown as Record<string, Habitat>;
const paintedMetadata = atelier as unknown as Record<string, Habitat>;
const habitatFor = (name: string, painted?: boolean) =>
  (painted && paintedMetadata[name]) || metadata[name];
const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const names = new Map(Object.keys(anchors).map(name => [normalize(name),name]));
export const keyOf = (name: string) => names.get(normalize(name)) ?? name.replace(/[^a-zA-Z0-9]/g, '');
export const footprints = (f: Figure) => f.painted ? paintedMetadata[f.name]?.feet : undefined;
export const heightOf = (f: Figure) => (habitatFor(keyOf(f.name), f.painted)?.height ?? .8) * f.size;

// A spiral of axial hex coordinates. Adding a new ring leaves every old tree in place.
export function plot(index: number, practice = false): Position {
  // Frame the practice beech between a silver birch and an autumn maple.
  // Leave the opening behind the stag clear until the sixth neighbor arrives.
  if (practice && index === 1) return [-7.68,0,-4.92];
  if (practice && index === 2) return [7.51,0,-4.91];
  if (practice && index === 6) return [-.8,0,-9.4];
  if (index <= 0) return [0,0,0];
  const ring = Math.ceil((Math.sqrt(1 + 4*index/3) - 1)/2);
  let steps = index - 1 - 3*ring*(ring-1);
  let q = 0, r = -ring;
  for (const [dq,dr] of [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]) {
    const n = Math.min(steps,ring);
    q += dq*n;
    r += dr*n;
    steps -= n;
  }
  const x = (q+r/2)*8.6, z = r*7.448;
  return [x*.966-z*.259+Math.sin(index*6.94)*.36, 0, z*.966+x*.259+Math.cos(index*9.2)*.36];
}

export function offset(p: Position, local: Position, scale = 1, angle = 0): Position {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [p[0]+scale*(local[0]*c+local[2]*s), p[1]+scale*local[1], p[2]+scale*(local[2]*c-local[0]*s)];
}

// The opening grove uses the same branch and foot anchors as a played tree.
const perch = offset([0,0,0],paintedMetadata.Beech.perch!,5.75);
export const story: Figure[] = [
  { id: 'beech', name: 'Beech', at: [0,0,0], size: 5.75, treeIndex: 0, painted: true },
  { id: 'stag', name: 'RedDeer', at: [-2.24,0,.7], size: 2.4, angle: -.4, painted: true },
  { id: 'fox', name: 'RedFox', at: [2.03,0,.58], size: 1.93, angle: -2.7, painted: true },
  { id: 'bird', name: 'Bullfinch', at: offset(perch,paintedMetadata.Bullfinch.contact!,-.662,-.4), size: .662, angle: -.4, painted: true },
  { id: 'agaric', name: 'FlyAgaric', at: [0,0,1.66], size: .82, painted: Object.hasOwn(atelier,'FlyAgaric') },
  { id: 'birch', name: 'Birch', at: plot(1,true), size: 6.03, angle: .278, treeIndex: 1, painted: true },
  { id: 'maple', name: 'Sycamore', at: plot(2,true), size: 5.67, angle: -.072, treeIndex: 2, painted: true },
];

export const sizes: Record<string,number> = {
  RedDeer:2.4, FallowDeer:2.15, RoeDeer:1.62, BrownBear:2.48, EuropeanBison:2.68,
  RedFox:1.58, Wolf:1.94, Lynx:1.48, EuropeanHare:.95, LepusTimidus:.95,
  Squeaker:.94, SqueakerEdge:.91, WildBoar:1.9, WildBoarFemale:1.73, CapraIbex:1.75,
  RupicapraRupicapra:1.55, EuropeanFatDormouse:.77, RedSquirrel:.79, Hedgehog:.78,
  Beehive:.91, TetraoUrogallus:1.28, AquilaChrysaetos:1.91, GypaetusBarbatus:2.03,
  CorvusCorax:1.45, TreeFerns:1.28, Digitalis:1.29, Urtica:1.09, Blackberries:1.28,
};

function inhabit(host: Figure, item: {card: EnhancedCard; speciesIndex: number}, side: Slot, n: number, count: number, painted: boolean): Figure {
  const species = item.card.species[item.speciesIndex];
  const name = keyOf(species.name);
  const tags = species.speciesData.tags;
  const flying = tags.includes('Butterfly');
  const bat = tags.includes('Bat');
  const plant = tags.includes('Plant') || tags.includes('Mushroom');
  const insect = tags.includes('Insect');
  const rock = ['CapraIbex','MarmotaMarmota','RupicapraRupicapra'].includes(name);
  const pond = ['EuropeanWaterVole','PondTurtle','TreeFrog','CommonToad','IchthyosauraAlpestris'].includes(name);
  const hop = ['EuropeanHare','LepusTimidus','CommonToad','TreeFrog','GreatGreenBushCricket'].includes(name);
  const roost = (bat && name !== 'CommonPipistrelle') || name === 'Beehive' || name === 'EuropeanFatDormouse';
  const sideSign = side === 'right' ? 1 : -1;
  const support = habitatFor(host.name, painted);
  const scale = Math.min(1, Math.sqrt(2/count));
  const paintedSize = painted && name === 'RedFox' ? 1.93 : painted && name === 'Bullfinch' ? .662 : undefined;
  const size = (paintedSize ?? sizes[name] ?? (bat ? .89 : flying ? .71 : insect ? .56 : side === 'bottom' ? .82 : side === 'top' ? .87 : 1.37))*scale;
  let angle = side === 'right' ? -2.7 : -.4;
  let at: Position;
  if (flying) {
    const theta = n*2.4;
    at = offset(host.at, [Math.sin(theta)*Math.min(1.6,.48*Math.sqrt(n)), Math.min(3,host.size*.46)+.34 + .43*Math.sin(theta*.6),1.84+.43*Math.cos(theta)]);
    angle = -1.32 + .54*Math.sin(theta);
  } else if (['CommonPipistrelle','VioletCarpenterBee','Gnat','Mosquito','Fireflies'].includes(name)) {
    at = offset(host.at,[side==='bottom'?0:sideSign*1.66,side==='bottom'?.68:1.53,1.45]);
    angle = -1.17;
  } else if (roost || side === 'top') {
    const peg = name === 'GreatSpottedWoodpecker' ? 'trunk' : roost ? sideSign < 0 ? 'batL' : 'batR' : 'perch';
    at = offset(host.at, support?.[peg] ?? [0,.43,.21],host.size,host.angle);
    if (['AquilaChrysaetos','GypaetusBarbatus','CorvusCorax'].includes(name)) angle = -1.18;
    if (painted && (name === 'TawnyOwl' || name === 'BarnOwl')) angle = -1.27;
    if (peg === 'trunk') angle = Math.PI/2+(host.angle ?? 0);
    const contact = habitatFor(name, painted)?.contact;
    if (contact) at = offset(at,contact,-size,angle);
  } else if (side === 'bottom') {
    at = offset(host.at,[(n-(count-1)/2)*.88,0,1.66+n*.11]);
  } else {
    // Shared hares form loose staggered groups instead of a row through the tree.
    const col = n%3, row = Math.floor(n/3);
    at = offset(host.at,[sideSign*(2.03+(col-1)*Math.min(.72,count-1)+.17*(row%2)),0,.58+col*.29-row*.94]);
  }
  // Keep small mammals near cover rather than out beyond the next tree.
  if (painted && name === 'EuropeanHare' && count === 1 && host.name === 'Birch') at[0] -= sideSign * .94;
  if (painted && name === 'RedDeer') {
    at[0] += sideSign*.21;
    at[2] += .12;
  }
  if (rock) at[1] += .32;
  if (name === 'Mole') at[1] += .14;
  // Leave room for horns and ears beside the low, forward-reaching bough.
  // Use the rotated branch, so a short shrub and a tall oak need different gaps.
  if (painted && side === 'right' && !roost && count === 1 && support?.perch) {
    const tip = offset(host.at, support.perch, host.size, host.angle);
    const top = at[1] + size * habitatFor(name, painted).height;
    if (top > tip[1] - .19) {
      at[0] = Math.max(at[0], Math.min(host.at[0] + 2.8, tip[0] + .5 + size * .4));
    }
  }
  return {
    id:String(item.card.cardId), painted: painted && Object.hasOwn(atelier,name), name, title:species.name, at, size, angle, treeIndex:host.treeIndex, slot:side,
    floating:flying || name === 'CommonPipistrelle' || name === 'Fireflies' || ['Gnat','Mosquito','VioletCarpenterBee'].includes(name),
    ground:rock ? 'rock' : pond ? 'pond' : name === 'Mole' ? 'mound' : undefined,
    arrival:plant ? 'grow' : hop ? 'hop' : name === 'Mole' ? 'emerge' :
      ['RedSquirrel','EuropeanFatDormouse','Beehive'].includes(name) ? 'climb' :
      side === 'top' || bat || (insect && !['WoodAnt','StagBeetle'].includes(name)) ? 'land' : 'walk'
  };
}

export function compose(forest: PlacedTree[], focus: number, preview?: EnhancedCard, slot?: Slot,
  available?: (tree: PlacedTree, side: Slot) => boolean, painted = false, practice = false) {
  const figures: Figure[] = [];
  const planting = preview?.orientation === 'Tree';
  for (let i=0; i<forest.length+Number(planting); i++) {
    const tree = forest[i];
    const card = tree?.tree ?? preview!;
    const name = tree?.isSapling ? 'Sapling' : keyOf(card.species[0].name);
    const shrub = tree?.isShrub || card.species[0]?.speciesData.tags.includes('Shrub');
    const host: Figure = {
      id:String(card.cardId), painted: painted && Object.hasOwn(atelier,name), name, title:tree?.isSapling ? name : card.species[0].name, at:plot(i,practice), size:tree?.isSapling ? 2.35 : shrub ? 3.1 : 5.75+Math.sin(i*8)*.28,
      angle:Math.sin(i*1.7)*.28, treeIndex:i, ghost:!tree, arrival:'grow',
      eligible:!!(tree && preview?.isSplitCard && available && slots.some(side => available(tree,side))),
    };
    figures.push(host);
    for (const side of slots) {
      const items = [...(tree?.[side] ?? [])];
      if (i===focus && side===slot && preview?.isSplitCard) items.push({card:preview,speciesIndex:half(side)});
      items.forEach((item,n) => {
        const f = inhabit(host,item,side,n,items.length,painted);
        f.ghost = item.card === preview;
        figures.push(f);
      });
    }
  }
  return figures;
}

const pairs = [
  ['RedSquirrel','Oak'], ['Chaffinch','Beech'], ['RedFox','EuropeanHare'], ['Lynx','RoeDeer'],
  ['WildBoar','Squeaker'], ['WildBoarFemale','SqueakerEdge'], ['TreeFrog','Gnat'],
  ['EuropeanFatDormouse','Bat'], ['Butterfly','Urtica'], ['Butterfly','Gentiana'],
  ['CommonToad','CommonToad'], ['Fireflies','Moss'], ['Wolf','RedDeer']
];
export function interacts(a: Figure,b: Figure) {
  if (a.id === b.id || a.ghost || b.ghost) return false;
  const group = (s: string) => /Butterfly|Parnassius|Fritillary|PurpleEmperor|Tortoiseshell|Camberwell/.test(s) ? 'Butterfly'
    : /bat$|Pipistrelle|Hypsugo/i.test(s) ? 'Bat' : s === 'SqueakerEdge' ? 'Squeaker' : s;
  return pairs.some(([x,y]) =>
    (group(a.name)===x && group(b.name)===group(y)) || (group(b.name)===x && group(a.name)===group(y)));
}
