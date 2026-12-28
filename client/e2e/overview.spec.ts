import { createRequire } from 'node:module';
import type { Locator, Page } from '@playwright/test';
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

test('placement waits for projection and recovers when the paint worker fails', async ({ page }) => {
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  await page.route('**/paint.worker-*.js', async route => {
    await gate;
    await route.fulfill({ contentType:'text/javascript', body:'throw Error("worker unavailable")' });
  });
  const targets = page.locator('.world-tag.target');
  try {
    await page.goto('/?practice=1', { waitUntil:'domcontentloaded' });
    await expect(page.locator('.glade[data-scene=preparing]')).toBeVisible({ timeout:30_000 });
    await page.getByRole('button', { name:'Next tree', exact:true }).click();
    await page.getByRole('button', { name:'Fan hand' }).click();
    await page.getByRole('button', { name:'European Hare / Red Fox', exact:true }).click();
    await expect(targets).toHaveCount(2);
    await expect(page.getByText('Growing the forest…')).toBeVisible();
    await expect(page.locator('.world-tag.target:visible')).toHaveCount(0);
  } finally {
    resume();
  }
  await expect(page.locator('.glade[data-scene=ready]')).toBeVisible({ timeout:30_000 });
  await expect(page.locator('.world-tag.target[style*="translate"]:visible')).toHaveCount(2);
  await expect(page.getByText('Growing the forest…')).toHaveCount(0);
});

