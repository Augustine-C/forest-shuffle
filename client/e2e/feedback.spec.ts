import { expect, test } from './fixtures';

test('connection errors and room feedback stay actionable when switching language', async ({
  page, hasTouch,
}, testInfo) => {
  await page.route('**/api/auth/login', route => route.abort(), { times: 1 });
  await page.goto('/');
  await page.getByLabel('Username').fill('Cedar');
  await page.getByLabel('Password', { exact: true }).fill('temporary-playtest');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Check your connection');
  const switchLanguage = () => page.getByRole('button', { name: '中文' }).click();
  await switchLanguage();
  await expect(alert).toContainText('请检查网络');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.getByRole('button', { name: /New here/ }).click();
  await page.getByLabel('Display name').fill('Cedar');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  const room = page.getByLabel('Four-character room code');
  await room.fill('NOPE');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(alert).toContainText('Room not found');
  await switchLanguage();
  await expect(alert).toContainText('找不到房间');
  await expect(room.or(page.getByLabel('四位房间码'))).toHaveValue('NOPE');
  await page.screenshot({ path: testInfo.outputPath('room-error.png') });
  const dismiss = page.getByRole('button', { name: '关闭提示' });
  if (hasTouch) await dismiss.tap();
  else await dismiss.press('Enter');
  await expect(alert).toHaveCount(0);
  await page.getByRole('button', { name: '创建房间' }).click();
  await expect(page.locator('.room-code-card strong')).toHaveText(/^[A-Z0-9]{4}$/);
});

test('the painted entry points fit both viewport widths', async ({ page }, testInfo) => {
  const check = async (selector: string, name: string) => {
    await page.locator(selector).first().waitFor();
    if (name === 'guide' || name === 'gallery') {
      await expect(page.locator('.studio [role=status]')).toHaveText('Enable WebGL for 3D.');
      await expect(page.locator('.studio .thumb div')).toHaveCSS('background-image', /url/);
    }
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(name + '.png') });
  };
  await page.goto('/');
  await check('.entry-form', 'login');
  await page.locator('.try-forest').click();
  await check('.learn-lessons', 'lessons');
  await page.goto('/guide.html#RedFox');
  await check('.observation', 'guide');
  await page.goto('/?card=110');
  await check('.gallery-page', 'gallery');
});
