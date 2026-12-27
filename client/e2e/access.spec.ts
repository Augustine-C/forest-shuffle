import { createRequire } from 'node:module';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

test('placed cards expose only the visible half and restore focus after inspection', async ({
  page, hasTouch,
}, testInfo) => {
  await page.goto('/?practice=1&view=cards');
  const tree = page.locator('[data-tree="0"]');
  for (const [side, name, hidden] of [
    ['right', 'Red Fox', 'Lynx'],
    ['bottom', 'Fly Agaric', 'Purple Emperor'],
    ['left', 'Red Deer', 'Brown Bear'],
    ['top', 'Bullfinch', 'Hedgehog'],
  ]) {
    const resident = tree.getByRole('button', { name: 'Inspect ' + name, exact: true });
    if (hasTouch) await resident.tap();
    else await resident.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(dialog).not.toContainText(hidden);
    await expect(dialog.locator('.field-art')).toHaveAttribute('data-slot', side);
    await expect(dialog.locator('.field-art > div')).toBeVisible();
    const box = (await dialog.locator('.field-art').boundingBox())!;
    const horizontal = side === 'right' || side === 'left';
    expect(box.width / box.height).toBeCloseTo(horizontal ? 70 / 217 : 140 / 108.5, 2);
    if (side === 'right') await page.screenshot({ path: testInfo.outputPath('resident.png') });
    if (hasTouch) await dialog.getByRole('button', { name: 'Back to play' }).tap();
    else await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(resident).toBeFocused();
  }
});

test('keyboard moves between hand and clearing without selecting or drawing', async ({ page, server }) => {
  const game = new GameState(2);
  const memberships = new Map<string, string>();
  for (const name of ['Pine', 'Oak']) {
    const response = await page.request.post('/api/auth/register', {
      data: { username: name, displayName: name, password: 'temporary-playtest' },
    });
    memberships.set((await response.json()).account.id, name);
  }
  game.addPlayer('Oak', '', 'Oak', true);
  game.addPlayer('Pine', '', 'Pine');
  game.startingPlayerId = 'Oak';
  game.players.get('Oak')!.hand = [72, 35, 23].map(id => createEnhancedCard(id)!);
  game.clearing = [1, 10].map(id => createEnhancedCard(id)!);
  const now = new Date().toISOString();
  server.persistence.saveGame({
    roomCode: 'LEAF', status: 'PLAYING', game, memberships, createdAt: now, updatedAt: now,
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^LEAF/ }).click();
  const hand = page.getByRole('region', { name: 'My Hand (3)' });
  const split = hand.getByRole('button', { name: 'European Hare / Red Fox', exact: true });
  await split.press('i');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Right · Red Fox' }).press('Enter');
  await expect(dialog.getByRole('heading', { name: 'Red Fox' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(split).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(hand.getByRole('button', { name: 'Beech' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(hand.getByRole('button', { name: 'Birch' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  const clearing = page.getByRole('region', { name: 'Clearing' });
  await expect(clearing.getByRole('button', { name: 'Oak' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(clearing.getByRole('button', { name: 'Linden' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(split).toBeFocused();
  await expect(split).toHaveAttribute('aria-pressed', 'false');
  expect(server.persistence.loadGame('LEAF')!.game.revision).toBe(0);
});
