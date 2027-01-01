const {test,expect}=require('@playwright/test');
const id='esab-ds7100ultra-ca-co2-deposition';
const queryBase='ESAB Dual Shield 7100 Ultra';
const expected={
  '.035':[[105,24,250,86,2.8],[140,25,400,87,4.6],[165,25.5,475,88,5.5],[185,27,550,88,6.3]],
  '.045':[[192,25.5,300,79,5.5],[230,27,400,82,7.4],[275,28.5,500,83,9.6]],
  '.052':[[150,23.5,150,76,3.6],[190,24,200,78,4.9],[250,25.5,300,82,7.7],[300,27,400,83,10.3]],
  '1/16':[[195,24,150,85,5.5],[290,25.5,250,87,9.2],[325,26.5,300,86,10.9],[352,27,350,88,13.1],[382,28.5,400,87,14.7]]
};
async function browse(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(c=>c.open=true);
  await page.locator('#browseConsumables').click();
}
const cardOf=page=>page.locator('#consumableResults > details[data-record-id="'+id+'"]');
const rows=card=>card.locator('section:visible tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.cells].map(td=>Number(td.textContent))));
test('ESAB exact CO2 deposition source rows offline, no settings or record mutations',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('60 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Synthetic saved welding note'}];await page.evaluate(n=>localStorage.setItem('notes',JSON.stringify(n)),notes);
  await browse(page);
  for(const [field,val] of [['industrialProcess','FCAW-G'],['industrialMaterial','Carbon steel'],['industrialThickness','3/8 in']])
    await page.locator('#'+field).selectOption(val);
  const opts=await page.locator('#indWire option').evaluateAll(xs=>xs.map(x=>x.textContent).filter(s=>s.includes('Dual Shield 7100')));
  expect(opts).toEqual(['E71T-1 .035 in · ESAB Dual Shield 7100 Ultra']);
  await page.locator('#indWire').selectOption(opts[0]);
  await page.locator('#indGas').selectOption('75% Ar / 25% CO2');
  await page.locator('#indPol').selectOption('DCEP');
  await context.setOffline(true);await page.reload();await browse(page);
  const query=page.locator('#consumableQuery'),card=cardOf(page);
  await query.fill(queryBase+' 100% CO2');
  await expect(card).toBeVisible();await card.locator('summary').click();
  await expect(card.locator('section:visible')).toHaveCount(4);
  expect(await rows(card)).toEqual(Object.values(expected).flat());
  for(const [size,values] of Object.entries(expected)){
    await query.fill(queryBase+' '+size+' CO2 DCEP');
    await expect(card.locator('section:visible')).toHaveCount(1);
    expect(await rows(card)).toEqual(values);
  }
  for(const [size,nominal] of [['.035','0.9'],['.045','1.2'],['.052','1.4'],['1/16','1.6']]){
    await query.fill('E71T-9C-DH8 ESAB '+nominal+'mm 100 % CO2');
    await expect(card.locator('section:visible')).toHaveCount(1);
    expect(await rows(card)).toEqual(expected[size]);
  }
  await query.fill(queryBase+' E71T-1C-DH8 1/16 CO2');
  await expect(card).toContainText('Efficiency is published deposition efficiency, not arc-energy or heat-input efficiency.');
  await expect(card).toContainText('test position, transfer, CTWD, travel speed and gas flow are unreported');
  await expect(card).toContainText('Earlier gas-unbound ESO voltage conflict remains held.');
  await expect(card.locator('input,select,button')).toHaveCount(0);
  expect(await card.locator('a').evaluateAll(xs=>xs.map(x=>x.href))).toEqual([
    'https://esab.com/ca/nam_en/products-solutions/product/filler-metals/mild-steel/gas-shielded-flux-cored-wires-fcaw-mcaw/dual-shield-7100-ultra/',
    'https://josefgases.com/product_ref/spec-sheets/248000044.pdf#page=2'
  ]);
  expect(await card.evaluate(c=>c.scrollWidth<=c.clientWidth+1)).toBe(true);
  for(const bad of ['C25','75/25','75% Ar 25% CO2','80% CO2','DCEN','AC','GMAW','E71T-1M-DH8','E71T-9M-DH8','.040','.045mm','1.2in','7100mm','.035 .045','flat','vertical up','CTWD','travel','pulse','OtherBrand']){
    await query.fill(queryBase+' '+bad);await expect(card).toBeHidden();
  }
  await expect(page.locator('#indWire')).toHaveValue(opts[0]);
  await expect(page.locator('#indGas')).toHaveValue('75% Ar / 25% CO2');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
  expect(errors).toEqual([]);
});
for(const mutation of ['source','tuple','gas','polarity','class','diameter','limits','duplicate','missing'])
  test('ESAB CO2 reference fails closed on '+mutation,async({page})=>{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch(),doc=await response.json(),r=doc.records.find(x=>x.id===id);
      if(mutation==='source')r.sourceUrl='https://example.invalid/not-reviewed';
      if(mutation==='tuple')r.groups[1].points[0][1]=25;
      if(mutation==='gas')r.gas='C25';
      if(mutation==='polarity')r.polarity='DCEN';
      if(mutation==='class')r.classification[0]='E71T-9M-DH8';
      if(mutation==='diameter')r.groups[1].diameter='.040 in';
      if(mutation==='limits')r.limitations='Unreviewed limits';
      if(mutation==='duplicate')doc.records.push(structuredClone(r));
      if(mutation==='missing')doc.records=doc.records.filter(x=>x.id!==id);
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');await expect(page.locator('#consumableCount')).toHaveText('59 matching charts');
    await browse(page);await page.locator('#consumableQuery').fill(queryBase+' CO2');
    await expect(cardOf(page)).toHaveCount(0);
    await expect(page.locator('#consumableCount')).toContainText('No matching charts');
    expect(errors).toEqual([]);
  });
