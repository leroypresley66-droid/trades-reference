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

test('linked mixed-process WPS keeps joint, pass evidence and draft status offline',async({page,context})=>{
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await start(page,context); await job(page,'Procedure job'); await pipe(page);
  const card=page.locator('#offsetLayoutCard');
  await card.locator('summary').first().click();
  await page.locator('#layoutRise').fill('6');
  await page.locator('#layoutRun').fill('8');
  await page.locator('#layoutSize').selectOption('2');
  await page.locator('#layoutGap').fill('0.125');
  await calculate(card); await add(card);
  await page.locator('#newSpoolName').fill('PW-4');
  await page.locator('#pieceMark').fill('Riser');
  await page.locator('#pieceQty').fill('2');
  await page.locator('#pieceSchedule').fill('40');
  await save(page);
  const home=page.locator('#fieldNav [data-screen=dashboard]');
  await home.click();
  await page.getByRole('button',{name:'Open cut sheet'}).click();
  await page.locator('#sawRows').getByRole('button',{name:'Record actual cut · Riser #1'}).click();
  await page.locator('#cutActual').fill('31');
  await page.locator('#cutDisposition').selectOption('Rework');
  await page.locator('#cutReworkNote').fill('Trim Riser #1');
  await page.getByRole('button',{name:'Save cut record'}).click();
  await page.locator('#sawRows').getByRole('button',{name:'Mark Riser #2 cut'}).click();
  await expect(page.locator('#sawRows strong')).toHaveText(['Riser #1']);
  await home.click();
  await page.getByRole('button',{name:'Next fit-up · Riser #2'}).click();
  await page.getByLabel('Status for Riser #2').selectOption('Fit checked');
  await home.click();
  await page.locator('#homeSpoolJoint').click();
  await page.locator('#jointProcedure').click();
  await expect(page.locator('#pg_jointContext')).toContainText('PW-4 · Riser #2 · End A · NPS 2 · Sch 40 · Spool calculator gap 0.125 in');
  await expect(page.locator('#pg_sch')).toHaveValue('40');
  await expect(page.locator('#pg_dia')).toHaveValue('');
  await page.locator('#pg_mat').selectOption('ASTM A106 Grade B');
  await page.locator('#pg_joint').selectOption('V-groove');
  await page.locator('#pg_stage_Root').click();
  await page.locator('#pgp_process').selectOption('GTAW');
  await page.locator('#pgp_basis').selectOption('Measured');
  await page.locator('#pg_stage_Fill').click();
  await page.locator('#pgp_process').selectOption('FCAW-G');
  await page.locator('#pgp_basis').selectOption('Manufacturer reference');
  await page.locator('#pg_stage_Cap').click();
  await page.locator('#pgp_process').selectOption('FCAW-G');
  await page.locator('#pgp_basis').selectOption('Operator reported');
  await page.locator('#pg_stage_Root').click();
  await expect(page.locator('#pgp_process')).toHaveValue('GTAW');
  await expect(page.locator('#pgp_basis')).toHaveValue('Measured');
  await expect(page.locator('#pg_stageBasis_Fill')).toHaveText('Manufacturer reference');
  await page.getByRole('button',{name:'Build WPS draft',exact:true}).click();
  const output=page.locator('#pg_output');
  await expect(output).toContainText('PRELIMINARY DRAFT');
  await expect(output).toContainText('Items to verify');
  await expect(output.getByRole('img',{name:/joint cross-section/i})).toBeVisible();
  await expect(output).toContainText('Operator reported');
  const print = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download draft',exact:true}).click();
  const file = await print;
  const exported = await require('node:fs/promises').readFile(await file.path(),'utf8');
  expect(exported).toContain('PRELIMINARY DRAFT');
  expect(exported).toContain('Manufacturer reference');
  expect(exported).toContain('Items to verify');
  page.once('dialog',dialog=>dialog.accept('PW-4 draft'));
  await page.getByRole('button',{name:'Save draft',exact:true}).click();
  await page.reload();
  await home.click();
  await expect(page.locator('#homeSpoolNext')).toContainText('Rework · Riser #1');
  await page.locator('#homeSpoolJoint').click();
  await expect(page.locator('#jointProcedure')).toContainText('GTAW-FCAW-001 rev 0');
  await page.locator('#jointProcedure').click();
  await expect(output).toContainText('PW-4 · Riser #2 · End A');
  await expect(page.locator('#pg_stageBasis_Root')).toHaveText('Measured');
  await expect(page.locator('#pg_stageBasis_Fill')).toHaveText('Manufacturer reference');
  expect(errors).toEqual([]);
});

