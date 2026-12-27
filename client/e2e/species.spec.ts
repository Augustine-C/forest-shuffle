import { expect, test } from './fixtures';

test('both field languages and alternate card names find the same guide entries', async ({ page, hasTouch }) => {
  await page.goto('/guide.html#Beehive');
  await expect(page.getByRole('heading', { name: 'Bee Swarm', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '中文' }).click();
  await expect(page.getByRole('heading', { name: '蜂群', exact: true })).toBeVisible();
  if (hasTouch) await page.getByRole('button', { name: '浏览物种' }).tap();
  const search = page.getByRole('searchbox', { name: '搜索物种' });
  for (const term of ['Marmota Marmota', 'Alpine Marmot', '阿尔卑斯旱獭']) {
    await search.fill(term);
    await expect(page.locator('.list a')).toHaveCount(1);
    await expect(page.locator('.list a')).toHaveAttribute('href', '#MarmotaMarmota');
  }
  await search.fill('Stinging Nettle');
  await page.getByRole('link', { name: '大荨麻' }).click();
  await expect(page).toHaveURL(/#Urtica$/);
  await page.goto('/?card=');
  const cards = page.locator('.gallery-card');
  for (const term of ['Beehive', 'Bee Swarm', '蜂群']) {
    await page.getByRole('searchbox').fill(term);
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText('蜂群');
  }
  await cards.first().click();
  await expect(page.locator('.gallery-species')).toHaveAttribute('href', /#Beehive$/);
});

test('overview searches in either language and Escape restores the keyboard focus', async ({ page }) => {
  await page.goto('/?practice=1&view=cards');
  const overview = page.getByRole('button', { name: 'Overview' });
  await overview.press('Enter');
  const search = page.getByRole('searchbox', { name: 'Find tree or species' });
  await expect(search).toBeFocused();
  await search.fill('赤狐');
  await expect(page.locator('.table-search [role=status]')).toHaveText('1/5');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await search.fill('RedFox');
  await expect(page.locator('.table-search [role=status]')).toHaveText('1/5');
  await search.press('Enter');
  await expect(page.locator('.card-table')).toHaveAttribute('data-focus', 'true');
  await page.keyboard.press('Escape');
  await expect(overview).toBeFocused();
});
