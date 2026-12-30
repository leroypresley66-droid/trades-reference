const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const fixtures=Object.fromEntries(fs.readdirSync(path.join(__dirname,'../documents/procedure-library')).map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../documents/procedure-library',name))).digest('hex')]));
async function openLibrary(page,context){
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="procedures"]').click();
  await expect(page.locator('#plStatus')).toContainText('Shared reference data loaded');
}
test('shared procedure library lists current register, exact uploaded copies and images offline',async({page,context})=>{
  await openLibrary(page,context);
  const register=JSON.parse(fs.readFileSync(path.join(__dirname,'../knowledge/procedures.json'),'utf8'));
  const total=register.records.length+7;
  await expect(page.locator('#plCount')).toHaveText(total+' of '+total+' shared references');
  await page.locator('#plSearch').fill('Uploaded sample WPS');
  const sample=page.locator('[data-ref-id="uploaded-training-sample-mno-2014"]');
  await sample.locator('summary').click();
  await expect(sample).toContainText('PQR 789 named; not supplied');
  await expect(sample.locator('a[download]')).toHaveCount(2);
  await page.locator('#plClear').click();
  await page.locator('#plKind').selectOption('Blank PQR form');
  const pqr=page.locator('[data-ref-id="uploaded-aws-d171-pqr"]');
  await pqr.locator('summary').click();
  await expect(pqr).toContainText('Only the supplied test-results page');
  await expect(pqr.locator('img')).toBeVisible();
  await expect.poll(()=>pqr.locator('img').evaluate(im=>im.complete&&im.naturalWidth>0)).toBe(true);
  await page.locator('#plClear').click();
  const actual=await page.evaluate(async names=>{
    const out={};
    for(const name of names){
      const response=await fetch('./documents/procedure-library/'+name);
      if(!response.ok)throw Error(name+' '+response.status);
      const bytes=await response.arrayBuffer();
      out[name]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    }
    return out;
  },Object.keys(fixtures));
  expect(Object.keys(fixtures)).toHaveLength(8);
  expect(actual).toEqual(fixtures);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('filters distinguish stated thickness from coupon; comparison and draft reference preserve records offline',async({page,context})=>{
  await openLibrary(page,context);
  const nasa=page.locator('[data-ref-id="nasa-a36-fcaw-aws-revb-2024"]');
  const fnal=page.locator('[data-ref-id="fnal-d0-en461-wps-01-01-03-63-pqr1-1992"]');
  await page.locator('#plProcess').selectOption('FCAW');
  await page.locator('#plMaterial').selectOption('Carbon steel');
  await page.locator('#plThickness').fill('1.25');
  await expect(nasa).toBeVisible();
  await expect(fnal).toBeVisible();
  await nasa.locator('summary').click();
  await expect(nasa).toContainText('Reported coupon thickness (in): 1.25');
  await expect(nasa).toContainText('PQR — reported coupon actuals');
  await nasa.getByRole('checkbox').check();
  if(!(await fnal.evaluate(x=>x.open)))await fnal.locator('summary').click();
  await fnal.getByRole('checkbox').check();
  await expect(page.locator('#plCompare')).toContainText('Do not combine or average');
  await page.locator('#plCompare').getByRole('button',{name:'Clear comparison'}).click();
  await page.locator('#plClear').click();
  await page.locator('#plSearch').fill('not-a-real-procedure-id');
  await expect(page.locator('#plResults')).toContainText('No matching reference');
  await page.locator('#plClear').click();
  await page.evaluate(()=>{
    localStorage.setItem('notes',JSON.stringify([{text:'Protected existing note'}]));
    document.getElementById('pg_evidence').value='Existing draft evidence';
  });
  const before=await page.evaluate(()=>({mat:document.getElementById('pg_mat')?.value,amps:document.getElementById('pgp_amps')?.value,notes:localStorage.getItem('notes')}));
  await page.locator('#plSearch').fill('nasa-a36');
  if(!(await nasa.evaluate(x=>x.open)))await nasa.locator('summary').click();
  page.once('dialog',d=>d.accept());
  await nasa.getByRole('button',{name:'Use as draft reference'}).click();
  await expect(page.locator('#pg_evidence')).toHaveValue(/Existing draft evidence\nHistorical reference only \(not qualification\): nasa-a36/);
  await nasa.getByRole('button',{name:'Use as draft reference'}).click();
  await expect(page.locator('#plStatus')).toContainText('already in current draft');
  const after=await page.evaluate(()=>({mat:document.getElementById('pg_mat')?.value,amps:document.getElementById('pgp_amps')?.value,notes:localStorage.getItem('notes')}));
  expect(after).toEqual(before);
});
