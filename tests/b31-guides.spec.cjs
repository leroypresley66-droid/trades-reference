const { test, expect } = require('@playwright/test');
const { records } = require('../knowledge/codes.json');

const weld = 'asme-b313-butt-weld-evidence-chain';
const loads = 'asme-b314-195110-edition-screen';

test.beforeEach(async ({ page, context }) => {
  await page.goto('/index.html');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
});

test('offline B31 field guides open with no job and retain their sources in search and browse', async ({ page }) => {
  const browse = page.locator('#codeLibraryBrowse');
  const query = page.locator('#codeLibrarySearch');
  const results = page.locator('#codeSearchResults');
  await browse.locator('.codeCategory > summary').filter({hasText: /^Piping$/}).click();
  await browse.locator('.codeLibraryGroup > summary').filter({hasText: /^ASME B31 piping codes$/}).click();
  const original = browse.locator('[data-record="' + weld + '"]');
  await original.locator('summary').click();
  await expect(original.locator('ol li')).toHaveCount(5);
  await expect(original).toContainText('W-071 leaves W-017 unresolved');
  await expect(original).toContainText('required package is missing, hold the review');
  await expect(original).toContainText('Do not use those criteria');
  for (const [search, id] of [['B31.3 butt weld', weld], ['195.110(a) external loads', loads]]) {
    await query.fill(search);
    const copy = results.locator('[data-record="' + id + '"]');
    await expect(copy).toHaveJSProperty('open', true);
    await expect(copy.locator('ol')).toBeVisible();
    const evidence = records.find(record => record.id === id);
    const urls = [evidence.sourceUrl, evidence.publisherEdition.sourceUrl, ...evidence.corroboration.map(item => item.sourceUrl)];
    const links = await copy.locator('a').evaluateAll(nodes => nodes.map(node => node.href));
    expect(links).toHaveLength(4);
    for (const href of links) expect(urls).toContain(href);
    await expect(copy.locator('input,form,button')).toHaveCount(0);
    await copy.locator('summary').click();
  }
  await query.clear();
  await expect(original).toHaveJSProperty('open', true);
});

test('edition lookups keep historical scans separate from publisher, federal and withdrawn editions', async ({ page }) => {
  const query = page.locator('#codeLibrarySearch');
  const results = page.locator('#codeSearchResults');
  for (const [search, phrase] of [
    ['B31.3 2024', 'Full 2024 text is unverified'],
    ['B31.3 DOE 2014', 'applicable DOE pressure safety'],
    ['B31.4 2025', 'Full 2025 text'],
    ['B31.4 2019', '§195.3(c)(3) identifies B31.4-2019'],
    ['B31.4 2022', 'withdrew the April 24, 2026 change'],
  ]) {
    await query.fill(search);
    const guide = results.locator('.code-field-guide');
    await expect(guide).toHaveJSProperty('open', true);
    await expect(guide).toContainText(phrase);
    await expect(results.locator('.code-reader,.code-full-pdf')).toHaveCount(0);
  }
  await expect(results).toContainText('leave the governing edition unresolved');
  for (const search of ['B31.3 2020', 'B31.4 2016']) {
    await query.fill(search);
    await expect(results.locator('.code-field-guide')).toHaveCount(0);
    await expect(results.locator('.code-full-pdf')).toHaveCount(1);
  }
  await query.fill('B31.4 2030');
  await expect(results.locator('article')).toHaveCount(0);
});
