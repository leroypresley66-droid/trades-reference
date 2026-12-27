const {test,expect}=require('@playwright/test');
const {records}=require('../knowledge/settings.json');
const record=records.find(r=>r.id==='hobart-fabco316lt1-045-co2-fcawg-20261215');

test('FabCO current deposition rows and manual joint-fill comparison offline',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const notes=[{text:'Preserve earlier saved spool note'}];
  await page.evaluate(value=>localStorage.setItem('notes',JSON.stringify(value)),notes);
  const saved=()=>page.evaluate(()=>Object.fromEntries(['notes','jobFolders','welds','procedures'].map(k=>[k,localStorage.getItem(k)])));
  const before=await saved();
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=automation]').click();
  await page.locator('details[data-tool-key="automation:2"] > summary').click();
  await page.getByText('Joint preparation and weld volume',{exact:true}).click();
  const card=page.locator('#fabco316DepositionReference');
  const inputs=()=>Promise.all(['planDim','jointLegA','jointLegB','jointDensity','jointRate'].map(x=>page.locator('#'+x).inputValue()));
  await page.locator('#planPath').selectOption('straight');
  for(const [id,value] of Object.entries({planDim:24,jointLegA:.25,jointLegB:.25,jointDensity:.28,jointRate:6}))await page.locator('#'+id).fill(String(value));
  const entered=await inputs();
  await card.locator('summary').click();
  expect(await inputs()).toEqual(entered);
  await expect(card.locator('tbody tr')).toHaveCount(3);
  for(const r of record.operatingPoints){
    const row=card.locator('[data-current-row="'+r.currentA+'"]');
    expect((await row.locator('td').allTextContents()).slice(0,4)).toEqual([r.currentA,r.voltageV,r.wireFeedIpm,r.depositionLbHr].map(String));
  }
  await expect(card.locator('[data-current-row="300"]')).toHaveCount(0);
  await expect(card.locator('[data-current-row="200"]')).toContainText('Flat or horizontal only');
  await expect(card).toContainText('100% CO2 at 35–50 cfh');
  await expect(card).toContainText('5/8 in contact-tip-to-work distance');
  await expect(card).toContainText('not measured paired C25 rows');
  await expect(card).toContainText('No vertical-down');
  await expect(card.locator('input,select,button')).toHaveCount(0);
  expect(await card.locator('a').evaluateAll(a=>a.map(x=>x.href))).toEqual([record.sourceUrl,record.corroboration[0].sourceUrl]);
  await card.locator('summary').click();
  const out=page.locator('#jointGeometryResult');
  const run=()=>page.locator('button[onclick="calculateJointGeometry()"]').click();
  for(const [rate,time] of [[5,'2.52'],[6,'2.10'],[8,'1.58']]){
    await page.locator('#jointRate').fill(String(rate));await run();
    await expect(out).toContainText('0.750');await expect(out).toContainText('0.210');await expect(out).toContainText(time);
  }
  await page.locator('#jointRate').fill('-6');await run();await expect(out).toContainText('positive');
  expect(await saved()).toEqual(before);expect(await page.evaluate(()=>navigator.onLine)).toBe(false);
});
