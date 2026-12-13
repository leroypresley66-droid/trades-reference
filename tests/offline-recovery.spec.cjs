const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');

test('an incomplete cache cannot report the current version ready offline', async ({ page }) => {
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const update = page.locator('#fieldUpdate');
  if (!await update.isVisible()) await update.locator('xpath=ancestor::details[1]/summary').click();
  await update.click();
  await expect(page.locator('#fieldStatus')).toContainText('is ready offline');
  expect(await page.evaluate(async () => {
    const names = await caches.keys();
    const appCache = await caches.open(names.find(name => name.startsWith('trades-v')));
    return appCache.delete('./wire-charts.js');
  })).toBe(true);
  await update.click();
  await expect(page.locator('#fieldStatus')).toContainText('could not be verified');
});

test('damaged notes preserve raw data and leave formulas and ordinary backups usable', async ({ page, context }) => {
  const raw = '[{"type":"test"';
  await page.addInitScript(raw => {
    if (localStorage.getItem('notes') === null) localStorage.setItem('notes', raw);
    if (localStorage.getItem('welds') === null) localStorage.setItem('welds', JSON.stringify([{ notes: 'Keep this valid record' }]));
  }, raw);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#formulas .formulaEntry form')).toHaveCount(34);
  await page.locator('#fieldNav [data-screen="notes"]').click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export backup/i }).click();
  const downloaded = await pending;
  const data = JSON.parse(await readFile(await downloaded.path(), 'utf8'));
  expect(data.notes).toEqual([]);
  expect(data.welds).toEqual([{ notes: 'Keep this valid record' }]);
  expect(data.unreadableRecords).toEqual([{ collection: 'notes', raw }]);
  expect(await page.evaluate(() => localStorage.getItem('notes'))).toBe(raw);
});
