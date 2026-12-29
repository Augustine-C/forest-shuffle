import { createRequire } from 'node:module';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

async function center(target: Locator) {
  await expect(target).toBeInViewport();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function holdDrag(page: Page, touch: boolean, target: Locator, end: { x: number; y: number }) {
  const start = await center(target);
  if (touch) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
    return async () => {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await session.detach();
    };
  }
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  return () => page.mouse.up();
}

test('waiting players can resize their forest, inspect cards and sort across a turn change', async ({
  page, server, browser, baseURL, hasTouch,
}, testInfo) => {
  const actor = await browser.newPage({ baseURL, viewport: page.viewportSize(), hasTouch });
  try {
    const game = new GameState(2);
    const memberships = new Map<string, string>();
    for (const [name, seat] of [['Holly', actor], ['Pine', page]] as const) {
      const response = await seat.request.post('/api/auth/register', {
        data: { username: name, displayName: name, password: 'temporary-playtest' },
      });
      expect(response.status()).toBe(201);
      memberships.set((await response.json()).account.id, name);
      game.addPlayer(name, '', name, seat === actor);
    }
    game.startingPlayerId = 'Holly';
    const card = (id: number) => createEnhancedCard(id)!;
    game.players.get('Holly')!.forest = [{ tree: card(36) }];
    const pine = game.players.get('Pine')!;
    pine.hand = [1, 10, 110].map(card);
    pine.forest = [{ tree: card(12) }, { tree: card(24) }];
    game.deck = [22, 33, 35].map(card);
    const now = new Date().toISOString();
    server.persistence.saveGame({
      roomCode: 'PLAN', status: 'PLAYING', memberships, game, createdAt: now, updatedAt: now,
    });

    const pick = (target: Locator) => hasTouch ? target.tap() : target.click();
    const resume = (seat: Page) => pick(seat.getByRole('button', { name: /^PLAN/ }));
    await Promise.all([page, actor].map(async seat => {
      await seat.goto('/');
      await resume(seat);
    }));
    const own = page.getByRole('region', { name: 'My forest', exact: true });
    const divider = page.locator('.planning-divider');
    const cards = page.locator('.hud-fan .card[data-card-id]');
    const show = page.getByRole('button', { name: 'Show my forest' });
    const hide = page.getByRole('button', { name: 'Hide my forest' });
    if (hasTouch) await pick(show);
    await expect(own).toBeVisible();
    await expect(divider).toHaveAttribute('aria-valuenow', '35');
    const point = await center(divider);
    if (hasTouch) point.y -= 45;
    else point.x -= 100;
    const release = await holdDrag(page, hasTouch, divider, point);
    await release();
    const ratio = async () => Number(await divider.getAttribute('aria-valuenow'));
    await expect.poll(ratio).toBeGreaterThan(35);
    const resized = await ratio();
    await divider.press(hasTouch ? 'ArrowDown' : 'ArrowRight');
    await expect.poll(ratio).toBe(resized - 5);
    await pick(hide);
    await expect(own).toBeHidden();
    await pick(show);
    await page.reload();
    await resume(page);
    await expect(own).toBeVisible();
    await expect.poll(ratio).toBe(resized - 5);
    await page.screenshot({ path: testInfo.outputPath('planning.png') });
    await page.keyboard.press('m');
    const overview = page.locator('.card-table[data-overview=true]');
    await expect(overview).toBeVisible();
    await expect(page.locator('.hud-dock')).toBeVisible();
    await expect(cards.first()).toBeVisible();
    await pick(overview.getByRole('button', { name: 'Back to table' }));
    await expect(overview).toHaveCount(0);
    if (hasTouch) {
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(divider).toHaveAttribute('aria-orientation', 'vertical');
      await expect.poll(ratio).toBe(resized - 5);
      await page.screenshot({ path: testInfo.outputPath('planning-landscape.png') });
      await page.setViewportSize({ width: 568, height: 320 });
      await divider.press('Home');
      await expect.poll(ratio).toBe(25);
      const title = own.getByText('Oak', { exact: true });
      await expect(title).toBeInViewport({ ratio: 1 });
      expect(await own.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath('planning-small.png') });
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(divider).toHaveAttribute('aria-orientation', 'horizontal');
    }
    await pick(own.getByRole('button', { name: /Oak/ }).first());
    const details = page.getByRole('dialog', { name: 'Card details · #12' });
    await expect(details).toBeVisible();
    await pick(details.getByRole('button', { name: 'Back to play' }));

    const order = () => cards.evaluateAll(elements => elements.map(card => Number(card.getAttribute('data-card-id'))));
    await expect.poll(order).toEqual([1, 10, 110]);
    await pick(cards.first());
    await pick(page.getByRole('dialog', { name: 'Card details · #1' }).getByRole('button', { name: 'Back to play' }));
    await pick(cards.last().locator('.species-half').last());
    const split = page.getByRole('dialog', { name: 'Card details · #110' });
    await expect(split.getByRole('heading', { name: 'Red Fox' })).toBeVisible();
    await pick(split.getByRole('button', { name: 'Back to play' }));
    const reorder = await holdDrag(page, hasTouch, cards.first(), await center(cards.nth(1)));
    await reorder();
    await expect.poll(order).toEqual([10, 1, 110]);
    await cards.nth(1).press('Shift+ArrowRight');
    await expect.poll(order).toEqual([10, 110, 1]);
    expect(server.persistence.loadGame('PLAN')!.game.revision).toBe(0);

    const draw = actor.getByRole('button', { name: /^Draw 1 from deck/ });
    await pick(draw);
    await expect(actor.getByText('Draw 2/2', { exact: true })).toBeVisible();
    await expect.poll(order).toEqual([10, 110, 1]);
    const finish = await holdDrag(page, hasTouch, cards.first(), await center(cards.nth(1)));
    await pick(draw);
    await expect(page.locator('.hud-turn.active')).toHaveText('Your turn');
    await finish();
    await expect(own).toBeHidden();
    await expect.poll(order).toEqual([110, 10, 1]);
    await expect(page.locator('.play-drag, .hud-place')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Draw 1 from deck/ })).toBeEnabled();
    const saved = server.persistence.loadGame('PLAN')!.game;
    expect(saved.revision).toBe(2);
    expect(saved.players.get('Pine')!.hand.map(item => item.cardId)).toEqual([1, 10, 110]);
  } finally {
    await actor.close();
  }
});
