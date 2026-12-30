const {test,expect}=require('@playwright/test');
const filler='E6010 1/8 in · Pipemaster 60';
async function open(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(c=>c.open=true);
}
async function choose(page){
  await open(page);
  for(const [id,value] of [['industrialProcess','SMAW'],['industrialMaterial','Carbon steel'],
    ['industrialThickness','3/8 in'],['indWire',filler],['indGas','None'],['indPol','DCEP'],['indPos','Flat'],['indCTWD','']])
    await page.locator('#'+id).selectOption(value);
  await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  await page.locator('#indTableUse').selectOption('reference');
}
const calculate=page=>page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();

test('Pipemaster historical table is explicit, offline, exact and never imported as settings',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  const notes=[{text:'Retain existing welding job note'}];
  await page.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();await choose(page);await calculate(page);
  const out=page.locator('#recResult');
  await expect(out).toContainText('Historical published table reference');
  await expect(out).toContainText('One publication');
  await expect(out).toContainText('no calculated average');
  await expect(out).toContainText('130809');
  await expect(out).toContainText('15% reduction');
  await expect(out).toContainText('higher-current instruction for vertical down');
  await expect(out).toContainText('position-specific settings remain held');
  await expect(out).not.toContainText('CTWD:');
  await expect(out.locator('a')).toHaveAttribute('href',/Pipemaster60.pdf#page=2$/);
  for(const [size,expected] of [['3/32',['40','50','70']],['1/8',['65','100','130']],
    ['5/32',['90','140','175']],['3/16',['140','170','225']]]){
    await page.locator('#indWire').selectOption('E6010 '+size+' in · Pipemaster 60');await calculate(page);
    expect(await out.locator('tbody tr td').allTextContents()).toEqual(expected);
  }
  await page.locator('#indWire').selectOption(filler);
  for(const [id,bad,valid] of [['indPol','AC','DCEP'],['indPol','DCEN','DCEP'],
    ['indGas','100% Argon','None'],['indPos','Vertical uphill','Flat'],['indPos','Vertical','Flat'],
    ['indPos','Overhead','Flat'],['indPos','Horizontal','Flat'],['indCTWD','1/2 in',''],
    ['indTableUse','pulse','reference'],['indTableUse','','reference']]){
    await page.evaluate(({id,bad})=>{const el=document.getElementById(id);if(![...el.options].some(o=>o.value===bad))el.add(new Option(bad,bad));},{id,bad});
    await page.locator('#'+id).selectOption(bad);await expect(out).toBeEmpty();await calculate(page);
    await expect(out.locator('table')).toHaveCount(0);await page.locator('#'+id).selectOption(valid);
  }
  await calculate(page);
  await page.evaluate(()=>{pgData.Root={amps:'123',basis:'Prior approved pass retained'};pgActive='Root';pgImport();});
  expect(await page.evaluate(()=>pgData.Root)).toEqual({amps:'123',basis:'Prior approved pass retained'});
  await expect(page.locator('#pg_status')).toContainText('Existing pass retained');
  await page.reload();
  for(const [id,value] of [['indWire',filler],['indPol','DCEP'],['industrialThickness','3/8 in'],['indTableUse','reference']])await expect(page.locator('#'+id)).toHaveValue(value);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  await open(page);await calculate(page);await expect(out.locator('tbody td')).toHaveText(['65','100','130']);
});

for(const mutation of ['source','tuple','polarity','notes','publication','null-row'])test('Pipemaster rejects changed reviewed data: '+mutation,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch();const doc=await response.json();const r=doc.records.find(r=>r.id==='hobart-pipemaster-60-e6010-smaw-130809');
    if(mutation==='source')r.sourceUrl='https://example.com/unreviewed.pdf';
    if(mutation==='tuple')r.currentRanges[1].minA=66;
    if(mutation==='polarity')r.currentRanges[0].polarity='AC';
    if(mutation==='notes')r.positionNotes.verticalDown='Use this as a downhill setting';
    if(mutation==='publication')r.publicationCount=2;
    if(mutation==='null-row')r.currentRanges[0]=null;
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');await choose(page);await calculate(page);
  await expect(page.locator('#recResult')).toContainText('historical record is unavailable');
  await expect(page.locator('#recResult table')).toHaveCount(0);
  expect(errors).toEqual([]);
});
