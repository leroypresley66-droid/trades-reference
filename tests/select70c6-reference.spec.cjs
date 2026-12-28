const {test,expect}=require('@playwright/test');
const id='select-arc-select70c6-c25-20250117';
const rowIds=page=>page.locator('#consumableResults [data-record-id="'+id+'"] tbody tr:visible');
const card=page=>page.locator('#consumableResults [data-record-id="'+id+'"]');
const query=page=>page.locator('#consumableQuery');
const open=async page=>{
 await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
 await page.locator('#tabs [data-tab="welding"]').click();
 await page.locator('#weldSettingsCard').evaluate(e=>e.open=true);
 await page.locator('#browseConsumables').click();
};
const values=rows=>rows.evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent)));
test('Select 70C-6 shared exact rows, reverse candidates, context guard and saved inputs offline',async({page,context})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width:360,height:800});
 await page.goto('/index.html');
 await expect(page.locator('#consumableCount')).toHaveText('42 matching charts');
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Existing spool note'}])));
 await open(page);
 await page.locator('#industrialThickness').selectOption('3/8 in');
 await context.setOffline(true);
 expect((await page.reload()).fromServiceWorker()).toBe(true);
 await open(page);
 await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
 await query(page).fill('Select E70C-6M-H4 MCAW C25 DCEP flat');
 await expect(card(page)).toBeVisible();
 await expect(page.locator('#consumableResults details:visible')).toHaveCount(1);
 await card(page).locator('summary').click();
 await expect(rowIds(page)).toHaveCount(24);
 await expect(card(page)).toContainText('Two dated editions; 24 unique paired rows');
 await expect(card(page)).toContainText('40–50 CFM: conflicting units, held');
 await expect(card(page)).toContainText('actual page 2 test flow and transfer mode unknown');
 await expect(card(page)).toContainText('no overlap or calculated average');
 for(const [size,mm,first] of [['0.035','0.9','345'],['0.045','1.2','260'],['0.052','1.3','235'],['1/16','1.6','200'],['5/64','2','170'],['3/32','2.4','125']]){
   for(const term of [size+' in',mm+' mm',mm+'mm']){
    await query(page).fill('Select MCAW C25 '+term);
    await expect(rowIds(page)).toHaveCount(4);
    expect((await values(rowIds(page)))[0][1]).toBe(first);
   }
 }
 await query(page).fill('Select 75% Ar / 25% CO2 370 A');
 expect(await values(rowIds(page))).toEqual([['5/64 (2)','185','370','26','3/4–1'],['3/32 (2.4)','125','370','25','3/4–1']]);
 await query(page).fill('Select 185 IPM');
 expect(await values(rowIds(page))).toEqual([['5/64 (2)','185','370','26','3/4–1'],['3/32 (2.4)','185','450','29','1–1-1/4']]);
 await query(page).fill('Select 370 A 155 IPM');await expect(card(page)).toBeHidden();
 for(const term of ['C10','CO2','25% CO2','DCEN','vertical','pulse','spray','GMAW','1.2 in','0.045 mm','5/64 3/32','OtherBrand']){
   await query(page).fill('Select '+term);await expect(card(page)).toBeHidden();
 }
 await query(page).fill('Select 5/64');await expect(rowIds(page)).toHaveCount(4);
 await page.locator('#industrialMaterial').selectOption('Carbon steel');
 await page.locator('#industrialProcess').selectOption('MCAW');
 await page.locator('#indWire').selectOption('E70C-6M-H4 5/64 in · Select 70C-6');
 await page.locator('#indGas').selectOption('75% Ar / 25% CO2');
 await page.locator('#indPol').selectOption('DCEP');
 await page.locator('#indPos').selectOption('Flat');
 await page.locator('#indCTWD').selectOption('7/8 in');
 await page.locator('#indTableUse').evaluate(e=>e.closest('details').open=true);
 await page.locator('#indTableUse').selectOption('reference');
 await page.locator('#indTableFlow').fill('45');
 const result=page.locator('#recResult');
 const run=()=>page.locator('#weldSettingsCard button.calcAction').click();
 await run();
 expect(await values(result.locator('tbody tr'))).toEqual([['5/64 (2)','170','350','25','3/4–1'],['5/64 (2)','185','370','26','3/4–1']]);
 await page.locator('#indCTWD').selectOption('1 in');await run();
 await expect(result.locator('tbody tr')).toHaveCount(4);
 await page.locator('#indWire').selectOption('E70C-6M-H4 3/32 in · Select 70C-6');await page.locator('#indCTWD').selectOption('7/8 in');await run();
 expect(await values(result.locator('tbody tr'))).toEqual([['3/32 (2.4)','125','370','25','3/4–1'],['3/32 (2.4)','140','390','26','3/4–1']]);
 await page.locator('#indWire').selectOption('E70C-6M-H4 0.045 in · Select 70C-6');await page.locator('#indCTWD').selectOption('5/8 in');await run();
 await expect(result.locator('tbody tr')).toHaveCount(4);
 for(const [field,bad,good] of [['indCTWD','7/8 in','5/8 in'],['indCTWD','','5/8 in'],['indGas','90% Ar / 10% CO2','75% Ar / 25% CO2'],['indPol','DCEN','DCEP'],['indPos','Overhead','Flat'],['indTableUse','pulse','reference'],['indTableFlow','50.01','45'],['indTableFlow','','45']]){
   const input=page.locator('#'+field);
   if(field==='indTableFlow')await input.fill(bad);else await input.selectOption(bad);
   await run();await expect(result.locator('tbody tr')).toHaveCount(0);
   if(field==='indTableFlow')await input.fill(good);else await input.selectOption(good);
 }
 await run();await expect(result.locator('tbody tr')).toHaveCount(4);
 await expect(result.locator('[data-published-paired]')).toHaveCount(1);
 await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
 await expect(page.locator('#indTableFlow')).toHaveValue('45');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual([{text:'Existing spool note'}]);
 expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
});
for(const bad of ['point','source','gas','mode','flow','historical']){
 test('Select reviewed-row gate rejects '+bad,async({page})=>{
  await page.route('**/knowledge/settings.json',async route=>{
   const response=await route.fetch(),doc=await response.json(),r=doc.records.find(x=>x.id===id);
   if(bad==='point')r.operatingPoints[17].voltageV=99;
   if(bad==='source')r.sourceIdentity.primary.sha256='unverified';
   if(bad==='gas')r.gas.argonPercent=90;
   if(bad==='mode')r.transferMode='pulse';
   if(bad==='flow')r.gas.flowCfh.max=99;
   if(bad==='historical')r.editionAndReverseReview20261228.gasFlowUnitConflict.commonOverlap=[40,50];
   await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('41 matching charts');
  await open(page); await query(page).fill('Select 70C-6');
  await expect(card(page)).toHaveCount(0);
 });
}
test('Select legacy saved chart identities stay usable as exact reference; no inferred duty or inter-row result',async({page,context})=>{
 await page.goto('/index.html');
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();
 await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
 await page.locator('#tabs [data-tab="welding"]').click();
 await page.locator('#dutyCard').evaluate(e=>e.open=true);
 await page.locator('#dutyMode').selectOption('wire');
 await page.locator('#dutyWire').selectOption('s70Short');
 await page.locator('#dutyV').fill('26');await page.locator('#dutyA').fill('305');
 await expect(page.locator('#dutyResult')).toContainText('about 220 A');
 await expect(page.locator('#dutyResult')).toContainText('not a measured machine load');
 await expect(page.locator('#dutyResult')).not.toContainText('Estimated weld time');
 await page.locator('#dutyA').fill('280');
 await expect(page.locator('#dutyResult')).toContainText('interpolation held');
 await expect(page.locator('#dutyResult')).not.toContainText('Estimated weld time');
});
