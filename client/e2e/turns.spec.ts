import { createRequire } from 'node:module';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

test('matching a bonus edits the preview and waits for confirmation before payment', async ({
  page, server, hasTouch,
}, testInfo) => {
  const game = new GameState(2);
  const memberships = new Map<string, string>();
  for (const name of ['Hazel', 'Rowan']) {
    const response = await page.request.post('/api/auth/register', {
      data: { username: name, displayName: name, password: 'temporary-playtest' },
    });
    expect(response.status()).toBe(201);
    memberships.set((await response.json()).account.id, name);
  }
  game.addPlayer('Rowan', '', 'Rowan', true);
  game.addPlayer('Hazel', '', 'Hazel');
  game.startingPlayerId = 'Rowan';
  game.players.get('Rowan')!.hand = [10, 11, 12, 1].map(id => createEnhancedCard(id)!);
  game.deck = [23, 24].map(id => createEnhancedCard(id)!);
  const now = new Date().toISOString();
  server.persistence.saveGame({
    roomCode: 'OAKS', status: 'PLAYING', memberships, game, createdAt: now, updatedAt: now,
  });
  // Keep the real socket acknowledgement pending until we have observed the submission state.
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  server.io.on('connection', socket => socket.use(([event], next) => {
    if (event === 'play_card') void pending.then(() => next());
    else next();
  }));

  const pick = (target: Locator) => hasTouch ? target.tap() : target.press('Enter');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  await pick(page.getByRole('button', { name: /^OAKS/ }));
  const hand = page.getByRole('region', { name: 'My Hand (4)' });
  await pick(hand.getByRole('button', { name: 'Oak', exact: true }).first());
  await expect(page.getByText('Preview', { exact: true })).toBeVisible();
  await pick(hand.getByRole('button', { name: 'Linden', exact: true }));
  await expect(button('Select matches')).toHaveCount(0);
  await pick(button('Undo 1'));
  const match = button('Select matches');
  if (hasTouch) {
    // On small displays confirmation can replace the suggestion under the finger.
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(match).toBeVisible();
    const box = (await match.boundingBox())!;
    const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tap();
    await tap();
    await expect(page.locator('.hud-dock')).not.toHaveAttribute('inert', '');
    await expect(button('Pay 2 & plant')).toBeEnabled();
    await page.setViewportSize(viewport);
  } else {
    await pick(match);
    await expect(button('Pay 2 & plant')).toBeFocused();
  }
  await expect(page.getByText('Cost 2/2')).toBeVisible();
  await expect(hand.locator('.hud-paid')).toHaveCount(2);
  await pick(button('Undo 1'));
  await expect(page.getByText('Cost 1/2')).toBeVisible();
  await pick(button('Select matches'));
  await expect(page.getByText(/Bonus available/)).toBeVisible();
  const turn = page.locator('.hud-turn.active');
  await expect(turn).toHaveText('Your turn');
  expect(await turn.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(button('Pay 2 & plant')).toBeEnabled();
  if (!hasTouch) {
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 768, height: 1024 });
    expect(await turn.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.setViewportSize(viewport);
  }
  await page.screenshot({ path: testInfo.outputPath('payment.png') });
  expect(server.persistence.loadGame('OAKS')!.game.revision).toBe(0);
  try {
    const confirm = button('Pay 2 & plant');
    if (hasTouch) await confirm.tap();
    else {
      await confirm.focus();
      await page.keyboard.down('Enter');
    }
    await expect(page.getByText('Submitting…', { exact: true })).toBeVisible();
    await expect(page.locator('.hud-dock')).toHaveAttribute('inert', '');
  } finally {
    release();
  }
  const bonus = button('Use bonus');
  await expect(bonus).toBeEnabled();
  const notice = page.locator('.turn-notice');
  expect(await notice.isVisible()).toBe(false);
  if (!hasTouch) {
    await expect(bonus).toBeFocused();
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(bonus).toBeEnabled();
  }
  await pick(bonus);
  await expect(notice.filter({ hasText: 'Your extra turn' })).toBeVisible();
  await expect(turn).toHaveText('Your turn');
  await expect(page.getByRole('button', { name: /^Draw 1 from deck/ })).toBeEnabled();
  const saved = server.persistence.loadGame('OAKS')!.game;
  expect(saved.clearing.map(card => card.cardId)).toEqual([11, 12, 23]);
  expect(saved.players.get('Rowan')!.hand.map(card => card.cardId)).toEqual([1]);
  expect(saved.activePlayerIndex).toBe(0);
});
