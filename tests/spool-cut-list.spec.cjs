const {test,expect} = require('@playwright/test');

async function start(page,context) {
  await page.goto('index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
}
async function job(page,name) {
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await page.locator('#homeJobNew').click();
  await page.locator('#jobName').fill(name);
  await page.locator('#jobSubmit').click();
  await expect(page.locator('#homeJob option:checked')).toHaveText(name);
}
async function pipe(page) {
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=pipe]').click();
}
async function calculate(card) { await card.locator('.calcAction').first().click(); }
async function add(card) { await card.getByRole('button',{name:'Add to spool cut list',exact:true}).click(); }
async function save(page) {
  await page.locator('#pieceSave').click();
  await expect(page.locator('#spoolDialog')).toBeHidden();
}
test('rolling spool pieces duplicate independently and reopen in the right job offline',async({page,context})=>{
  await start(page,context); await job(page,'Pump room'); await pipe(page);
  const card = page.locator('#rollingCard');
  await card.locator('summary').first().click();
  await page.locator('#angle').fill('45');
  await page.locator('#rise').fill('6');
  await page.locator('#roll').fill('8');
  await page.locator('#rollSeries').selectOption('measured');
  await calculate(card);
  await expect(card.getByRole('button',{name:'Add to spool cut list'})).toBeHidden();
  await page.locator('#rollA').fill('2');
  await page.locator('#rollB').fill('2');
  await page.locator('#rollGap').fill('1/8');
  await calculate(card); await add(card);
  await page.locator('#newSpoolName').fill('P-14');
  await page.locator('#pieceNote').fill('North end');
  await save(page);
  const rows = page.locator('#spoolPieces > .card');
  await expect(rows.first()).toContainText('9 7/8 in (9.892 in)');
  await expect(rows.first()).toContainText('53.13° right of vertical');
  await rows.first().getByRole('button',{name:'Duplicate piece'}).click();
  await expect(page.locator('#rollGap')).toHaveValue('1/8');
  await page.locator('#rise').fill('6 3/8');
  await calculate(card); await add(card);
  await expect(page.locator('#pieceMark')).toHaveValue('Piece 2');
  await expect(page.locator('#pieceNote')).toHaveValue('North end');
  await page.locator('#pieceQty').fill('2');
  await save(page);
  await rows.nth(0).getByRole('combobox').selectOption('Fit checked');
  await rows.nth(1).getByRole('combobox').selectOption('Cut');
  await job(page,'Boiler'); await pipe(page);
  await expect(rows).toHaveCount(0);
  await page.reload();
  await page.locator('#fieldNav [data-screen=notes]').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export backup',exact:true}).click();
  const backup = JSON.parse(await require('node:fs/promises').readFile(await (await download).path(),'utf8'));
  page.on('dialog',d => d.accept());
  async function restore(data) {
    await page.locator('#notes input[type=file]').setInputFiles({
      name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    });
    await expect(page.locator('#notes input[type=file]')).toHaveValue('');
  }
  await restore({...backup,jobFolders:[]});
  await expect(page.locator('#jobFolders summary')).toHaveCount(0);
  await restore(backup);
  await page.locator('#jobFolders summary').filter({hasText:'Pump room'}).click();
  await page.getByRole('button',{name:'Open spool cut list'}).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Piece 1 · Qty 1 · 9 7/8 in');
  await expect(rows.nth(1)).toContainText((Math.hypot(6.375,8)*Math.SQRT2-4.25).toFixed(3)+' in');
  await expect(rows.nth(0).getByRole('combobox')).toHaveValue('Fit checked');
  await expect(rows.nth(1).getByRole('combobox')).toHaveValue('Cut');
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('jobFolders')));
  expect(data[1].entries).toHaveLength(0);
  const pieces = data[0].entries[0].spool.pieces;
  expect(pieces.map(p=>p.task.values.rise)).toEqual(['6','6 3/8']);
  expect(pieces.every(p=>p.task.values.rollA==='2' && p.task.values.rollB==='2' && p.task.values.rollGap==='1/8')).toBe(true);
  await rows.nth(1).getByRole('spinbutton').fill('2');
  await expect(rows.nth(1).getByRole('combobox')).toHaveValue('Planned');
  // v2.152 backups have a single status for the whole quantity.
  const legacy=backup.jobFolders[0].entries[0].spool.pieces[1];
  delete legacy.unitStates; legacy.state='Cut';
  await page.locator('#fieldNav [data-screen=notes]').click();
  await restore(backup);
  const folderRow=page.locator('#jobFolders > details').filter({has:page.locator('summary',{hasText:'Pump room'})});
  if (!await folderRow.evaluate(el=>el.open)) await folderRow.locator('summary').click();
  await folderRow.getByRole('button',{name:'Open spool cut list'}).click();
  await rows.nth(1).getByRole('spinbutton').fill('2');
  await expect(rows.nth(1).getByRole('combobox')).toHaveValue('Cut');
  await rows.nth(1).getByRole('combobox').selectOption('Fit checked');
  await expect(rows.nth(1)).toContainText('2 of 2 cut · 1 of 2 fit checked');
  await rows.nth(1).getByRole('spinbutton').fill('1');
  await expect(rows.nth(1).getByRole('combobox')).toHaveValue('Cut');
});
test('offset and fitting cuts share a spool and reject conflicting marks offline',async({page,context})=>{
  await start(page,context); await job(page,'Header'); await pipe(page);
  const offset = page.locator('#offset45Card'), fit = page.locator('#fitCard');
  await offset.locator('summary').first().click();
  await page.locator('#offset45Series').selectOption('measured');
  for (const [id,v] of Object.entries({offset45A:'1 3/8',offset45B:'1 3/8',offset45Gap:'1/8',offset45Distance:'12 3/8'}))
    await page.locator('#'+id).fill(v);
  await calculate(offset); await add(offset);
  await page.locator('#newSpoolName').fill('H-1'); await save(page);
  await fit.locator('summary').first().click();
  await page.locator('#fitA').selectOption('Custom'); await page.locator('#fitB').selectOption('Custom');
  await page.locator('#fitUnits').selectOption('mm');
  for (const [id,v] of Object.entries({fitDistance:'300',fitTA:'25',fitTB:'20',fitGap:'3'}))
    await page.locator('#'+id).fill(v);
  await calculate(fit); await add(fit);
  await expect(page.locator('#piecePreview')).toContainText('252 mm');
  await page.locator('#pieceMark').fill('Piece 1');
  await page.locator('#pieceSave').click();
  await expect(page.locator('#pieceError')).toContainText('already exists');
  await page.locator('#pieceMark').fill('Return'); await save(page);
  await expect(page.locator('#spoolPieces > .card')).toHaveCount(2);
  await expect(page.locator('#spoolPieces')).toContainText('14.501 in');
  await expect(page.locator('#spoolPieces')).toContainText('Return · Qty 1 · 252 mm');
  await page.locator('#fitDistance').fill('1'); await calculate(fit);
  await expect(fit.getByRole('button',{name:'Add to spool cut list'})).toBeHidden();
});

