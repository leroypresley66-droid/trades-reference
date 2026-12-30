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

const refrigeration = 'asme-b315-seattle-2021-edition-locator-hold';

test('B31.5 Seattle field checklist is offline, stand-alone and keeps conflicting locators visible', async ({ page }) => {
  const query = page.locator('#codeLibrarySearch');
  const results = page.locator('#codeSearchResults');
  // Existing device notes and all job/procedure records must not change when browsing.
  const before = await page.evaluate(() => {
    localStorage.setItem('notes', JSON.stringify([{text:'Prior spool note — keep 14 3/8 in'}]));
    return Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k => [k,localStorage.getItem(k)]));
  });
  const browse = page.locator('#codeLibraryBrowse');
  await browse.locator('.codeCategory > summary').filter({hasText:/^Piping$/}).click();
  await browse.locator('.codeLibraryGroup > summary').filter({hasText:/^ASME B31 piping codes$/}).click();
  const card = browse.locator('[data-record="' + refrigeration + '"]');
  await card.locator('summary').click();
  await expect(card.locator('ol li')).toHaveCount(5);
  await expect(card).toContainText('Unknown permit, refrigerant or system scope: hold');
  await expect(card).toContainText('R-717 ammonia instead follows IIAR 2–5');
  await expect(card).toContainText('Neither body locator is an exact match');
  await expect(card).toContainText('§1107.5.1 and 2019 to §1107.1');
  await expect(card).toContainText('§1109.1 and Table 1107.4 note b');
  await expect(card).toContainText('no test pressure, duration or acceptance limit');
  const source = records.find(r => r.id === refrigeration);
  const known = new Set(source.sourceChecks.map(s => s.sourceUrl));
  for (const s of ['B31.5 Seattle','B31.5 2010','B31.5 2019','B31.5 2022','B31.5 R-717']) {
    await query.fill(s);
    const guide = results.locator('[data-record="' + refrigeration + '"]');
    await expect(guide).toHaveJSProperty('open', true);
    await expect(guide.locator('ol')).toBeVisible();
    const links = await guide.locator('a').evaluateAll(a => a.map(x => x.href));
    expect(links).toHaveLength(7);
    expect(links.every(href => known.has(href))).toBe(true);
    await expect(results.locator('.code-reader,.code-full-pdf,trades-pdf-reader')).toHaveCount(0);
    await expect(guide.locator('input,button,form')).toHaveCount(0);
  }
  await query.clear();
  await expect(card).toHaveJSProperty('open',true);
  await page.reload();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
  await page.locator('#codeLibrarySearch').fill('B31.5 Seattle');
  await expect(page.locator('#codeSearchResults')).toContainText('Governing edition unresolved');
  expect(await page.evaluate(() => Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k => [k,localStorage.getItem(k)])))).toEqual(before);
});

test('B31.5 historical reader remains separate and incorrect code/edition queries do not match the checklist', async ({page}) => {
  const q=page.locator('#codeLibrarySearch'), results=page.locator('#codeSearchResults');
  await q.fill('B31.5 2016');
  await expect(results.locator('[data-record="'+refrigeration+'"]')).toHaveCount(0);
  await expect(results.locator('.code-full-pdf')).toHaveCount(1);
  await expect(results.locator('.code-reader')).toContainText('historical edition');
  for (const s of ['B31.5 2030','B31.8 Seattle','B31.50','B31.5 2018']) {
    await q.fill(s);
    await expect(results.locator('[data-record="'+refrigeration+'"]')).toHaveCount(0);
  }
});

const conversion = 'b318-part195-conversion-reader-identity-20261228';
test('B31.8 conversion checklist opens offline without a job and makes the false 2018 preview explicit', async ({page}) => {
  const before = await page.evaluate(() => {
    localStorage.setItem('notes', JSON.stringify([{text:'Prior line note — retain'}]));
    return Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k=>[k,localStorage.getItem(k)]));
  });
  const browse = page.locator('#codeLibraryBrowse');
  const q = page.locator('#codeLibrarySearch'), results = page.locator('#codeSearchResults');
  await browse.locator('.codeCategory > summary').filter({hasText:/^Piping$/}).click();
  await browse.locator('.codeLibraryGroup > summary').filter({hasText:/^ASME B31 piping codes$/}).click();
  const card = browse.locator('[data-evidence="'+conversion+'"]');
  await card.locator('summary').click();
  await expect(card.locator('ol li')).toHaveCount(5);
  await expect(card).toContainText('Unknown coverage or scope: hold');
  await expect(card).toContainText('§195.3(c)(4) identifies B31.8-2018');
  await expect(card).toContainText('June 28, 2024');
  await expect(card).toContainText('Appendix N and N5.0 when design inputs are unknown');
  await expect(card).toContainText('cover identifies 2012');
  await expect(card).toContainText('Jan 4, 2013');
  await expect(card).toContainText('Do not plan or execute a yield test');
  await expect(card).toContainText('Full 2018 normative text');
  const evidence = records.find(r => r.id === 'asme-b318-2016-reader-2018-ibr-edition-check').part195ConversionReaderReview20261228;
  expect(evidence.editionTracks.required2018FullTextVerified).toBe(false);
  const urls = new Set([...evidence.regulatoryEvidence,...evidence.officialDocumentCorroboration,...evidence.accessAttempts].map(r=>r.url).concat([evidence.editionTracks.publisherListing.url,evidence.previewIdentityConflict.previewUrl]));
  for (const s of ['B31.8 2018','B31.8 2025','B31.8 2012','B31.8 conversion','195.406 N5.0']) {
    await q.fill(s);
    const copy=results.locator('[data-evidence="'+conversion+'"]');
    await expect(copy).toHaveJSProperty('open',true);
    await expect(copy.locator('ol')).toBeVisible();
    const links=await copy.locator('a').evaluateAll(a=>a.map(x=>x.href));
    expect(links).toHaveLength(7);
    expect(links.every(url=>urls.has(url))).toBe(true);
    await expect(copy.locator('a[href*="preview_B31-8_2018"]')).toContainText('not a 2018 reader');
    await expect(results.locator('.code-reader,.code-full-pdf,trades-pdf-reader')).toHaveCount(0);
    await expect(copy.locator('input,form,button')).toHaveCount(0);
  }
  await q.clear();
  await expect(card).toHaveJSProperty('open',true);
  await page.reload();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
  await q.fill('B31.8 conversion');
  await expect(results).toContainText('Do not use it for the 2018 requirements');
  expect(await page.evaluate(()=>Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k=>[k,localStorage.getItem(k)])))).toEqual(before);
});
test('B31.8 historical reader stays separate and wrong designations or unverified years do not match', async ({page}) => {
  const q=page.locator('#codeLibrarySearch'), results=page.locator('#codeSearchResults');
  await q.fill('B31.8 2016');
  await expect(results.locator('[data-evidence="'+conversion+'"]')).toHaveCount(0);
  await expect(results.locator('.code-full-pdf')).toHaveCount(1);
  await expect(results.locator('.code-reader')).toContainText('historical edition');
  await expect(results.locator('.code-full-pdf')).toHaveAttribute('href','https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.08.2016.pdf');
  for (const s of ['B31.8 2030','B31.8 2019','B31.8S conversion','B31.80','B31.4 N5.0']) {
    await q.fill(s);
    await expect(results.locator('[data-evidence="'+conversion+'"]')).toHaveCount(0);
  }
});