test('B-12 material pull groups four pipe pieces, three elbows and two flanges offline', async({page,context})=>{
  await start(page,context);
  await job(page,'Marine Institute training');
  await pipe(page);

  // Drawing PS-036-B-12 rev. 0 supplies the marks and material quantities.
  // These calculator inputs are test data. The drawing does not assign final cut lengths.
  const offset=page.locator('#offsetLayoutCard');
  await offset.locator('summary').first().click();
  await page.locator('#layoutRise').fill('6');
  await page.locator('#layoutRun').fill('8');
  await page.locator('#layoutSize').selectOption('3');
  await calculate(offset);
  for (const number of ['01','02','03','04']) {
    await add(offset);
    if (number === '01') await page.locator('#newSpoolName').fill('B-12');
    await page.locator('#pieceMark').fill('B-12-'+number);
    await page.locator('#pieceSchedule').fill('80');
    await save(page);
  }

  const pull=page.locator('#materialPull');
  await pull.locator('summary').click();
  const rows=pull.getByRole('rowgroup').last().getByRole('row');
  const addFitting=async (size,type,spec,qty) => {
    await pull.getByRole('button',{name:'Add fitting'}).click();
    const editor=page.getByRole('dialog',{name:'Add fitting'});
    await editor.getByLabel('Nominal size').fill(size);
    await editor.getByLabel('Fitting type').fill(type);
    await editor.getByLabel('Schedule, class or material').fill(spec);
    await editor.getByLabel('Quantity').fill(qty);
    await editor.getByRole('button',{name:'Save fitting'}).click();
    await expect(editor).toBeHidden();
  };
  const elbows=rows.filter({hasText:'90° butt-weld elbow'});
  await addFitting('NPS 3','90° butt-weld elbow','Schedule 80','2');
  await addFitting('3″','90° butt-weld elbow','Sch 80','1');
  await addFitting('NPS 3','Slip-on flange','Class 150 RF','2');
  await addFitting('NPS 2','90° butt-weld elbow','Schedule 80','1');
  await expect(elbows).toHaveCount(2);
  const otherSize=elbows.filter({hasText:'NPS 2'});
  await otherSize.getByRole('button',{name:/Edit NPS 2/}).click();
  const editor=page.getByRole('dialog',{name:'Edit fitting'});
  await editor.getByLabel('Quantity').fill('2');
  await editor.getByRole('button',{name:'Save fitting'}).click();
  await expect(otherSize.getByRole('cell',{name:'2',exact:true})).toBeVisible();
  await otherSize.getByRole('button',{name:/Edit NPS 2/}).click();
  await editor.getByRole('button',{name:'Remove fitting'}).click();

  async function verifyDrawingQuantities() {
    await expect(pull.getByRole('heading',{name:'B-12 materials'})).toBeVisible();
    await expect(rows).toHaveCount(3);
    await expect(rows.locator('td:first-child')).toHaveText(['NPS 3','NPS 3','NPS 3']);
    const pipeRow=rows.filter({hasText:'Pipe pieces'});
    await expect(pipeRow).toContainText('B-12-01, B-12-02, B-12-03, B-12-04');
    await expect(pipeRow.getByRole('cell',{name:'Schedule 80',exact:true})).toBeVisible();
    await expect(pipeRow.getByRole('cell',{name:'4',exact:true})).toBeVisible();
    await expect(elbows.getByRole('cell',{name:'3',exact:true})).toBeVisible();
    const flanges=rows.filter({hasText:'Slip-on flange'});
    await expect(flanges.getByRole('cell',{name:'Class 150 RF',exact:true})).toBeVisible();
    await expect(flanges.getByRole('cell',{name:'2',exact:true})).toBeVisible();
  }
  await verifyDrawingQuantities();
  await page.reload();
  await pipe(page);
  await page.locator('#spoolPanel > summary').click();
  await pull.locator('summary').click();
  await verifyDrawingQuantities();
  await job(page,'Unrelated job');
  await pipe(page);
  await expect(pull).toBeHidden();
});

