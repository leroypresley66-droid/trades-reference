const {test,expect}=require('@playwright/test');
const {solve}=require('../offset-cut.js');
const base={mode:'angle',rise:24,roll:0,angle:45,takeA:0,takeB:0,gapA:0,gapB:0};
// User-uploaded guide: displayed dimensions are comparison values, not catalog data.
const examples=[
 {page:24,x:{rise:24,angle:45},travel:33+15/16,angle:45},
 {page:25,x:{mode:'run',rise:16,run:27},travel:31+3/8,angle:30.65},
 {page:26,x:{mode:'run',rise:10,run:12,takeA:3.25,takeB:3.25},travel:15+5/8,cut:9+1/8,angle:39.81},
 {page:27,x:{rise:24,roll:4,angle:45},travel:34+7/16,angle:45},
 {page:33,x:{rise:10,angle:45,takeA:2+3/16,takeB:2+3/16},travel:14+1/8,cut:9+3/4,angle:45}
];
test('five guide comparisons preserve displayed fraction precision and exact metric equivalence',()=>{
 for(const e of examples){
  const x={...base,...e.x},r=solve(x);
  expect(Math.round(r.travel*16)/16,'guide p.'+e.page+' travel').toBe(e.travel);
  expect(r.angle).toBeCloseTo(e.angle,2);
  if(e.cut!==undefined)expect(Math.round(r.cut*16)/16,'guide p.'+e.page+' cut').toBe(e.cut);
  const mm={...x};for(const k of ['rise','roll','run','takeA','takeB','gapA','gapB'])if(mm[k]!==undefined)mm[k]*=25.4;
  const m=solve(mm);expect(m.cut/25.4).toBeCloseTo(r.cut,11);expect(m.travel/25.4).toBeCloseTo(r.travel,11);
 }
 expect(()=>solve({...base,gapA:NaN})).toThrow('both takeouts and both gaps');
 expect(()=>solve({...base,rise:0})).toThrow('at least one');
 expect(()=>solve({...base,angle:0})).toThrow('angle');
 expect(()=>solve({...base,takeA:100})).toThrow('No positive');
});
async function start(page,context){
 await page.goto('/index.html');await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await page.locator('#fieldNav [data-screen=toolDirectory]').click();
 await page.locator('#tabs [data-tab=formulas]').click();await page.locator('#offsetCutCard > summary').click();
}
async function set(page,values){for(const [id,value]of Object.entries(values)){const el=page.locator('#'+id);if(await el.isDisabled())continue;if(await el.evaluate(n=>n.tagName==='SELECT'))await el.selectOption(value);else await el.fill(value);}}
const values={ocMode:'run',ocRise:'12',ocRoll:'9',ocRun:'20',ocTakeA:'2',ocTakeB:'3',ocGapA:'1/8',ocGapB:'1/4',ocNps:'6',ocSource:'Hypothetical measured example OC-02'};
async function calc(page){await page.locator('#offsetCutForm').getByRole('button',{name:'Calculate offset and cut',exact:true}).click();}
test('stand-alone formulas workflow calculates unequal gaps, converts units and rejects incomplete cuts offline',async({page,context})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page,context);await set(page,values);await calc(page);
 const out=page.locator('#offsetCutResult');await expect(out).toContainText('19 5/8 in');await expect(out).toContainText('Reverse check');
 expect(Number(await out.locator('table').getAttribute('data-cut-length'))).toBe(19.625);
 await expect(page.locator('#formulas')).toBeVisible();await expect(page.locator('#pipe')).toBeHidden();
 await page.locator('#ocUnit').selectOption('mm');await expect(out).toBeEmpty();await calc(page);
 expect(Number(await out.locator('table').getAttribute('data-cut-length'))).toBeCloseTo(498.475,9);
 await page.locator('#ocUnit').selectOption('in');await calc(page);expect(Number(await out.locator('table').getAttribute('data-cut-length'))).toBeCloseTo(19.625,10);
 await set(page,{ocGapA:''});await calc(page);await expect(out).toContainText('blank is unknown');await expect(out.locator('table')).toHaveCount(0);
 await expect(page.locator('#ocToFittings')).toBeHidden();
 await set(page,{ocGapA:'0',ocTakeA:'30'});await calc(page);await expect(out).toContainText('No positive');
 await set(page,{ocTakeA:'2',ocRise:'1 ft 0 in'});await calc(page);expect(Number(await out.locator('table').getAttribute('data-cut-length'))).toBe(19.75);
 expect(errors).toEqual([]);
});
test('guide examples also match through the actual browser form offline',async({page,context})=>{
 await start(page,context);
 for(const e of examples){const x={...base,...e.x};
  await page.evaluate(v=>{for(const [id,value]of Object.entries(v)){const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));}},{ocMode:x.mode,ocRise:String(x.rise),ocRoll:String(x.roll),ocAngle:String(x.angle),ocRun:String(x.run??0),ocTakeA:String(x.takeA),ocTakeB:String(x.takeB),ocGapA:'0',ocGapB:'0'});await calc(page);
  const r=solve(x);expect(Number(await page.locator('#offsetCutResult table').getAttribute('data-travel'))).toBeCloseTo(r.travel,10);
  expect(Number(await page.locator('#offsetCutResult table').getAttribute('data-cut-length'))).toBeCloseTo(r.cut,10);
 }
});
test('saved offset calculation reopens unchanged offline with full precision and formula search',async({page,context})=>{
 await start(page,context);await set(page,{...values,ocMode:'angle',ocAngle:'37',ocPrecision:'64'});await calc(page);
 const exact=await page.locator('#offsetCutResult table').getAttribute('data-cut-length');
 await page.locator('#offsetCutCard').getByRole('button',{name:'Save to job',exact:true}).click();
 await page.locator('#jobSelect').selectOption('');await page.locator('#jobName').fill('Offset guide verification');await page.locator('#jobSubmit').click();
 const saved=await page.evaluate(()=>readJobFolders().find(f=>f.name==='Offset guide verification').entries[0]);
 expect(saved.task.values.ocGapA).toBe('1/8');expect(saved.task.values.ocPrecision).toBe('64');expect(saved.result).toContain('Hypothetical measured example');
 await page.reload();
 await page.evaluate(()=>{showFieldScreen('formulas');$('formulaSearch').value='no match';filterFormulaCards();});
 await page.evaluate(()=>{const f=readJobFolders().find(f=>f.name==='Offset guide verification');useJobEntry(f.entries[0],'offsetCutCard',f,true);});
 await expect(page.locator('#formulas')).toBeVisible();await expect(page.locator('#formulaSearch')).toHaveValue('');
 await expect(page.locator('#ocGapA')).toHaveValue('1/8');await expect(page.locator('#ocSource')).toHaveValue(values.ocSource);
 await expect(page.locator('#offsetCutResult table')).toHaveAttribute('data-cut-length',exact);
 await expect(page.locator('#offsetCutCard .savedFormulaResult')).toContainText('Original saved result');
 await page.locator('#ocPrecision').selectOption('8');await calc(page);await expect(page.locator('#offsetCutResult table')).toHaveAttribute('data-cut-length',exact);
 for(const width of [360,390,412]){await page.setViewportSize({width,height:800});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});
test('handoff retains end deductions in existing spool workflow without moving the formulas tool',async({page,context})=>{
 await start(page,context);await set(page,{...values,ocPrecision:'64'});await calc(page);await page.locator('#ocToFittings').click();
 await expect(page.locator('#pipe')).toBeVisible();await expect(page.locator('#fitEndMode')).toHaveValue('ends');await expect(page.locator('#fitTapeStep')).toHaveValue('64');
 await expect(page.locator('#fitEndGapA')).toHaveValue('0.125');await expect(page.locator('#fitEndGapB')).toHaveValue('0.25');
 expect(Number(await page.locator('#fitResult table').getAttribute('data-cut-length'))).toBe(19.625);
 await expect(page.locator('#fitCard').getByRole('button',{name:'Add to spool cut list',exact:true})).toBeVisible();
 await page.evaluate(()=>showFieldScreen('formulas'));await expect(page.locator('#offsetCutCard')).toBeVisible();
});
test('offline lesson has working complete assessment and persists separate practice results',async({page,context})=>{
 await start(page,context);await page.locator('#offsetCutCard a').click();await expect(page).toHaveTitle(/field and QC practice/);
 // Independently compute the lesson's displayed worked result, not just the quiz key.
 const cut=36-2.5-3-1/8-3/16;
 expect(cut).toBe(30.1875);
 const mm=(cut*25.4).toFixed(4);
 await expect(page.locator('tr').filter({hasText:'Finished cut'})).toContainText(cut+' = 30 3/16');
 await expect(page.getByText('Substitution: L =',{exact:false})).toContainText('= '+cut+' in. SI check: '+cut+' × 25.4 = '+mm+' mm.');
 await expect(page.getByText('OC-01 closes:',{exact:false})).toContainText(cut+' + 2.5 + 3 + 0.125 + 0.1875 = 36 in.');

 await expect(page.locator('fieldset')).toHaveCount(10);await expect(page.locator('input[type=radio]')).toHaveCount(40);
 await page.getByRole('button',{name:'Check practice answers'}).click();await expect(page.locator('#practiceResult')).toContainText('pending');
 const keys=[1,3,0,2,1,3,0,2,1,3];for(const [i,k]of keys.entries())await page.locator('input[name=q'+i+'][value="'+k+'"]').check();
 await page.getByRole('button',{name:'Check practice answers'}).click();await expect(page.locator('#practiceResult')).toContainText('10/10');
 await page.reload();await expect(page.locator('#practiceResult')).toContainText('10/10');
 await page.locator('input[name=q0][value="0"]').check();await expect(page.locator('#practiceResult')).toBeEmpty();
 await page.getByRole('button',{name:'Check practice answers'}).click();await expect(page.locator('#practiceResult')).toContainText('9/10');
 for(const width of [360,390,412]){await page.setViewportSize({width,height:800});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});
