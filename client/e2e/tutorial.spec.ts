import { expect, test } from './fixtures';

test('Follow the visual guide through the five acts, undo a payment and resume', async ({page}, info) => {
  test.setTimeout(120000);
  const phone = info.project.name === 'phone';
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.locator('.try-forest').click();
  await page.locator('.tour-start').click();
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('.pro-demo')).toHaveAttribute('data-scene-index', String(i));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
    await page.locator('.pro-go').click();
  }
  const board = page.locator('[data-tutorial]');
  const target = page.locator('[data-tour-target]');
  await page.locator('.hud-menu').click();
  await page.locator('.field-menu').getByRole('button', { name: 'Rules', exact: true }).click();
  await expect(page.locator('.rules-overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tour-arrow')).toBeVisible();
  const act = async () => {
    await expect(target).toBeVisible({timeout:3500});
    if (phone) await target.tap({timeout:3500});
    else await target.click({timeout:3500});
  };
  let paid = false;
  const stages = new Set<string>();
  for (let n = 0; n < 110 && !await page.locator('.winter-ranking').count(); n++) {
    const key = await board.getAttribute('data-tutorial', {timeout:3000});
    stages.add(key!);
    if (key === 'draw' && phone && !await page.locator('.tour-return').count()) {
      await page.locator('.hud-draw').tap();
      continue;
    }
    if (key === 'deer' && !paid && await page.locator('.tour-payment').count()) {
      await expect(target).toHaveAttribute('data-card-id', '124');
      await page.locator('.my-hand [data-card-id="72"]').click();
      await expect(target).toHaveAttribute('data-tour-target', 'undo');
      await act();
      await act();
      await expect(page.locator('.tour-payment')).toContainText('1/2');
      await page.locator('.hud-actions').getByText(/Undo 1|撤回 1/).click();
      await expect(page.locator('.tour-payment')).toContainText('0/2');
      await act();
      await act();
      await expect(page.locator('.tour-payment')).toContainText('2/2');
      paid = true;
    }
    if (key === 'payment' && phone && await page.locator('.tour-empty').count()) {
      await page.locator('.my-hand [data-card-id="109"]').tap();
      continue;
    }
    await act();
    if (key === 'deerBonus') {
      await page.reload();
      await page.locator('.try-forest').click();
      await page.locator('.tour-start').click();
      await expect(board).toHaveAttribute('data-tutorial', 'freeDeer');
    }
  }
  await expect(page.locator('.winter-standings li')).toHaveCount(2);
  expect(paid).toBeTruthy();
  for (const key of ['sapling','foxTrigger','bearEffect',phone ? 'butterfly' : 'moreHares','winter']) expect(stages.has(key), key).toBeTruthy();
  expect(errors).toEqual([]);
});
