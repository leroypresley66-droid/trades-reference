const {test,expect}=require('@playwright/test');
const ids=['esab-ds7100ultra-2016-045-gas-ranges','esab-ds7100ultra-2016-1over16-gas-ranges'];
const base='ESAB Dual Shield 7100 Ultra';
const expected=[
  [
    [['135–205','23–26'],['205–230','25–27'],['230–265','26–30']],
    [['130–200','22–26'],['200–225','24–27'],['225–265','27–29']]
  ],
  [
    [['165–270','25–28'],['270–345','27–30'],['345–415','28–32']],
    [['185–285','24–28'],['285–340','27–30'],['340–400','28–32']]
  ]
];
const wfs=[['150–260 / 381–660','260–380 / 660–965','380–520 / 965–1321'],['110–200 / 279–508','200–300 / 508–762','300–420 / 762–1067']];
const ttw=[['3/8–1/2 / 9.5–12.7','1/2–3/4 / 12.7–19','3/4–1 / 19–25.4'],['5/8–3/4 / 16–19','3/4–1 / 19–25.4','1–1.25 / 25.4–31.75']];
const card=(page,i)=>page.locator('#consumableResults > details[data-record-id="'+ids[i]+'"]');
async function browse(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(c=>c.open=true);
  await page.locator('#browseConsumables').click();
}
test('ESAB separate size/gas intervals, exact source, offline, no automatic selection',async({page,context})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:360,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('64 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Synthetic preserved job note'}];await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await browse(page);
  for(const [field,val] of [['industrialProcess','FCAW-G'],['industrialMaterial','Carbon steel'],['industrialThickness','3/8 in']])
    await page.locator('#'+field).selectOption(val);
  const opts=await page.locator('#indWire option').evaluateAll(xs=>xs.map(x=>x.textContent).filter(s=>s.includes('Dual Shield 7100')));
  expect(opts).toEqual(['E71T-1 .035 in · ESAB Dual Shield 7100 Ultra']);
  await page.locator('#indWire').selectOption(opts[0]);
  await page.locator('#indGas').selectOption('75% Ar / 25% CO2');
  await page.locator('#indPol').selectOption('DCEP');
  await context.setOffline(true);await page.reload();await browse(page);
  const query=page.locator('#consumableQuery');
  for(const [i,size] of ['.045','1/16'].entries()){
    await query.fill(base+' '+size);
    const c=card(page,i); await expect(c).toBeVisible();await expect(card(page,1-i)).toBeHidden();
    await c.locator('summary').click();
    await expect(c.locator('section:visible')).toHaveCount(2);
    for(const [j,gas] of ['CO2','C25'].entries()){
      await query.fill(base+' '+size+' '+gas+' DCEP');
      await expect(c.locator('section:visible')).toHaveCount(1);
      const section=c.locator('section:visible');
      const rows=await section.locator('tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.cells].map(td=>td.textContent)));
      expect(rows).toEqual(expected[i][j].map((v,k)=>[String(k+1),...v,wfs[i][k],ttw[i][k]]));
      await expect(section.locator('a')).toHaveAttribute('href','https://josefgases.com/product_ref/spec-sheets/248000044.pdf#page='+(j+2));
    }
    for(const [gas,klass] of [['100 % CO2','E71T-1C-DH8'],['75% Ar / 25% CO2','E71T-9M-DH8'],['75/25','E71T-1M']]){
      await query.fill(base+' '+[ '1.2mm','1.6 mm'][i]+' '+gas+' '+klass);
      await expect(c).toBeVisible();await expect(c.locator('section:visible')).toHaveCount(1);
    }
    for(const bad of ['C25 CO2','C25 E71T-9C-DH8','CO2 E71T-1M-DH8','80% CO2','DCEN','AC','GMAW','flat','vertical up','CTWD','travel','pulse','deposition','WPS','otherbrand','.052','.035','.045mm','1.2in','7100mm','.045 1/16']){
      await query.fill(base+' '+size+' '+bad);await expect(c).toBeHidden();
    }
    await query.fill(base+' '+size);
    await expect(c).toContainText('independent intervals, not paired settings');
    await expect(c).toContainText('TTW is tip-to-work, not bare-wire CTWD');
    await expect(c).toContainText('No deposition inference, rotary/duty estimate, WPS import or equipment setting');
    await expect(c.locator('input,select,button')).toHaveCount(0);
    expect(await c.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  }
  await expect(page.locator('#indWire')).toHaveValue(opts[0]);
  await expect(page.locator('#indGas')).toHaveValue('75% Ar / 25% CO2');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);expect(errors).toEqual([]);
});
for(const [i,id] of ids.entries())for(const mutation of ['source','range','gas','polarity','size','limits','duplicate','missing']){
  test('ESAB '+id+' fails closed '+mutation,async({page})=>{
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch(),doc=await response.json(),r=doc.records.find(x=>x.id===id);
      if(mutation==='source')r.sourceUrl='https://example.invalid/not-reviewed';
      if(mutation==='range')r.groups[0].ranges[0][1][0]++;
      if(mutation==='gas')r.groups[0].gas='C25';
      if(mutation==='polarity')r.polarity='DCEN';
      if(mutation==='size')r.groups[0].diameter='.052 in';
      if(mutation==='limits')r.limitations='Unreviewed';
      if(mutation==='duplicate')doc.records.push(structuredClone(r));
      if(mutation==='missing')doc.records=doc.records.filter(x=>x.id!==id);
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');await expect(page.locator('#consumableCount')).toHaveText('63 matching charts');
    await browse(page);await page.locator('#consumableQuery').fill(base);
    await expect(card(page,i)).toHaveCount(0);await expect(card(page,1-i)).toBeVisible();
    await expect(page.locator('details[data-record-id="esab-ds7100ultra-ca-co2-deposition"]')).toBeVisible();
  });
}