test('Home remembers the selected spool and threaded cuts preserve engagement offline',async({page,context})=>{
  await start(page,context); await job(page,'Steam');
  await expect(page.locator('#homeResumeSpool')).toBeHidden();
  await pipe(page);
  const card = page.locator('#threadCard');
  await card.locator('summary').click();
  for (const [id,v] of Object.entries({threadFaceA:'1 1/2',threadFaceB:'1 1/4',threadEngA:'1/2',threadEngB:'3/8'}))
    await page.locator('#'+id).fill(v);
  await calculate(card);
  await expect(card.getByRole('button',{name:'Add to spool cut list'})).toBeHidden();
  await page.locator('#threadDistance').fill('20');
  await calculate(card); await add(card);
  await expect(page.locator('#piecePreview')).toContainText('18 1/8 in');
  await page.locator('#newSpoolName').fill('Steam 1'); await save(page);
  await page.getByRole('button',{name:'Duplicate piece'}).click();
  await expect(page.locator('#threadEngB')).toHaveValue('3/8');
  await page.locator('#threadDistance').fill('24');
  await calculate(card); await add(card);
  await page.locator('#pieceSpool').selectOption('');
  await page.locator('#newSpoolName').fill('Steam 2'); await save(page);
  await page.locator('#sawSheet > summary').click();
  await expect(page.locator('#sawHeading')).toHaveText('Steam · Steam 2');
  await expect(page.locator('#sawRows')).toContainText('22 1/8 in');
  await page.locator('#spoolList').selectOption({label:'Steam 1'});
  await expect(page.locator('#sawHeading')).toHaveText('Steam · Steam 1');
  await expect(page.locator('#sawRows')).toContainText('18 1/8 in');
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await expect(page.locator('#homeSpoolNext')).toContainText('Steam 1 · Next cut · Piece 1 · 18 1/8 in');
  await job(page,'Cooling');
  await expect(page.locator('#homeResumeSpool')).toBeHidden();
  await page.locator('#homeJob').selectOption({label:'Steam'});
  await page.reload();
  await page.locator('#homeResumeSpool').click();
  await expect(page.locator('#spoolList option:checked')).toHaveText('Steam 1');
  await expect(page.locator('#spoolPieces > .card')).toBeFocused();
  await page.getByLabel('Status for Piece 1').selectOption('Fit checked');
  await expect(page.getByRole('button',{name:'Weld log · End A'})).toHaveCount(0);
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await expect(page.locator('#homeSpoolNext')).toContainText('No open cuts, fit-ups or joints');
});

