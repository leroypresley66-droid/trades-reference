const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
const v=require('../bray-valve-reference.js');
const source=require('../knowledge/fabrication.json').records.find(r=>r.id==='bray-30-31-nps4-disc-fit-201903');
const format=(r,u='mm')=>v.format(r,u);
const id='TRAIN-V1';
const dim=(value,unit='in',identity=id,documented=true)=>({value,unit,identity,documented});
const bound=(a,b=a,unit='in',identity=id,documented=true)=>({values:[a,b],unit,identity,documented});
test('all 9 original B/K rows and exact applicability, printed and calculated units remain distinct',()=>{
  expect(source.dimensionRows).toHaveLength(9);
  for(const series of ['30','31'])for(const x of source.dimensionRows){
    const r=v.lookup(series,x.nps);expect(r.dn).toBe(x.dn);
    expect([r.bIn,r.bMm,r.kIn,r.kMm].map(Number)).toEqual([x.faceToFaceBIn,x.faceToFaceBMm,x.discChordKIn,x.discChordKMm]);
  }
  const r=v.lookup('30','4');
  expect(format(v.parse(r.kIn,'in'))).toBe('90.678');expect(r.kMm).toBe('91');
  expect(format(v.parse(r.bIn,'in'))).toBe('50.8');
  for(const [s,n] of [['32','4'],['30','14'],['31','100'],['','4'],['31','']])expect(()=>v.lookup(s,n)).toThrow();
});
test('exact interval extrema and mixed units, identity, bounds and unknowns rejected',()=>{
 const A=bound('3.60'),B=bound('92.71','92.71','mm'),K=bound('3.57');
 const run=(left=A,right=B,chord=K)=>v.screen({left,right,chord,identity:id});
 let r=run();expect(format(r.lo)).toBe('0.762');expect(format(r.hi)).toBe('0.762');expect(r.status).toContain('preliminary');
 r=run(bound('91.44','91.44','mm'),B,bound('91','91','mm'));expect(format(r.lo)).toBe('0.44');
 r=run(K,B,K);expect(format(r.lo)).toBe('0');expect(r.status).toContain('Nonpositive');
 r=run(bound('3.5'));expect(format(r.lo)).toBe('-1.778');expect(r.status).toContain('Nonpositive');
 r=run(bound('3.57','3.63'),bound('3.64','3.66'),bound('3.56','3.58'));expect([format(r.lo),format(r.hi)]).toEqual(['-0.254','1.778']);expect(r.status).toContain('hold');
 r=run(bound('3.58','3.62'),bound('3.64','3.66'),bound('3.56','3.58'));expect([format(r.lo),format(r.hi)]).toEqual(['0','1.524']);expect(r.status).toContain('hold');
 r=run(bound('3.59','3.61'),bound('3.64','3.66'),bound('3.56','3.58'));expect([format(r.lo),format(r.hi)]).toEqual(['0.254','1.27']);
 expect(format(run(B,A).lo)).toBe('0.762');
 for(const invalid of [null,bound(''),bound('NaN'),bound(true),bound('-1'),bound('0'),bound('3.61','3.59'),bound('3.60','3.60','cm'),bound('3.60','3.60','in','OTHER'),bound('3.60','3.60','in',id,false)])
  expect(()=>run(invalid)).toThrow();
});
test('axial length, independently entered end allowances and signed line counterexample',()=>{
 const x={span:dim('36'),body:dim('2'),endA:dim('0'),endB:dim('0'),identity:id,compatible:true};
 expect(format(v.axial(x).remaining,'in')).toBe('34');
 expect(format(v.axial({...x,endA:dim('1/16'),endB:dim('1/16')}).remaining,'in')).toBe('33.875');
 expect(format(v.axial({...x,span:dim('914.4','mm'),body:dim('50.8','mm')}).remaining)).toBe('863.6');
 expect(format(v.axial({...x,endA:dim('1/16'),endB:dim('1/8')}).remaining,'in')).toBe('33.8125');
 for(const patch of [{compatible:false},{endA:null},{endB:dim('')},{endA:dim('-1/16')},{endB:dim('0','in',id,false)},{body:dim('36')},{body:dim('37')}])expect(()=>v.axial({...x,...patch})).toThrow();
 const p={span:dim('3.60'),chord:dim('3.57'),shift:dim('0.02'),identity:id};
 let r=v.placement(p);expect([format(r.total,'in'),format(r.left,'in'),format(r.right,'in')]).toEqual(['0.03','0.035','-0.005']);expect(r.status).toContain('hold');
 r=v.placement({...p,shift:dim('-0.02')});expect([format(r.left,'in'),format(r.right,'in')]).toEqual(['-0.005','0.035']);
 expect(v.placement({...p,shift:dim('0.015')}).status).toContain('hold');expect(()=>v.placement({...p,shift:dim('')})).toThrow();
});
async function open(page,context){
 await page.goto('/index.html');await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await page.locator('#fieldNav [data-screen=toolDirectory]').click();
 await page.locator('#tabs [data-tab=formulas]').click();await page.locator('#formulaSearch').fill('Bray');
 await expect(page.locator('#brayValveCard')).toBeVisible();await page.locator('#formulaWorkflows [data-formula-tool=brayValveCard]').click();
}
async function set(page,values){if(Object.hasOwn(values,'brMode'))await page.locator('#brMode').selectOption(values.brMode);for(const [id,value] of Object.entries(values)){if(id==='brMode')continue;const field=page.locator('#'+id);if(await field.evaluate(n=>n.tagName==='SELECT'))await field.selectOption(value);else await field.fill(value);}}
const calc=page=>page.locator('#brayValveForm').getByRole('button',{name:'Calculate reference'}).click();
const base={brSeries:'30',brNps:'4',brIdentity:'Synthetic V1',brEvidence:'yes',brOutputUnit:'mm'};
test('offline stand-alone lookup and interval, axial and line screens reject missing inputs without stale results',async({page,context})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page,context);
 const out=page.locator('#brayValveResult');await calc(page);await expect(out).toContainText('Select Series');
 await set(page,{brSeries:'31',brNps:'4'});await calc(page);
 await expect(out).toContainText('2.00 in · 50.8 mm (printed)');await expect(out).toContainText('3.57 in · 91 mm (printed)');await expect(out).toContainText('90.678 mm (not substituted');
 await expect(out).toContainText('not installation, clearance or cut approval');
 await set(page,{...base,brMode:'screen',brALo:'3.60',brAHi:'3.60',brAUnit:'in',brBLo:'92.71',brBHi:'92.71',brBUnit:'mm',brKLo:'3.57',brKHi:'3.57',brKUnit:'in'});await calc(page);await expect(out).toContainText('0.762 mm');await expect(out).toContainText('Positive preliminary interval only');
 await set(page,{brAHi:''});await expect(out).toBeEmpty();await calc(page);await expect(out).toContainText('Dimension missing');await expect(page.locator('#brayValveCard').getByRole('button',{name:'Save to job'})).toBeHidden();
 await set(page,{brMode:'axial',brOutputUnit:'in',brSpan:'36',brSpanUnit:'in',brBody:'2',brBodyUnit:'in',brEndA:'1/16',brEndAUnit:'in',brEndB:'1/16',brEndBUnit:'in',brDatums:'yes'});await calc(page);await expect(out).toContainText('33.875 in');await expect(out).toContainText('Individual cut marks');
 await set(page,{brDatums:''});await calc(page);await expect(out).toContainText('common aligned axial datums not established');
 await set(page,{brMode:'placement',brLineSpan:'3.60',brLineSpanUnit:'in',brLineK:'3.57',brLineKUnit:'in',brShift:'0.02',brShiftUnit:'in'});await calc(page);await expect(out).toContainText('-0.005 in');await expect(out).toContainText('Contact or overlap in line model');
 await set(page,{brEvidence:''});await calc(page);await expect(out).toContainText('reviewed input evidence');
 for(const width of [360,390,412]){await page.setViewportSize({width,height:800});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 expect(errors).toEqual([]);
});
test('offline save/reopen exact End A/B units and raw fractions, backup/restore preserves previous records',async({page,context})=>{
 const notes=[{date:'2026-12-28',type:'Welding',text:'Retain note'}],job={id:'existing',name:'Prior spool',entries:[]};
 await open(page,context);await page.evaluate(({notes,job})=>{localStorage.setItem('notes',JSON.stringify(notes));localStorage.setItem('jobFolders',JSON.stringify([job]));},{notes,job});
 await set(page,{...base,brMode:'axial',brOutputUnit:'in',brSpan:'36',brSpanUnit:'in',brBody:'50.8',brBodyUnit:'mm',brEndA:'1/16',brEndAUnit:'in',brEndB:'3.175',brEndBUnit:'mm',brDatums:'yes'});await calc(page);
 await expect(page.locator('#brayValveResult')).toContainText('33.8125 in');
 await page.locator('#brayValveCard').getByRole('button',{name:'Save to job',exact:true}).click();
 await page.locator('#jobSelect').selectOption('');await page.locator('#jobName').fill('Bray training check');await page.locator('#jobSubmit').click();
 const saved=await page.evaluate(()=>readJobFolders().find(f=>f.name==='Bray training check').entries[0]);
 expect(saved.task.values.brEndA).toBe('1/16');expect(saved.task.values.brEndBUnit).toBe('mm');expect(saved.result).toContain('not installation, clearance or cut approval');
 await page.reload();await page.evaluate(()=>showFieldScreen('notes'));
 await page.locator('#jobFolders details').filter({hasText:'Bray training check'}).locator('summary').first().click();
 await page.locator('#jobFolders').getByRole('button',{name:'Open saved calculation'}).click();
 await expect(page.locator('#brEndA')).toHaveValue('1/16');await expect(page.locator('#brEndB')).toHaveValue('3.175');await expect(page.locator('#brEndBUnit')).toHaveValue('mm');
 await expect(page.locator('#brayValveResult')).toContainText('33.8125 in');await expect(page.locator('#brayValveCard .savedFormulaResult')).toContainText('Original saved result');
 await page.evaluate(()=>showFieldScreen('notes'));page.on('dialog',d=>d.accept());
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();
 const backup=JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
 expect(backup.jobFolders.find(f=>f.id==='existing')).toEqual(job);expect(backup.notes).toEqual(notes);
 const f=page.locator('#notes input[type=file]');const restore=async data=>{await f.setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});await expect(f).toHaveValue('');};
 await restore({...backup,jobFolders:[job]});await expect.poll(()=>page.evaluate(()=>readJobFolders().length)).toBe(1);
 await restore(backup);await expect.poll(()=>page.evaluate(()=>readJobFolders().length)).toBe(2);
 expect(await page.evaluate(()=>readJobFolders().find(f=>f.name==='Bray training check').entries[0])).toEqual(saved);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
});
