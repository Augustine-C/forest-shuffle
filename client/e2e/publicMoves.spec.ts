import { createRequire } from 'node:module';
import type { Locator } from '@playwright/test';
import type { SerializedGameState } from '../../shared/types';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

test('an opponent can inspect a clearing draw in history but never the face-down draw', async ({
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
    game.clearing = [createEnhancedCard(23)!]; // Public Birch
    game.deck = [createEnhancedCard(110)!]; // Private Lynx / Red Fox
    const now = new Date().toISOString();
    server.persistence.saveGame({
      roomCode: 'GROV', status: 'PLAYING', memberships, game, createdAt: now, updatedAt: now,
    });

    const updates: SerializedGameState[] = [];
    server.io.on('connection', socket => {
      if (socket.data.account.displayName !== 'Pine') return;
      socket.onAnyOutgoing((event, state) => {
        if (event === 'game_state_update') updates.push(state);
      });
    });
    const pick = (target: Locator) => hasTouch ? target.tap() : target.click();
    await Promise.all([page, actor].map(async seat => {
      await seat.goto('/');
      await pick(seat.getByRole('button', { name: /^GROV/ }));
    }));
    const journal = page.getByRole('button', { name: /Turn history/ });
    await expect(journal).toContainText('Holly');
    await pick(actor.getByRole('region', { name: 'Clearing' }).getByRole('button', { name: 'Birch' }));
    await pick(actor.getByRole('button', { name: 'Add to hand' }));
    await pick(actor.getByRole('button', { name: /^Draw 1 from deck/ }));
    await expect(journal).toContainText('Your turn');
    const received = updates.at(-1)!;
    expect(received.players[0]).toMatchObject({ hand: [], handCount: 2 });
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
  } finally {
    await actor.close();
  }
});
