import { createRequire } from 'node:module';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

async function center(element: Locator) {
  await expect(element).toBeInViewport({ ratio: .9 });
  const box = (await element.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Playwright's touchscreen.tap cannot move a finger. Send real Chromium touch
// input so scroll arbitration, pointer capture and synthesized clicks all run.
async function drag(page: Page, touch: boolean, id: number, target: Locator, cancel = false) {
  const start = await center(page.locator(`.hud-leaf .card[data-card-id="${id}"]`));
  const session = touch ? await page.context().newCDPSession(page) : undefined;
  const move = (point: typeof start) => session
    ? session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
    : page.mouse.move(point.x, point.y);
  if (session) await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
  }
  await move({ x: start.x, y: start.y - 36 });
  await expect(page.locator('.play-drag')).toBeVisible();
  await move(await center(target));
  if (await target.getAttribute('data-drop')) await expect(target).toHaveAttribute('data-over', 'true');
  if (cancel) await page.keyboard.press('Escape');
  if (session) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else await page.mouse.up();
  await expect(page.locator('.play-drag')).toHaveCount(0);
}

test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  deviceScaleFactor: process.env.CI ? .5 : 1,
});

test.describe('practice', () => {
  test.describe.configure({ timeout: process.env.CI ? 240_000 : 120_000 });

  test('drag to replace a resident and plant a new tree', async ({ page, hasTouch }) => {
    if (hasTouch) {
      await page.goto('/?practice=1&view=cards');
      const session = await page.context().newCDPSession(page);
      const start = await center(page.locator('.hud-leaf .card[data-card-id="72"]'));
      const touch = (type: 'touchStart' | 'touchMove' | 'touchCancel' | 'touchEnd', point?: typeof start) =>
        session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
      await touch('touchStart', start);
      await expect(page.getByRole('dialog')).toBeVisible();
      await touch('touchEnd');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Reach trees outside the initial viewport without lifting the finger.
      const grid = page.locator('.forest-grid');
      const bounds = (await grid.boundingBox())!;
      await touch('touchStart', start);
      await touch('touchMove', { x: bounds.x + 8, y: bounds.y + bounds.height - 5 });
      await expect.poll(() => grid.evaluate(node => node.scrollTop)).toBeGreaterThan(20);
      await touch('touchCancel');
      await expect(page.locator('.play-drag, .hud-place')).toHaveCount(0);
      await grid.evaluate(node => { node.scrollTop = 0; });
      await session.detach();
      const slot = page.locator('.table-plot[data-tree="0"] .slot.left');
      await drag(page, true, 72, slot.locator('.hud-place'));
      await expect(slot.locator('.card')).toHaveAccessibleName('Inspect European Hare');
    } else {
      await page.goto('/?practice=1');
      await expect(page.locator('.glade[data-scene=ready]')).toBeVisible({ timeout: 30_000 });
      await page.getByRole('button', { name: 'Fan hand' }).click();
      const ground = page.locator('.world-tag.target[data-slot="left"][style*="translate"]');
      await drag(page, false, 72, ground);
      await page.getByRole('button', { name: '3D overview' }).click();
      await expect(page.locator('.overview-plot[data-tree="0"] [data-slot="left"]')).toHaveText(/European Hare/);
      const canopy = page.locator('.overview-plot[data-tree="1"] .overview-slot[data-slot="top"]');
      await drag(page, false, 144, canopy, true);
      const current = page.locator('.overview-marker[aria-current=true]');
      await expect(current).toHaveAttribute('data-tree', '0');
      await expect(canopy).toBeDisabled();
      await expect(canopy).toHaveText(/Empty/);
      await drag(page, false, 144, canopy);
      await expect(canopy).toHaveText(/Eurasian Jay/);
      await expect(current).toHaveAttribute('data-tree', '1');
      await expect(page.locator('.overview-summary')).toContainText('5 trees · 12 residents');
      const overview = page.getByRole('button', { name: '3D overview' });
      await overview.click();
      await expect(page.locator('.tree-nav')).toContainText('Birch');
      await overview.click();
    }
    await drag(page, hasTouch, 35, page.locator('.plant-drop'));
    await expect(page.locator('.hud-leaf .card[data-card-id="35"]')).toHaveCount(0);
    await expect(page.locator('.table-plot[data-tree="5"], .overview-plot[data-tree="5"]')).toContainText('Beech');
  });
});

test('dropping a split card rejects blocked spots and only drafts the paid half', async ({
  page, server, hasTouch,
}) => {
  const game = new GameState(2);
  const memberships = new Map<string, string>();
  for (const name of ['Hazel', 'Rowan']) {
    const response = await page.request.post('/api/auth/register', {
      data: { username: name, displayName: name, password: 'temporary-playtest' },
    });
    memberships.set((await response.json()).account.id, name);
  }
  game.addPlayer('Rowan', '', 'Rowan', true);
  game.addPlayer('Hazel', '', 'Hazel');
  game.startingPlayerId = 'Rowan';
  const player = game.players.get('Rowan')!;
  player.hand = [72, 35, 24, 45].map(id => createEnhancedCard(id)!);
  player.forest = [56, 1].map(id => ({ tree: createEnhancedCard(id)! }));
  player.forest[0].right = [{ card: createEnhancedCard(76)!, speciesIndex: 1 }];
  game.deck = [23, 25, 26, 27].map(id => createEnhancedCard(id)!);
  const now = new Date().toISOString();
  server.persistence.saveGame({
    roomCode: 'LEAF', status: 'PLAYING', game, memberships, createdAt: now, updatedAt: now,
  });
  await page.goto('/');
  await page.getByRole('button', { name: /^LEAF/ }).click();
  await page.getByRole('button', { name: 'Card view', exact: true }).click();
  const blocked = page.locator('.table-plot[data-tree="0"] .slot.right');
  await expect(blocked).toBeVisible();
  await drag(page, hasTouch, 24, page.locator('.plant-drop'));
  await expect(page.locator('.hud-price')).toContainText('Birch');
  expect(server.persistence.loadGame('LEAF')!.game.revision).toBe(0);
  await page.getByRole('button', { name: 'Cancel play' }).click();

  await drag(page, hasTouch, 72, blocked);
  await expect(page.locator('.hud-leaf .card[data-card-id="72"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.hud-place')).toHaveCount(0);

  await drag(page, hasTouch, 72, page.locator('.table-plot[data-tree="1"] .slot.right.available .hud-place'));
  await expect(page.locator('.hud-price')).toContainText('Red Fox · #2 Right');
  await expect(page.locator('.hud-leaf [data-liftable]')).toHaveCount(0);
  for (const name of ['Beech', 'Birch']) {
    const payment = page.locator('.my-hand').getByRole('button', { name, exact: true });
    if (hasTouch) await payment.tap();
    else await payment.click();
  }
  const saved = () => server.persistence.loadGame('LEAF')!.game;
  expect(saved().revision).toBe(0);
  await page.getByRole('button', { name: 'Pay 2 & play' }).click();
  await expect.poll(() => saved().revision).toBe(1);
  expect(saved().players.get('Rowan')!.forest[1].right).toMatchObject([{ card: { cardId: 72 }, speciesIndex: 1 }]);
  expect(saved().clearing.map(card => card.cardId)).toEqual([35, 24]);
});
