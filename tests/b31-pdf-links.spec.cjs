const { test, expect } = require('@playwright/test');

test('the stand-alone Codes tab links all six complete B31 editions', async ({ page, context }) => {
  await context.route('https://archive.org/**', route => route.abort());
  await page.goto('/index.html');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="codes"]').click();

  const group = page.locator('#codes .codeLibraryGroup').filter({
    has: page.locator('summary').filter({ hasText: /^ASME B31 piping codes$/ })
  });
  const input = page.locator('#codeLibrarySearch');
  const results = page.locator('#codeSearchResults');
  const editions = [
    ['B31.1', '2016', '01', 326],
    ['B31.3', '2020', '03', 437],
    ['B31.4', '2016', '04', 158],
    ['B31.5', '2016', '05', 92],
    ['B31.8', '2016', '08', 246],
    ['B31.9', '2014', '09', 78]
  ];

  await expect(page.locator('#codeLibraryBrowse details[open]')).toHaveCount(0);
  await expect(group.locator('.code-full-pdf').first()).toBeHidden();
  await page.locator('#codeLibraryBrowse .codeCategory > summary').filter({ hasText: /^Piping$/ }).click();
  await group.locator(':scope > summary').click();

  await expect(group.locator('.code-full-pdf')).toHaveCount(editions.length);
  for (const [designator, year, archiveNumber, size] of editions) {
    const name = 'Open complete PDF · ASME ' + designator + '-' + year + ' · ' + size + ' MB';
    const url = 'https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.' + archiveNumber + '.' + year + '.pdf';
    const link = group.getByRole('link', { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', url);
    await expect(link).toHaveAttribute('target', '_blank');

    await input.fill(designator + ' ' + year);
    const searchLink = results.getByRole('link', { name, exact: true }).first();
    await expect(searchLink).toBeVisible();
    await expect(searchLink).toHaveAttribute('href', url);
    await input.clear();
  }

  await expect(group).toHaveJSProperty('open', true);
  await group.locator(':scope > summary').press('Enter');
  await expect(group).toHaveJSProperty('open', false);
  await expect(group.locator('.code-full-pdf').first()).toBeHidden();

  await input.fill('B31.9 2025');
  await expect(results).toContainText('full text requires authorized access');
  await expect(results.locator('.code-full-pdf')).toHaveCount(0);
});
