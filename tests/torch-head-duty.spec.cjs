const {test,expect}=require('@playwright/test');
const register=require('../knowledge/settings.json');
const recordId='miller-weldcraft-a150-modular-head-duty-ay360-202309';
test.setTimeout(120000);
async function navigate(page){
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#torchDutyCard > summary').click();
}
async function offline(page,context){
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;localStorage.setItem('notes',JSON.stringify([{date:'2026-12-29',type:'Welding',text:'Prior field note'}]));});
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();await navigate(page);
  await expect(page.locator('#torchDutyEvidence')).toContainText('DC 125 A / AC 100 A');
}
async function setup(page,overrides={}){
  const fields={torchPackage:'WP-150-12-R',torchAssembly:'exact',torchHead:'9-70',torchMode:'DC',torchSize:'3/32',torchAmps:'125',torchSeconds:'360',...overrides};
  for(const [id,value] of Object.entries(fields)){
    const el=page.locator('#'+id);
    if(id==='torchAmps'||id==='torchSeconds')await el.fill(value);else await el.selectOption(value);
  }
}
test('exact documented head points and 10 minute arithmetic offline at phone width',async({page,context})=>{
  await offline(page,context);
  const out=page.locator('#torchDutyResult');
  await expect(out).toContainText('Confirm the exact modular package');
  for(const [head,mode,amps] of [['9-70','DC','125'],['9-70','AC','100'],['1726','DC','150']]){
    await setup(page,{torchHead:head,torchMode:mode,torchAmps:amps});
    await expect(out).toContainText('Documented head point: '+head+' · '+mode+' '+amps+' A · 60%');
    await expect(out).toContainText('360 s; remainder of window: 240 s');
    await expect(out).toContainText('Within nominal arc budget only; 0 s');
    await page.locator('#torchSeconds').fill('361');await expect(out).toContainText('Outside nominal arc budget by 1 s');
    await page.locator('#torchSeconds').fill('300');await expect(out).toContainText('60 s arithmetic difference');
    await page.locator('#torchSeconds').fill('400');await expect(out).toContainText('Outside nominal arc budget by 40 s');
  }
  await expect(page.locator('#torchDutyEvidence a').first()).toHaveAttribute('href',/ay36-0.pdf#page=3$/);
  await expect(page.locator('#torchDutyEvidence a')).toHaveCount(4);
  // Existing machine calculation and stored records must remain independent.
  await page.locator('#dutyCard > summary').click();
  await page.locator('#dutyMachine').selectOption('Miller XMT 350');
  await page.locator('#dutyMode').selectOption('amps');
  await page.locator('#dutySupply').selectOption('1low');
  await page.locator('#dutyV').fill('32');await page.locator('#dutyA').fill('300');
  await expect(page.locator('#dutyResult')).toContainText('4 minutes welding, 6 minutes cooling');
  await page.locator('#torchHead').selectOption('9-70');
  await expect(page.locator('#dutyA')).toHaveValue('300');
  await expect(page.locator('#dutyResult')).toContainText('4 minutes welding, 6 minutes cooling');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual([{date:'2026-12-29',type:'Welding',text:'Prior field note'}]);
});
test('reject model, assembly, type, range, time and conflicts with no stale result offline',async({page,context})=>{
  await offline(page,context);const out=page.locator('#torchDutyResult');
  const cases=[
    [{torchPackage:'other'},'ordinary WP-17'],
    [{torchAssembly:'other'},'not matched'],[{torchAssembly:''},'not matched'],
    [{torchHead:'other'},'Confirm the installed head'],[{torchMode:'other'},'No polarity or waveform inference'],
    [{torchHead:'1726',torchMode:'AC',torchAmps:'115'},'1726 AC 115 A head row vs 105 A'],
    [{torchHead:'1726',torchMode:'AC',torchAmps:'105'},'1726 AC 115 A head row vs 105 A'],
    [{torchHead:'1726',torchSize:'5/32',torchAmps:'150'},'5/32 in vs 1/8 in'],
    [{torchSize:'5/32'},'outside the confirmed common listing'],[{torchSize:''},'outside the confirmed common listing'],
    [{torchAmps:'150'},'Above published head point'],[{torchAmps:'120'},'Below published head point'],
    [{torchSeconds:''},'Enter positive current'],[{torchSeconds:'601'},'Enter positive current'],
    [{torchSeconds:'-1'},'Enter positive current'],[{torchAmps:''},'Enter positive current']
  ];
  for(const [overrides,message] of cases){await setup(page,overrides);await expect(out).toContainText(message);await expect(out).not.toContainText('Calculated nominal arc budget:');}
  await setup(page,{torchSeconds:'0',torchSize:'.020'});await expect(out).toContainText('360 s arithmetic difference');
  await page.locator('#torchSeconds').fill('600');await expect(out).toContainText('Outside nominal arc budget by 240 s');
});
test.describe('evidence validation',()=>{
  test.use({serviceWorkers:'block'});
  test('absent, duplicate or altered register evidence fails closed',async({page})=>{
  const mutations=[
    r=>{r.records=r.records.filter(x=>x.id!==recordId);},
    r=>{r.records.push(r.records.find(x=>x.id===recordId));},
    r=>{r.records.find(x=>x.id===recordId).headRatings[0].dcA=150;},
    r=>{r.records.find(x=>x.id===recordId).conditions.cooling='water';},
    r=>{r.records.find(x=>x.id===recordId).conflicts=[];}
  ];
  for(const change of mutations){
    const r=structuredClone(register);change(r);
    await page.route('**/knowledge/settings.json',route=>route.fulfill({json:r}));
    // First load per mutation: block service worker to prevent cached register bypassing the test.
    await page.goto('/index.html');await navigate(page);await setup(page);
    await expect(page.locator('#torchDutyResult')).toContainText('Reviewed torch evidence unavailable or changed');
    await expect(page.locator('#torchDutyResult')).not.toContainText('Calculated nominal arc budget');
    await page.unroute('**/knowledge/settings.json');
  }
});
});