test('B-12 capacity, rolling geometry and fitting takeoffs reopen with identical saved inputs offline', async({page,context})=>{
  test.setTimeout(90000);
  await start(page,context);
  await job(page,'B-12 formulas');
  await pipe(page);
  const fit=page.locator('#fitCard');
  await fit.locator('summary').first().click();
  await page.locator('#fitNps').selectOption('3');
  await page.locator('#fitA').selectOption('Custom');
  await page.locator('#fitB').selectOption('Custom');
  await page.locator('#fitTA').fill('2');
  await page.locator('#fitTB').fill('3');
  await page.locator('#fitGap').fill('1/4');

  // Use the drawing's piece marks with test spans. The B-12 drawing does not supply final cuts.
  for (const [mark,span] of [['01','60'],['02','72'],['03','84'],['04','96']]) {
    await page.locator('#fitDistance').fill(span);
    await calculate(fit);
    await add(fit);
    if (mark === '01') await page.locator('#newSpoolName').fill('B-12');
    await page.locator('#pieceMark').fill('B-12-'+mark);
    await page.locator('#pieceSchedule').fill('80');
    await save(page);
  }

  async function saveCalculation(card,result) {
    const text=await result.innerText();
    await card.getByRole('button',{name:'Save to job',exact:true}).click();
    await expect(page.locator('#jobSelect option:checked')).toHaveText('B-12 formulas');
    await page.locator('#jobSubmit').click();
    await expect(page.locator('#jobDialog')).toBeHidden();
    return text;
  }
  const fitResult=page.locator('#fitResult');
  await expect(fitResult).toContainText('90 3/4 in (90.750 decimal)');
  const savedFit=await saveCalculation(fit,fitResult);

  const tools=page.locator('#fieldNav [data-screen=toolDirectory]');
  await tools.click();
  await page.locator('#tabs [data-tab=formulas]').click();
  const search=page.locator('#formulaSearch');
  await search.fill('clocking rise');
  const shortcuts=page.locator('#formulaWorkflows');
  await expect(shortcuts.getByRole('button',{name:'Fitting takeoffs'})).toBeHidden();
  await shortcuts.getByRole('button',{name:'Rolling offset'}).click();
  const rolling=page.locator('#rollingCard');
  await page.locator('#rollSeries').selectOption('measured');
  await page.locator('#rise').fill('3');
  await page.locator('#roll').fill('4');
  await page.locator('#rollSide').selectOption('left');
  await calculate(rolling);
  const rollingResult=page.locator('#offsetResult');
  await expect(rollingResult).toContainText('centerline travel: 7.071 in');
  const savedRoll=await saveCalculation(rolling,rollingResult);

  await tools.click();
  await page.locator('#tabs [data-tab=formulas]').click();
  await search.fill('water weight');
  await shortcuts.getByRole('button',{name:'Pipe capacity & filled weight'}).click();
  const fill=page.locator('#pipeFillCard'), fillResult=page.locator('#fillResult');
  await fill.getByRole('button',{name:'Use active spool cut lengths'}).click();
  await expect(page.locator('#fillLength')).toHaveValue('24.25');
  await page.locator('#fillId').fill('2.9');
  await page.locator('#fillOd').fill('3 1/2');
  await calculate(fill);
  const volumeCubicInches=Math.PI * 1.45**2 * 291;
  const steelPounds=Math.PI * (1.75**2-1.45**2) * 291 * .283;
  const waterPounds=volumeCubicInches / 1728 * 62.4;
  const display=value=>Number(value.toPrecision(9)).toString();
  for (const [label,value] of [
    ['Pipe capacity',display(volumeCubicInches/231)+' US gal'],
    ['Empty pipe weight',display(steelPounds)+' lb'],
    ['Fresh water weight',display(waterPounds)+' lb'],
    ['Filled pipe weight',display(steelPounds+waterPounds)+' lb']
  ]) {
    await expect(fillResult.getByRole('row',{name:new RegExp(label)}).getByRole('cell').last()).toHaveText(value);
  }
  await expect(fillResult).toContainText('B-12-01 × 1 (54.75 in), B-12-02 × 1 (66.75 in), B-12-03 × 1 (78.75 in), B-12-04 × 1 (90.75 in)');
  const savedFill=await saveCalculation(fill,fillResult);

  await page.reload();
  async function reopen(title,card,result,original) {
    await page.locator('#fieldNav [data-screen=notes]').click();
    const jobs=page.locator('#jobFolders');
    const folder=jobs.locator('details').filter({hasText:'B-12 formulas'});
    const heading=folder.locator('summary').first();
    if (!await folder.evaluate(el=>el.open)) await heading.click();
    await folder.locator('.card').filter({has:page.getByText(title,{exact:true})})
      .getByRole('button',{name:'Open saved calculation',exact:true}).click();
    await expect(result).toBeVisible();
    expect(await result.innerText()).toBe(original);
    await card.getByText('Original saved result',{exact:true}).click();
    await expect(card.locator('.savedFormulaResult pre')).toContainText(original);
  }
  await reopen('Pipe capacity and filled weight',fill,fillResult,savedFill);
  await expect(page.locator('#fillLength')).toHaveValue('24.25');
  await expect(page.locator('#fillOd')).toHaveValue('3 1/2');
  await expect(page.locator('#fillId')).toHaveValue('2.9');
  await reopen('Rolling offset',rolling,rollingResult,savedRoll);
  await expect(page.locator('#rise')).toHaveValue('3');
  await expect(page.locator('#roll')).toHaveValue('4');
  await expect(page.locator('#rollSide')).toHaveValue('left');
  await reopen('Fitting takeoff and cut length',fit,fitResult,savedFit);
  await expect(page.locator('#fitDistance')).toHaveValue('96');
  await expect(page.locator('#fitTA')).toHaveValue('2');
  await expect(page.locator('#fitTB')).toHaveValue('3');
  await expect(page.locator('#fitGap')).toHaveValue('1/4');
});

