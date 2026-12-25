const {test,expect}=require('@playwright/test');
const id='lincoln-excalibur7018-1mr-125-smaw-201506-202310';
const filler='E7018-1 1/8 in · Excalibur 7018-1 MR';
async function open(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(el=>el.open=true);
}
async function choose(page){
  await open(page);
  for(const [key,value] of [['industrialProcess','SMAW'],['industrialMaterial','Carbon steel'],
    ['industrialThickness','3/8 in'],['indWire',filler],['indGas','None'],['indPol','DCEP'],['indPos','Flat'],['indCTWD','']])
    await page.locator('#'+key).selectOption(value);
  await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  await page.locator('#indTableUse').selectOption('reference');await page.locator('#indTableFlow').fill('');
}
const calculate=page=>page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();

test('Excalibur -1 polarity references stay separate offline and preserve prior work',async({page,context})=>{
  test.setTimeout(90000);await page.setViewportSize({width:360,height:800});await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('41 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Prior job and spool note'}];await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await context.setOffline(true);await page.reload();await choose(page);await calculate(page);
  const out=page.locator('#recResult');
  await expect(out).toContainText('Calculated average 90–160 A · 2 publications');
  await expect(out).toContainText('Common overlap 90–160 A');
  await expect(out).toContainText('Lower endpoints: (90 + 90) = 180; 180 / 2 = 90 A');
  await expect(out).toContainText('06/15');await expect(out).toContainText('10/23');
  await expect(out).toContainText('Machine selection does not change');
  await expect(out.locator('a')).toHaveCount(2);await expect(out.locator('table')).toHaveCount(0);
  await page.locator('#indPol').selectOption('AC');await calculate(page);
  await expect(out).toContainText('Calculated average 100–160 A · 2 publications');
  await expect(out).toContainText('Lower endpoints: (100 + 100) = 200; 200 / 2 = 100 A');
  await expect(out).toContainText('Common overlap 100–160 A');
  for(const [key,bad,valid] of [['indPol','DCEN','AC'],['indGas','100% Argon','None'],
    ['indPos','Vertical','Flat'],['indPos','Pipe / other','Flat'],['indCTWD','1/2 in',''],
    ['indTableUse','pulse','reference'],['indTableUse','','reference']]){
    await page.locator('#'+key).selectOption(bad);await expect(out).toBeEmpty();await calculate(page);
    await expect(out).not.toContainText('Calculated average');await page.locator('#'+key).selectOption(valid);
  }
  await page.locator('#indTableFlow').fill('40');await calculate(page);await expect(out).not.toContainText('Calculated average');
  await page.locator('#indTableFlow').fill('');await calculate(page);
  await page.evaluate(()=>{pgData.Root={amps:'123',basis:'Prior approved pass'};pgActive='Root';pgImport();});
  expect(await page.evaluate(()=>pgData.Root)).toEqual({amps:'123',basis:'Prior approved pass'});
  await expect(page.locator('#pg_status')).toContainText('Existing pass retained');
  await page.reload();await expect(page.locator('#indWire')).toHaveValue(filler);
  await expect(page.locator('#indPol')).toHaveValue('AC');await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  await open(page);await calculate(page);await expect(out).toContainText('Calculated average 100–160 A');
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
});

test('shared -1 index lookup rejects exact-size and product mismatches without changing selections',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('41 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();await choose(page);await page.locator('#browseConsumables').click();
  const query=page.locator('#consumableQuery'),cards=page.locator('#consumableResults details:visible');
  for(const size of ['1/8 in','.125in','3.2mm']){
    await query.fill('E7018-1 H4R Excalibur '+size+' DCEP');await expect(cards).toHaveCount(1);
    await expect(cards.locator('summary')).toContainText('Excalibur 7018-1 MR');
  }
  await cards.locator('summary').click();await expect(cards).toContainText('Calculated average 90–160 A');
  await expect(cards.locator('a')).toHaveCount(2);await expect(cards.locator('input,select,button')).toHaveCount(0);
  for(const bad of ['.125mm','3.175mm','3.2in','9/64in','1/8 AC DCEP','1/8 DCEN','1/8 OtherBrand','1/8 vertical-down']){
    await query.fill('E7018-1 Excalibur '+bad);await expect(cards).toHaveCount(0);
  }
  await expect(page.locator('#indWire')).toHaveValue(filler);await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
});

for(const mutation of ['source','endpoint','classification','mean','duplicate','unknown'])
test('Excalibur -1 holds unreviewed evidence: '+mutation,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(),doc=await response.json(),r=doc.records.find(r=>r.id===id);
    if(mutation==='source')r.publishedRangeSets[1].sourceUrl='https://example.invalid/not-reviewed.pdf';
    if(mutation==='endpoint')r.publishedRangeSets[1].ranges[0].minA=95;
    if(mutation==='classification')r.classification='E7018 H4R';
    if(mutation==='mean')r.calculatedReference.ranges[0].meanMinA=91;
    if(mutation==='duplicate')r.publishedRangeSets.push(structuredClone(r.publishedRangeSets[0]));
    if(mutation==='unknown')r.unknowns.voltageV=22;
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');await choose(page);await calculate(page);
  await expect(page.locator('#recResult')).toContainText('publications or exact size are unavailable');
  await expect(page.locator('#recResult')).not.toContainText('Calculated average');expect(errors).toEqual([]);
});
