const { test, expect } = require('@playwright/test');

test('the stand-alone Codes tab links all six historical B31 scans with edition-specific labels', async ({ page, context }) => {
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
    const label = designator === 'B31.3' ? 'Open uncorrected base PDF' : 'Open complete PDF';
    const name = label + ' · ASME ' + designator + '-' + year + ' · ' + size + ' MB';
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

test('offline historical B31.3 warning follows the scan across Home, search and browse', async ({ page, context }) => {
  const id = 'asme-b313-2020-reader-errata-integrity-20261229';
  const record = require('../knowledge/codes.json').records.find(r => r.id === id);
  expect(record.access.amendmentsComplete).toBe(false);
  expect(record.errataCompanions).toHaveLength(6);
  const selector = '.code-errata[data-record="' + id + '"]';
  await page.goto('/index.html');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const saved = () => page.evaluate(() => Object.fromEntries(['notes', 'jobFolders', 'welds', 'procedures']
    .map(k => [k, localStorage.getItem(k)])));
  await page.evaluate(() => localStorage.setItem('notes', JSON.stringify([{text:'Existing note B31'}])));
  const before = await saved();
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);

  async function verify(container) {
    await expect(container.getByText('Uncorrected historical scan.', {exact:true})).toBeVisible();
    const base = container.locator('.code-full-pdf');
    await expect(base).toHaveText(/uncorrected base PDF.*B31\.3-2020/);
    await expect(base).toHaveAttribute('href', record.access.documentUrl);
    const notices = container.locator(selector);
    await expect(notices.locator('ol')).toBeVisible();
    await expect(notices).toContainText('require a connection');
    const groups = notices.locator('ul');
    await expect(groups.nth(0).locator('a')).toHaveCount(2);
    await expect(groups.nth(0)).toContainText('323.2.2(f) · p. 50 / scan 77');
    await expect(groups.nth(0)).toContainText('Eq. (34b) · p. 128 / scan 155');
    await expect(notices).toContainText('Incorporation unknown');
    await expect(groups.nth(1).locator('a')).toHaveCount(4);
    await expect(notices.locator('a')).toHaveCount(7);
    await expect(notices.getByText('ASME errata index')).toHaveAttribute('href', record.errataIndex);
    const links = await notices.locator('ul a').evaluateAll(anchors => anchors.map(a => ({
      id:a.dataset.notice, href:a.href, rel:a.rel, text:a.parentElement.textContent
    })));
    for (const row of record.errataCompanions) {
      const pos = links.findIndex(link => link.id === row.noticeId);
      expect(pos).toBeGreaterThanOrEqual(0);
      expect(pos < 2).toBe(row.incorporationStatus.startsWith('Confirmed unincorporated'));
      expect(links[pos].href).toBe(row.url);
      expect(links[pos].rel).toBe('noopener noreferrer');
      expect(links[pos].text).toContain(row.noticeId);
      expect(links[pos].text).toContain(row.postedDate);
    }
    await expect(container.locator('.code-reader summary')).toContainText('uncorrected historical scan');
  }

  await page.locator('#fieldSearch').fill('B31.3 errata');
  await verify(page.locator('#fieldCodeMatch'));
  await page.locator('#fieldCodeMatch').getByRole('button', {name:'Open code lookup'}).click();
  const query = page.locator('#codeLibrarySearch');
  const results = page.locator('#codeSearchResults');
  await verify(results);
  await expect(results.locator('.code-reader a')).toContainText('Uncorrected base PDF');
  await query.clear();
  const browse = page.locator('#codeLibraryBrowse');
  await browse.locator('.codeCategory > summary').filter({hasText:/^Piping$/}).click();
  await browse.locator('.codeLibraryGroup > summary').filter({hasText:/^ASME B31 piping codes$/}).click();
  const entry = browse.locator('[data-archive="ASME B31.3"]');
  await entry.locator(selector + ' summary').click();
  await verify(entry);
  expect(await saved()).toEqual(before);
});

test('B31.3 notice IDs resolve only to their historical reader and never select year 1996', async ({ page, context }) => {
  const record = require('../knowledge/codes.json').records.find(r => r.id === 'asme-b313-2020-reader-errata-integrity-20261229');
  const selector = '.code-errata[data-record="' + record.id + '"]';
  await page.goto('/index.html');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
  const query = page.locator('#codeLibrarySearch');
  const results = page.locator('#codeSearchResults');
  await query.fill('B31.6 1974');
  const history = results.getByRole('link', {name:/foreword only .*uncorrected historical scan/});
  await expect(history).toHaveAttribute('href', record.access.documentUrl + '#page=15');
  for (const term of ['B31.3 2020','323.2.2(f)','K304.1.2','B31.3 TP316Ti', ...record.errataCompanions.map(row => row.noticeId)]) {
    await query.fill(term);
    await expect(results.locator(selector)).toBeVisible();
    await expect(results.locator('.code-full-pdf')).toHaveAttribute('href', record.access.documentUrl);
  }
  for (const term of ['B31.3 2024', 'B31.3 2014', 'B31.3 1996', 'B31.3 2030', 'B31.4 21-1996', '21-2331']) {
    await query.fill(term);
    await expect(results.locator(selector + ', .code-full-pdf')).toHaveCount(0);
  }
});