test('pipe capacity solves for metric length with either a bore or OD and wall', async({page,context})=>{
  await start(page,context);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=formulas]').click();
  await page.getByRole('button',{name:'Pipe capacity & filled weight'}).click();
  const card=page.locator('#pipeFillCard'), result=page.locator('#fillResult');
  await page.locator('#fillUnits').selectOption('metric');
  await page.locator('#fillMode').selectOption('length');
  await page.locator('#fillId').fill('50');
  await page.locator('#fillCapacity').fill(String(Math.PI * 25**2 / 1000));
  await calculate(card);
  await expect(result).toContainText('Total straight length1 m');
  await expect(result).toContainText('Enter actual OD to include the pipe.');
  await page.locator('#fillBasis').selectOption('wall');
  await page.locator('#fillOd').fill('60');
  await page.locator('#fillWall').fill('5');
  await calculate(card);
  await expect(result).toContainText('Total straight length1 m');
  await expect(result).toContainText('Filled pipe weight');
  await page.locator('#fillWall').fill('30');
  await calculate(card);
  await expect(result).toContainText('Actual ID must be positive');
  await expect(card.getByRole('button',{name:'Save to job',exact:true})).toBeHidden();
});

test('B-12 planned and actual worksheet revisions preserve trimmed and missing cuts offline',async({page,context})=>{
  test.setTimeout(100000);
  await start(page,context);
  await job(page,'B-12 worksheet');
  await pipe(page);
  const fit=page.locator('#fitCard');
  await fit.locator('summary').first().click();
  await page.locator('#fitNps').selectOption('3');
  await page.locator('#fitA').selectOption('Custom');
  await page.locator('#fitB').selectOption('Custom');
  await page.locator('#fitTA').fill('2');
  await page.locator('#fitTB').fill('3');
  await page.locator('#fitGap').fill('1/4');

  // The B-12 drawing supplies the four marks. Spans, takeouts and cut measurements are test data.
  for (const [mark,span] of [['01','60'],['02','72'],['03','84'],['04','96']]) {
    await page.locator('#fitDistance').fill(span);
    await calculate(fit);
    await add(fit);
    if (mark === '01') await page.locator('#newSpoolName').fill('B-12');
    await page.locator('#pieceMark').fill('B-12-'+mark);
    await page.locator('#pieceSchedule').fill('80');
    await save(page);
  }

  const home=page.locator('#fieldNav [data-screen=dashboard]');
  const tools=page.locator('#fieldNav [data-screen=toolDirectory]');
  const records=page.locator('#fieldNav [data-screen=notes]');
  const fill=page.locator('#pipeFillCard');
  const totals=page.locator('#fillWorksheetTotals');
  const pieces=page.locator('#fillWorksheetPieces');

  async function cutSheet() {
    await home.click();
    await page.getByRole('button',{name:'Open cut sheet'}).click();
    await page.locator('#sawFilter').selectOption('all');
  }
  async function record(action,mark,length,disposition='Cut',note='') {
    await page.locator('#sawRows').getByRole('button',{name:action+' · '+mark,exact:true}).click();
    await page.locator('#cutActual').fill(length);
    await page.locator('#cutDisposition').selectOption(disposition);
    await page.locator('#cutReworkNote').fill(note);
    await page.getByRole('button',{name:'Save cut record'}).click();
    await expect(page.locator('#cutRecordDialog')).toBeHidden();
  }
  async function worksheet() {
    await tools.click();
    await page.locator('#tabs [data-tab=formulas]').click();
    await page.locator('#formulaWorkflows').getByRole('button',{name:'Planned vs. actual spool'}).click();
    await expect(page.locator('#formulas')).toBeVisible();
    await expect(page.locator('#pipe')).toBeHidden();
    await fill.getByRole('button',{name:'Load current spool measurements'}).click();
  }
  async function checkTotals(actualLength,pairedLength,coverage) {
    const boreArea=Math.PI*1.45**2;
    const metalArea=Math.PI*(1.75**2-1.45**2);
    const display=value=>Number(value.toPrecision(9)).toString();
    const gallon=value=>display(boreArea*value/231)+' US gal';
    const loaded=value=>display(value*(metalArea*.283+boreArea*62.4/1728))+' lb';
    await expect(totals.getByRole('row',{name:/Pipe capacity/}).getByRole('cell'))
      .toHaveText(['Pipe capacity',gallon(291),gallon(pairedLength),gallon(actualLength)]);
    await expect(totals.getByRole('row',{name:/Filled pipe weight/}).getByRole('cell'))
      .toHaveText(['Filled pipe weight',loaded(291),loaded(pairedLength),loaded(actualLength)]);
    await expect(fill.locator('#fillResult')).toContainText(coverage);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(()=>window.innerWidth));
    await expect(pieces.getByRole('row',{name:/B-12-04/})).toContainText('Missing actual length');
  }
  async function saveRevision(revision) {
    await fill.getByRole('button',{name:'Save worksheet revision'}).click();
    await expect(fill.getByRole('status').filter({hasText:'Saved revision '+revision})).toBeVisible();
  }

  await cutSheet();
  await record('Record actual cut','B-12-01','55');
  await record('Record actual cut','B-12-02','66.75');
  await record('Record actual cut','B-12-03','78.75');
  await worksheet();
  await page.locator('#fillBasis').selectOption('wall');
  await page.locator('#fillOd').fill('3 1/2');
  await page.locator('#fillWall').fill('0.3');
  await calculate(fill);
  const partial='3 of 4 measured pieces included · 1 missing actual length · 0 in rework';
  await checkTotals(200.5,200.25,partial);
  await expect(pieces.getByRole('row',{name:/B-12-01/})).toContainText('+0.25 in');
  await saveRevision(1);

  await cutSheet();
  await record('Update cut record','B-12-01','55','Rework','Trim and recheck');
  await worksheet();
  await calculate(fill);
  await checkTotals(145.5,145.5,'2 of 4 measured pieces included · 1 missing actual length · 1 in rework');
  await expect(pieces.getByRole('row',{name:/B-12-01/})).toContainText('Rework · excluded');

  await cutSheet();
  await record('Update cut record','B-12-01','54.5','Cut','Trimmed and measured');
  await worksheet();
  await calculate(fill);
  await checkTotals(200,200.25,partial);
  await expect(pieces.getByRole('row',{name:/B-12-01/})).toContainText('-0.25 in');
  await saveRevision(2);

  await page.reload();
  for (const [revision,actualLength,delta] of [[1,200.5,'+0.25 in'],[2,200,'-0.25 in']]) {
    await records.click();
    const folder=page.locator('#jobFolders > details').filter({hasText:'B-12 worksheet'});
    if (!await folder.evaluate(el=>el.open)) await folder.locator('summary').click();
    await folder.locator('.card').filter({hasText:'Spool worksheet · B-12 · Rev '+revision})
      .getByRole('button',{name:'Open saved calculation'}).click();
    await expect(page.locator('#formulas')).toBeVisible();
    await expect(page.locator('#fillOd')).toHaveValue('3 1/2');
    await expect(page.locator('#fillWall')).toHaveValue('0.3');
    await checkTotals(actualLength,200.25,partial);
    await expect(pieces.getByRole('row',{name:/B-12-01/})).toContainText(delta);
  }
});
