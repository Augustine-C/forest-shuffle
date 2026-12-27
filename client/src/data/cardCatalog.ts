import cardsDataJson from '../../../server/src/game/data/cardsData.json' with { type: 'json' };
import type { CardData, EnhancedCard } from '../../../shared/types';
import { speciesDataFor } from './species.ts';

const cardsData = cardsDataJson as Record<string, CardData>;

export const cardCatalog: EnhancedCard[] = Object.entries(cardsData)
  .map(([cardId, cardData]) => ({
    cardId: Number(cardId),
    cardData,
    orientation: cardData.type as EnhancedCard['orientation'],
    deck: cardData.deck,
    species: cardData.species
      .filter(Boolean)
      .map((name, index) => ({
        name,
        speciesData: speciesDataFor(name),
        treeSymbol: cardData.tree_symbol?.[index]
      })),
    isWinterCard: cardData.type === 'wCard',
    isSplitCard: cardData.type === 'hCard' || cardData.type === 'vCard'
  }))
  .sort((left, right) => left.cardId - right.cardId);
