import { createRequire } from 'node:module';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

test.use({
  launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  reducedMotion: 'no-preference',
  deviceScaleFactor: .5,
});
test.describe.configure({ timeout: 120_000 });

test('follow a hare onto the opponent’s second tree and restore the original 3D view', async ({
  browser, page, server, baseURL, hasTouch,
}, testInfo) => {
  const opponent = await browser.newPage({ baseURL, viewport: page.viewportSize(), hasTouch, reducedMotion: 'reduce' });
  try {
    const game = new GameState(2);
    const memberships = new Map<string, string>();
    for (const [name, seat] of [['Pine', page], ['Holly', opponent]] as const) {
      const response = await seat.request.post('/api/auth/register', {
        data: { username: name, displayName: name, password: 'temporary-playtest' },
      });
      expect(response.status()).toBe(201);
      memberships.set((await response.json()).account.id, name);
      game.addPlayer(name, '', name, seat === page);
    }
    game.startingPlayerId = 'Pine';
    const card = (id: number) => createEnhancedCard(id)!;
    game.players.get('Pine')!.forest = [1, 23].map(id => ({ tree: card(id) }));
    const holly = game.players.get('Holly')!;
    holly.forest = [36, 10].map(id => ({ tree: card(id) }));
    holly.hand = [card(72)];
    game.deck = [11, 12, 33].map(card);
    const now = new Date().toISOString();
    server.persistence.saveGame({
      roomCode: 'HARE', status: 'PLAYING', memberships, game, createdAt: now, updatedAt: now,
    });

    const pick = (target: Locator) => hasTouch ? target.tap() : target.click();
    await opponent.goto('/');
    await pick(opponent.getByRole('button', { name: /^HARE/ }));
    await pick(opponent.getByRole('button', { name: 'Card view', exact: true }));
    await page.goto('/');
    await pick(page.getByRole('button', { name: /^HARE/ }));
    const ready = (owner: string) => page.locator('.hud-scene[data-owner="' + owner + '"] .glade[data-scene=ready]');
    await expect(ready('Pine')).toBeVisible({ timeout: 30_000 });
    await pick(page.getByRole('button', { name: 'Next tree', exact: true }));
    const camera = page.getByLabel('Camera angle');
    await camera.selectOption('tree');
    await expect(page.locator('.tree-nav')).toContainText('Birch');

    const draw = page.getByRole('button', { name: /^Draw 1 from deck/ });
    await pick(draw);
    await expect(page.getByText('Draw 2/2', { exact: true })).toBeVisible();
    await pick(draw);
    await expect(ready('Holly')).toBeVisible({ timeout: 30_000 });
    if (hasTouch) await pick(page.getByRole('button', { name: 'Show my forest' }));
    const own = page.getByRole('region', { name: 'My forest', exact: true });
    await expect(own).toContainText('Birch');
    await expect(page.locator('.glade canvas')).toHaveCount(1);
    await expect(page.locator('.tree-nav')).toContainText('Beech');

    await pick(opponent.getByRole('button', { name: 'European Hare / Red Fox', exact: true }));
    await pick(opponent.getByRole('button', { name: 'European Hare · 2', exact: true }));
    await pick(opponent.getByRole('button', { name: 'Play card', exact: true }));
    const landing = ready('Holly').locator('.world-tag[data-arrival="72"][data-tree="1"][data-slot="left"]');
    await expect(landing).toBeInViewport();
    await expect(ready('Holly').locator('canvas')).toHaveAttribute('data-arrival', '3');
    await expect(page.locator('.tree-nav')).toContainText('Oak');
    await expect(page.locator('.hud-turn.active')).toHaveText('Your turn');
    await page.screenshot({ path: testInfo.outputPath('hare-landing.png') });

    await expect(ready('Pine')).toBeVisible({ timeout: 30_000 });
    await expect(own).toBeHidden();
    await expect(page.locator('.tree-nav')).toContainText('Birch');
    await expect(camera).toHaveValue('tree');
    await expect(draw).toBeEnabled();
    await expect(page.locator('.glade canvas')).toHaveCount(1);
  } finally {
    await opponent.close();
  }
});
