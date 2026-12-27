import type { Locator } from '@playwright/test';
import { createRequire } from 'node:module';
import { expect, test } from './fixtures';

const { GameState }: typeof import('../../server/src/game/gameState') =
  createRequire(import.meta.url)('../../server/dist/server/src/game/gameState.js');

test('history loads on demand, retries and preserves a searched page after viewing results', async ({
  page, server, hasTouch,
}, testInfo) => {
  const memberships = new Map<string, string>();
  for (const name of ['Holly', 'Pine']) {
    const response = await page.request.post('/api/auth/register', {
      data: { username: name, displayName: name, password: 'temporary-playtest' },
    });
    expect(response.status()).toBe(201);
    memberships.set((await response.json()).account.id, name);
  }
  for (let index = 0; index <= 5; index++) {
    const game = new GameState(2);
    game.addPlayer('Pine', '', 'Pine', true);
    game.addPlayer('Holly', '', index === 1 ? '冬青' : 'Holly');
    const time = new Date(Date.UTC(2026, 0, index + 1)).toISOString();
    game.gameEnded = index > 0;
    server.persistence.saveGame({
      game, memberships, roomCode: index ? 'END' + index : 'OPEN',
      status: index ? 'ENDED' : 'LOBBY', createdAt: time, updatedAt: time,
      completedAt: index ? time : undefined,
    });
  }

  const activate = (target: Locator) => hasTouch ? target.tap() : target.click();
  const button = (name: RegExp) => page.getByRole('button', { name });
  let requests = 0;
  await page.route('**/api/games/history?*', async route => {
    if (++requests === 1) await route.fulfill({ status: 503 });
    else await route.continue();
  });
  await page.goto('/');
  await expect(button(/^OPEN /)).toBeEnabled();
  expect(requests).toBe(0);
  await activate(button(/^History/));
  await activate(button(/^Retry$/));
  await expect(button(/^END/)).toHaveCount(3);
  await expect(button(/^END1 /)).toHaveCount(0);

  const search = page.getByRole('searchbox', { name: 'Search by code or player' });
  await search.fill('holly');
  await expect(page.getByRole('navigation', { name: 'Game pages' })).toContainText('1 / 2');
  await activate(button(/^Next page$/));
  await expect(button(/^END2 /)).toBeEnabled();
  await expect(button(/^END/)).toHaveCount(1);
  await activate(button(/^END2 /));
  await activate(button(/^Home$/));
  await expect(search).toHaveValue('holly');
  await expect(button(/^END2 /)).toBeEnabled();
  await expect(page.getByRole('navigation', { name: 'Game pages' })).toContainText('2 / 2');
  await search.fill('冬青');
  await expect(button(/^END1 /)).toBeEnabled();
  await expect(button(/^END/)).toHaveCount(1);
  await search.fill('end5');
  await expect(button(/^END5 /)).toBeEnabled();
  await expect(button(/^END/)).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('history.png') });
});

test('a failed sign-out keeps the account visible until a successful retry', async ({ page, hasTouch }) => {
  const response = await page.request.post('/api/auth/register', {
    data: { username: 'Pine', displayName: 'Pine', password: 'temporary-playtest' },
  });
  expect(response.status()).toBe(201);
  const activate = (target: Locator) => hasTouch ? target.tap() : target.click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  await expect(button('Create room')).toBeEnabled();
  await activate(button('Pine · Account settings'));
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/auth/logout', async route => {
    await blocked;
    await route.abort();
  }, { times: 1 });
  await activate(button('Sign out'));
  try {
    await expect(button('Signing out…')).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Could not confirm sign-out');
  expect((await page.request.get('/api/auth/me')).status()).toBe(200);
  await activate(button('Retry sign-out'));
  await expect(button('Sign in')).toBeEnabled();
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
});