test('two risers keep separate fit-up states and Home resumes unfinished joints offline',async({page,context})=>{
  await start(page,context); await job(page,'Process water'); await pipe(page);
  const card=page.locator('#offsetLayoutCard');
  await card.locator('summary').first().click();
  await page.locator('#layoutUnit').selectOption('mm');
  await page.locator('#layoutRise').fill('300'); await page.locator('#layoutRun').fill('400');
  await page.locator('#layoutSize').selectOption('2'); await page.locator('#layoutGap').fill('2');
  await calculate(card); await add(card);
  await expect(page.locator('#piecePreview')).toContainText('445.2 mm');
  await page.locator('#newSpoolName').fill('PW-3'); await page.locator('#pieceMark').fill('Riser');
  await page.locator('#pieceQty').fill('2'); await save(page);
  const row=page.locator('#spoolPieces > .card');
  await expect(row).toContainText('36.87° each, opposite turns');
  const endA=row.getByRole('button',{name:'Weld log · End A'}), endB=row.getByRole('button',{name:'Weld log · End B'});
  await expect(endA).toHaveCount(0);
  await row.getByLabel('Status for Riser #1').selectOption('Cut');
  await expect(row).toContainText('1 of 2 cut · 0 of 2 fit checked');
  await row.getByRole('spinbutton').fill('2');
  await row.getByLabel('Status for Riser #2').selectOption('Fit checked');
  await expect(row).toContainText('2 of 2 cut · 1 of 2 fit checked');
  await page.reload();
  const fit=page.locator('#homeSpoolFit'), joint=page.locator('#homeSpoolJoint');
  await expect(fit).toHaveText('Next fit-up · Riser #1');
  await expect(joint).toHaveText('Start joint · Riser #2 · End A');
  await fit.click();
  await expect(row.getByLabel('Status for Riser #1')).toHaveValue('Cut');
  await expect(endA).toHaveCount(0);
  await expect(endB).toHaveCount(0);
  async function resume() {
    await page.locator('#fieldNav [data-screen=dashboard]').click();
    await page.locator('#homeResumeSpool').click();
  }
  async function pass(stage) {
    await page.locator('#rotaryLogForm [name=stage]').selectOption(stage);
    await page.locator('#logSave').click();
    await expect(page.locator('#rotaryLogStatus')).toContainText('saved to',{ignoreCase:true});
  }
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await joint.click();
  await expect(page.locator('#logWeld')).toHaveValue('PW-3 · Riser #2 · End A');
  await page.locator('#logWeld').fill('W-17');
  await pass('Root');
  await page.reload();
  await expect(joint).toHaveText('Continue joint · Riser #2 · End A');
  await joint.click();
  await expect(page.locator('#logWeld')).toHaveValue('W-17');
  await expect(page.locator('#rotaryLogLocation')).toContainText('Riser #2 · End A');
  await pass('Fill');
  await resume(); await row.getByRole('spinbutton').fill('2'); await endA.click();
  await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 3');
  await pass('Cap');
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await expect(joint).toHaveText('Continue joint · Riser #2 · End A');
  await joint.click(); await page.getByRole('button',{name:'Mark joint complete'}).click();
  await expect(page.locator('#logSave')).toBeDisabled();
  await page.reload();
  await expect(fit).toHaveText('Next fit-up · Riser #1');
  await expect(joint).toHaveText('Start joint · Riser #2 · End B');
  await fit.click();
  await row.getByRole('spinbutton').fill('2'); await endA.click();
  await page.getByRole('button',{name:'Reopen joint'}).click();
  await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 4');
  await page.getByRole('button',{name:'Mark joint complete'}).click();
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await joint.click();
  await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 1'); await pass('Root');
  await resume(); await row.getByRole('spinbutton').fill('1'); await expect(endA).toHaveCount(0);
  await row.getByLabel('Status for Riser #1').selectOption('Fit checked'); await endA.click();
  await pass('Root');
  const logs=await page.evaluate(()=>JSON.parse(localStorage.getItem('jobFolders'))[0].entries.filter(e=>e.passLog).map(e=>e.passLog));
  expect(logs.map(l=>[l.joint.number,l.joint.end,l.passes.length])).toEqual([[2,'A',3],[2,'B',1],[1,'A',1]]);
});

