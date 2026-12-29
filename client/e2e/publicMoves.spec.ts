import { createRequire } from 'node:module';
import type { Locator, Page } from '@playwright/test';
import type { SerializedGameState } from '../../shared/types';
import { expect, test as base } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

const test = base.extend<{
  actor: Page;
  updates: SerializedGameState[];
  pick: (target: Locator) => Promise<void>;
}>({
  updates: async ({ server }, provide) => {
    const updates: SerializedGameState[] = [];
    server.io.on('connection', socket => {
      if (socket.data.account.displayName !== 'Pine') return;
      socket.onAnyOutgoing((event, state) => {
        if (event === 'game_state_update') updates.push(state);
      });
    });
    await provide(updates);
  },
  pick: async ({ hasTouch }, provide) => provide(target => hasTouch ? target.tap() : target.click()),
  actor: async ({ browser, baseURL, page, hasTouch, reducedMotion, server, pick }, provide) => {
    const actor = await browser.newPage({ baseURL, viewport: page.viewportSize(), hasTouch, reducedMotion });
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
    game.players.get('Holly')!.hand = [createEnhancedCard(1)!, createEnhancedCard(24)!];
    game.clearing = [createEnhancedCard(23)!]; // Public Birch
    game.deck = [createEnhancedCard(110)!, createEnhancedCard(33)!]; // Private Lynx / Red Fox
    const now = new Date().toISOString();
    server.persistence.saveGame({
      roomCode: 'GROV', status: 'PLAYING', memberships, game, createdAt: now, updatedAt: now,
    });

    await Promise.all([page, actor].map(async seat => {
      await seat.goto('/');
      await pick(seat.getByRole('button', { name: /^GROV/ }));
    }));
    try {
      await provide(actor);
    } finally {
      await actor.close();
    }
  },
});

test('an opponent can inspect a clearing draw in history but never the face-down draw', async ({
  page, updates, actor, pick, hasTouch,
}, testInfo) => {
  const journal = page.getByRole('button', { name: /Turn history/ });
  await expect(journal).toContainText('Holly');
  await pick(actor.getByRole('region', { name: 'Clearing' }).getByRole('button', { name: 'Birch' }));
  await pick(actor.getByRole('button', { name: 'Add to hand' }));
  await pick(actor.getByRole('button', { name: /^Draw 1 from deck/ }));
  await expect(journal).toContainText('Your turn');
  if (hasTouch) await page.setViewportSize({ width: 844, height: 390 });
  const feedback = page.locator('.turn-feedback');
  await expect(feedback).toContainText('from the deck');
  await expect(feedback).toBeVisible();
  if (hasTouch) {
    await page.screenshot({ path: testInfo.outputPath('landscape-feedback.png') });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await expect(page.locator('.table-playback')).toHaveCount(0);
  const received = updates.at(-1)!;
  expect(received.players[0]).toMatchObject({ hand: [], handCount: 4 });
  expect(JSON.stringify(received.history)).not.toMatch(/Lynx|Red Fox|\b110\b/);

  await pick(journal);
  const history = page.getByRole('dialog', { name: 'Turn history' });
  const entries = history.getByRole('article');
  await expect(entries).toHaveCount(2);
  await expect(entries.first()).toContainText('Holly drew 1 card from the deck');
  await expect(entries.first().getByRole('button')).toHaveCount(0);
  await expect(entries.last()).toContainText('Holly took 1 card from the clearing');
  await page.screenshot({ path: testInfo.outputPath('public-draws.png') });
  const birch = entries.last().getByRole('button', { name: 'Inspect · Birch' });
  await pick(birch);
  const details = page.getByRole('dialog', { name: 'Card details · #23' });
  await expect(details.getByRole('heading', { name: 'Birch' })).toBeVisible();
  if (hasTouch) await pick(details.getByRole('button', { name: 'Back to play' }));
  else await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(history).toBeVisible();
  if (!hasTouch) await expect(birch).toBeFocused();
});

test.describe('table animations', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('opponent moves stay in order and skipping a paid play also skips the reveal', async ({
    page, actor, pick, server, hasTouch,
  }, testInfo) => {
    const hand = actor.getByRole('region', { name: 'My Hand (2)' });
    await expect(page.getByRole('button', { name: /Turn history/ })).toContainText('Holly');
    await pick(hand.getByRole('button', { name: 'Linden', exact: true }));
    await pick(hand.getByRole('button', { name: 'Birch', exact: true }));
    await pick(actor.getByRole('button', { name: 'Pay 1 & plant' }));
    const play = page.locator('.table-playback[data-actor=Holly][data-kind=plant]');
    await expect(play.locator('.table-flight[data-route=payment]')).toBeVisible();
    await expect(page.locator('.turn-notice')).toContainText('Your turn');
    await expect(play.locator('.table-flight[data-route=place]')).toHaveCSS('opacity', '1');
    await page.screenshot({ path: testInfo.outputPath('opponent-plant.png') });
    const clearing = page.getByRole('region', { name: 'Clearing' });
    const birch = clearing.getByRole('button', { name: 'Birch' }).first();
    if (hasTouch) await pick(play.getByRole('button', { name: 'Skip' }));
    else {
      await birch.press('Enter');
      await expect(birch).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(page.locator('.table-playback')).toHaveCount(0);
    expect(server.persistence.loadGame('GROV')!.game.history.map(move => move.kind)).toEqual(['plant', 'reveal']);

    if (hasTouch) await pick(birch);
    await pick(page.getByRole('button', { name: 'Add to hand' }));
    const draw = actor.locator('.table-playback[data-actor=Pine][data-kind=draw]');
    await expect(draw.locator('.table-flight[data-route=take]')).toBeVisible();
    await pick(page.getByRole('button', { name: /^Draw 1 from deck/ }));
    await expect(draw.locator('.table-back')).toBeVisible();
    await expect(draw).not.toContainText(/Beech/);
    await expect(page.locator('.table-playback')).toHaveCount(0);
  });
});
