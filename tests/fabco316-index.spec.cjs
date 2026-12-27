const {test, expect}=require('@playwright/test');
const id='hobart-fabco316lt1-045-co2-fcawg-20261215';
const source='https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/datasheets/FabCO_316LT1.pdf#page=2';
const product='https://www.hobartbrothers.com/product/product-details/fabco-316lt1/';
const expected=[[210,140,24,5],[275,160,25,6],[380,200,29,8]];
async function open(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(el=>el.open=true);
  await page.locator('#browseConsumables').click();
}
const query=page=>page.locator('#consumableQuery');
const card=page=>page.locator('#consumableResults details[data-record-id="'+id+'"]');
const visible=page=>page.locator('#consumableResults details:visible');
const tuples=card=>card.locator('tbody tr:visible').evaluateAll(rows=>rows.map(row=>[...row.cells].slice(0,4).map(c=>Number(c.textContent))));
const saved=page=>page.evaluate(()=>Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k=>[k,localStorage.getItem(k)])));

test('FabCO 316LT1 published pairs searchable offline with position-specific rows and preserved inputs',async({page,context})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('42 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Preserve prior weld notes'}])));
  await open(page);
  await page.locator('#industrialThickness').selectOption('3/8 in');
  const state=await saved(page);
  const inputs=async()=>Promise.all(['industrialProcess','industrialMaterial','industrialThickness','indWire','indGas','indPol','indPos','indCTWD','indTableUse','indTableFlow'].map(id=>page.locator('#'+id).inputValue()));
  const before=await inputs();
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await open(page);
  for(const term of ['E316LT1-1/4 FCAW-G .045 CO2 DCEP flat','Hobart FabCO 316LT1 1.2mm 100% CO₂ horizontal',
    'FabCO .045 in C100','FabCO 0.045in E316LT1-1','FabCO 1.2 mm 0/100']){
    await query(page).fill(term);
    await expect(visible(page)).toHaveCount(1);
    await expect(card(page)).toBeVisible();
  }
  await card(page).locator('summary').click();
  expect(await tuples(card(page))).toEqual(expected);
  await expect(card(page).locator('tbody tr')).toHaveCount(3);
  await expect(card(page).locator('tbody tr').last()).toContainText('Flat / Horizontal');
  await expect(card(page)).toContainText('5/8 in CTWD');
  await expect(card(page)).toContainText('35–50 cfh');
  await expect(card(page)).toContainText('nominal 1.2 mm');
  await expect(card(page)).toContainText('261215');
  await expect(card(page)).toContainText('300 A point; it is absent');
  await expect(card(page)).toContainText('does not supply measured C25 paired rows');
  await expect(card(page)).toContainText('no comparable range endpoints to average');
  await expect(card(page)).toContainText('no interpolation');
  await expect(card(page).locator('input,select,button')).toHaveCount(0);
  expect(await card(page).locator('a').evaluateAll(links=>links.map(a=>a.href))).toEqual([source,product]);
  expect(await card(page).evaluate(c=>c.scrollWidth<=c.clientWidth+1)).toBe(true);
  for(const position of ['vertical up','vertical-up','vertical uphill','overhead']){
    await query(page).fill('FabCO .045 CO2 '+position);
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('tbody tr:visible')).toHaveCount(2);
    expect(await tuples(card(page))).toEqual(expected.slice(0,2));
    await expect(card(page).getByRole('status')).toHaveText('2 of 3 current published rows for selected position(s).');
  }
  for(const bad of ['C25','75% Ar / 25% CO2','DCEN','AC','.052','1.2in','.045mm','1.2 in','.045 mm',
    'vertical','vertical-down','vertical down','pulse','spray','SAW','MCAW','E316LT1-4','E309LT1','H4',
    '25% CO2','argon','C100 C25','100% Ar','.045in mm','300 A']){
    await query(page).fill('FabCO 316LT1 '+bad);
    await expect(card(page)).toBeHidden();
    await expect(visible(page)).toHaveCount(0);
  }
  await query(page).fill('FabCO .045 flat');
  await expect(card(page).locator('tbody tr:visible')).toHaveCount(3);
  expect(await tuples(card(page))).toEqual(expected);
  // No Settings consumer, no change to previously saved form values.
  await expect(page.locator('#indWire option',{hasText:'FabCO 316LT1'})).toHaveCount(0);
  expect(await inputs()).toEqual(before);
  expect(await saved(page)).toEqual(state);
  await page.reload();
  expect(await inputs()).toEqual(before);
  expect(await saved(page)).toEqual(state);
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
});

const mutations={
  source:r=>{r.sourceUrl='https://example.invalid/unreviewed.pdf';},
  revision:r=>{r.edition='unreviewed edition';},
  hash:r=>{r.sourceAccess.sha256='unknown';},
  tuple:r=>{r.operatingPoints[0].voltageV=25;},
  position:r=>{r.operatingPoints[2].positions.push('overhead');},
  'row-id':r=>{r.operatingPoints[0].id='other-record';},
  'row-id-type':r=>{r.operatingPoints[0].id=1;},
  gas:r=>{r.gas.carbonDioxidePercent=25;},
  flow:r=>{r.gas.flowCfh.min=30;},
  ctwd:r=>{r.operatingPoints[0].ctwdIn=.5;},
  historical:r=>{r.operatingPoints.push(structuredClone(r.historicalEvidence.operatingPoints[3]));},
  average:r=>{r.dataStatus.averagedRange={current:[140,200]};},
  classification:r=>{r.classification='AWS A5.22 E309LT1-1/4';},
  mode:r=>{r.transferMode='pulse';}
};
for(const [label,mutate] of Object.entries(mutations)) test('FabCO index rejects unreviewed '+label,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(),doc=await response.json();
    mutate(doc.records.find(r=>r.id===id));
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('41 matching charts');
  await open(page);
  await query(page).fill('FabCO 316LT1');
  await expect(visible(page)).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
