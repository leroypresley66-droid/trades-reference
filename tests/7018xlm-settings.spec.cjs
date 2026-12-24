const {test,expect}=require('@playwright/test');
const id='hobart-7018xlm-e7018-1-h4r-smaw-20250915';
const filler='E7018-1 1/8 in · Hobart 7018 XLM';
async function open(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(c=>c.open=true);
}
async function choose(page){
  await open(page);
  for(const [id,value] of [['industrialProcess','SMAW'],['industrialMaterial','Carbon steel'],
    ['industrialThickness','3/8 in'],['indWire',filler],['indGas','None'],['indPol','DCEP'],['indPos','Flat'],['indCTWD','']])
    await page.locator('#'+id).selectOption(value);
  await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  await page.locator('#indTableUse').selectOption('reference');
  await page.locator('#indTableFlow').fill('');
}
const calculate=page=>page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();

test('7018 XLM exact publication averages work offline without changing saved inputs or passes',async({page,context})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:360,height:800});await page.goto('/index.html');
  const notes=[{text:'Retain existing XLM job note'}];
  await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();await choose(page);await calculate(page);
  const out=page.locator('#recResult');
  await expect(out).toContainText('Calculated average 90–160 A · 2 publications');
  await expect(out).toContainText('Common overlap 90–160 A');
  await expect(out).toContainText('Lower endpoints: (90 + 90) = 180; 180 / 2 = 90 A');
  await expect(out).toContainText('Upper endpoints: (160 + 160) = 320; 320 / 2 = 160 A');
  await expect(out).toContainText('250915');await expect(out).toContainText('REV 12/25');
  await expect(out).toContainText('15%');await expect(out).toContainText('does not change these range endpoints');
  await expect(out).not.toContainText('CTWD:');await expect(out.locator('table')).toHaveCount(0);
  await expect(out.locator('a')).toHaveCount(2);
  await expect(out.locator('a').nth(0)).toHaveAttribute('href',/7018XLM.pdf\?v=1719107517#page=2$/);
  await expect(out.locator('a').nth(1)).toHaveAttribute('href',/Catalog_2025_-_FINAL_Web_Use_2.pdf#page=66$/);
  for(const [size,range] of [['3/32','70–110'],['1/8','90–160'],['5/32','110–230'],['3/16','190–300']]){
    await page.locator('#indWire').selectOption('E7018-1 '+size+' in · Hobart 7018 XLM');
    for(const polarity of ['DCEP','AC']){
      await page.locator('#indPol').selectOption(polarity);await calculate(page);
      await expect(out).toContainText('Calculated average '+range+' A · 2 publications');
      await expect(out).toContainText('Common overlap '+range+' A');
      await expect(out).toContainText('· '+polarity);
    }
  }
  await page.locator('#indWire').selectOption(filler);await page.locator('#indPol').selectOption('DCEP');
  for(const position of ['Horizontal','Vertical uphill','Overhead']){
    await page.locator('#indPos').selectOption(position);await calculate(page);
    await expect(out).toContainText('Calculated average 90–160 A');
    await expect(out).toContainText('General current ranges only, not position-specific settings');
  }
  await page.locator('#indPos').selectOption('Flat');
  for(const [id,bad,valid] of [['indPol','DCEN','DCEP'],['indGas','100% Argon','None'],
    ['indPos','Vertical','Flat'],['indPos','Pipe / other','Flat'],['indCTWD','1/2 in',''],
    ['indTableUse','pulse','reference'],['indTableUse','','reference']]){
    await page.locator('#'+id).selectOption(bad);await expect(out).toBeEmpty();await calculate(page);
    await expect(out).not.toContainText('Calculated average');await page.locator('#'+id).selectOption(valid);
  }
  await page.locator('#indTableFlow').fill('40');await calculate(page);await expect(out).not.toContainText('Calculated average');
  await page.locator('#indTableFlow').fill('');await calculate(page);
  await page.locator('#indWire').evaluate(el=>el.add(new Option('E7018-1 9/64 in · Hobart 7018 XLM')));
  await page.locator('#indWire').selectOption('E7018-1 9/64 in · Hobart 7018 XLM');await calculate(page);
  await expect(out).not.toContainText('Calculated average');await page.locator('#indWire').selectOption(filler);
  for(const [id,bad,valid] of [['industrialProcess','GTAW','SMAW'],['industrialMaterial','Low alloy steel','Carbon steel']]){
    await page.locator('#'+id).selectOption(bad);
    // Keep the prior exact product to verify that an unsupported context cannot reuse its result.
    await page.locator('#indWire').evaluate((el,value)=>{el.add(new Option(value));el.value=value;},filler);
    await calculate(page);await expect(out).not.toContainText('Calculated average');
    await page.locator('#'+id).selectOption(valid);await page.locator('#indWire').selectOption(filler);
  }
  await page.locator('#indGas').selectOption('None');await page.locator('#indPol').selectOption('DCEP');await calculate(page);
  await page.evaluate(()=>{pgData.Root={amps:'123',basis:'Prior approved pass retained'};pgActive='Root';pgImport();});
  expect(await page.evaluate(()=>pgData.Root)).toEqual({amps:'123',basis:'Prior approved pass retained'});
  await expect(page.locator('#pg_status')).toContainText('Existing pass retained');
  await page.reload();
  for(const [id,value] of [['indWire',filler],['indPol','DCEP'],['industrialThickness','3/8 in'],['indTableUse','reference']])
    await expect(page.locator('#'+id)).toHaveValue(value);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  await open(page);await calculate(page);await expect(out).toContainText('Calculated average 90–160 A');
});

for(const mutation of ['source','endpoint','classification','position','polarity','conditions','mean','publication','null-row'])
test('7018 XLM holds altered or incomplete evidence: '+mutation,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch();const doc=await response.json();const r=doc.records.find(r=>r.id===id);
    if(mutation==='source')r.publishedRangeSets[1].sourceUrl='https://example.com/unreviewed.pdf';
    if(mutation==='endpoint')r.publishedRangeSets[1].ranges[1].maxA=165;
    if(mutation==='classification')r.classification='E7018 H8';
    if(mutation==='position')r.positions.push('Vertical-down');
    if(mutation==='polarity')r.publishedRangeSets[1].ranges[1].polarities=['DCEP','AC','DCEN'];
    if(mutation==='conditions')r.calculatedReference.conditions='Equipment-specific ranges with unknown settings';
    if(mutation==='mean')r.calculatedReference.ranges[1].meanMinA=91;
    if(mutation==='publication')r.publishedRangeSets.push(structuredClone(r.publishedRangeSets[0]));
    if(mutation==='null-row')r.publishedRangeSets[1].ranges[0]=null;
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');await choose(page);await calculate(page);
  await expect(page.locator('#recResult')).toContainText('publications or exact size are unavailable');
  await expect(page.locator('#recResult')).not.toContainText('Calculated average');
  expect(errors).toEqual([]);
});
