const {test, expect}=require('@playwright/test');
const id='texas-power-boiler-blowdown-outlet-2024';
test('Texas dated guide opens offline without a job and preserves local records',async({page,context})=>{
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const before=await page.evaluate(()=>{
    localStorage.setItem('trades-blowdown-regression-note','retain this prior note');
    return JSON.stringify({...localStorage});
  });
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
  const browse=page.locator('#codeLibraryBrowse');
  await browse.locator('.codeCategory > summary').filter({hasText:/Boilers & pressure vessels/}).click();
  await browse.locator('.codeLibraryGroup > summary').filter({hasText:/Boiler construction & operation/}).click();
  const guide=browse.locator(`[data-record="${id}"]`);
  await guide.locator('summary').click();
  await expect(guide.locator('ol li')).toHaveCount(4);
  await expect(guide).toContainText('Missing readings');
  await expect(guide).toContainText('140°F and 5 psig');
  await expect(guide).toContainText('neither supplies an outlet reading');
  await expect(guide).toContainText('current consolidated rule portal could not be verified');
  await expect(guide.locator('input,form,button')).toHaveCount(0);
  for(const query of ['Texas blowdown 2024','B31.1 separator outlet','65.555 gauge pressure']){
    await page.locator('#codeLibrarySearch').fill(query);
    const result=page.locator(`#codeSearchResults [data-record="${id}"]`);
    await expect(result).toHaveJSProperty('open',true);
    await expect(result).toContainText('does not authorize work');
    await expect(result.locator('a')).toHaveCount(3);
  }
  await page.locator('#codeLibrarySearch').fill('Texas blowdown 2030');
  await expect(page.locator(`#codeSearchResults [data-record="${id}"]`)).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('trades-blowdown-regression-note'))).toBe('retain this prior note');
  const old=JSON.parse(before);
  for(const [key,value] of Object.entries(old)){
    if(!/last|resume|recent|nav|tab|screen/i.test(key))expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(value);
  }
});
