const {test,expect}=require('@playwright/test');
const id='fhwa-fp24-bridge-weld-code-edition-routing-20261227';
const record=require('../knowledge/codes.json').records.find(r=>r.id===id);
const existingSourceURLs=new Set([record.sourceUrl,...record.sources.map(x=>x.url),...record.publisherEditions.map(x=>x.url)]);
async function openCodes(page){
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
}
test('FP-24 bridge intake is searchable and browseable offline with edition and qualification holds',async({page,context})=>{
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const before=await page.evaluate(()=>{
    localStorage.setItem('trades-fp24-preservation-test','retained previous note');
    return JSON.stringify({...localStorage});
  });
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await openCodes(page);
  const browse=page.locator('#codeLibraryBrowse');
  await browse.locator('.codeCategory > summary').filter({hasText:/^Structural welding$/}).click();
  const guide=browse.locator('[data-record="'+id+'"]');
  await guide.locator('summary').click();
  await expect(guide.locator('ol li')).toHaveCount(5);
  const expected=['FP-24 §555.17','D1.5','D1.1 Section 10 Part D','2015-AMD1','December 12, 2016','March 2016 errata','does not require them','does not classify every','not a verified clause','contract edition are separate','Hold if the basis','not a qualification','Exact AWS clauses'];
  for(const phrase of expected)await expect(guide).toContainText(phrase);
  await expect(guide.locator('input,form,button,trades-pdf-reader,.code-reader,.code-full-pdf')).toHaveCount(0);
  await expect(guide.locator('a')).toHaveCount(7);
  for(const href of await guide.locator('a').evaluateAll(links=>links.map(a=>a.href)))expect(existingSourceURLs.has(href)).toBe(true);
  for(const q of ['FP-24 bridge welding','FHWA tubular D1.1','FP-24 2015 AMD1','555.17 contract edition']){
    await page.locator('#codeLibrarySearch').fill(q);
    const result=page.locator('#codeSearchResults [data-record="'+id+'"]');
    await expect(result).toHaveCount(1);
    await expect(result).toHaveJSProperty('open',true);
    await expect(result).toContainText('not a qualification');
    await expect(result.locator('a')).toHaveCount(7);
    await expect(result.locator('input,form,button,trades-pdf-reader,.code-reader,.code-full-pdf')).toHaveCount(0);
  }
  for(const q of ['FP-24 2030','AWS D1.4','B31.3 2020']){
    await page.locator('#codeLibrarySearch').fill(q);
    await expect(page.locator('#codeSearchResults [data-record="'+id+'"]')).toHaveCount(0);
  }
  await page.reload();
  await openCodes(page);
  await page.locator('#codeLibrarySearch').fill('FP-24 bridge welding');
  await expect(page.locator('#codeSearchResults [data-record="'+id+'"]')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('trades-fp24-preservation-test'))).toBe('retained previous note');
  for(const [key,value] of Object.entries(JSON.parse(before))){
    if(!/last|resume|recent|nav|tab|screen/i.test(key))expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(value);
  }
});