test('the map and overview preserve navigation and allow direct practice placement', async ({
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
  await expect(page.locator('.overview-slot')).toHaveCount(20);
  const deer = page.locator('.overview-plot[data-tree="0"] .overview-slot[data-slot="left"]');
  await expect(deer).toHaveAccessibleName(/Red Deer/);
  await expect(deer).toBeDisabled();
  const empty = page.locator('.overview-plot[data-tree="1"] .overview-slot[data-slot="left"]');
  await expect(empty).toHaveAccessibleName(/Empty/);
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

  await activate(split);
  await activate(overview);
  await activate(split);
  await expect(empty).toHaveAccessibleName(/European Hare/);
  await expect(empty).toBeEnabled();
  await expect(page.locator('.overview-slot[data-slot="top"]:enabled')).toHaveCount(0);
  if (hasTouch) {
    await expect(empty).toBeInViewport({ ratio: .95 });
    await activate(page.getByRole('button', { name: 'Previous plots' }));
    await expect(deer).toBeInViewport({ ratio: .95 });
    await activate(page.getByRole('button', { name: 'Next plots' }));
    await expect(empty).toBeInViewport({ ratio: .95 });
  }
  await activate(empty);
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.overview-summary')).toContainText('5 trees · 12 residents');
  await expect(empty).toHaveAccessibleName(/European Hare/);
  await expect(empty).toBeDisabled();
  await expect(split).toHaveCount(0);

  if (hasTouch) {
    await page.setViewportSize({ width: 721, height: 390 });
    await activate(page.locator('.my-hand').getByRole('button', { name: 'Beech', exact: true }));
    await expect(page.locator('.overview-new')).toBeInViewport();
    await expect(page.locator('.overview-marker:visible')).toHaveCount(5, { timeout: 15_000 });
    await expect(page.locator('.overview-summary')).toContainText('5 trees');
    await activate(page.getByRole('button', { name: 'Plant here' }));
    await expect(page.locator('.overview-plot[data-tree="5"]')).toBeInViewport();
    await expect(page.locator('.overview-summary')).toContainText('6 trees');
  }
});

async function createRoom(page: Page) {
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
  game.deck = [23, 25, 26, 27].map(id => createEnhancedCard(id)!);
  const now = new Date().toISOString();
  return {
    roomCode: 'GROV', status: 'PLAYING' as const, game, memberships, createdAt: now, updatedAt: now,
  };
}

test('long tree names leave the landscape controls usable during a split play', async ({
  page, server, hasTouch,
}) => {
  const room = await createRoom(page);
  const player = room.game.players.get('Rowan')!;
  player.forest = [56, ...Array.from({ length: 18 }, (_, i) => i + 1)]
    .map(id => ({ tree: createEnhancedCard(id)! }));
  player.forest[0].left = [70, 71].map(id => ({ card: createEnhancedCard(id)!, speciesIndex: 0 }));
  player.forest[0].right = [{ card: createEnhancedCard(76)!, speciesIndex: 1 }];
  server.persistence.saveGame(room);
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
  const overview = page.getByRole('button', { name: '3D overview' });
  await overview.click();
  await expect(page.locator('.overview-marker:visible')).toHaveCount(19, { timeout: 15_000 });
  const first = page.locator('.overview-plot[data-tree="0"]');
  await expect(first.locator('[data-slot="left"]')).toBeEnabled();
  await expect(first.locator('[data-slot="right"]')).toBeDisabled();
  await first.locator('.overview-count').click();
  await expect(page.getByRole('dialog')).toContainText('European Hare, European Hare');
  await expect(page.getByRole('dialog')).toContainText('Roe Deer');
  await page.keyboard.press('Escape');
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.overview-marker').last().click();
  await expect(page.locator('.tree-jump small')).toHaveText('#19');
  await expect(split).toHaveAttribute('aria-pressed', 'true');
  expect(server.persistence.loadGame('GROV')!.game.revision).toBe(0);

  // The right half costs two cards. Choosing a slot and paying only edit the draft.
  await overview.click();
  const fox = page.locator('.overview-plot[data-tree="18"] .overview-slot[data-slot="right"]');
  await expect(fox).toHaveAccessibleName(/Red Fox/);
  const activate = (button: Locator) => hasTouch ? button.tap() : button.click();
  await activate(fox);
  await expect(fox).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.hud-price')).toContainText('Red Fox · #19 Right');
  const hand = page.getByRole('region', { name: 'My Hand (4)' });
  await activate(hand.getByRole('button', { name: 'Beech', exact: true }));
  await activate(hand.getByRole('button', { name: 'Birch', exact: true }));
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  expect(server.persistence.loadGame('GROV')!.game.revision).toBe(0);
  await activate(page.getByRole('button', { name: 'Pay 2 & play', exact: true }));
  await expect.poll(() => server.persistence.loadGame('GROV')!.game.revision).toBe(1);
  const saved = server.persistence.loadGame('GROV')!.game;
  expect(saved.players.get('Rowan')!.forest[18].right).toMatchObject([{ card: { cardId: 72 }, speciesIndex: 1 }]);
  expect(saved.clearing.map(card => card.cardId)).toEqual([35, 24]);
});

test('an overview draft explains when another tab advances the turn', async ({ page, server }) => {
  const room = await createRoom(page);
  room.game.players.get('Rowan')!.forest = [56, 1, 2, 3, 4].map(id => ({ tree: createEnhancedCard(id)! }));
  room.game.clearing = [29, 30, 32, 85].map(id => createEnhancedCard(id)!);
  await page.setViewportSize({ width: 320, height: 568 });
  server.persistence.saveGame(room);
  await page.goto('/');
  await page.getByRole('button', { name: /^GROV/ }).click();
  await page.getByRole('button', { name: '3D overview' }).click();
  const split = page.getByRole('button', { name: 'European Hare / Red Fox', exact: true });
  await split.click();
  await page.locator('.overview-slot[data-slot="right"]').first().click();
  await expect(page.locator('.hud-price')).toContainText('Red Fox');
  for (const size of [{ width: 320, height: 568 }, { width: 520, height: 360 }]) {
    await page.setViewportSize(size);
    await expect(page.locator('.hud-clearing')).toBeVisible();
    await expect(page.locator('.overview-marker:visible')).toHaveCount(5, { timeout: 15_000 });
    const tools = (await page.locator('.glade-tools').boundingBox())!;
    const strip = (await page.locator('.overview-strip').boundingBox())!;
    expect(strip.y).toBeGreaterThan(tools.y + tools.height);
  }
  for (const name of ['Beech', 'Birch']) {
    await page.locator('.my-hand').getByRole('button', { name, exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'Pay 2 & play', exact: true })).toBeInViewport({ ratio: .9 });
  const other = await page.context().newPage();
  await other.setViewportSize({ width: 390, height: 844 });
  try {
    await other.goto('/');
    await other.getByRole('button', { name: /^GROV/ }).click();
    await other.getByRole('button', { name: /^Draw 1 from deck/ }).click();
    await expect(page.getByText(/The board changed/)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.glade')).toHaveAttribute('data-overview', 'true');
    await expect(page.locator('.overview-slot:enabled')).toHaveCount(0);
    await expect(page.locator('.hud-price')).toHaveCount(0);
  } finally {
    await other.close();
  }
});
