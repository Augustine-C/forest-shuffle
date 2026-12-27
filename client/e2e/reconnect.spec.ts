import { createRequire } from 'node:module';
import { expect, test } from './fixtures';

const load = createRequire(import.meta.url);
const { GameState }: typeof import('../../server/src/game/gameState') =
  load('../../server/dist/server/src/game/gameState.js');
const { createEnhancedCard }: typeof import('../../server/src/game/cards') =
  load('../../server/dist/server/src/game/cards.js');

test('a broken session check retries without losing the signed-in account', async ({ page }) => {
  await page.request.post('/api/auth/register', {
    data: { username: 'Willow', displayName: 'Willow', password: 'temporary-playtest' },
  });
  await page.route('**/api/auth/me', route => route.abort(), { times: 1 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Willow · Account settings' })).toBeVisible();
});

test('a real disconnect restores the second draw and only the changed summary is sent', async ({
  page, server, browser, baseURL,
}) => {
  const guest = await browser.newPage({ baseURL });
  try {
    const roomCode = 'SNOW';
    const memberships = new Map<string, string>();
    const game = new GameState(2);
    for (const [name, seat] of [['Holly', page], ['Pine', guest]] as const) {
      const response = await seat.request.post('/api/auth/register', {
        data: { username: name, displayName: name, password: 'temporary-playtest' },
      });
      expect(response.status()).toBe(201);
      memberships.set((await response.json()).account.id, name);
      game.addPlayer(name, '', name, seat === page);
    }
    game.startingPlayerId = 'Holly';
    game.deck = [23, 67, 68, 69, 24].map(id => createEnhancedCard(id)!);
    const now = new Date().toISOString();
    server.persistence.saveGame({ roomCode, status: 'PLAYING', memberships, game, createdAt: now, updatedAt: now });
    const updates: string[] = [];
    server.io.on('connection', socket => {
      if (socket.data.account.displayName !== 'Pine') return;
      socket.onAnyOutgoing((event, summary) => {
        if (event === 'games_list_update') updates.push('full');
        if (event === 'game_summary_update') {
          expect(summary.currentPlayerId).toBe('Pine');
          expect(summary.players[0]).not.toHaveProperty('hand');
          updates.push(summary.status);
        }
      });
    });
    await Promise.all([page.goto('/'), guest.goto('/')]);
    await expect(guest.getByRole('button', { name: /^SNOW/ })).toBeVisible();
    await page.getByRole('button', { name: /^SNOW/ }).click();
    const draw = page.getByRole('button', { name: /^Draw 1 from deck/ });
    await draw.click();
    await expect(page.getByText('Draw 2/2', { exact: true })).toBeVisible();
    const host = [...server.io.sockets.sockets.values()].find(s => s.data.account.displayName === 'Holly')!;
    const rejoined = new Promise<void>(resolve => {
      server.io.once('connection', socket => socket.once('open_game', () => resolve()));
    });
    host.conn.close();
    await rejoined;
    await expect(page.getByText('Reconnected. Game synced.')).toBeVisible();
    await expect(draw).toBeEnabled();
    await expect(page.getByText('Draw 2/2', { exact: true })).toBeVisible();
    expect(server.persistence.loadGame(roomCode)!.game.revision).toBe(1);
    await draw.click();
    await expect(guest.getByRole('button', { name: /^History/ })).toContainText('1');
    expect(updates).toEqual(['PLAYING', 'ENDED']);
    // Reopening a completed game must reload SQLite each time, including its first read after play.
    let reads = 0;
    const read = server.persistence.loadGame.bind(server.persistence);
    server.persistence.loadGame = code => { reads++; return read(code); };
    for (const expected of [1, 2]) {
      await guest.getByRole('button', { name: /^SNOW/ }).click();
      await guest.getByRole('button', { name: 'Home', exact: true }).click();
      expect(reads).toBe(expected);
    }
    await page.request.post('/api/auth/logout');
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Create room' })).toBeEnabled();
  } finally {
    await guest.close();
  }
});

test('a second tab changing accounts cannot mix the old seat with the new history', async ({ page, server }) => {
  const other = await page.context().newPage();
  const register = async (tab: typeof page, username: string) => {
    const result = await tab.request.post('/api/auth/register', {
      data: { username, displayName: username, password: 'temporary-playtest' },
    });
    return (await result.json()).account.id as string;
  };
  const firstId = await register(page, 'Alder');
  const game = new GameState(2);
  game.addPlayer('A', '', 'Alder', true);
  const now = new Date().toISOString();
  for (const ended of [true, false]) {
    game.gameEnded = ended;
    server.persistence.saveGame({
      game, roomCode: ended ? 'PAST' : 'LIVE', memberships: new Map([[firstId, 'A']]),
      status: ended ? 'ENDED' : 'LOBBY', createdAt: now, updatedAt: now, completedAt: ended ? now : undefined,
    });
  }
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^LIVE/ })).toBeEnabled();
  const secondId = await register(other, 'Birch');
  const headers = { 'X-Expected-Account': firstId };
  expect((await page.request.patch('/api/account/profile', { data: { displayName: 'Wrong' }, headers })).status()).toBe(409);
  expect((await page.request.post('/api/auth/logout', { headers })).status()).toBe(409);
  await page.getByRole('button', { name: /^History/ }).click();
  await expect(page.getByRole('alert')).toContainText('account changed');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('button', { name: 'Birch · Account settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^LIVE/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create room' })).toBeEnabled();
  await register(other, 'Cedar');
  const previous = [...server.io.sockets.sockets.values()].find(s => s.data.account.id === secondId)!;
  previous.conn.close();
  await expect(page.getByRole('alert')).toContainText('account changed');
  await other.close();
});
