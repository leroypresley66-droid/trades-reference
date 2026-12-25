const {test, expect} = require('@playwright/test');

async function browse(page) {
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
}

test('documentary GTAW product is searchable offline without changing settings or records', async ({page, context}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('39 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Keep prior spool and welding note'}];
  await page.evaluate(value=>localStorage.setItem('notes',JSON.stringify(value)),notes);
  await browse(page);
  await page.locator('#industrialThickness').selectOption('3/8 in');
  const wireBefore=await page.locator('#indWire').inputValue();
  await context.setOffline(true);
  await page.reload();
  await browse(page);
  const query=page.locator('#consumableQuery');
  const cards=page.locator('#consumableResults details:visible');
  for (const good of ['ERNiCrMo-3 GTAW pure argon', 'USWC Turbaloy 625 MC 5837-V', 'Turbaloy625 TIG', 'United States Welding Corporation 625']) {
    await query.fill(good);await expect(cards).toHaveCount(1);
  }
  await cards.locator('summary').click();
  await expect(cards).toContainText('Stock suffix V identifies MC; document Revision A is separate.');
  await expect(cards).toContainText('SDS family label; exact lot/grade certification not verified');
  await expect(cards).toContainText('Pure argon required for GTAW');
  await expect(cards).toContainText('Purity percentage and flow unknown.');
  await expect(cards).toContainText('Current, voltage, polarity, diameter, position and travel unknown.');
  await expect(cards).toContainText('No operating range or calculated average.');
  await expect(cards).toContainText('external source documents require a connection');
  await expect(cards.locator('input,select,button')).toHaveCount(0);
  expect(await cards.locator('a').evaluateAll(links=>links.map(a=>a.href))).toEqual([
    'https://usweldingcorp.com/TDS/tds5837.pdf#page=1',
    'https://usweldingcorp.com/technical-data/tds-sds-nickel-base-alloys/',
    'https://usweldingcorp.com/SDS/sds5837.pdf#page=1'
  ]);
  for (const bad of ['625 GMAW-P', '625 C25', '625 ArHe', '625 ERNiCrMo-4', '625 5837-A',
    '625 DCEP', '625 1/8 in', '625 3.2mm', '625 flat', '625 OtherBrand']) {
    await query.fill(bad);await expect(cards).toHaveCount(0);
  }
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await expect(page.locator('#indWire')).toHaveValue(wireBefore);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
  await query.fill('FabCOR H4 .045 C10');
  await expect(cards).toHaveCount(1);
});

for (const mutation of ['source','grade','gas','operating']) test('documentary source hold: '+mutation, async ({page}) => {
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(), doc=await response.json();
    const r=doc.records.find(r=>r.id==='uswc-turbaloy625-mc-gtaw-5837-reva');
    if (mutation==='source') r.sourceUrl='https://example.invalid/unreviewed.pdf';
    if (mutation==='grade') r.grade='HQ';
    if (mutation==='gas') r.publishedShieldingGas.gas='C25';
    if (mutation==='operating') r.unknownOperatingFields.currentMinA=100;
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('38 matching charts');
  await browse(page);
  await page.locator('#consumableQuery').fill('USWC 625');
  await expect(page.locator('#consumableResults details:visible')).toHaveCount(0);
});
