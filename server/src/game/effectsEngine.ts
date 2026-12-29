import type { CardTag, PendingAction } from '../../../shared/types';
import type { EnhancedCard } from './cards';
import type { GameState, Player, PlacedTree } from './gameState';
import { countCardsWithTag, countHares } from './cardMatching';

export interface EffectContext {
    gameState: GameState;
    player: Player;
    card: EnhancedCard;
    speciesIndex: number;
    targetTree?: PlacedTree;
    targetSlot?: 'top' | 'bottom' | 'left' | 'right';
}

export interface EffectResult {
    cardsDrawn: number;
    cardsMoved: EnhancedCard[];
    extraTurn: boolean;
    bonusActions: PendingAction[];
}

type Ability =
    | 'drawOne' | 'drawTwo' | 'extraTurn' | 'drawAndTurn' | 'extraTurnWithBat'
    | 'drawPerDeer' | 'drawPerHare' | 'caveAll' | 'caveVegetation' | 'removeClearing'
    | 'takeOne' | 'caveTwo' | 'freeBats' | 'takeBats' | 'freeSqueaker'
    | 'exchangeHand' | 'playSaplings' | 'playPaidCards'
    | { free: CardTag[] };

interface Abilities {
    effect?: Ability | 'passive';
    bonus?: Ability;
}

// Keys come from the data files. Display names and translated rules can change
// independently. Passive abilities are handled by placement, triggers or scoring.
type SpeciesKey = keyof typeof import('./data/speciesData.json');
const rules = {
    Chanterelle: { effect: 'passive' },
    CommonToad: { effect: 'passive' },
    EurasianJay: { effect: 'extraTurn' },
    FireSalamander: { bonus: { free: ['Paw'] } },
    FlyAgaric: { effect: 'passive' },
    GreatSpottedWoodpecker: { effect: 'drawOne' },
    Hedgehog: { bonus: 'drawOne' },
    Mole: { effect: 'playPaidCards' },
    ParasolMushroom: { effect: 'passive' },
    PennyBun: { effect: 'passive' },
    PondTurtle: { effect: 'drawOne' },
    StagBeetle: { bonus: { free: ['Bird'] } },
    TawnyOwl: { effect: 'drawOne', bonus: 'drawTwo' },
    TreeFerns: { effect: 'drawOne' },
    BeechMarten: { effect: 'drawOne' },
    BrownBear: { effect: 'caveAll', bonus: 'drawAndTurn' },
    EuropeanBadger: { bonus: { free: ['Paw'] } },
    EuropeanHare: { effect: 'passive' },
    FallowDeer: { bonus: 'drawTwo' },
    Gnat: { effect: 'freeBats' },
    Raccoon: { effect: 'exchangeHand' },
    RedDeer: { bonus: { free: ['Deer'] } },
    RedFox: { effect: 'drawPerHare' },
    RoeDeer: { bonus: 'drawOne' },
    VioletCarpenterBee: { effect: 'passive' },
    Wolf: { effect: 'drawPerDeer', bonus: 'extraTurn' },
    Oak: { bonus: 'extraTurn' },
    SilverFir: { bonus: { free: ['Paw'] } },
    Birch: { effect: 'drawOne' },
    Beech: { effect: 'drawOne' },
    DouglasFir: { bonus: 'extraTurn' },
    LarixDecidua: { bonus: { free: ['Mountain'] } },
    PinusCembra: { effect: 'drawOne', bonus: 'drawOne' },
    CraterellusCornucopiodes: { effect: 'passive' },
    Gentiana: { effect: { free: ['Butterfly'] } },
    VacciniumMyrtillus: { effect: { free: ['Amphibian'] } },
    IchthyosauraAlpestris: { bonus: { free: ['Mountain', 'Insect'] } },
    CorvusCorax: { effect: 'drawOne' },
    LeontopodiumNivale: { effect: 'drawOne', bonus: 'drawOne' },
    GypaetusBarbatus: { effect: 'caveTwo' },
    CapraIbex: { effect: 'extraTurn' },
    LepusTimidus: { effect: 'passive' },
    TetraoUrogallus: { effect: { free: ['Plant'] } },
    Sambucus: { effect: 'passive', bonus: { free: ['Plant'] } },
    CommonHazel: { effect: 'passive', bonus: { free: ['Bat'] } },
    Blackthorn: { effect: 'passive', bonus: { free: ['Butterfly'] } },
    WildBoarFemale: { effect: 'removeClearing', bonus: 'freeSqueaker' },
    Beehive: { effect: 'caveVegetation' },
    EuropeanBison: { effect: 'extraTurn' },
    EuropeanWildcat: { effect: 'takeOne' },
    Mosquito: { effect: 'freeBats', bonus: 'takeBats' },
    EuropeanPolecat: { bonus: 'extraTurn' },
    Urtica: { effect: 'passive' },
    GreatGreenBushCricket: { effect: { free: ['Bird'] } },
    EuropeanWaterVole: { effect: 'playSaplings', bonus: 'extraTurn' },
    EurasianMagpie: { effect: 'takeOne', bonus: 'caveTwo' },
    CommonNightingale: { bonus: 'extraTurn' },
    BarnOwl: { effect: 'extraTurnWithBat' }
} satisfies Partial<Record<SpeciesKey, Abilities>>;

