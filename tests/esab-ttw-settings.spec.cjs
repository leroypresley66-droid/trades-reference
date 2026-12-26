const {test,expect}=require('@playwright/test');
const filler='E71T-1 .035 in · ESAB Dual Shield 7100 Ultra';
async function open(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(c=>c.open=true);
  await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
}
async function choose(page){
  await open(page);
  for(const [id,value] of [['industrialProcess','FCAW-G'],['industrialMaterial','Carbon steel'],
    ['industrialThickness','3/8 in'],['indWire',filler],['indGas','75% Ar / 25% CO2'],['indPol','DCEP'],
    ['indCTWD',''],['indTableUse','reference']])
    await page.locator('#'+id).selectOption(value);
  await page.locator('#indTableFlow').fill('');
  await page.evaluate(()=>settingsRecords);
}
const calculate=page=>page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();
const bands=async page=>await page.locator('#recResult [data-ttw-band]').evaluateAll(rows=>rows.map(row=>Number(row.dataset.ttwBand)));

test('ESAB explicit TTW inch basis, metric provenance, independent ranges and offline record protection',async({page,context})=>{
  test.setTimeout(150000);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  const notes=[{text:'Retain existing welding job note'}];
  await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();await choose(page);
  const out=page.locator('#recResult'),ttw=page.locator('#indTtw'),unit=page.locator('#indTtwUnit');
  await expect(ttw).toBeVisible();await expect(unit).toHaveValue('in');
  // No automatic substitution of selected 3/8-in plate thickness.
  await calculate(page);await expect(out).toContainText('Enter a positive measured');expect(await bands(page)).toEqual([]);
  for(const [u,v,expected,printed] of [
    ['in','3/8',[1],'Band 1'],['in','1/2',[1,2],'Band 1 + Band 2'],
    ['in','9/16',[2],'Band 2'],['in','5/8',[2,3],'Band 2'],
    ['in','3/4',[3],'None'],['in','1/4',[],'None'],
    ['mm','9.5',[],'Band 1'],['mm','9.525',[1],'Band 1'],
    ['mm','12.7',[1,2],'Band 1 + Band 2'],['mm','15.875',[2,3],'Band 2'],
    ['mm','15.9',[3],'Band 2'],['mm','16',[3],'Band 2 + Band 3'],
    ['mm','19.05',[3],'None'],['mm','19.050001',[],'None']
  ]){
    // Exercise the same real calculator, change listeners and output in a batch without a series of slow viewport scrolls.
    const observed=await page.evaluate(({u,v})=>{
      const units=document.getElementById('indTtwUnit'),input=document.getElementById('indTtw'),out=document.getElementById('recResult');
      units.value=u;units.dispatchEvent(new Event('change',{bubbles:true}));
      input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));
      const cleared=out.textContent==='';
      calculateWeldSettings();
      return {cleared,bands:[...out.querySelectorAll('[data-ttw-band]')].map(row=>Number(row.dataset.ttwBand)),text:out.textContent};
    },{u,v});
    expect(observed.cleared).toBe(true);expect(observed.bands,u+' '+v).toEqual(expected);
    expect(observed.text).toContain('Printed metric-label comparison: '+printed+'.');
  }
  await unit.selectOption('in');await ttw.fill('5/8');await calculate(page);
  await expect(out.locator('tbody td')).toHaveText(['Band 2 · 1/2–5/8','12.7–16','145–165','24–27','440–550','Band 3 · 5/8–3/4','16–19','165–190','25–30','440–550']);
  await expect(out).toContainText('Unit labels differ; inch basis controls');
  expect(await out.locator('table').evaluate(t=>t.scrollWidth<=t.clientWidth+1)).toBe(true);
  await expect(out).toContainText('One publication');await expect(out).toContainText('not paired setpoints');
  await expect(out).toContainText('Position, joint, thickness, machine, gas flow, travel speed and measured current are unreported');
  await expect(out).not.toContainText('CTWD:');await expect(out.locator('[data-production-reference]')).toHaveCount(0);
  await expect(out.locator('a').first()).toHaveAttribute('href',/248001141.pdf#page=3$/);
  for(const [id,bad,valid] of [['indPol','DCEN','DCEP'],['indGas','100% CO2','75% Ar / 25% CO2'],
    ['indGas','80% Ar / 20% CO2','75% Ar / 25% CO2'],['indCTWD','1/2 in',''],
    ['indTableUse','pulse','reference'],['indTableUse','','reference']]){
    await page.locator('#'+id).selectOption(bad);await expect(out).toBeEmpty();await calculate(page);
    await expect(out.locator('table')).toHaveCount(0);await page.locator('#'+id).selectOption(valid);
  }
  await page.locator('#indTableFlow').fill('45');await calculate(page);await expect(out.locator('table')).toHaveCount(0);
  await page.locator('#indTableFlow').fill('');
  for(const bad of ['','bad','0','-1','1/0','1 1/8']){
    await ttw.fill(bad);await calculate(page);await expect(out.locator('table')).toHaveCount(0);
  }
  await unit.selectOption('mm');await ttw.fill('15.9');await calculate(page);
  await page.evaluate(()=>{pgData.Root={amps:'123',basis:'Prior pass retained'};pgActive='Root';pgImport();});
  expect(await page.evaluate(()=>pgData.Root)).toEqual({amps:'123',basis:'Prior pass retained'});
  await expect(page.locator('#pg_status')).toContainText('Existing pass retained');
  // Simulate leaving the completed field; preferences persist changes, as for existing inputs.
  await ttw.blur();await page.reload();await open(page);await page.evaluate(()=>settingsRecords);
  await expect(ttw).toHaveValue('15.9');await expect(unit).toHaveValue('mm');
  await expect(page.locator('#indWire')).toHaveValue(filler);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  await calculate(page);expect(await bands(page)).toEqual([3]);
  await page.locator('#industrialProcess').selectOption('SMAW');await expect(ttw).toBeHidden();
  await expect(page.locator('#indWire option').filter({hasText:filler})).toHaveCount(0);
});

for(const mutation of ['source','row','metric','decision','polarity','null-row'])test('ESAB rejects changed reviewed data: '+mutation,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch();const doc=await response.json();const r=doc.records.find(r=>r.id==='esab-ds7100ultra-035-gas-ranges-conflict');
    if(mutation==='source')r.integrationReview20261226T08.source.url='https://example.com/unreviewed.pdf';
    if(mutation==='row')r.publishedConflictRows[1].currentA[0]=146;
    if(mutation==='metric')r.ttwUnitBasisReview20261226.applicability.sourceMetricMm[1][1]='15.875';
    if(mutation==='decision')delete r.imperialReferenceConsumer20261226T12;
    if(mutation==='polarity')r.polarity='DCEN';
    if(mutation==='null-row')r.publishedConflictRows[0]=null;
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');await choose(page);await page.locator('#indTtw').fill('5/8');await calculate(page);
  await expect(page.locator('#recResult')).toContainText('reviewed ESAB TTW record is unavailable');
  await expect(page.locator('#recResult table')).toHaveCount(0);expect(errors).toEqual([]);
});
