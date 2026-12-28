const {test,expect}=require('@playwright/test');
const ids=['lincoln-techrod-308-308l-16-smaw-202508','lincoln-techrod-316-316l-16-smaw-202508'];
const data=[
  ['3/32','.09375','2.4','40–70',80,140],
  ['1/8','.125','3.2','60–100',120,200],
  ['5/32','.15625','4','90–140',180,280],
  ['3/16','.1875','4.8','120–185',240,370],
];
async function openIndex(page) {
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  const card=page.locator('#weldSettingsCard');
  if(!await card.evaluate(e=>e.open))await card.locator('summary').first().click();
  await page.locator('#browseConsumables').click();
}
test('Tech-Rod offline current ranges match one product, nominal size and polarity; preserve Settings and notes',async({page,context})=>{
  test.setTimeout(180000);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('52 matching charts');
  const notes=[{text:'Existing stainless work note'}];
  await page.evaluate(n=>localStorage.setItem('notes',JSON.stringify(n)),notes);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await openIndex(page);
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await context.setOffline(true);
  await page.reload();await openIndex(page);
  const query=page.locator('#consumableQuery'),result=page.locator('#consumableResults details:visible');
  for(const [i,grade] of ['308','316'].entries()){
    const card=page.locator('[data-record-id="'+ids[i]+'"]');
    for(const [size,decimal,mm,amps,low,high] of data){
      for(const polarity of ['DCEP','AC']){
        for(const measure of [size,decimal+'in',mm+' mm']){
          await query.fill('Lincoln E'+grade+'L-16 SMAW '+measure+' '+polarity+' vertical up no gas');
          await expect(result).toHaveCount(1);await expect(card).toBeVisible();
          if(!await card.evaluate(el=>el.open))await card.locator('summary').click();
          const row=card.locator('tbody tr:visible');
          await expect(row).toHaveCount(1);
          const rowText=await row.innerText();
          for(const evidence of [size+' in',polarity,amps+' A · 2 publications','Low: '+low+'/2; high: '+high+'/2','Common overlap '+amps+' A'])expect(rowText).toContain(evidence);
        }
      }
    }
    await expect(card.locator('a')).toHaveCount(2);
    await expect(card.locator('a').first()).toHaveAttribute('href', i===0?/47ad80ca660543058a6387ee6d0d866e/:/10c7170642a84b5daf9dbefb844754c0/);
    await expect(card.locator('a').last()).toHaveAttribute('href',i===0?/#page=257$/ :/#page=266$/);
    await expect(card).toContainText('Vertical-down excluded');
    expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
    for(const bad of ['1/8 5/32','1/8 32','1/8mm','3.175mm','3.2in','1/8 DCEN','1/8 vertical-down','1/8 vertical down','1/8 vertical','1/8 C25','1/8 GTAW','1/8 pulse','1/8 AC DCEP','1/8 4mm']){
      await query.fill('E'+grade+'L-16 '+bad);
      await expect(card).toBeHidden();
    }
    await query.fill('E'+grade+'-16 5/32');
    await expect(card).toBeVisible();await expect(card.locator('tbody tr:visible')).toHaveCount(2);
    await query.fill('Tech-Rod '+grade);await expect(card).toBeVisible();await expect(card.locator('tbody tr:visible')).toHaveCount(8);
  }
  await query.fill('Tech-Rod SMAW 1/8 DCEP flat no gas');
  await expect(result).toHaveCount(2); // two products, not a pooled publication average.
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await page.reload();
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
});
async function openSettings(page,grade='316') {
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(el=>el.open=true);
  const material=grade==='308'?'304':'316';
  for(const [key,value] of [['industrialProcess','SMAW'],['industrialMaterial','Stainless steel '+material+'/'+material+'L'],
      ['industrialThickness','3/8 in'],['indWire','E'+grade+'L-16 1/8 in'],['indGas','None'],
      ['indPol','DCEP'],['indPos','Flat'],['indCTWD','']])await page.locator('#'+key).selectOption(value);
  await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  await page.locator('#indTableUse').selectOption('reference');
  await page.locator('#indTableFlow').fill('');
}
const calculate=page=>page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();
test('Tech-Rod Settings uses both exact index publications offline, rejects mismatches and retains saved work',async({page,context})=>{
  test.setTimeout(180000);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('52 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Existing stainless spool note'}];await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await context.setOffline(true);await page.reload();
  await expect(page.locator('#consumableCount')).toHaveText('52 matching charts');
  const out=page.locator('#recResult');
  for(const [i,grade] of ['308','316'].entries()){
    await openSettings(page,grade);
    const otherGrade=i===0?'316':'308';
    await expect(page.locator('#indWire option[value^="E'+otherGrade+'L-16"]')).toHaveCount(0);
    const card=page.locator('[data-record-id="'+ids[i]+'"]');
    const links=await card.locator('a').evaluateAll(as=>as.map(a=>a.href));
    await page.locator('#indPos').selectOption('Vertical uphill');
    for(const [size,,mm,amps,low,high] of data){
      const key='E'+grade+'L-16 '+size+' in';
      await page.locator('#indWire').selectOption(key);
      await expect(page.locator('#indWire option:checked')).toHaveText(key+' · Lincoln Tech-Rod '+grade+'/'+grade+'L-16');
      for(const polarity of ['DCEP','AC']){
        await page.locator('#indPol').selectOption(polarity);
        await calculate(page);
        const content=await out.innerText(), ends=amps.split('–');
        for(const evidence of [
          'Tech-Rod '+grade+'/'+grade+'L-16',size+' in · '+mm+' mm nominal · '+polarity,
          'Vertical uphill','Calculated average '+amps+' A · 2 publications',
          'Lower endpoints: ('+ends[0]+' + '+ends[0]+') = '+low+'; '+low+' / 2 = '+ends[0]+' A',
          'Upper endpoints: ('+ends[1]+' + '+ends[1]+') = '+high+'; '+high+' / 2 = '+ends[1]+' A',
          'Common overlap '+amps+' A','08/25','10/23','no automatic setup or WPS transfer'
        ]) expect(content).toContain(evidence);
        const indexRow=card.locator('tbody tr[data-nominal-in="'+({'3/32':.09375,'1/8':.125,'5/32':.15625,'3/16':.1875}[size])+'"][data-polarity="'+polarity+'"]');
        expect(await indexRow.textContent()).toContain(amps+' A · 2 publications');
        expect(await out.locator('a').evaluateAll(as=>as.map(a=>a.href))).toEqual(links);
        await expect(out.locator('table')).toHaveCount(0);
        expect(await out.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      }
    }
  }
  for(const position of ['Flat','Horizontal','Overhead']){
    await page.locator('#indPos').selectOption(position);await calculate(page);
    await expect(out).toContainText('Calculated average 120–185 A');
  }
  for(const [key,bad,valid] of [['indPol','DCEN','AC'],['indGas','100% Argon','None'],
      ['indPos','Vertical','Overhead'],['indPos','Pipe / other','Overhead'],['indCTWD','1/2 in',''],
      ['indTableUse','pulse','reference'],['indTableUse','short','reference'],['indTableUse','','reference']]){
    await page.locator('#'+key).selectOption(bad);await expect(out).toBeEmpty();await calculate(page);
    await expect(out).not.toContainText('Calculated average');await expect(out.locator('a,table')).toHaveCount(0);
    await page.locator('#'+key).selectOption(valid);
  }
  await page.locator('#indTableFlow').fill('40');await calculate(page);await expect(out).not.toContainText('Calculated average');
  await page.locator('#indTableFlow').fill('');await calculate(page);
  await page.evaluate(()=>{pgData.Root={amps:'123',basis:'Prior approved pass'};pgActive='Root';pgImport();});
  expect(await page.evaluate(()=>pgData.Root)).toEqual({amps:'123',basis:'Prior approved pass'});
  await expect(page.locator('#pg_status')).toContainText('Existing pass retained');
  await page.reload();
  await expect(page.locator('#consumableCount')).toHaveText('52 matching charts');
  for(const [key,value] of [['indWire','E316L-16 3/16 in'],['indPol','AC'],['indPos','Overhead'],['industrialThickness','3/8 in'],['indTableUse','reference']])
    await expect(page.locator('#'+key)).toHaveValue(value);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(el=>el.open=true);
  await calculate(page);await expect(out).toContainText('Calculated average 120–185 A · 2 publications');
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
});
for(const mutation of ['source','catalogRow','duplicatePublication','polarity','nominal','average','position','unknown']){
  test('Tech-Rod index and Settings hold changed '+mutation+' evidence',async({page})=>{
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch(), doc=await response.json();
      const rec=doc.records.find(r=>r.id===ids[1]),e=rec.indexRangeEvidence;
      if(mutation==='source')e.sourceSets[0].sourceUrl='https://example.com/unknown.pdf';
      if(mutation==='catalogRow')e.sourceSets[1].ranges[2].minA=61;
      if(mutation==='duplicatePublication')e.sourceSets[1].publicationKey=e.sourceSets[0].publicationKey;
      if(mutation==='polarity')e.sourceSets[1].ranges[2].polarity='DCEN';
      if(mutation==='nominal')e.sourceSets[1].ranges[2].nominalDiameterMm=3.175;
      if(mutation==='average')e.calculatedRanges[2].meanMinA=61;
      if(mutation==='position')e.positions.push('Vertical-down');
      if(mutation==='unknown')e.unknownFields.travelSpeed=12;
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');
    await expect(page.locator('#consumableCount')).toHaveText('51 matching charts');
    await openIndex(page);
    await page.locator('#consumableQuery').fill('E316L-16 1/8 DCEP');
    await expect(page.locator('[data-record-id="'+ids[1]+'"]')).toHaveCount(0);
    await page.locator('#consumableQuery').fill('E308L-16 1/8 DCEP');
    await expect(page.locator('[data-record-id="'+ids[0]+'"]')).toBeVisible();
    await openSettings(page,'316');await calculate(page);
    await expect(page.locator('#recResult')).toContainText('reference unavailable');
    await expect(page.locator('#recResult').locator('a,table')).toHaveCount(0);
    await openSettings(page,'308');await calculate(page);
    await expect(page.locator('#recResult')).toContainText('Calculated average 60–100 A · 2 publications');
  });
}
