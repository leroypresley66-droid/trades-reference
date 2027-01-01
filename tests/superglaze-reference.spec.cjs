const {test,expect}=require('@playwright/test');
const id='lincoln-superglaze5356-364-argon-web-20261213';
const selector='#consumableResults [data-record-id="'+id+'"]';

test('SuperGlaze 5356 offline lookup and wire fed stay tied to the same size and conditions',async({page,context})=>{
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('60 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Synthetic weld sample'}])));
  const saved=()=>page.evaluate(()=>['notes','jobFolders','welds','procedures'].map(k=>localStorage.getItem(k)));
  const before=await saved();
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=welding]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  const wire=await page.locator('#indWire').inputValue();
  const query=page.locator('#consumableQuery'),card=page.locator(selector);
  await query.fill('Lincoln SuperGlaze 5356 GMAW DCEP 100% Ar');
  await card.locator('summary').click();
  await expect(card.locator('section:visible')).toHaveCount(3);
  await expect(card.locator('a').first()).toHaveAttribute('href',/superglaze5356_gmaw\?sku=ED038327$/);
  await expect(card.locator('a').last()).toHaveAttribute('href',/2a5d66499318413a94843856c716e8f9/);
  const input=card.locator('input'),out=card.locator('[role=status]');
  await input.fill('45');
  for(const [term,point,result] of [
    ['ER5356 MIG .035 in','770 IPM (19.6 m/min) · 21.6 V · ≈185 A','577.5 in fed (14.6685 m)'],
    ['3/64 SuperGlaze DC+ argon','500 IPM (12.7 m/min) · 23.0 V · ≈210 A','375 in fed (9.525 m)'],
    ['ED030314 1.2mm','500 IPM (12.7 m/min) · 23.0 V · ≈210 A','375 in fed (9.525 m)'],
    ['ER5356 1/16" ED034551','360 IPM (9.1 m/min) · 24.8 V · ≈280 A','270 in fed (6.858 m)']
  ]){
    await query.fill(term);
    const row=card.locator('section:visible');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(point);
    await expect(row).toContainText('100% Ar · DCEP · 30–50 CFH');
    await expect(row).toContainText('CTWD 0.5–0.625 in');
    await expect(out.locator('div')).toHaveCount(1);
    await expect(out).toContainText(result);
  }
  await input.fill('0');await expect(out).toContainText('positive');
  await input.fill('');await expect(out).toBeEmpty();
  const invalid=['.045','3/32','1/8','.072','ED038327','DCEN','AC','Ar/He','C25','5356 Plus',
    'ER4043','flat','pulse','3/64 1.6mm','ED030314 1/16','1.2 in','3/64 mm','3/64 400 IPM'];
  // Dispatch each search against the real index without waiting for a relayout between negatives.
  const leaked=await query.evaluate((input,{selector,invalid})=>invalid.filter(term=>{
    input.value='SuperGlaze '+term;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return !document.querySelector(selector).hidden;
  }),{selector,invalid});
  expect(leaked).toEqual([]);
  await query.fill('5356');
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('535 A');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await expect(page.locator('#indWire')).toHaveValue(wire);
  expect(await saved()).toEqual(before);
});

test('SuperGlaze rejects changed evidence even under the same source ID',async({page})=>{
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(),doc=await response.json();
    doc.records.find(r=>r.id===id).manufacturerReinspection20261229.rows[1].wfsIpm=400;
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('59 matching charts');
  await expect(page.locator(selector)).toHaveCount(0);
});
