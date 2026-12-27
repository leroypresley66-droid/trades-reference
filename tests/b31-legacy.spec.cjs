const {test,expect}=require('@playwright/test');
const {records}=require('../knowledge/codes.json');
const id='asme-b31-legacy-designation-2-6-7-20261226';
const source=records.find(r=>r.id===id);
const knownLinks=new Set([...source.sourceChecks,...source.integrationReview20261226T21.sourceRechecks].map(r=>r.sourceUrl));
const expected=[
  ['B31.2','1968','withdrawn February 19, 1988',3],
  ['B31.6','1974','Unpublished draft designation',1],
  ['B31.7','1969','Historical 1969 publication',3],
];
async function codes(page){
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
}
test('legacy B31 identification cards browse and search offline without a job or a pretend reader',async({page,context})=>{
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const notes=[{text:'Prior spool note — retain 14 3/8 in'}];
  await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  const before=await page.evaluate(()=>({notes:localStorage.getItem('notes'),jobFolders:localStorage.getItem('jobFolders'),welds:localStorage.getItem('welds'),procedures:localStorage.getItem('procedures')}));
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await codes(page);
  const browse=page.locator('#codeLibraryBrowse');
  await browse.locator('.codeCategory > summary').filter({hasText:/^Piping$/}).click();
  const group=browse.locator('.codeLibraryGroup').filter({has:page.locator('summary').filter({hasText:/^ASME B31 piping codes$/})});
  await group.locator(':scope > summary').click();
  const query=page.locator('#codeLibrarySearch'), results=page.locator('#codeSearchResults');
  await expect(group.locator('[data-reference-only]')).toHaveCount(3);
  await expect(group.locator('.code-full-pdf')).toHaveCount(6);
  for(const [d,year,phrase,n] of expected){
    const entry=group.locator('[data-standard="ASME '+d+'"]');
    await expect(entry).toContainText(phrase);
    await expect(entry.locator('trades-pdf-reader,.code-reader,.code-full-pdf')).toHaveCount(0);
    const guide=entry.locator('[data-record="'+id+'"]');
    await guide.locator('summary').click();
    await expect(guide.locator('ol li')).toHaveCount(3);
    for(const s of [d,d+' '+year]){
      await query.fill(s);
      const match=results.locator('[data-designation="'+d+'"]');
      await expect(match).toHaveCount(1);
      await expect(match).toHaveJSProperty('open',true);
      await expect(match.locator('ol')).toBeVisible();
      await expect(match.locator('a')).toHaveCount(n);
      for(const href of await match.locator('a').evaluateAll(a=>a.map(x=>x.href)))expect(knownLinks.has(href)).toBe(true);
      await expect(results.locator('.code-reader,.code-full-pdf,trades-pdf-reader')).toHaveCount(0);
      await expect(match.locator('input,form,button')).toHaveCount(0);
    }
    await query.clear();
    await expect(guide).toHaveJSProperty('open',true);
  }
  await page.reload();
  await codes(page);
  await page.locator('#codeLibrarySearch').fill('B31.6 1974');
  await expect(page.locator('#codeSearchResults')).toContainText('1974 marks the draft, not an edition');
  expect(await page.evaluate(()=>({notes:localStorage.getItem('notes'),jobFolders:localStorage.getItem('jobFolders'),welds:localStorage.getItem('welds'),procedures:localStorage.getItem('procedures')}))).toEqual(before);
});
test('legacy dates do not select a code edition or cross-match another B31 number',async({page,context})=>{
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await codes(page);
  const query=page.locator('#codeLibrarySearch'), results=page.locator('#codeSearchResults');
  for(const [s,d,phrase] of [
    ['B31.2 1988','B31.2','A withdrawal date is not a code edition'],
    ['B31.6 1976','B31.6','No separately issued B31.6 edition'],
    ['B31.7 1971','B31.7','not a verified new B31.7 edition']
  ]){
    await query.fill(s);
    await expect(results.locator('[data-designation="'+d+'"]')).toContainText(phrase);
    await expect(results.locator('trades-pdf-reader,.code-full-pdf,.code-reader')).toHaveCount(0);
  }
  for(const s of ['B31.20','B31.7B','B31.6 2030','B31.7 1972','B31.12','B31.3 2020','B31.8 2016']){
    await query.fill(s);
    await expect(results.locator('[data-record="'+id+'"]')).toHaveCount(0);
    if(s.includes('2020')||s.includes('2016'))await expect(results.locator('.code-full-pdf')).toHaveCount(1);
  }
});
