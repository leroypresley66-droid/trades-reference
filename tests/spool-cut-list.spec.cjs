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
