const {test,expect}=require('@playwright/test');
test('linked welding records retain exact revisions offline and export safely',async({page,context})=>{
 await page.setViewportSize({width:360,height:800});await page.goto('/index.html');
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();
 await page.locator('#fieldNav [data-screen="toolDirectory"]').click();await page.locator('#tabs [data-tab="procedures"]').click();
 const box=page.locator('#linkedWeldingRecords');await box.locator('summary').click();
 const status=box.getByRole('status');const save=()=>box.getByRole('button',{name:'Save new revision',exact:true}).click();
 await expect(page.locator('#wr_code')).toHaveValue('ASME Section IX');await save();await expect(status).toHaveText('Enter the governing edition.');
 await page.locator('#wr_type').selectOption('PQR');await page.locator('#wr_edition').fill('2025');
 await box.getByLabel('Actual processes, deposited thickness per process and fillers').fill('GTAW 0.125 in, SMAW 0.250 in');await save();
 const pqr=await page.locator('#wr_number').inputValue();
 await box.getByRole('button',{name:'New record',exact:true}).click();await page.locator('#wr_type').selectOption('WPS');
 await box.getByRole('checkbox',{name:new RegExp(pqr)}).check();await save();const wps=await page.locator('#wr_number').inputValue();
 await box.getByRole('button',{name:new RegExp('Open '+wps+' revision 0')}).click();
 await box.getByLabel('Positions and vertical progression',{exact:true}).fill('3G uphill');await save();
 await expect(box.getByRole('button',{name:new RegExp('Open '+wps+' revision 0')})).toBeVisible();
 await page.locator('#wr_type').selectOption('WPQ');await page.locator('#wr_code').selectOption('AWS D17.1');await page.locator('#wr_edition').fill('2010-AMD1');
 await box.getByRole('checkbox',{name:new RegExp(wps+' revision 1')}).check();
 await page.locator('#wr_disposition').selectOption('Approved or qualified per attached evidence');await save();await expect(status).toContainText('reviewer and approval evidence');
 await page.locator('#wr_disposition').selectOption('Draft');await save();
 await page.locator('#wr_type').selectOption('WOPQ');await save();
 await page.reload();await page.locator('#fieldNav [data-screen="toolDirectory"]').click();await page.locator('#tabs [data-tab="procedures"]').click();await box.locator('summary').click();
 await expect(box.getByRole('button',{name:/^Open /})).toHaveCount(5);
 await box.getByRole('button',{name:new RegExp('Open '+wps+' revision 1')}).click();
 await expect(box.getByLabel('Positions and vertical progression',{exact:true})).toHaveValue('3G uphill');
 const download=page.waitForEvent('download');await box.getByRole('button',{name:'Export linked records backup',exact:true}).click();const d=await download;expect(d.suggestedFilename()).toBe('linked-welding-records.json');
 const input=box.getByLabel('Import linked records backup');const before=await page.evaluate(()=>localStorage.getItem('tradesLinkedWeldingRecordsV1'));
 await input.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"wrong","records":[]}')});await expect(status).toContainText('Invalid linked records backup');expect(await page.evaluate(()=>localStorage.getItem('tradesLinkedWeldingRecordsV1'))).toBe(before);
 await input.setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'trades-linked-welding-v1',records:JSON.parse(before)}))});await expect(status).toContainText('Backup merged');await expect(box.getByRole('button',{name:/^Open /})).toHaveCount(5);
});

const key = 'tradesLinkedWeldingRecordsV1';
const getRaw = page => page.evaluate(k => localStorage.getItem(k), key);

async function offlineRecords(page, context) {
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="procedures"]').click();
  const box = page.locator('#linkedWeldingRecords');
  await box.locator('summary').click();
  await box.locator('#wr_edition').fill('2025');
  return box;
}

