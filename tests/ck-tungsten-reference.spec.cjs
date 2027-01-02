const {test,expect}=require('@playwright/test');
const id='ck-form116-202312-332-ac-tungsten-balance';
async function openSettings(page) {
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  const settings=page.locator('#weldSettingsCard');
  if(!await settings.evaluate(el=>el.open))await settings.locator('summary').first().click();
  await page.locator('#browseCkTungsten').click();
}
const cardOf=page=>page.locator('[data-record-id="'+id+'"]');
const field=(page,k)=>cardOf(page).locator('[data-ck-field="'+k+'"]');
const result=page=>cardOf(page).locator('[data-ck-result]');
const base={manufacturer:'CK Worldwide',source:'form116',process:'GTAW',family:'ceriated',size:'3/32',cup:'8',gas:'Argon',polarity:'DCEN',waveform:'Not applicable (DCEN)',unit:'A'};
async function select(page,values){for(const [key,val] of Object.entries(values))await field(page,key).selectOption(val);}
test('CK exact condition reference in Settings and index: offline current boundaries, source rows and saved records',async({page,context})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:360,height:800});await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('64 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Existing saved tungsten job note'}];await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await context.setOffline(true);await page.reload();await openSettings(page);
  const card=cardOf(page),q=page.locator('#consumableQuery');
  await expect(card).toBeVisible();await expect(card.locator('tbody tr:visible')).toHaveCount(5);
  await expect(card).toContainText('No metric-only selection');await expect(card).toContainText('not a second current publication');
  await expect(card.locator('a').first()).toHaveAttribute('href',/CKWW_Form_116_2023_Update_WEB.pdf#page=8$/);
  await expect(card.locator('a').nth(1)).toHaveAttribute('href',/Form3010_CKW_SolutionsGuide_2026_Update.pdf#page=22$/);
  for(const [terms,n] of [['CK GTAW 3/32 in Argon #8 cup',5],['CK tungsten AC',4],['CK EWCe-2 DCEN',1],['CK EWZr-8 AC 70% penetration',1],['CK T3327GC2 50/50 balanced',1]]){
    await q.fill(terms);await expect(card).toBeVisible();await expect(card.locator('tbody tr:visible')).toHaveCount(n);
  }
  for(const bad of ['2.3 mm','2.4mm','2.38125 mm','1/8 in','DCEP','GMAW','SAW','helium','lanthanated','dial 70','70','EWZr-8 DCEN','C25','flat','#6','EWCe-2 EWZr-8']){
    await q.fill('CK '+bad);await expect(card).toBeHidden();
  }
  await q.fill('CK tungsten');await expect(card).toBeVisible();
  const before=await page.evaluate(()=>Object.fromEntries(['industrialProcess','indWire','indGas','indPol','industrialMaterial','industrialThickness','wamp','wvolt'].map(k=>[k,document.getElementById(k).value])));
  await expect(result(page)).toHaveAttribute('data-status','unmatched');
  await select(page,base);await field(page,'current').fill('200');
  await expect(result(page)).toHaveAttribute('data-status','inside-reference');
  await expect(result(page)).toHaveAttribute('data-source-row-id',id.replace('ac-tungsten-balance','dcen-ceriated'));
  const cases=[['AC','ceriated','70% penetration',140,235],['AC','ceriated','50/50 balanced',100,180],['AC','zirconiated','70% penetration',100,160],['AC','zirconiated','50/50 balanced',60,130],['DCEN','ceriated','Not applicable (DCEN)',150,250]];
  for(const [polarity,family,waveform,low,high] of cases){
    await select(page,{polarity,family,waveform,unit:'A'});
    for(const [v,status] of [[low-1,'outside-reference'],[low,'inside-reference'],[high,'inside-reference'],[high+1,'outside-reference']]){
      await field(page,'current').fill(String(v));await expect(result(page)).toHaveAttribute('data-status',status);await expect(result(page)).toContainText(low+'–'+high+' A');
    }
  }
  await select(page,{...base,unit:'kA'});
  for(const [v,status] of [['0.15','inside-reference'],['.25','inside-reference'],['0.2500000000000000001','outside-reference'],['0.1499999999999999999','outside-reference'],['0.2','inside-reference'],['-1','invalid-current'],['Infinity','invalid-current'],['','invalid-current'],['1e-1','invalid-current']]){
    await field(page,'current').fill(v);await expect(result(page)).toHaveAttribute('data-status',status);
  }
  await field(page,'current').fill('0.2');
  for(const [key,v] of [['manufacturer','Other'],['source','form3010'],['source',''],['process','GMAW'],['process','SAW'],['process',''],['family','zirconiated'],['size','1/8'],['size','2.3mm'],['size','2.4mm'],['cup','6'],['cup',''],['gas','Helium'],['gas',''],['polarity','DCEP'],['polarity',''],['waveform','dial70'],['waveform','50/50 balanced']]){
    await field(page,key).selectOption(v);await expect(result(page)).toHaveAttribute('data-status','unmatched');await expect(result(page)).not.toHaveAttribute('data-source-row-id',/.+/);await expect(field(page,'current')).toHaveValue('0.2');
    await field(page,key).selectOption(base[key]);await expect(result(page)).toHaveAttribute('data-status','inside-reference');
  }
  await field(page,'unit').selectOption('Other');await expect(result(page)).toHaveAttribute('data-status','invalid-current');
  await expect(page.locator('#indWire option').filter({hasText:'CK Worldwide'})).toHaveCount(0);
  expect(await page.evaluate(()=>Object.fromEntries(['industrialProcess','indWire','indGas','indPol','industrialMaterial','industrialThickness','wamp','wvolt'].map(k=>[k,document.getElementById(k).value])))).toEqual(before);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
  await page.reload();await openSettings(page);await expect(card).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
});
for(const mutation of ['missing','duplicate','AC range','DCEN range','process binding','source','catalog identity','unknown lifted']){
  test('CK fails closed for '+mutation,async({page})=>{
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch();const doc=await response.json();const r=doc.records.find(r=>r.id===id);
      if(mutation==='missing')doc.records=doc.records.filter(r=>r.id!==id);
      if(mutation==='duplicate')doc.records.push(structuredClone(r));
      if(mutation==='AC range')r.operatingRanges[0].currentA[1]=236;
      if(mutation==='DCEN range')r.dcPolarityReview20261225.currentA[1]=251;
      if(mutation==='process binding')r.dcPolarityReview20261225.processBindingReview20261226.requiredMatch.process='GMAW';
      if(mutation==='source')r.sourceUrl='https://example.invalid/';
      if(mutation==='catalog identity')r.identification.products[0].aws='EWZr-8';
      if(mutation==='unknown lifted')r.dcPolarityReview20261225.dcepCurrentA=[10,30];
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');await expect(page.locator('#consumableCount')).toHaveText('63 matching charts');
    await openSettings(page);await expect(cardOf(page)).toHaveCount(0);
    await expect(page.locator('#consumableCount')).toContainText('No matching charts');
  });
}
