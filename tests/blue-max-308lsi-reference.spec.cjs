const {test,expect}=require('@playwright/test');
const id='lincoln-blue-max-mig-308lsi-gmaw-202310';
const base='Blue Max MIG 308LSi';
const sizes=['.035','.045','1/16'];
const expected=[[[400,180,22],[425,190,23],[450,200,23],[475,210,23]],[[240,195,23],[260,230,24],[300,240,24],[325,250,25],[360,260,25]],[[175,260,25],[200,310,26],[250,330,26],[275,360,27],[300,390,28]]];
const card=p=>p.locator('#consumableResults > details[data-record-id="'+id+'"]');
const result=p=>p.locator('#recResult');
const query=p=>p.locator('#consumableQuery');
const tuples=el=>el.locator('tbody tr:visible').evaluateAll(rs=>rs.map(r=>[...r.cells].slice(0,3).map(c=>Number(c.textContent))));
const choose=(p,k,v)=>p.locator('#'+k).selectOption(v);
async function browse(p){
  await p.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await p.locator('#tabs [data-tab="welding"]').click();
  await p.locator('#weldSettingsCard').evaluate(el=>el.open=true);
  await p.locator('#browseConsumables').click();
}
async function setup(p,size='.035'){
  await p.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  for(const [k,v] of [['industrialProcess','GMAW spray'],['industrialMaterial','Stainless steel 304/304L'],['industrialThickness','1/4 in'],['indWire','ER308LSi '+size+' in · '+base],['indGas','98% Ar / 2% O2'],['indPol','DCEP'],['indCTWD',size==='1/16'?'3/4 in':'1/2 in'],['indPos','Flat'],['indTableUse','reference']])await choose(p,k,v);
  await p.locator('#indTableFlow').fill('');
}
const calc=p=>p.getByRole('button',{name:'Calculate starting settings',exact:true}).click();
test('Blue Max exact axial spray source rows offline and held conditions',async({page:p,context})=>{
  test.setTimeout(90000);
  await p.setViewportSize({width:360,height:800});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('/index.html');
  await expect(p.locator('#consumableCount')).toHaveText('63 matching charts');
  await expect.poll(()=>p.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const notes=[{text:'Existing synthetic welder note'}]; await p.evaluate(v=>localStorage.setItem('notes',JSON.stringify(v)),notes);
  await browse(p); await setup(p);
  await context.setOffline(true);expect((await p.reload()).fromServiceWorker()).toBe(true);await browse(p);
  await query(p).fill(base);await expect(card(p)).toBeVisible();await card(p).locator('summary').click();
  await expect(card(p).locator('section:visible')).toHaveCount(3);
  expect(await tuples(card(p))).toEqual(expected.flat());
  for(const [i,s] of sizes.entries()){
    for(const q of [base+' '+s+' 98% Ar / 2% O2 DCEP',base+' '+['0.9 mm','1.1mm','1.6 mm'][i]+' ER308LSi']){
      await query(p).fill(q); await expect(card(p)).toBeVisible(); await expect(card(p).locator('section:visible')).toHaveCount(1); expect(await tuples(card(p))).toEqual(expected[i]);
    }
  }
  await expect(card(p)).toContainText('All 13 short-circuit rows and ten calculated voltage ranges remain held');
  await expect(card(p)).toContainText('19 deposition unit pairs conflict');
  await expect(card(p)).toContainText('No deposition calculation or travel, rotary or duty inference');
  await expect(card(p).locator('input,select,button')).toHaveCount(0);
  await expect(card(p).locator('a')).toHaveCount(2);
  expect(await card(p).evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  for(const bad of ['.030','.052','DCEN','AC','98% Ar / 2% CO2','C25','short','pulse','flat','vertical','overhead','1.2mm','.035 .045','deposition','WPS','ER308L']){
    await query(p).fill(base+' '+bad);await expect(card(p)).toBeHidden();
  }
  await expect(p.locator('#indWire')).toHaveValue('ER308LSi .035 in · '+base);
  await expect(p.locator('#indGas')).toHaveValue('98% Ar / 2% O2');
  await p.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  for(const [i,s] of sizes.entries()){
    await setup(p,s);await calc(p);expect(await tuples(result(p))).toEqual(expected[i]);
    await expect(result(p)).toContainText('No row-specific position');
    await expect(result(p).locator('[data-published-paired]')).toHaveCount(1);
  }
  await setup(p);
  for(const [k,v] of [['indGas','98% Ar / 2% CO2'],['indPol','DCEN'],['indCTWD','3/4 in'],['indPos','Overhead'],['indTableUse','pulse']]){
    await setup(p);await choose(p,k,v);await calc(p);await expect(result(p)).toContainText('No matching reviewed');await expect(result(p).locator('table')).toHaveCount(0);
  }
  await setup(p);await p.locator('#indTableFlow').fill('45');await calc(p);await expect(result(p).locator('table')).toHaveCount(0);
  for(const process of ['GMAW short circuit','GMAW pulsed']){
    await setup(p);await choose(p,'industrialProcess',process);await choose(p,'indGas','98% Ar / 2% CO2');await calc(p);await expect(result(p)).toContainText('No matching reviewed');await expect(result(p).locator('table')).toHaveCount(0);
  }
  await setup(p);await calc(p);await p.evaluate(()=>pgImport());await expect(p.locator('#pg_status')).toContainText('Existing pass retained');
  expect(await p.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
  expect(await p.evaluate(()=>navigator.onLine)).toBe(false);expect(errors).toEqual([]);
});
for(const mutation of ['source','point','gas','deposition','duplicate','missing']){
 test('Blue Max rejected evidence '+mutation,async({page:p})=>{
  await p.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(),doc=await response.json(),r=doc.records.find(x=>x.id===id);
    if(mutation==='source')r.publications[0].sourceUrl='https://example.invalid/';
    if(mutation==='point')r.profiles[2].points[0].approxAmps++;
    if(mutation==='gas')r.profiles[2].gasPercent={Ar:75,CO2:25};
    if(mutation==='deposition')r.profiles[2].points[0].publishedDeposition.unitConflict=true;
    if(mutation==='duplicate')doc.records.push(structuredClone(r));
    if(mutation==='missing')doc.records=doc.records.filter(x=>x.id!==id);
    await route.fulfill({response,json:doc});
  });
  await p.goto('/index.html');await expect(p.locator('#consumableCount')).toHaveText('62 matching charts');
  await browse(p);await query(p).fill(base);await expect(card(p)).toHaveCount(0);
  await setup(p);await calc(p);await expect(result(p)).toContainText('publication unavailable');
  await expect(result(p).locator('table')).toHaveCount(0);
 });
}