test('offline revisions cannot inherit approval or corrupt the collection with oversized text', async ({page, context}) => {
  const box = await offlineRecords(page, context);
  const save = () => box.getByText('Save new revision', {exact:true}).click();
  await box.locator('#wr_reviewer').fill('Test reviewer');
  await box.locator('#wr_basis').fill('Fixture A');
  await box.locator('#wr_disposition').selectOption({index:2});
  await save();
  await box.getByRole('button', {name:/^Open /}).click();
  const field = box.getByLabel('Joint type and drawing reference');
  await field.fill('Different joint');
  await save();
  const before = await getRaw(page);
  expect.soft(JSON.parse(before).map(r=>r.disposition)).toEqual(['Approved or qualified per attached evidence','Draft']);
  await field.fill('x'.repeat(50000));
  await save();
  expect((await getRaw(page)) === before).toBe(true);
  await expect(box.getByRole('status')).toContainText('49,999');
});

test('offline restore rejects invalid review claims and orphan links without changing earlier records', async ({page,context}) => {
  const box = await offlineRecords(page, context);
  await box.getByText('Save new revision', {exact:true}).click();
  const before = await getRaw(page);
  const [r] = JSON.parse(before);
  const input = box.getByLabel('Import linked records backup');
  for (const bad of [{disposition:'Approved or qualified per attached evidence'}, {links:['missing']},
    {links:[r.id]}, {edition:'  '}, {type:'WPQ',number:r.number,revision:1}, {id:r.id}]) {
    const records = [{...r, id:'other', number:'other-record', ...bad}];
    await input.setInputFiles({name:'test.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({format:'trades-linked-welding-v1',records}))});
    await expect.poll(() => input.inputValue()).toBe('');
    expect(await getRaw(page)).toBe(before);
  }
});

test('offline personal backup restores pinned PQR and prints saved evidence without sharing it', async ({page,context}) => {
  const fs = require('node:fs/promises');
  const box = await offlineRecords(page, context);
  const prior = {notes:[{text:'Keep fixture'}],procedures:[{number:'Legacy-23'}],jobFolders:[{id:'prior',name:'B-12',entries:[]}]};
  await page.evaluate(data => {
    for(const [k,v] of Object.entries(data))localStorage.setItem(k,JSON.stringify(v));
  }, prior);
  const download = async action => {
    const [file] = await Promise.all([page.waitForEvent('download'),action()]);
    return fs.readFile(await file.path(),'utf8');
  };
  const save = () => box.getByText('Save new revision',{exact:true}).click();
  await box.locator('#wr_type').selectOption('PQR');
  await box.locator('#wr_organization').fill('Private fixture <b>ABC</b>');
  await save();
  await box.locator('#wr_type').selectOption('WPS');
  await box.getByRole('checkbox').check();
  await save();
  await box.getByRole('button',{name:/^Open PQR-/}).click();
  await save();
  const raw = await getRaw(page);
  const [first,wps,last] = JSON.parse(raw);
  expect(wps.links).toEqual([first.id]);
  expect(last.number).toBe(first.number);
  expect(last.revision).toBe(1);
  const file = await download(()=>box.getByText('Export linked records backup').click());
  expect(JSON.parse(file).records).toEqual(JSON.parse(raw));
  const general = await download(()=>page.evaluate(()=>backup()));
  expect(general).not.toContain('Private fixture');
  await page.evaluate(k=>localStorage.removeItem(k),key);
  await page.reload();
  await page.locator('#fieldSearch').fill('personal WPQ');
  await page.locator('#fieldMatches').getByRole('button',{name:/^Personal WPS/}).click();
  await expect(box.getByRole('button',{name:/^Open /})).toHaveCount(0);
  await box.getByLabel('Import linked records backup').setInputFiles({
    name:'restore.json',mimeType:'application/json',buffer:Buffer.from(file)
  });
  await expect(box.getByRole('status')).toContainText('Backup merged');
  expect(await getRaw(page)).toBe(raw);
  await box.getByRole('button',{name:/^Open WPS-/}).click();
  await expect(box.getByRole('checkbox',{name:/revision 0/})).toBeChecked();
  await expect(box.getByRole('checkbox',{name:/revision 1/})).not.toBeChecked();
  const html = await download(()=>box.getByRole('button',{name:/Download printable/}).click());
  expect(html).toContain('Linked PQR '+first.number+' revision 0');
  expect(html).toContain('&lt;b&gt;ABC&lt;/b&gt;');
  for (const [k,v] of Object.entries(prior)) {
    expect(await page.evaluate(name=>JSON.parse(localStorage.getItem(name)),k)).toEqual(v);
  }
  expect(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
