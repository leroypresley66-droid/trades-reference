const {test,expect}=require('@playwright/test');
const id='select-arc-select71t-hyn-c25-20250117';
const card=p=>p.locator('#consumableResults [data-record-id="'+id+'"]');
const query=p=>p.locator('#consumableQuery');
const rows=p=>card(p).locator('tbody tr:visible');
const vals=rs=>rs.evaluateAll(xs=>xs.map(r=>[...r.cells].map(c=>c.textContent)));
async function open(p){
 await p.locator('#fieldNav [data-screen="toolDirectory"]').click();
 await p.locator('#tabs [data-tab="welding"]').click();
 await p.locator('#weldSettingsCard').evaluate(e=>e.open=true);
 await p.locator('#browseConsumables').click();
}
test('HYN exact FCAW-G cross-reference, position groups and saved inputs offline',async({page:p,context})=>{
 test.setTimeout(120000);
 await p.setViewportSize({width:360,height:800});
 await p.goto('/index.html'); await expect(p.locator('#consumableCount')).toHaveText('58 matching charts');
 await expect.poll(()=>p.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await p.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Existing spool note'}])));
 await open(p); await p.locator('#industrialThickness').selectOption('3/8 in');
 await context.setOffline(true);expect((await p.reload()).fromServiceWorker()).toBe(true);
 await open(p); await query(p).fill('Select 71T-HYN FCAW-G C25 DCEP');await card(p).locator('summary').click();
 await expect(rows(p)).toHaveCount(10);
 await expect(card(p)).toContainText('40–50 CFM (2400–3000 CFH)');
 await expect(card(p)).toContainText('vertical progression is unknown');
 await expect(card(p).locator('a').first()).toHaveAttribute('href',/1-17-2025_Select-Arc.pdf#page=2$/);
 await query(p).fill('71T-HYN E71T-9M-H8 1.2 mm C25 overhead');
 expect(await vals(rows(p))).toEqual([['0.045 (1.2)','200','145','22','1/2–5/8','All Positions'],['0.045 (1.2)','235','160','23','1/2–5/8','All Positions'],['0.045 (1.2)','300','185','25','1/2–5/8','All Positions']]);
 await query(p).fill('71T-HYN 200 IPM');await expect(rows(p)).toHaveCount(2);
 await query(p).fill('71T-HYN 200 IPM 175 A');await expect(rows(p)).toHaveCount(1);
 await query(p).fill('71T-HYN 200 IPM 160 A');await expect(card(p)).toBeHidden();
 for(const term of ['C10','CO2','25% CO2','DCEN','vertical uphill','pulse','MCAW','1.2 in','0.045 mm','0.045 0.052','OtherBrand']){
  await query(p).fill('71T-HYN '+term);await expect(card(p)).toBeHidden();
 }
 await query(p).fill('71T-HYN 0.052 in flat');await expect(rows(p)).toHaveCount(5);
 await p.locator('#industrialMaterial').selectOption('Carbon steel');await p.locator('#industrialProcess').selectOption('FCAW-G');
 await p.locator('#indWire').selectOption('E71T-1M-H8 0.045 in · Select 71T-HYN');
 await p.locator('#indGas').selectOption('75% Ar / 25% CO2');await p.locator('#indPol').selectOption('DCEP');
 await p.locator('#indPos').selectOption('Flat');await p.locator('#indCTWD').selectOption('5/8 in');
 await p.locator('#indTableUse').evaluate(e=>e.closest('details').open=true);
 await p.locator('#indTableUse').selectOption('reference');await p.locator('#indTableFlow').fill('45');
 const result=p.locator('#recResult');const run=()=>p.locator('#weldSettingsCard button.calcAction').click();
 await run();await expect(result.locator('tbody tr')).toHaveCount(5);
 expect((await vals(result.locator('tbody tr'))).map(x=>x.slice(1,4))).toEqual([['200','145','22'],['235','160','23'],['300','185','25'],['375','215','26'],['440','235','28']]);
 await p.locator('#indPos').selectOption('Overhead');await run();await expect(result.locator('tbody tr')).toHaveCount(3);
 await p.locator('#indCTWD').selectOption('3/4 in');await run();await expect(result.locator('tbody tr')).toHaveCount(0);
 await p.locator('#indWire').selectOption('E71T-1M-H8 0.052 in · Select 71T-HYN');
 await p.locator('#indPos').selectOption('Horizontal');await run();await expect(result.locator('tbody tr')).toHaveCount(5);
 for(const [field,bad,good] of [['indPos','Vertical uphill','Horizontal'],['indCTWD','','3/4 in'],['indGas','80% Ar / 20% CO2','75% Ar / 25% CO2'],['indPol','DCEN','DCEP'],['indTableUse','pulse','reference'],['indTableFlow','50.01','45'],['indTableFlow','','45']]){
  const input=p.locator('#'+field);if(field==='indTableFlow')await input.fill(bad);else await input.selectOption(bad);
  await run();await expect(result.locator('tbody tr')).toHaveCount(0);
  if(field==='indTableFlow')await input.fill(good);else await input.selectOption(good);
 }
 await run();await expect(result.locator('[data-published-paired]')).toHaveCount(1);await expect(result.locator('tbody tr')).toHaveCount(5);
 await expect(p.locator('#industrialThickness')).toHaveValue('3/8 in');await expect(p.locator('#indTableFlow')).toHaveValue('45');
 expect(await p.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual([{text:'Existing spool note'}]);
 expect(await p.evaluate(()=>navigator.onLine)).toBe(false);
});
for(const bad of ['position','tuple','source','flow','mode','historic','classification']){
 test('HYN rejects altered '+bad+' evidence',async({page:p})=>{
  await p.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(),doc=await response.json(),r=doc.records.find(x=>x.id===id);
    if(bad==='position')r.operatingPoints[3].positions=['All Positions'];
    if(bad==='tuple')r.operatingPoints[4].currentA=236;
    if(bad==='source')r.sourceIdentity.primary.sha256='unverified';
    if(bad==='flow')r.gas.flowCfh.max=60;
    if(bad==='mode')r.transferMode='pulse';
    if(bad==='historic')r.conflicts[0].historical.unit='CFH';
    if(bad==='classification')r.additionalPublishedClassifications=[];
    await route.fulfill({response,json:doc});
  });
  await p.goto('/index.html');await expect(p.locator('#consumableCount')).toHaveText('57 matching charts');
  await open(p);await query(p).fill('71T-HYN');await expect(card(p)).toHaveCount(0);
 });
}
