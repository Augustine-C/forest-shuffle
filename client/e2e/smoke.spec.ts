import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test('a planting preview survives an overview search', async ({ page, hasTouch }) => {
  await page.goto('/?practice=1&view=cards');
  const beech = page.getByRole('region', { name: 'My Hand (7)' })
    .getByRole('button', { name: 'Beech', exact: true });
  if (hasTouch) await beech.tap();
  else await beech.click();
  const plant = page.getByRole('button', { name: 'Plant Beech' });
  await expect(plant).toBeVisible();
  await page.getByRole('button', { name: 'Overview' }).click();
  await page.getByRole('searchbox', { name: 'Find tree or species' }).fill('Red Fox');
  await expect(page.getByText('1/5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to table' }).click();
  await plant.click();
  await expect(page.getByRole('button', { name: '6 · Beech', exact: true })).toBeVisible();
  await expect(plant).toHaveCount(0);
});

async function register(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: /New here/ }).click();
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Password', { exact: true }).fill('temporary-playtest');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Create room' })).toBeEnabled();
}

test('two players join, resume between draws and pass the turn', async ({ browser, page: host, baseURL, server, hasTouch }) => {
  const guest = await browser.newPage({ baseURL, viewport: host.viewportSize() });
  try {
    await Promise.all([register(host, 'Oak'), register(guest, 'Pine')]);
    const originalTitle = await host.title();
    await host.getByRole('button', { name: 'Create room' }).click();
    const code = await host.locator('.room-code-card strong').innerText();
    await guest.getByLabel('Four-character room code').fill(code);
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await host.getByRole('button', { name: 'Start with 2 players' }).click();
    for (const player of [host, guest]) {
      await expect(player.getByRole('navigation', { name: 'My Hand (6)' })).toBeVisible();
    }

    // Only seats without a tree are offered a mulligan. Resolve them in seat order.
    const opening = server.persistence.loadGame(code)!.game;
    for (const [i, player] of [host, guest].entries()) {
      const seat = [...opening.players.values()][i];
      if (seat.hand.every(card => card.orientation !== 'Tree')) {
        await player.getByRole('button', { name: 'Keep hand' }).click();
      }
    }

    const draw = host.getByRole('button', { name: /^Draw 1 from deck/ });
    const notice = host.locator('.turn-notice');
    await expect(draw).toBeEnabled();
    // An opening mulligan may have just passed control back to the host.
    await expect(notice).toBeHidden();
    await draw.click();
    await expect(host.getByText('Draw 2/2', { exact: true })).toBeVisible();
    expect(await notice.isVisible()).toBe(false);
    await host.reload();
    await host.getByRole('button', { name: new RegExp('^' + code + '.*Your turn') }).click();
    await expect(host.getByText('Draw 2/2', { exact: true })).toBeVisible();
    const activeTitle = 'Your turn · ' + code + ' · ' + originalTitle;
    await expect(host).toHaveTitle(activeTitle);
    expect(await notice.isVisible()).toBe(false);
    await draw.click();
    await Promise.all([
      expect(notice.filter({ hasText: 'Pine is playing' })).toBeVisible(),
      expect(guest.locator('.turn-notice').filter({ hasText: 'Your turn' })).toBeVisible(),
    ]);
    await expect(host).toHaveTitle(originalTitle);
    await expect(guest).toHaveTitle(activeTitle);
    const waiting = host.locator(hasTouch ? '.turn-seat' : '.hud-turn');
    await expect(waiting).toBeVisible();
    await expect(waiting).toHaveText(hasTouch ? 'Pine' : 'Pine is playing');
    await expect(guest.locator('.hud-turn.active')).toBeVisible();
    await expect(guest.locator('.hud-turn.active')).toHaveText('Your turn');
    await expect(host.getByRole('navigation', { name: 'My Hand (8)' })).toBeVisible();
    await expect(guest.getByRole('button', { name: /^Draw 1 from deck/ })).toBeEnabled();
  } finally {
    await guest.close();
  }
});
