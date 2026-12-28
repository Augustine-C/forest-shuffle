import { expect, test } from './fixtures';

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] }, locale: 'zh-CN' });
test('the deer cue follows the 3D spot and then the payment hand', async ({page}, info) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('forest-shuffle:guided:v1:guest',
    JSON.stringify({page: 6, path: Array(13).fill(0), finished:false})));
  await page.locator('.try-forest').click();
  await page.locator('.tour-start').click();
  await expect(page.locator('[data-tutorial]')).toHaveAttribute('data-tutorial','deer');
  await expect(page.locator('.glade[data-scene=ready]')).toBeVisible({timeout:30000});
  const target = page.locator('[data-tour-target]');
  await target.click();
  await expect(target).toHaveAttribute('data-drop','left');
  await page.screenshot({path: info.outputPath('place.png')});
  await target.click();
  await expect(target).toHaveAttribute('data-card-id','124');
  const symbols = page.locator('.tour-symbol img');
  await expect(symbols).toHaveCount(3);
  await symbols.evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  await page.screenshot({path: info.outputPath('pay.png')});
  await target.click();
  await expect(page.locator('.tour-payment')).toContainText('1/2');
});