test('active spool saw sheet sends only the first of two risers to fit-up offline',async({page,context})=>{
  await start(page,context); await job(page,'Utility room'); await pipe(page);
  const card=page.locator('#offsetLayoutCard');
  await card.locator('summary').first().click();
  await page.locator('#layoutUnit').selectOption('mm');
  await page.locator('#layoutRise').fill('300'); await page.locator('#layoutRun').fill('400');
  await page.locator('#layoutSize').selectOption('2'); await page.locator('#layoutGap').fill('2');
  await calculate(card); await add(card);
  await page.locator('#newSpoolName').fill('Supply');
  await page.locator('#pieceMark').fill('Riser'); await page.locator('#pieceQty').fill('2');
  await page.locator('#pieceSchedule').fill('40'); await save(page);
  const home=page.locator('#fieldNav [data-screen=dashboard]');
  const openSheet=page.getByRole('button',{name:'Open cut sheet'});
  const saw=page.locator('#sawRows'), names=saw.locator('strong');
  await home.click(); await openSheet.click();
  await expect(page.locator('#sawHeading')).toHaveText('Utility room · Supply');
  await expect(names).toHaveText(['Riser #1','Riser #2']);
  await expect(saw.locator('.sawRow').first()).toContainText('445.2 mm');
  await expect(saw.locator('.sawRow').first()).toContainText('NPS 2 · Schedule 40');
  await expect(saw.locator('.sawRow').first()).toContainText('36.87° each, opposite turns');
  await saw.getByRole('button',{name:'Mark Riser #1 cut'}).click();
  await expect(names).toHaveText(['Riser #2']);
  await page.locator('#sawFilter').selectOption('all');
  await expect(names).toHaveText(['Riser #1','Riser #2']);
  await expect(saw.locator('.sawRow').first().getByText('Cut',{exact:true})).toBeVisible();
  await expect(saw.getByRole('button',{name:/^Mark .* cut$/})).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#homeSpoolNext')).toContainText('Next cut · Riser #2');
  const fit=page.getByRole('button',{name:'Next fit-up · Riser #1'});
  await fit.click();
  await expect(page.getByLabel('Status for Riser #1')).toHaveValue('Cut');
  await home.click(); await openSheet.click();
  await expect(names).toHaveText(['Riser #2']);
  await saw.getByRole('button',{name:'Mark Riser #2 cut'}).click();
  await expect(saw).toHaveText('No remaining cuts on this spool.');
  await home.click(); await job(page,'Other job');
  await expect(openSheet).toBeHidden();
});

test('actual cut and trimming keep two risers on separate offline paths',async({page,context})=>{
  await start(page,context); await job(page,'Utility room'); await pipe(page);
  const card=page.locator('#offsetLayoutCard');
  await card.locator('summary').first().click();
  await page.locator('#layoutUnit').selectOption('mm');
  await page.locator('#layoutRise').fill('300'); await page.locator('#layoutRun').fill('400');
  await page.locator('#layoutSize').selectOption('2'); await page.locator('#layoutGap').fill('2');
  await calculate(card); await add(card);
  await page.locator('#newSpoolName').fill('Supply');
  await page.locator('#pieceMark').fill('Riser'); await page.locator('#pieceQty').fill('2');
  await page.locator('#pieceSchedule').fill('40'); await save(page);
  const home=page.locator('#fieldNav [data-screen=dashboard]');
  const openSheet=page.getByRole('button',{name:'Open cut sheet'});
  await home.click(); await openSheet.click();
  const saw=page.locator('#sawRows');
  async function record(name,length,disposition,note='') {
    await saw.getByRole('button',{name}).click();
    await page.locator('#cutActual').fill(length);
    await page.locator('#cutDisposition').selectOption(disposition);
    await page.locator('#cutReworkNote').fill(note);
    await page.getByRole('button',{name:'Save cut record'}).click();
    await expect(page.locator('#cutRecordDialog')).toBeHidden();
  }
  await record('Record actual cut · Riser #1','448','Rework','Trim and recheck');
  await record('Record actual cut · Riser #2','445.2','Cut');
  await expect(saw.locator('strong')).toHaveText(['Riser #1']);
  await expect(saw).toContainText('448 mm · 2.8 mm long');
  await expect(saw).toContainText('Trim and recheck');
  await page.reload();
  await expect(page.locator('#homeSpoolNext')).toContainText('Rework · Riser #1');
  await page.getByRole('button',{name:'Next fit-up · Riser #2'}).click();
  await expect(page.getByLabel('Status for Riser #2')).toHaveValue('Cut');
  await expect(page.locator('#spoolPieces')).toContainText('Actual · 445.2 mm');
  await home.click(); await openSheet.click();
  await expect(saw.locator('strong')).toHaveText(['Riser #1']);
  await record('Update cut record · Riser #1','445.2','Cut','Trimmed and rechecked');
  await expect(saw).toHaveText('No remaining cuts on this spool.');
  await page.locator('#sawFilter').selectOption('all');
  await expect(saw.locator('.sawRow').first()).toContainText('Initial cut · 448 mm');
  await home.click();
  await expect(page.getByRole('button',{name:'Next fit-up · Riser #1'})).toBeVisible();
});
