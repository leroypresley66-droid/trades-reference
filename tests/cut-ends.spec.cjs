const {test,expect}=require('@playwright/test');
async function start(page,context){
 await page.goto('index.html');await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();
 await page.locator('#fieldNav [data-screen=toolDirectory]').click();await page.locator('#tabs [data-tab=pipe]').click();
 await page.locator('#fitCard > summary').click();
 await page.locator('#fitA').selectOption('Custom');await page.locator('#fitB').selectOption('Custom');
}
async function set(page,values){for(const [id,value] of Object.entries(values)){const el=page.locator('#'+id);if(await el.evaluate(n=>n.tagName==='SELECT'))await el.selectOption(value);else await el.fill(value);}}
async function calc(page){await page.locator('#fitCard .calcAction').click();}
const setup={fitEndMode:'ends',fitFromA:'reference',fitFromB:'reference',fitConnectionA:'weld',fitConnectionB:'weld',fitEndGapA:'1/8',fitEndGapB:'1/4',fitTA:'2',fitTB:'3',fitDistance:'24 1/2',fitPortA:'North elbow',fitPortB:'Tee branch'};
test('named ends use their own datums and gaps, retain precision and reject missing allowances offline',async({page,context})=>{
 await start(page,context);await set(page,setup);await calc(page);
 const out=page.locator('#fitResult');await expect(out).toContainText('19 1/8 in');await expect(out).toContainText('Gap at End A');await expect(out).toContainText('Gap at End B');
 const length=()=>page.locator('#fitResult table').getAttribute('data-cut-length');await expect.poll(length).toBe('19.125');
 await page.locator('#fitTapeStep').selectOption('8');await calc(page);await expect.poll(length).toBe('19.125');
 await page.locator('#fitUnits').selectOption('mm');await calc(page);expect(Number(await length())).toBeCloseTo(485.775,9);
 await page.locator('#fitUnits').selectOption('in');await calc(page);expect(Number(await length())).toBeCloseTo(19.125,9);
 await set(page,{fitFromA:'face',fitTA:''});await calc(page);expect(Number(await length())).toBeCloseTo(21.125,9);await expect(page.locator('#fitTA')).toHaveValue('');
 for(const width of [360,390,412]){await page.setViewportSize({width,height:800});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await set(page,{fitEndGapA:''});await calc(page);await expect(out).toContainText('known nonnegative gap at End A');await expect(out.locator('table')).toHaveCount(0);
 await expect(page.locator('#fitCard').getByRole('button',{name:'Add to spool cut list',exact:true})).toBeHidden();
 await set(page,{fitEndGapA:'0',fitConnectionA:'grooved',fitFromA:'reference',fitTA:'2'});await calc(page);expect(Number(await length())).toBeCloseTo(19.25,9);
 await set(page,{fitEndGapA:'1/8'});await calc(page);await expect(out).toContainText('no additional butt-weld gap');
 await set(page,{fitEndGapA:'0',fitDistance:'1'});await calc(page);await expect(out).toContainText('nonpositive cut length');
 await set(page,{fitDistance:String(Math.hypot(24,12)),fitTA:'5.562',fitTB:'9.38',fitFromA:'reference',fitConnectionA:'weld',fitEndGapA:'1/8',fitEndGapB:'1/8'});await calc(page);
 expect(Number(await length())).toBeCloseTo(Math.hypot(24,12)-5.562-9.38-.25,10);
 await set(page,{fitFromA:'face'});await calc(page);expect(Number(await length())).toBeCloseTo(Math.hypot(24,12)-9.38-.25,10);
});
test('named ends reopen for the right offline spool and joint; legacy totals never become one joint gap',async({page,context})=>{
 await start(page,context);await page.locator('#fieldNav [data-screen=dashboard]').click();await page.locator('#homeJobNew').click();
 await page.locator('#jobName').fill('End review');await page.locator('#jobSubmit').click();
 await page.locator('#fieldNav [data-screen=toolDirectory]').click();await page.locator('#tabs [data-tab=pipe]').click();
 await set(page,setup);await calc(page);await page.locator('#fitCard').getByRole('button',{name:'Add to spool cut list',exact:true}).click();
 await page.locator('#newSpoolName').fill('P-Ends');await page.locator('#pieceMark').fill('N-01');await page.locator('#pieceSave').click();
 const record=await page.evaluate(()=>{
 const folder=readJobFolders().find(j=>j.name==='End review'),spool=folder.entries.find(e=>e.spool).spool,p=spool.pieces[0];
 p.state='Fit checked';const link={spoolId:spool.id,pieceId:p.id,number:1,end:'A'};
 const a=spoolCutList.procedureContext(folder,link),b=spoolCutList.procedureContext(folder,{...link,end:'B'});
 const values={...p.task.values};delete p.task.values.fitEndMode;
 const legacy=spoolCutList.procedureContext(folder,link);p.task.values=values;
 const welds=['weld','socket','threaded','grooved','open'].map(connection=>{p.task.values.fitConnectionA=connection;try{spoolCutList.jointInfo(folder,link);return [connection,true]}catch{return [connection,false]}});
 p.task.values=values;return {a,b,legacy,welds,folderId:folder.id,spoolId:spool.id};
 });
 expect(record.welds).toEqual([['weld',true],['socket',true],['threaded',false],['grooved',false],['open',false]]);expect(record.a.plannedGap).toBe('1/8 in');expect(record.b.plannedGap).toBe('1/4 in');expect(record.legacy.plannedGap).toBe('');expect(record.legacy.allowanceNote).toContain('end split unknown');
 await page.reload();await page.locator('#fieldNav [data-screen=toolDirectory]').click();await page.locator('#tabs [data-tab=pipe]').click();
 if(!await page.locator('#spoolPanel').evaluate(n=>n.open))await page.locator('#spoolPanel > summary').click();
 const piece=page.locator('#spoolPieces > .card').filter({hasText:'N-01'});await expect(piece).toContainText('North elbow');await expect(piece).toContainText('Tee branch');
 await piece.getByRole('button',{name:'Duplicate piece',exact:true}).click();
 await expect(page.locator('#fitEndMode')).toHaveValue('ends');await expect(page.locator('#fitEndGapA')).toHaveValue('1/8');await expect(page.locator('#fitEndGapB')).toHaveValue('1/4');
 await expect(page.locator('#fitPortA')).toHaveValue('North elbow');await calc(page);await expect(page.locator('#fitResult')).toContainText('19 1/8 in');
 expect(await page.evaluate(()=>spoolCutList.valid(readJobFolders().find(j=>j.name==='End review').entries.find(e=>e.spool).spool))).toBe(true);
 const legacy=await page.evaluate(()=>{
 const task=calculatorTasks.capture('fitCard');for(const id of cutEnds.fields)delete task.values[id];task.values.fitGap='1/4';
 const valid=calculatorTasks.valid(task);calculatorTasks.restore('fitCard',el=>task.values[el.id]);pipeFitCalc();
 return {valid,mode:$('fitEndMode').value,a:$('fitEndGapA').value,b:$('fitEndGapB').value,cut:$('fitResult').innerText};
 });
 expect(legacy.valid).toBe(true);expect(legacy.mode).toBe('total');expect(legacy.a).toBe('');expect(legacy.b).toBe('');expect(legacy.cut).toContain('Unknown · combined piece allowance');
});
test('unfinished end review can be saved as a job draft but cannot enter the saw list',async({page,context})=>{
 await start(page,context);await set(page,{...setup,fitEndGapA:''});await calc(page);
 await expect(page.locator('#fitCard').getByRole('button',{name:'Add to spool cut list',exact:true})).toBeHidden();
 await page.locator('#fitCard').getByRole('button',{name:'Save to job',exact:true}).click();
 await page.locator('#jobSelect').selectOption('');await page.locator('#jobName').fill('Draft end review');await page.locator('#jobSubmit').click();
 const saved=await page.evaluate(()=>readJobFolders().find(j=>j.name==='Draft end review').entries[0]);
 expect(saved.spool).toBeUndefined();expect(saved.task.values.fitEndGapA).toBe('');expect(saved.task.values.fitEndGapB).toBe('1/4');
 await page.reload();expect(await page.evaluate(()=>readJobFolders().find(j=>j.name==='Draft end review').entries[0])).toEqual(saved);
});
test('thread makeup and socket clearance stay inside their own takeoffs',async({page,context})=>{
 await start(page,context);await set(page,{fitNps:'1',fitA:'Custom',fitB:'Custom'});await set(page,{...setup,fitDistance:'24',fitConnectionA:'threaded',fitConnectionB:'socket',fitEndGapA:'0',fitEndGapB:'0'});await calc(page);
 await expect(page.locator('#fitResult')).toContainText('19 in');
 await set(page,{fitFromA:'face'});await calc(page);await expect(page.locator('#fitResult')).toContainText('Use the fitting reference point');
 await set(page,{fitFromA:'reference',fitEndGapB:'1/8'});await calc(page);await expect(page.locator('#fitResult')).toContainText('Thread makeup and socket clearance');
 const result=await page.evaluate(()=>{
 const options=[...$('fitA').options];$('fitA').value=options.find(o=>isThreadedFit(o.value)&&!o.disabled).value;pipeFitDefaults('A');
 $('fitB').value=[...$('fitB').options].find(o=>isSocketFit(o.value)&&!o.disabled).value;pipeFitDefaults('B');
 $('fitAdjustmentA').value='1/4';$('fitAdjustmentB').value='1/8';$('fitEndGapB').value='0';pipeFitCalc();
 return {a:Number($('fitTA').value),b:Number($('fitTB').value),cut:Number($('fitResult').querySelector('table').dataset.cutLength)};
 });
 expect(result.cut).toBeCloseTo(24-result.a-result.b,10);
});
