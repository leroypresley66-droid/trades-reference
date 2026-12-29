const {test, expect}=require('@playwright/test');
const id='midalloy-er70s2-gtaw-20131113';
async function browse(page) {
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
}
test('Midalloy independent filler ranges: exact searchable sizes, conflict, offline and unchanged settings',async ({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('53 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Existing job note - keep'}];
  await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await browse(page);
  await page.locator('#industrialThickness').selectOption('3/8 in');
  const prior=await page.locator('#indWire').inputValue();
  await context.setOffline(true);
  await page.reload();
  await browse(page);
  const query=page.locator('#consumableQuery');
  const card=page.locator('[data-record-id="'+id+'"]');
  await query.fill('Midalloy ER70S-2 GTAW Ar filler rod');
  await expect(card).toBeVisible();
  await card.locator('summary').click();
  await expect(card.locator('tbody tr:visible')).toHaveCount(3);
  for(const [size,mm,amps,volts] of [['1/16','1.5875','50–120','7–13'],['3/32','2.38125','120–200','10–16'],['1/8','3.175','150–220','12–18']]){
    for(const search of [size+' in',mm+' mm',mm+'mm']){
      await query.fill('Midalloy GTAW '+search);
      await expect(card).toBeVisible();
      const row=card.locator('tbody tr:visible');
      await expect(row).toHaveCount(1);
      expect(await row.locator('td').allTextContents()).toEqual([size,mm,amps,volts]);
    }
  }
  await query.fill('ER70S-2 GTAW');
  await expect(card).toBeVisible();
  await expect(card).toContainText('not paired operating points');
  await expect(card).toContainText('One distinct publication; no calculated average');
  await expect(card).toContainText('not tungsten diameter');
  await expect(card).toContainText('K10726 vs product directory K10276');
  await expect(card).toContainText('Polarity, position, gas purity/flow');
  await expect(card).toContainText('No automatic settings');
  expect(await card.locator('a').evaluateAll(a=>a.map(x=>x.href))).toEqual([
    'https://www.midalloy.com/wp-content/uploads/2016/08/Midalloy-ER70S-2.pdf#page=1',
    'https://www.midalloy.com/products/mild-low-alloy/'
  ]);
  await expect(card.locator('input,select,button')).toHaveCount(0);
  for(const bad of ['GMAW','3/16 in','2.4 mm','tungsten 3/32','C25','100% Ar','DCEN','flat','K10726','OtherBrand','1/8 3/32']){
    await query.fill('Midalloy '+bad);
    await expect(card).toBeHidden();
  }
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await expect(page.locator('#indWire')).toHaveValue(prior);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
  // A real generic calculator request stays on its separate, existing source basis.
  await page.locator('#industrialMaterial').selectOption('Carbon steel');
  await page.locator('#industrialProcess').selectOption('GTAW');
  await page.locator('#indWire').selectOption('ER70S-2 3/32 in');
  await page.locator('#indGas').selectOption('100% Argon');
  await page.locator('#indPol').selectOption('DCEN');
  await page.locator('#indPos').selectOption('Flat');
  await expect(page.locator('#indWire option').filter({hasText:'Midalloy'})).toHaveCount(0);
  await page.locator('#weldSettingsCard button.calcAction').click();
  await expect(page.locator('#recResult')).toContainText('Generic Welding Reference');
  await expect(page.locator('#recResult')).toContainText('125–175');
  await expect(page.locator('#recResult')).toContainText('15–20');
  await expect(page.locator('#recResult')).not.toContainText('Midalloy');
  await expect(page.locator('#recResult')).not.toContainText('120–200');
});
for(const mutation of ['source','endpoint','gas','polarity','pair','conflict','average']){
  test('Midalloy documentary range gate rejects '+mutation,async({page})=>{
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch(),doc=await response.json();
      const r=doc.records.find(x=>x.id===id), row=r.publishedRangeSets[0].ranges[0];
      if(mutation==='source')r.publishedRangeSets[0].sha256='unreviewed';
      if(mutation==='endpoint')row.maxA=999;
      if(mutation==='gas')row.gasSourceLabel='C25';
      if(mutation==='polarity')r.unknownOperatingFields.polarity='DCEN';
      if(mutation==='pair')row.pairedPoints=[[50,7]];
      if(mutation==='conflict')r.identityConflict.resolvedValue='K10726';
      if(mutation==='average')r.publicationAccounting.averageCurrentA=[50,120];
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');
    await expect(page.locator('#consumableCount')).toHaveText('52 matching charts');
    await browse(page);
    await page.locator('#consumableQuery').fill('Midalloy');
    await expect(page.locator('[data-record-id="'+id+'"]')).toHaveCount(0);
  });
}
