const {test,expect}=require('@playwright/test');
const {records}=require('../knowledge/settings.json');
const id='kobelco-us29-af490e-4mm-two-run-kwt2014v17n2';
const record=records.find(r=>r.id===id);
const query=page=>page.locator('#consumableQuery');
const indexCard=page=>page.locator('#consumableResults [data-record-id="'+id+'"]');
const heatCard=page=>page.locator('#sawDocumentaryPairExamples [data-record-id="'+id+'"]');
async function browse(page){
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=welding]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
}

test('KOBELCO SAW exact pair and two distinct runs, same offline index and manual energy reference',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('64 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Existing spool 14 3/8 in'}])));
  const saved=()=>page.evaluate(()=>Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k=>[k,localStorage.getItem(k)])));
  const before=await saved();
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await browse(page);
  await page.locator('#industrialThickness').selectOption('3/8 in');
  const filler=await page.locator('#indWire').inputValue();
  const card=indexCard(page);
  for(const term of ['KOBELCO SAW US-29 AF-490E 4 mm DCEP flat','F7A2-EM12K 4.0mm','F6P4-EM12K US-29','EM12K AF-490E DCEP']){
    await query(page).fill(term);await expect(card).toBeVisible();
  }
  await card.locator('summary').click();
  await expect(card).toContainText('16 mm maximum shown, actual coupon thickness unknown');
  await expect(card).toContainText('30 mm electrode extension (not CTWD)');
  await expect(card).toContainText('not range endpoints');
  await expect(card).toContainText('Flux redrying conflict — held');
  await expect(card).toContainText('300–350 °C / 1–2 h versus undated handbook 200–300 °C / 1 h');
  await expect(card).toContainText('No automatic settings, averaging, interpolation');
  await expect(card.locator('input,select,button')).toHaveCount(0);
  for(const [i,expected] of [[0,['750 A / 32 V','60 cm/min','23.622047 in/min','2.400000 kJ/mm','60.960000 kJ/in']],[1,['700 A / 32 V','55 cm/min','21.653543 in/min','2.443636 kJ/mm','62.068364 kJ/in']]]){
    const row=card.locator('[data-source-row-id="'+record.operatingPoints[i].id+'"]');
    for(const value of expected)await expect(row).toContainText(value);
  }
  expect(await card.locator('a').evaluateAll(a=>a.map(x=>x.href))).toEqual([...record.publicationEvidence.map(r=>r.sourceUrl),record.sourceConflict.sources[0].url]);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  for(const term of ['US-29 AF-490AS','US-36 AF-490E','US-29 4.8mm','US-29 5/32 in','US-29 4 mm 4.8 mm','US-29 DCEN','US-29 AC','US-29 1G','US-29 overhead','US-29 C25','US-29 F7A2-EH11K']){
    await query(page).fill(term);await expect(card).toBeHidden();
  }
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await expect(page.locator('#indWire')).toHaveValue(filler);
  const heat=page.locator('#heatResult').locator('xpath=ancestor::details[1]');
  await heat.locator(':scope > summary').click();
  const run=async(v,a,s,e)=>{for(const [k,x] of Object.entries({v,a,s,e}))await page.locator('#'+k).fill(String(x));await page.locator('button[onclick="heat()"]').click();};
  await run(25,200,10,1);
  const inputs=async()=>Promise.all(['v','a','s','e'].map(k=>page.locator('#'+k).inputValue()));
  const prior=await inputs();
  await heatCard(page).locator('summary').click();
  expect(await inputs()).toEqual(prior);
  await expect(page.locator('#heatResult')).toHaveText('30.000');
  expect(await heatCard(page).locator('table').textContent()).toEqual(await card.locator('table').textContent());
  for(const [i,expected] of [[0,'60.960'],[1,'62.068']]){
    const row=record.operatingPoints[i];
    await expect(heatCard(page).locator('[data-source-row-id="'+row.id+'"]')).toContainText(row.calculated.grossArcEnergyKjIn.toFixed(6)+' kJ/in');
    await run(row.nominalVoltageV,row.nominalCurrentA,row.calculated.travelInMin,1);
    await expect(page.locator('#heatResult')).toHaveText(expected);
  }
  await run(32,700,0,1);await expect(page.locator('#heatResult')).toContainText('positive');
  expect(await saved()).toEqual(before);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
});

for(const mutation of ['source','diameter','flux','polarity','tuple','ctwd','calculation','conflict','extraRow']){
  test('KOBELCO documentary reference fails closed: '+mutation,async({page})=>{
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch(), doc=await response.json(), r=doc.records.find(x=>x.id===id);
      if(mutation==='source')r.publicationEvidence[0].edition='unknown';
      if(mutation==='diameter')r.consumable.diameterMmNominal=4.8;
      if(mutation==='flux')r.consumable.flux='AF-490AS';
      if(mutation==='polarity')r.consumable.polarity='DCEN';
      if(mutation==='tuple')r.operatingPoints[1].travelCmMin=60;
      if(mutation==='ctwd')r.operatingPoints[0].ctwdMm=30;
      if(mutation==='calculation')r.operatingPoints[0].calculated.grossArcEnergyKjIn=60;
      if(mutation==='conflict')r.sourceConflict.status='resolved';
      if(mutation==='extraRow')r.operatingPoints.push({...r.operatingPoints[0],run:3});
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');
    await expect(page.locator('#consumableCount')).toHaveText('63 matching charts');
    await browse(page);
    await query(page).fill('US-29 AF-490E');
    await expect(indexCard(page)).toHaveCount(0);
    await expect(heatCard(page)).toHaveCount(0);
  });
}
