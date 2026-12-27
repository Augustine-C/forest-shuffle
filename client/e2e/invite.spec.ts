import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

async function createRoom(page: Page, host: string | null) {
  const account = await page.request.post('/api/auth/register', {
    data: { username: 'Willow', displayName: 'Willow', password: 'temporary-playtest' },
  });
  expect(account.status()).toBe(201);
  await page.route('**/api/invite', route => route.fulfill({ json: { host } }));
  // HTTP on a LAN may have no Clipboard API.
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Create room' }).click();
  return page.locator('.room-code-card strong').innerText();
}

test('a local invite uses the LAN address and preserves the web port and room code', async ({
  page, baseURL, hasTouch,
}) => {
  expect((await page.request.get('/api/invite')).status()).toBe(401);
  const code = await createRoom(page, '192.168.1.21');
  const button = page.getByRole('button', { name: 'Copy invite link' });
  if (hasTouch) await button.tap();
  else await button.press('Enter');
  const link = page.getByRole('textbox', { name: 'Copy invite link manually' });
  const expected = new URL('/?room=' + code, baseURL);
  expected.hostname = '192.168.1.21';
  await expect(link).toHaveValue(expected.href);
  await expect(link).toBeFocused();
  await link.press('Escape');
  await expect(button).toBeFocused();
  await expect(link).toHaveCount(0);
});

test('an unknown LAN address leaves a usable room code without a loopback link', async ({ page }) => {
  const code = await createRoom(page, null);
  await expect(page.getByText('LAN address unavailable. Share the code.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy invite link' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy room code' }).click();
  await expect(page.getByText('Select and copy the code')).toBeVisible();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(code);
});
