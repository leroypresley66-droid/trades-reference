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
for(const mutation of ['source','catalogRow','duplicatePublication','polarity','nominal','average','position','unknown']){
  test('Tech-Rod index holds changed '+mutation+' evidence',async({page})=>{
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
  });
}
