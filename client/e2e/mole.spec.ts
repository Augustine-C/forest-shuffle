import type { Locator } from '@playwright/test';
import { createRequire } from 'node:module';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

function moleGame() {
  const game = new GameState(2);
  game.addPlayer('host', '', 'Willow', true);
  game.addPlayer('guest', '', 'Robin');
  game.startingPlayerId = 'host';
  const card = (id: number) => createEnhancedCard(id)!;
  const host = game.players.get('host')!;
  host.forest = [{ tree: card(10) }]; // Oak
  host.hand = [141, 30, 31, 33, 1, 23].map(card);
  game.deck = [17, 43, 49, 11].map(card);
  game.playCard('host', 141, [30, 31], 1, 0, 'bottom');
  return game;
}

test('Mole restores a paid draft and resolves the batch in the chosen order', async ({
  page, server, hasTouch,
}, testInfo) => {
  // Register the acting account last so the page keeps its session cookie.
  const memberships = new Map<string, string>();
  const game = moleGame();
  for (const seat of ['guest', 'host']) {
    const account = await page.request.post('/api/auth/register', {
      data: { username: seat, displayName: game.players.get(seat)!.name, password: 'temporary-playtest' },
    });
    expect(account.status()).toBe(201);
    memberships.set((await account.json()).account.id, seat);
  }
  const now = new Date().toISOString();
  server.persistence.saveGame({
    roomCode: 'MOLE', status: 'PLAYING', game, memberships, createdAt: now, updatedAt: now,
  });

  const activate = (target: Locator) => hasTouch ? target.tap() : target.click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const resume = () => activate(page.getByRole('button', { name: /^MOLE Your turn/ }));
  const hand = page.getByRole('region', { name: /^My Hand/ });
  const pick = (name: string) => activate(hand.getByRole('button', { name, exact: true }));
  const plan = page.getByRole('region', { name: 'Mole plan' });
  const addBeech = async () => {
    await pick('Beech');
    await pick('Linden');
    await activate(button('Add to plan'));
    await expect(hand).toHaveAccessibleName('My Hand (1)');
    await expect(plan).toContainText('Beech');
  };

  await page.goto('/');
  await resume();
  await activate(button('Use effect'));
  await expect(plan).toBeVisible();
  await addBeech();
  await page.reload();
  await resume();
  await expect(plan).toContainText('Beech');
  await activate(button('Undo last'));
  await expect(hand).toHaveAccessibleName('My Hand (3)');
  await addBeech();
  await pick('Birch');
  await activate(button('Add to plan'));
  await expect(button('Play all (2)')).toBeEnabled();
  await expect(plan).toContainText('Total cost 1');
  await expect(hand).toHaveAccessibleName('My Hand (0)');
  // Reservations affect only the preview until the entire batch is confirmed.
  const draft = server.persistence.loadGame('MOLE')!.game;
  expect(draft.players.get('host')!.hand.map(card => card.cardId)).toEqual([33, 1, 23]);
  expect(draft.players.get('host')!.forest).toHaveLength(1);
  expect(draft.clearing.map(card => card.cardId)).toEqual([30, 31]);
  expect(draft.deck.map(card => card.cardId)).toEqual([17, 43, 49, 11]);
  await page.screenshot({ path: testInfo.outputPath('plan.png') });
  await activate(button('Play all (2)'));

  const order = page.getByRole('region', { name: 'Choose the next card to resolve' });
  await expect(order.getByRole('button')).toHaveCount(2);
  await page.reload();
  await resume();
  await expect(order.getByRole('button')).toHaveText(['Beech · #2', 'Birch · #3']);
  await page.screenshot({ path: testInfo.outputPath('order.png') });
  await activate(order.getByRole('button', { name: 'Birch · #3' }));
  await expect(page.locator('.ability-choice strong')).toHaveText('Birch');
  await activate(button('Use effect'));
  await expect(page.locator('.ability-choice strong')).toHaveText('Beech');
  await activate(button('Skip effect'));
  await expect(button('Robin is playing · Turn history')).toBeVisible();

  const saved = server.persistence.loadGame('MOLE')!.game;
  const host = saved.players.get('host')!;
  expect(saved.pendingAction).toBeUndefined();
  expect(host.forest.map(tree => tree.tree.cardId)).toEqual([10, 33, 23]);
  expect(host.hand.map(card => card.cardId)).toEqual([49]); // Two reveals precede the Birch draw.
  expect(saved.clearing.map(card => card.cardId)).toEqual([30, 31, 1, 17, 43]);
});