const abilitiesByKey = new Map<string, Abilities>(
    Object.entries(rules).map(([key, abilities]) => [key.toLowerCase(), abilities])
);

export function abilitiesFor(name: string): Abilities {
    return abilitiesByKey.get(name.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? {};
}

export function isSelectableEffect(card: EnhancedCard, speciesIndex: number, player: Player): boolean {
    const { effect } = abilitiesFor(card.species[speciesIndex].name);
    return effect !== undefined && effect !== 'passive' &&
        (effect !== 'extraTurnWithBat' || countCardsWithTag(player.forest, 'Bat') > 0);
}

export function executeEffect(context: EffectContext): EffectResult {
    return execute(context, abilitiesFor(context.card.species[context.speciesIndex].name).effect);
}

export function executeBonus(context: EffectContext): EffectResult {
    return execute(context, abilitiesFor(context.card.species[context.speciesIndex].name).bonus);
}

function execute({ gameState, player }: EffectContext, ability: Abilities['effect']): EffectResult {
    const result: EffectResult = { cardsDrawn: 0, cardsMoved: [], extraTurn: false, bonusActions: [] };
    const choice = { playerId: player.id, optional: true };
    const actions = result.bonusActions;
    if (typeof ability === 'object') {
        for (const tag of ability.free) {
            actions.push({
                ...choice, kind: 'playFreeCard', eligibleTag: tag, suppressEffectsAndBonus: true,
                prompt: `Play a card with a ${tag} symbol for free`
            });
        }
        return result;
    }

    switch (ability) {
        case undefined:
        case 'passive':
            break;
        case 'drawOne':
        case 'drawTwo':
        case 'drawAndTurn':
            result.cardsDrawn = ability === 'drawTwo' ? 2 : 1;
            result.extraTurn = ability === 'drawAndTurn';
            break;
        case 'extraTurn':
        case 'extraTurnWithBat':
            result.extraTurn = ability === 'extraTurn' || countCardsWithTag(player.forest, 'Bat') > 0;
            break;
        case 'drawPerDeer':
            result.cardsDrawn = countCardsWithTag(player.forest, 'Deer');
            break;
        case 'drawPerHare':
            result.cardsDrawn = countHares(player.forest);
            break;
        case 'caveAll':
        case 'caveVegetation': {
            // Both halves of a card in the clearing are visible. A card
            // matching more than one symbol still enters the cave only once.
            const remaining: EnhancedCard[] = [];
            for (const card of gameState.clearing) {
                const matches = ability === 'caveAll' || card.species.some(species =>
                    species.speciesData.tags.some(tag => tag === 'Plant' || tag === 'Shrub' || tag === 'Tree')
                );
                (matches ? result.cardsMoved : remaining).push(card);
            }
            gameState.clearing = remaining;
            player.cave.push(...result.cardsMoved);
            if (result.cardsMoved.length) {
                gameState.recordMove(player.id, { kind: 'cave', source: 'clearing', count: result.cardsMoved.length });
            }
            break;
        }
        case 'removeClearing':
            result.cardsMoved = gameState.clearing;
            gameState.cardsRemovedFromGame.push(...result.cardsMoved);
            gameState.clearClearing(player.id, 'effect');
            break;
        case 'takeOne':
        case 'caveTwo': {
            const destination = ability === 'takeOne' ? 'hand' : 'cave';
            const capacity = destination === 'hand' ? Math.min(1, 10 - player.hand.length) : 2;
            const count = Math.min(capacity, gameState.clearing.length);
            if (count > 0) actions.push({
                ...choice, kind: 'selectClearingCards', destination, count,
                prompt: destination === 'hand' ? 'Take 1 clearing card into your hand'
                    : `Place ${count} clearing card(s) in your cave`
            });
            break;
        }
        case 'freeBats':
            actions.push({
                ...choice, kind: 'playFreeCard', eligibleTag: 'Bat', repeatable: true,
                suppressEffectsAndBonus: false, prompt: 'Play any number of cards with a Bat symbol for free'
            });
            break;
        case 'takeBats': {
            const count = gameState.clearing.filter(card =>
                card.species.some(species => species.speciesData.tags.includes('Bat'))
            ).length;
            if (count) actions.push({
                ...choice, kind: 'takeAllMatching', eligibleTag: 'Bat', count,
                prompt: `Take all ${count} clearing card(s) with a Bat symbol`
            });
            break;
        }
        case 'freeSqueaker':
            actions.push({
                ...choice, kind: 'playFreeCard', eligibleSpecies: 'Squeaker',
                suppressEffectsAndBonus: true, prompt: 'Play a Squeaker for free'
            });
            break;
        case 'playPaidCards':
            actions.push({ ...choice, kind: ability, prompt: 'Play any number of cards by paying their combined costs' });
            break;
        case 'exchangeHand':
            actions.push({ ...choice, kind: 'exchangeHandForDeck', prompt: 'Place any number of hand cards in your cave, then draw the same number' });
            break;
        case 'playSaplings':
            actions.push({ ...choice, kind: ability, prompt: 'Play any number of cards from your hand as tree saplings' });
            break;
        default:
            ability satisfies never;
    }
    return result;
}

/**
 * Helper: Draw cards one by one (as requested by user)
 * Checks for winter cards after each draw
 */
export function drawCardsOneByOne(
    gameState: GameState,
    player: Player,
    count: number,
    publicDraw = true
): EnhancedCard[] {
    const drawn: EnhancedCard[] = [];
    // Group draws from the same effect, without losing the order of winter cards.
    let reported = 0;
    const reportDraws = () => {
        if (!publicDraw || reported === drawn.length) return;
        gameState.recordMove(player.id, { kind: 'draw', source: 'deck', count: drawn.length - reported });
        reported = drawn.length;
    };

    while (drawn.length < count && !gameState.gameEnded) {
        if (player.hand.length >= 10) {
            console.log(`✋ Hand limit reached (10 cards). Skipping draw.`);
            // Note: We don't shift the card if we can't take it, or we shift and put back? 
            // In FS, you just don't draw. So we should peek or break.
            break;
        }

        const card = gameState.deck.shift();
        if (!card) {
            gameState.gameEnded = true;
            console.log('🌲 Game ends - the deck is exhausted.');
            break;
        }

        // Check for winter card
        if (card.isWinterCard) {
            gameState.winterCardsDrawn++;
            reportDraws();
            gameState.recordMove(player.id, { kind: 'winter', count: gameState.winterCardsDrawn });
            console.log(`❄️ Winter card ${gameState.winterCardsDrawn}/3 drawn!`);

            if (gameState.winterCardsDrawn >= 3) {
                gameState.gameEnded = true;
                console.log('❄️❄️❄️ Game ends - all winter cards drawn!');
            }
            continue;
        }

        drawn.push(card);
        player.hand.push(card);
    }

    reportDraws();
    return drawn;
}

/** Reveal one non-winter card into the clearing, replacing winter cards. */
export function revealCardToClearing(gameState: GameState, playerId: string): EnhancedCard | undefined {
    while (!gameState.gameEnded) {
        const card = gameState.deck.shift();
        if (!card) {
            gameState.gameEnded = true;
            console.log('🌲 Game ends - the deck is exhausted.');
            return undefined;
        }
        if (card.isWinterCard) {
            gameState.winterCardsDrawn++;
            gameState.recordMove(playerId, { kind: 'winter', count: gameState.winterCardsDrawn });
            if (gameState.winterCardsDrawn >= 3) gameState.gameEnded = true;
            continue;
        }
        gameState.clearing.push(card);
        gameState.recordMove(playerId, { kind: 'reveal', cardId: card.cardId });
        return card;
    }
    return undefined;
}
