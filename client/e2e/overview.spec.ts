import { createRequire } from 'node:module';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

// Other suites deliberately disable WebGL. Exercise the actual scene on GPU-less runners here.
test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  // Keep the CSS viewport and hit targets intact while cutting software raster work in CI.
  deviceScaleFactor: process.env.CI ? .5 : 1,
});
test.describe.configure({ timeout: process.env.CI ? 240_000 : 90_000 });

test('the map and 3D overview navigate the same forest without playing a card', async ({
  page, hasTouch,
}, testInfo) => {
  const activate = (button: Locator) => hasTouch ? button.tap() : button.click();
  const map = page.getByRole('button', { name: 'Forest map', exact: true });
  const overview = page.getByRole('button', { name: '3D overview', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Forest map' });
  const markers = page.locator('button.overview-marker');
  await page.goto('/?practice=1');
  await expect(page.locator('.glade[data-scene=ready]')).toBeVisible({ timeout: 30_000 });
  await expect(map).toHaveText('Map', { useInnerText: true });
  await expect(overview).toHaveText('Overview', { useInnerText: true });
  await activate(map);
  await expect(dialog).toBeVisible();
  await activate(dialog.getByRole('button', { name: /^Back to forest/ }));
  await expect(map).toBeFocused();
  if (!hasTouch) {
    await page.keyboard.press('m');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('m');
    await expect(dialog).toHaveCount(0);
  }

  await activate(overview);
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.glade')).toHaveAttribute('data-overview', 'true');
  await expect(page.locator('.overview-summary')).toContainText('5 trees · 11 residents');
  await expect(markers).toHaveCount(5);
  // Reject ground-level markers clamped against the screen edge and centers hidden by the HUD.
  await expect.poll(() => markers.evaluateAll(buttons => buttons.filter(button => {
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return box.left >= 12 && box.right <= innerWidth - 12 && box.top >= 12
      && box.bottom <= innerHeight - 12 && button.contains(hit);
  }).length), { timeout: 15_000 }).toBe(5);
  await page.screenshot({ path: testInfo.outputPath('overview.png') });
  await activate(page.getByRole('button', { name: 'Visit tree 2 · Birch', exact: true }));
  await expect(overview).toHaveAttribute('aria-pressed', 'false');
  await expect(overview).toBeFocused();
  await expect(page.locator('.tree-nav')).toContainText('Birch');
  await expect(page.locator('.species-info')).toHaveCount(0);

  await activate(page.getByRole('button', { name: 'Fan hand' }));
  const split = page.getByRole('button', { name: 'European Hare / Red Fox', exact: true });
  await activate(split);
  await expect(page.locator('.world-tag.target')).toHaveCount(2);
  await activate(overview);
  await expect(markers).toHaveCount(5);
  await expect(page.locator('.world-tag.target')).toHaveCount(0);
  if (hasTouch) await activate(overview);
  else await page.keyboard.press('Escape');
  await expect(markers).toHaveCount(0);
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.world-tag.target')).toHaveCount(2);
});

test('long tree names leave the landscape controls usable during a split play', async ({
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
  player.forest = [56, ...Array.from({ length: 18 }, (_, i) => i + 1)]
    .map(id => ({ tree: createEnhancedCard(id)! }));
  const now = new Date().toISOString();
  server.persistence.saveGame({
    roomCode: 'GROV', status: 'PLAYING', game, memberships, createdAt: now, updatedAt: now,
  });
  await page.setViewportSize(hasTouch ? { width: 721, height: 390 } : { width: 851, height: 410 });
  await page.goto('/');
  await page.getByRole('button', { name: /^GROV/ }).click();
  await page.locator('.glade[data-scene=ready]').waitFor({ timeout: 30_000 });
  const split = page.getByRole('button', { name: 'European Hare / Red Fox', exact: true });
  await split.click();
  await expect(page.locator('.tree-jump')).toContainText('Horse Chestnut');
  await page.evaluate(() => document.fonts.ready);
  const tools = (await page.locator('.glade-tools').boundingBox())!;
  const nav = (await page.locator('.tree-nav').boundingBox())!;
  expect(nav.x - tools.x - tools.width).toBeGreaterThanOrEqual(4);
  await page.getByRole('button', { name: '3D overview' }).click();
  await expect(page.locator('.overview-marker:visible')).toHaveCount(19, { timeout: 15_000 });
  await page.locator('.overview-marker').last().click();
  await expect(page.locator('.tree-jump small')).toHaveText('#19');
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  expect(server.persistence.loadGame('GROV')!.game.revision).toBe(0);
});
