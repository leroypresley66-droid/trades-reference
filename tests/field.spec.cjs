const {test,expect}=require('@playwright/test');
async function start(page){const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/index.html');await expect(page.locator('#fieldSearch')).toBeVisible();return errors;}
async function tab(page,id,field){
  const primary = id === 'dashboard' ? 'dashboard' : ['records','notes'].includes(id) ? 'notes' : 'toolDirectory';
  await page.locator('#fieldNav [data-screen="'+primary+'"]').click();
  if (id === 'records') await page.locator('#openWeldRecords').click();
  if (primary === 'toolDirectory') await page.locator('#tabs [data-tab="'+id+'"]').click();
  if (field) {
    const card=page.locator('#'+id+' details.card').filter({has:page.locator(field)});
    if (!await card.evaluate(el=>el.open)) await card.locator(':scope > summary').click();
  }
}
async function formula(page,name){await tab(page,'formulas');const entry=page.locator('#formulas .formulaEntry').filter({has:page.getByText(name,{exact:true})});await entry.locator('xpath=..').locator(':scope > summary').click();await entry.locator(':scope > summary').click();return entry;}
async function calculate(entry,values){const inputs=entry.locator('form input');for(let i=0;i<values.length;i++)await inputs.nth(i).fill(String(values[i]));await entry.getByRole('button',{name:'Calculate',exact:true}).click();return entry.locator('form .result');}
test('startup, every tab and formula initialization',async({page})=>{const errors=await start(page);for(const id of ['welding','records','procedures','automation','pipe','materials','formulas','codes','notes','dashboard']){await tab(page,id);await expect(page.locator('#'+id)).toBeVisible();}await expect(page.locator('#formulas .formulaEntry form')).toHaveCount(34);expect(errors).toEqual([]);});
test('circle area with mixed units and output conversion',async({page})=>{await start(page);const e=await formula(page,'Circle area');await e.locator('form select').nth(0).selectOption('mm');const r=await calculate(e,[50.8]);await expect(r).toContainText('3.14159265 in²');await e.locator('form select').nth(1).selectOption('cm²');await expect(r).toContainText('20.268');});
test('fractional diagonal and invalid input',async({page})=>{await start(page);const e=await formula(page,'Square / rectangle diagonal');const r=await calculate(e,['3 3/4','5']);await expect(r).toContainText('6.25 in');await expect(r).toContainText('6 1/4');await calculate(e,['1/0','5']);await expect(r).toContainText('decimal or fraction');});
test('material preset and pipe weight',async({page})=>{await start(page);const e=await formula(page,'Any metal pipe (lb/ft)');await e.locator('select').first().selectOption({label:'Aluminum 6061 — 0.0975 lb/in³'});const r=await calculate(e,[4,0.25]);const expected=12*Math.PI*.0975*.25*3.75;const actual=parseFloat(await r.innerText());expect(actual).toBeCloseTo(expected,6);await calculate(e,[4,2]);await expect(r).toContainText('Wall must be less');});
test('search and favorite persistence',async({page})=>{await start(page);await page.locator('#fieldSearch').fill('circumference');const star=page.locator('#fieldMatches button[aria-pressed=false]').first();await expect(star).toBeVisible();await star.click();await expect(page.locator('#fieldFavorites button[aria-pressed=true]').first()).toBeVisible();await page.reload();await expect(page.locator('#fieldFavorites button[aria-pressed=true]').first()).toBeVisible();});
test('offline cached reload and calculation',async({page,context})=>{await start(page);await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);await context.setOffline(true);try{await page.reload();const e=await formula(page,'Square area');await expect(await calculate(e,[4])).toContainText('16 in²');}finally{await context.setOffline(false);}});
test('cache version matches app',async({request})=>{const html=await (await request.get('/index.html')).text();const sw=await (await request.get('/sw.js')).text();const version=html.match(/v(\d+)\.(\d+)/);expect(version).not.toBeNull();expect(sw).toContain('trades-v'+version[1]+version[2]);});

test('the stationary gun section opens directly to a working rotary planner',async({page})=>{
 const errors=await start(page);
 await tab(page,'automation','#planResult');
 await expect(page.getByRole('button',{name:'Calculate rotary settings',exact:true})).toHaveCount(0);
 const firstTool=page.locator('#travelPlanner').locator('xpath=preceding-sibling::*[1]');
 await expect(firstTool).toHaveText('Stationary gun / rotary positioner');
 await page.locator('#planNps').selectOption('12');
 await page.locator('#planBasis').selectOption('time');
 await page.locator('#planValueChoices').selectOption('190');
 await page.getByRole('button',{name:'Calculate suggested travel / rotation'}).click();
 await expect(page.locator('#planResult')).toContainText('12.65');
 expect(errors).toEqual([]);
});

test('carbon equivalent calculation and missing chemistry',async({page})=>{const errors=await start(page);await tab(page,'procedures');await page.evaluate(()=>{for(const [k,v] of Object.entries({C:.2,Mn:1.2,Cr:.1,Mo:.05,V:.05,Ni:.15,Cu:.15}))document.getElementById('pgce_'+k).value=v;pgCarbonEquivalent();});await expect(page.locator('#pgce_result')).toHaveText(/IIW CE = 0.460%/);await page.evaluate(()=>{document.getElementById('pgce_C').value='';pgCarbonEquivalent();});await expect(page.locator('#pgce_result')).toContainText('Enter all seven');expect(errors).toEqual([]);});
test('duty time estimates amps and shows the rated-load boundary offline',async({page,context})=>{
 const errors=await start(page);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await tab(page,'welding','#dutyMachine');
 const out=page.locator('#dutyResult'),v=page.locator('#dutyV'),input=page.locator('#dutyA'),mode=page.locator('#dutyMode');
 await v.fill('35');await input.fill('500');
 await expect(out).toContainText('291–499 IPM');
 await input.fill('499');
 await expect(out).toContainText('about 244 A');
 await expect(out).toContainText('No duty schedule');
 await expect(out).not.toContainText('minutes welding');
 await v.fill('29');await input.fill('395');
 await expect(out).toContainText('16 in pipe · 227 A');
 await expect(out).toContainText('14 in pipe · 235 A');
 await expect(out).not.toContainText('Estimated weld time');
 await input.fill('396');await expect(out).toContainText('Bracketing field observations disagree');
 await v.fill('25.4');await input.fill('291');await expect(out).toContainText('about 175 A');await expect(out).toContainText('4 minutes welding');
 await page.locator('#dutyWire').selectOption('ultra');await v.fill('25');await input.fill('275');
 await expect(out).toContainText('about 158 A');await expect(out).toContainText('interpolated');
 await page.locator('#dutyWire').selectOption('solid');await input.fill('150');await v.fill('19');
 await expect(out).toContainText('about 120 A');await expect(out).toContainText('100% duty');
 await input.fill('600');await expect(out).toContainText('100–250 IPM');await expect(out).not.toContainText('Estimated weld time');
 await mode.selectOption('amps');await expect(input).toHaveValue('');await expect(out).toBeEmpty();
 await v.fill('29');await input.fill('228');await expect(out).toContainText('4 minutes welding');
 await v.fill('25');await input.fill('245');await expect(out).toContainText('6 minutes welding');
 await input.fill('301');await expect(out).toContainText('No verified weld time');
 expect(errors).toEqual([]);
});
test('duty cycle keeps measured current with wire speed and rejects unsupported estimates offline',async({page,context})=>{
 const errors=await start(page);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await tab(page,'welding','#dutyMachine');
 const out=page.locator('#dutyResult'),wire=page.locator('#dutyA'),volts=page.locator('#dutyV'),measured=page.locator('#dutyMeasuredA');
 await volts.fill('29');await wire.fill('395');
 await expect(out).toContainText('16 in pipe · 227 A');
 await expect(out).toContainText('14 in pipe · 235 A');
 await expect(out).not.toContainText('Estimated weld time');
 await measured.fill('228');
 await expect(out).toContainText('Using measured current: 228 A at 29 V · 395 IPM');
 await expect(out).toContainText('4 minutes welding, 6 minutes cooling');
 await wire.fill('396');
 await expect(out).toContainText('Bracketing field observations disagree');
 await expect(out).toContainText('Using measured current: 228 A');
 await wire.fill('610');
 await expect(out).toContainText('291–499 IPM');
 await expect(out).toContainText('No current was estimated outside that range');
 await expect(out).toContainText('Using measured current: 228 A');
 await page.locator('#dutyWire').selectOption('ultra');await wire.fill('275');await volts.fill('22.49');
 await expect(out).toContainText('outside the reference');
 await expect(out).toContainText('estimated current is excluded');
 await measured.fill('');
 await expect(out).toContainText('No duty schedule from this estimate');
 await expect(out).not.toContainText('Estimated weld time');
 await measured.fill('-1');await expect(out).toContainText('positive number or blank');
 await measured.fill('160');
 await page.getByRole('button',{name:'Open rotary with this setup'}).click();
 await expect(page.locator('#planWfs')).toHaveValue('275');
 await expect(page.locator('#planA')).toHaveValue('160');
 await expect(page.locator('#planV')).toHaveValue('22.49');
 expect(errors).toEqual([]);
});
test('WPS optional second thickness and draft update',async({page})=>{const errors=await start(page);await tab(page,'procedures');page.on('dialog',d=>d.accept(d.type()==='prompt'?'Regression draft':undefined));const result=await page.evaluate(()=>{pgField();pgSet($('pg_thick2'),'');const missing=pgReview();pgSaveRecord();pgSaveRecord();return {missing,rows:get('procedures'),output:$('pg_output').innerText};});expect(result.missing.some(x=>/second.*thickness/i.test(x))).toBe(false);expect(result.rows).toHaveLength(1);expect(result.output).toContain('PRELIMINARY DRAFT');expect(errors).toEqual([]);});
test('WPS numbering ledger survives backup restore',async({page})=>{await start(page);await tab(page,'procedures');page.on('dialog',d=>d.accept());const result=await page.evaluate(async()=>{const data={version:3,wpsNumberLedger:{GTAW:12}};keys.forEach(k=>data[k]=get(k));data.procedures=[{title:'Draft',date:'test',text:'Draft',format:'wps-v1',fields:{number:'GTAW-005',revision:'0'},passes:{Root:{process:'GTAW'}}}];await restore({files:[new File([JSON.stringify(data)],'backup.json')],value:'x'});return {next:pgNextNumber('GTAW',get('procedures'),pgLedger()),rows:get('procedures')};});expect(result.next).toBe('GTAW-013');expect(result.rows).toHaveLength(1);});


test('rolling offset dedicated calculator: travel, advance and invalid inputs',async({page})=>{
 const errors=await start(page);await tab(page,'pipe','#rise');
 const r=page.locator('#offsetResult');
 async function run(a,b,c){for(const [id,v] of [['rise',a],['roll',b],['angle',c]])await page.locator('#'+id).fill(String(v));await page.locator('button[onclick="offset()"]').click();}
 await run(12,9,45);await expect(r).toContainText('True offset: 15.000 in; centerline travel: 21.213 in; advance: 15.000 in');
 await run(12,0,30);await expect(r).toContainText('centerline travel: 24.000 in; advance: 20.785 in');
 await run(0,10,90);await expect(r).toContainText('advance: 0.000 in');
 for(const args of [[0,0,45],[-1,2,45],[1,2,0],[1,2,91]]){await run(...args);await expect(r).toContainText('nonzero offset');}
 await run('',9,45);await expect(r).toContainText('Enter rise, roll and angle');
 expect(errors).toEqual([]);
});
test('rolling offset formula library: matching geometry and mixed output units',async({page})=>{
 const errors=await start(page);const e=await formula(page,'Rolling offset');
 const r=await calculate(e,[12,9,45]);await expect(r).toContainText('True offset: 15 in');await expect(r).toContainText('Travel: 21.2132034 in');await expect(r).toContainText('Advance: 15 in');
 await e.locator('form select').nth(5).selectOption('mm');await expect(r).toContainText('Advance: 381 mm');
 await calculate(e,[0,10,90]);await expect(r).toContainText('Advance: 0 mm');
 await calculate(e,[0,0,45]);await expect(r).toContainText('nonzero offset');
 await calculate(e,[-1,2,45]);await expect(r).toContainText('Use a decimal or fraction');
 await calculate(e,[1,2,91]);await expect(r).toContainText('nonzero offset');
 expect(errors).toEqual([]);
});

test('carbon equivalent rejects impossible combined chemistry',async({page})=>{await start(page);await tab(page,'procedures');await page.evaluate(()=>{for(const [k,v] of Object.entries({C:60,Mn:50,Cr:0,Mo:0,V:0,Ni:0,Cu:0}))document.getElementById('pgce_'+k).value=v;pgCarbonEquivalent();});await expect(page.locator('#pgce_result')).toContainText('total exceeds 100 weight percent');await page.evaluate(()=>{for(const k of ['C','Mn','Cr','Mo','V','Ni','Cu'])document.getElementById('pgce_'+k).value=0;pgCarbonEquivalent();});await expect(page.locator('#pgce_result')).toContainText('IIW CE = 0.000%');});

test('welding reference points are not interpolated and missing WFS stays missing',async({page})=>{
 await start(page);await tab(page,'welding','#industrialMachine');
 const result=await page.evaluate(()=>{
  const points=referencePointRows([[175,145,'22–25'],[250,185,'23–28']]);
  const selections={industrialMaterial:'Carbon steel',industrialProcess:'GMAW short circuit',industrialThickness:'1/8 in',indWire:'ER70S-6 .035 in',indGas:'75% Ar / 25% CO2',indPol:'DCEP',indPos:'Flat'};
  for(const [id,v] of Object.entries(selections)){const el=document.getElementById(id);el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));}
  for(const [id,v] of Object.entries(selections))if(document.getElementById(id).value!==v)throw Error('Fixture selection missing: '+id);
  recommendIndustrial();return {points,text:document.getElementById('recResult').textContent};
 });
 expect(result.points).toEqual(['145 A | 175 IPM | 22–25 V','185 A | 250 IPM | 23–28 V']);
 expect(result.text).toContain('Insufficient matching data');expect(result.text).not.toContain('estimated for');expect(result.text).not.toContain('approximate for 75/25');
});
test('structured WPS cannot be altered through generic record editor',async({page})=>{
 await start(page);
 const before={title:'Protected draft',date:'test',text:'Draft',format:'wps-v1',fields:{number:'GTAW-005',revision:'0'},passes:{Root:{process:'GTAW'}}};
 await page.evaluate(r=>{put('procedures',[r]);render();},before);await tab(page,'notes');
 const row=page.locator('#allNotes .card').filter({hasText:'Protected draft'});await expect(row.getByRole('button',{name:'Edit',exact:true})).toHaveCount(0);
 await row.getByRole('button',{name:'Open saved procedure'}).click();await expect(page.locator('#records')).toBeVisible();const saved=page.locator('#savedProcedures details').filter({hasText:'Protected draft'});await saved.locator('summary').click();await expect(saved.getByRole('button',{name:'Open formatted procedure'})).toBeVisible();
 expect(await page.evaluate(()=>get('procedures'))).toEqual([before]);
});
test('backup write failure rolls back record changes',async({page})=>{
 await start(page);const result=await page.evaluate(()=>{
  put('welds',[{notes:'original'}]);localStorage.removeItem('notes');put('procedures',[]);
  const prior=['welds','notes','procedures'].map(k=>localStorage.getItem(k));const original=Storage.prototype.setItem;let message='';
  Storage.prototype.setItem=function(k,v){if(k==='procedures')throw Error('simulated storage failure');return original.call(this,k,v);};
  try{replaceStoredRecords(localStorage,[['welds','[]'],['notes','[]'],['procedures','[]']]);}catch(e){message=e.message;}finally{Storage.prototype.setItem=original;}
  return {prior,after:['welds','notes','procedures'].map(k=>localStorage.getItem(k)),message};
 });
 expect(result.after).toEqual(result.prior);expect(result.message).toContain('previous records retained');
});
test('heat input independent examples and invalid inputs',async({page})=>{
 await start(page);await tab(page,'welding','#heatResult');const out=page.locator('#heatResult');
 const run=async(v,a,s,e)=>{for(const [id,x] of Object.entries({v,a,s,e}))await page.locator('#'+id).fill(String(x));await page.locator('button[onclick="heat()"]').click();};
 await run(25,200,10,1);await expect(out).toHaveText('30.000');
 await run(25,200,10,.8);await expect(out).toHaveText('24.000');
 await run(20,150,12,.6);await expect(out).toHaveText('9.000');
 await run(25,200,0,1);await expect(out).toContainText('positive');
 await run(25,200,10,1.1);await expect(out).toContainText('at most 1');
 await run(-25,200,10,1);await expect(out).toContainText('positive');
 await run(25,200,10,'');await expect(out).toContainText('positive');
});



test('existing fitting deductions use entered dimensions and reject impossible cuts',async({page})=>{
 await start(page);await tab(page,'pipe','#fitDistance');
 await page.evaluate(()=>{for(const [id,value] of Object.entries({fitDistance:30,fitTA:3,fitTB:4,fitGap:.25}))document.getElementById(id).value=value;pipeFitCalc();});
 await expect(page.locator('#fitResult')).toContainText('22.750');
 await page.evaluate(()=>{document.getElementById('fitDistance').value=7;pipeFitCalc();});await expect(page.locator('#fitResult')).toContainText('nonpositive cut length');
});
test('superseded calculator definitions removed without changing active behavior',async({page,request})=>{
 await start(page);const html=await(await request.get('/index.html')).text();
 for(const name of ['heat','circ','hp'])expect(html.split('function '+name+'(').length-1).toBe(1);
 await tab(page,'pipe','#torque');await page.locator('#torque').fill('525.2');await page.locator('#rpm').fill('1000');await page.locator('button[onclick="hp()"]').click();await expect(page.locator('#hpResult')).toHaveText('100.000');
});

test('self-shielded FCAW withholds unverified numerical recommendations',async({page})=>{
 const errors=await start(page);await tab(page,'welding','#industrialMachine');
 await page.evaluate(()=>{document.getElementById('industrialProcess').value='FCAW-S';document.getElementById('recResult').textContent='stale prior settings';calculateWeldSettingsCore();});
 const out=page.locator('#recResult');await expect(out).toContainText('numerical starting settings withheld');await expect(out).not.toContainText('stale prior settings');await expect(out.locator('table')).toHaveCount(0);
 await page.evaluate(()=>recommendIndustrial());await expect(out).toContainText('numerical starting settings withheld');
 await expect(page.getByText('Self-shielded flux-core — reference pending',{exact:true})).toHaveCount(1);await expect(page.getByText('Self-shielded flux-core — unverified, do not use as presets',{exact:true})).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('suggested automation speed uses applicable basis rather than volts and wire speed alone',async({page})=>{
 const errors=await start(page);await tab(page,'automation','#planResult');const out=page.locator('#planResult'),fill=async(id,v)=>page.locator('#'+id).fill(String(v)),run=()=>page.getByRole('button',{name:'Calculate suggested travel / rotation'}).click();
 await page.locator('#planBasis').selectOption('energy');
 await page.locator('#planNps').selectOption('16');await fill('planV',24.5);await fill('planWfs',265);await run();await expect(out).toContainText('alone do not establish travel speed');await expect(out).not.toContainText('Rotation (RPM)');
 await fill('planA',200);await fill('planValue',30);await run();await expect(out).toContainText('9.80');await expect(out).toContainText('0.1950');await expect(out).toContainText('not a recommended target');
 await page.locator('#planBasis').selectOption('time');await fill('planValue',240);await run();await expect(out).toContainText('12.57');await expect(out).toContainText('0.2500');
 await page.locator('#planPath').selectOption('straight');await fill('planDim',40);await fill('planValue',120);await run();await expect(out).toContainText('20.00');await expect(out).not.toContainText('Rotation (RPM)');expect(errors).toEqual([]);
});
test('voltage and wire feed suggest rotation from timed field passes', async ({page}) => {
 await start(page);
 await tab(page,'automation','#planResult');
 const result = page.locator('#planResult');
 const calculate = () => page.getByRole('button',{name:'Calculate suggested travel / rotation'}).click();
 await page.locator('#planV').fill('18.0');
 await page.locator('#planWfs').fill('182');
 await page.locator('#planNps').selectOption('16');
 await calculate();
 for (const text of ['ER70S-6 root','11:36.87','4.33','0.0861','696.87']) await expect(result).toContainText(text);
 await expect(result).not.toContainText('Arc power');
 await page.locator('#planNps').selectOption('8');
 await calculate();
 await expect(result).toContainText('4.33');
 await expect(result).toContainText('0.1597');
 await page.locator('#planWfs').fill('183');
 await calculate();
 await expect(result).toContainText('Approximate travel scaled');
 await expect(result).toContainText('4.35');
 await page.locator('#planV').fill('29');
 await page.locator('#planWfs').fill('395');
 await calculate();
 await expect(result).toContainText('average of scaled field observations');
 await expect(result).toContainText('13.61');
});

test('automation reference requires exact match and confirmation',async({page})=>{
 await start(page);await tab(page,'automation','#planResult');const out=page.locator('#planResult'),run=()=>page.getByRole('button',{name:'Calculate suggested travel / rotation'}).click();await page.locator('#planNps').selectOption('14');await page.locator('#planBasis').selectOption('reference');await page.locator('#planRef').selectOption('16');
 for(const [id,v] of Object.entries({planA:227,planV:29,planWfs:395}))await page.locator('#'+id).fill(String(v));await run();await expect(out).toContainText('confirm a comparable');await page.locator('#planConfirm').selectOption('yes');await run();await expect(out).toContainText('0.2857');await expect(out).toContainText('210.00');await page.locator('#planWfs').fill('396');await run();await expect(out).toContainText('must match');await expect(out).not.toContainText('0.2857');
});

test('classification first travel reference without brand, differences never become recommendations',async({page})=>{
 const errors=await start(page);await tab(page,'automation','#planResult');const fill=async(id,v)=>page.locator('#'+id).fill(String(v)),out=page.locator('#travelClassResult'),run=()=>page.getByRole('button',{name:'Find classification travel reference'}).click();
 for(const [id,v] of Object.entries({travelClass:'71t-1c-m',travelWireDia:.045,travelGasFlow:45,planV:24.5,planWfs:265}))await fill(id,v);
 for(const [id,v] of Object.entries({travelGas:'c25',travelPass:'fill',travelPosition:'2G',travelPol:'DCEP'}))await page.locator('#'+id).selectOption(v);
 await run();await expect(out).toContainText('Brand not required');await expect(out).toContainText('265 is outside 270–280');await expect(out).toContainText('fill/cap 8.3 IPM');await expect(out).toContainText('no automatic travel recommendation');
 await fill('planWfs',275);await run();await expect(out).not.toContainText('Differences:');await expect(out).toContainText('Training joint');await expect(out).toContainText('no automatic travel recommendation');
 await page.locator('#travelGas').selectOption('co2');await run();await expect(out).toContainText('No matching classification');expect(errors).toEqual([]);
});

test('conditional measured-pass estimate and independent production outputs',async({page})=>{
 const errors=await start(page);await tab(page,'automation','#planResult');const fill=async(id,v)=>page.locator('#'+id).fill(String(v)),out=page.locator('#planResult'),run=()=>page.getByRole('button',{name:'Calculate suggested travel / rotation'}).click();
 await page.locator('#planNps').selectOption('16');await page.locator('#planBasis').selectOption('ratio');
 for(const [id,v] of Object.entries({planV:24.5,planA:200,planWfs:265,planValue:10,planRatioWfs:250,travelGasFlow:45,planDepRate:6}))await fill(id,v);
 await run();await expect(out).toContainText('confirmation of comparable conditions');await expect(out).not.toContainText('Rotation (RPM)');await expect(out).toContainText('4.90');
 await page.locator('#planRatioConfirm').selectOption('yes');await run();await expect(out).toContainText('10.60');await expect(out).toContainText('0.2109');await expect(out).toContainText('Conditional bead-volume estimate');await expect(out).toContainText('Shielding gas during arc-on');await expect(out).toContainText('Deposited metal (lb)');
 await page.locator('#planBasis').selectOption('time');await page.locator('#planPath').selectOption('straight');await fill('planDim',40);await fill('planValue',120);await run();await expect(out).toContainText('20.00');await expect(out).toContainText('1.50');await expect(out).toContainText('0.20');await expect(out).not.toContainText('Rotation (RPM)');expect(errors).toEqual([]);
});
test('CO2-only classification is not matched to C25 training reference',async({page})=>{
 await start(page);await tab(page,'automation','#planResult');await page.locator('#travelClass').fill('E71T-1C');await page.locator('#travelWireDia').fill('.045');await page.locator('#travelGas').selectOption('c25');await page.getByRole('button',{name:'Find classification travel reference'}).click();await expect(page.locator('#travelClassResult')).toContainText('No matching classification');
});

test('automation joint geometry fillet and V fill with explicit pass-area transfer',async({page})=>{
 const errors=await start(page);await tab(page,'automation','#planResult');await page.getByText('Joint preparation and weld volume',{exact:true}).click();const fill=async(id,v)=>page.locator('#'+id).fill(String(v)),out=page.locator('#jointGeometryResult'),run=()=>page.getByRole('button',{name:'Calculate joint fill',exact:true}).click();
 await page.locator('#planPath').selectOption('straight');await fill('planDim',100);await fill('jointLegA',.25);await fill('jointLegB',.25);await fill('jointDensity',.283);await fill('jointRate',5);await run();await expect(out).toContainText('0.0313');await expect(out).toContainText('3.125');await page.getByRole('button',{name:'Use selected pass area in deposition planner'}).click();await expect(out).toContainText('explicit selected pass share');
 await fill('jointShare',50);await run();await page.getByRole('button',{name:'Use selected pass area in deposition planner'}).click();await expect(page.locator('#planBasis')).toHaveValue('deposition');await expect(page.locator('#planArea')).toHaveValue('0.015625');await expect(page.locator('#planValue')).toHaveValue('');
 await page.locator('#jointGeometryType').selectOption('doubleV');for(const [id,v] of Object.entries({jointThickness:.75,jointGap:.125,jointDepthA:.25,jointDepthB:.375,jointAngleA:90,jointAngleB:60}))await fill(id,v);await run();await expect(out).toContainText('0.1250');await fill('jointDepthB',.75);await run();await expect(out).toContainText('exceed thickness');expect(errors).toEqual([]);
});
test('single and double U use measured width stations not assumed radius',async({page})=>{
 await start(page);await tab(page,'automation','#planResult');await page.getByText('Joint preparation and weld volume',{exact:true}).click();const out=page.locator('#jointGeometryResult'),fill=async(id,v)=>page.locator('#'+id).fill(String(v)),run=()=>page.getByRole('button',{name:'Calculate joint fill',exact:true}).click();
 await page.locator('#jointGeometryType').selectOption('singleU');for(const [id,v] of Object.entries({jointThickness:1,jointGap:0,jointDepthA:.4,jointProfileA:'0,.2,.4'}))await fill(id,v);await run();await expect(out).toContainText('0.0800');
 await page.locator('#jointGeometryType').selectOption('doubleU');await fill('jointDepthB',.4);await fill('jointProfileB','0,.2,.4');await run();await expect(out).toContainText('0.1600');await fill('jointProfileB','0,.4,.2');await run();await expect(out).toContainText('must not decrease');
});

test('vessel one-sided bevel and K geometry use independent angles',async({page})=>{
 const errors=await start(page);await tab(page,'automation','#planResult');await page.getByText('Joint preparation and weld volume',{exact:true}).click();const fill=async(id,v)=>page.locator('#'+id).fill(String(v)),out=page.locator('#jointGeometryResult'),run=()=>page.getByRole('button',{name:'Calculate joint fill',exact:true}).click();
 await page.locator('#jointGeometryType').selectOption('singleBevel');for(const [id,v] of Object.entries({jointThickness:.5,jointGap:.0625,jointDepthA:.375,jointAngleA:45}))await fill(id,v);await run();await expect(out).toContainText('0.1016');await expect(page.locator('#jointAngleAText')).toContainText('bevel angle from square');await fill('jointAngleA',90);await run();await expect(out).toContainText('less than 90 degrees');
 await page.locator('#jointGeometryType').selectOption('doubleBevel');for(const [id,v] of Object.entries({jointThickness:1,jointGap:.125,jointDepthA:.25,jointDepthB:.5,jointAngleA:45,jointAngleB:30}))await fill(id,v);await run();await expect(out).toContainText('0.2284');expect(errors).toEqual([]);
});
test('vessel measured J profiles and closed square groove transfer guard',async({page})=>{
 await start(page);await tab(page,'automation','#planResult');await page.getByText('Joint preparation and weld volume',{exact:true}).click();const fill=async(id,v)=>page.locator('#'+id).fill(String(v)),out=page.locator('#jointGeometryResult'),run=()=>page.getByRole('button',{name:'Calculate joint fill',exact:true}).click();
 await page.locator('#jointGeometryType').selectOption('doubleJ');for(const [id,v] of Object.entries({jointThickness:1,jointGap:0,jointDepthA:.4,jointDepthB:.5,jointProfileA:'0,.1,.2',jointProfileB:'0,.1,.3'}))await fill(id,v);await run();await expect(out).toContainText('0.1025');
 await page.locator('#jointGeometryType').selectOption('square');await expect(page.locator('#jointDepthA')).not.toBeVisible();await fill('jointThickness',.5);await fill('jointGap',.125);await run();await expect(out).toContainText('0.0625');await fill('jointGap',0);await fill('jointShare',100);await run();await expect(out).toContainText('Zero nominal opening');await page.getByRole('button',{name:'Use selected pass area in deposition planner'}).click();await expect(out).toContainText('Zero nominal pass area cannot be transferred');
});

test('code lookup answers plain questions, keeps clause numbers distinct and resets', async ({ page }) => {
  await start(page);
  await tab(page, 'codes');
  const input = page.locator('#codeLibrarySearch');
  const first = page.locator('#codeSearchResults article').first();
  for (const text of ['Asme section 9', 'What does ASME Section IX cover?', 'BPVC IX']) {
    await input.fill(text);
    await expect(first).toContainText('the WPS gives the instructions');
    await expect(first.getByRole('link', {name: 'ASME Section IX catalog'})).toBeVisible();
  }
  await input.fill('ASME section 9 QW 406');
  await expect(first).toContainText('Preheat and interpass');
  await input.fill('B31.1');
  await expect(first).toContainText('Power piping');
  await expect(page.locator('#codeSearchResults')).not.toContainText('B31.11');
  await input.fill('NFPA70');
  await expect(first).toContainText('National Electrical Code');
  await input.fill('ASME IX QW-99999');
  await expect(page.locator('#codeSearchStatus')).toContainText('No matching answer');
  await expect(page.locator('#codeSearchResults article')).toHaveCount(0);
  await input.fill('');
  await expect(page.locator('#codeLibraryBrowse .codeCategory > summary').first()).toBeVisible();
});

test('home search shows the code answer offline and carries the query into Codes', async ({page, context}) => {
  await start(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    await page.locator('#fieldSearch').fill('ASME section 9');
    const answer = page.locator('#fieldCodeMatch');
    await expect(answer).toContainText('Section IX covers qualification');
    await expect(answer.getByRole('button', {name:'Retry page'})).toBeVisible();
    await answer.getByRole('button', {name:'Open code lookup'}).click();
    await expect(page.locator('#codeLibrarySearch')).toHaveValue('ASME section 9');
    await expect(page.locator('#codeSearchResults article').first()).toContainText('WPQ');
  } finally {
    await context.setOffline(false);
  }
});

test('B31.9 opens the historical scan in place, navigates and respects an explicit edition', async ({page}) => {
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1F8AAAAASUVORK5CYII=', 'base64');
  await page.route('https://archive.org/download/**/page/*.jpg', route => route.fulfill({contentType:'image/png', body:pixel}));
  await start(page);
  await tab(page, 'codes');
  const input = page.locator('#codeLibrarySearch');
  await input.fill('B31.9 code');
  const results = page.locator('#codeSearchResults');
  const reader = results.locator('.code-reader').first();
  const scan = reader.locator('img');
  await expect(scan).toHaveAttribute('src', /n12_w1200.jpg$/);
  await reader.getByRole('button', {name:'Next',exact:true}).click();
  await expect(scan).toHaveAttribute('src', /n13_w1200.jpg$/);
  await reader.getByRole('combobox').selectOption('5');
  await expect(scan).toHaveAttribute('src', /n4_w1200.jpg$/);
  await reader.getByRole('spinbutton').fill('88');
  await reader.getByRole('button', {name:'Go',exact:true}).click();
  await expect(reader.getByRole('button', {name:'Next',exact:true})).toBeDisabled();
  await reader.getByRole('button', {name:'Zoom'}).click();
  await expect(reader.getByRole('button', {name:'Zoom'})).toHaveAttribute('aria-pressed','true');
  await input.fill('ASME B31.9 2025');
  await expect(results).toContainText('full text requires authorized access');
  await expect(results.locator('.code-reader')).toHaveCount(0);
  await input.fill('ASME section 9');
  await expect(results.locator('.code-reader img')).toHaveAttribute('src', /gov.law.asme.bpvc.ix.2010\/page\/n6_w1200.jpg$/);
});

test('edition readers cover code families and preserve edition boundaries', async ({page}) => {
  await page.route('https://archive.org/**', route => route.abort());
  await start(page);
  await tab(page, 'codes');
  const input = page.locator('#codeLibrarySearch');
  const result = page.locator('#codeSearchResults article').first();
  for (const [query, edition] of [['NEC','2017'], ['API 1104','2005'], ['ASME B31.3','2020'], ['BPVC Section I','2010'], ['NFPA 70E','2024']]) {
    await input.fill(query);
    await expect(result.locator('details.code-reader[open] summary')).toContainText(edition);
  }
  await input.fill('ASME section 8 division 2');
  await expect(result.locator('trades-pdf-reader summary')).toContainText('VIII Division 2');
  await input.fill('B31.1 2026');
  await expect(page.locator('#codeSearchResults .code-reader')).toHaveCount(0);
});

test('complete regulatory PDF and separate local volumes render in the app', async ({page}) => {
  await start(page);
  await tab(page,'codes');
  await page.locator('#codeLibrarySearch').fill('49 CFR 192.7 2025');
  const pdf=page.locator('#codeSearchResults trades-pdf-reader').first();
  await expect(pdf.locator('canvas')).toBeVisible();
  await pdf.getByRole('button',{name:'Next',exact:true}).click();
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label',/page 2$/);
  const dir=require('path').resolve(__dirname,'../documents/cfr-2025');
  await pdf.locator('input[type=file]').setInputFiles([dir+'/192-241.pdf',dir+'/195-3.pdf']);
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label',/192-241.pdf, page 1/);
  await pdf.locator('[data-files] select').selectOption('1');
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label',/195-3.pdf, page 1/);
  await pdf.getByRole('button', {name:'Save selected PDFs on this device'}).click();
  await expect(pdf.locator('[data-storage]')).toContainText('Saved on this device');
  await page.reload();
  await tab(page,'codes');
  await page.locator('#codeLibrarySearch').fill('49 CFR 192.7 2025');
  await expect(pdf.locator('[data-saved] select option')).toHaveCount(2);
  await pdf.getByRole('button', {name:'Read saved PDF'}).click();
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label',/192-241.pdf, page 1/);
});

test('finds text in the open PDF and clears results when switching volumes', async ({page}) => {
  await start(page);
  await tab(page, 'codes');
  await page.locator('#codeLibrarySearch').fill('49 CFR 195.3 2025');
  const pdf = page.locator('#codeSearchResults trades-pdf-reader').first();
  const find = pdf.getByRole('searchbox', {name:'Find in this PDF'});
  const status = pdf.locator('[data-find-status]');
  const pages = pdf.getByLabel('Matching pages');
  await find.fill('  scada   displays  ');
  await find.press('Enter');
  await expect(status).toContainText('matching page');
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label', /page 2$/);
  await find.fill('195.3');
  await find.press('Enter');
  await expect(status).toContainText('matching pages.');
  await pages.selectOption('2');
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label', /page 2$/);
  await find.fill('unfindable987654');
  await find.press('Enter');
  await expect(status).toContainText('No matches');
  await expect(pages).toBeHidden();
  await pdf.locator('input[type=file]').setInputFiles(require('path').resolve(__dirname, '../documents/cfr-2025/192-241.pdf'));
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label', /192-241.pdf, page 1$/);
  await expect(find).toHaveValue('');
  await expect(status).toHaveText('');
  await find.fill('inspection');
  await find.press('Enter');
  await expect(status).toContainText('matching page');
});


test('Y cutbacks use actual OD and adjacent sectors, retaining the printed discrepancy', async ({page}) => {
  await start(page);
  await tab(page,'pipe','#yResult');
  const card = page.locator('#yCutbackCard'), out = card.locator('#yResult');
  const run = () => card.getByRole('button',{name:'Calculate cutbacks'}).click();
  await card.locator('#yOD').fill('12');
  await card.locator('#yAB').fill('90');
  await card.locator('#yBC').fill('160');
  await run();
  for (const [i,text] of ['A–B90°6 in6','B–C160°1.0579619 in1 1/16','C–A110°4.2012452 in4 3/16'].entries()) {
    await expect(out.locator('tbody tr').nth(i)).toHaveText(text);
  }
  await card.locator('#yUnit').selectOption('mm');
  await expect(out).toBeEmpty();
  await card.locator('#yOD').fill('304.8'); await run();
  const metric = 152.4 * (1 + Math.cos(110*Math.PI/180)) / Math.sin(110*Math.PI/180);
  await expect(out).toContainText(Number(metric.toPrecision(8)) + ' mm');
  await card.locator('#yBC').fill('90'); await run();
  await expect(out).toContainText('less than 180°');
});

test('branch saddle layouts support custom angles, signed offsets and full-wrap limits', async ({page}) => {
  await start(page);
  await tab(page,'pipe','#ordHeaderOD');
  const card = page.locator('#ordinateCard'), result = card.locator('#ordResult');
  await card.locator('#ordHeaderOD').fill('10'); await card.locator('#ordBranchOD').fill('4');
  await card.locator('#ordCount').selectOption('8');
  const run = () => card.getByRole('button',{name:'Generate ordinates'}).click();
  function inches(text) {
    return text.split(' ').reduce((sum, part) => {
      const [n,d] = part.split('/').map(Number);
      return sum + n / (d || 1);
    }, 0);
  }
  async function check(angle, offset) {
    await run();
    const marks = (await result.locator('tbody tr td:last-child').allTextContents()).map(inches);
    expect(marks.length).toBe(9);
    // Shoot each branch generator from above until it first hits the header cylinder.
    const a = angle*Math.PI/180;
    const hits = Array.from({length:8}, (_,i) => {
      const t = i*Math.PI/4, y = offset+2*Math.sin(t);
      let low = -2*Math.cos(t)*Math.cos(a)/Math.sin(a), high = low+10/Math.sin(a);
      for (let j=0; j<60; j++) {
        const s=(low+high)/2, z=s*Math.sin(a)+2*Math.cos(t)*Math.cos(a);
        if (y*y+z*z > 25) high=s; else low=s;
      }
      return (low+high)/2;
    });
    const top=Math.max(...hits);
    marks.forEach((v,i)=>expect(Math.abs(v-(top-hits[i%8]))).toBeLessThanOrEqual(1/32+1e-7));
    return marks;
  }
  await check(90,0);
  await card.locator('#ordAngle').selectOption('custom'); await card.locator('#ordCustomAngle').fill('67.5');
  await card.locator('#ordPosition').selectOption('offset'); await card.locator('#ordOffset').fill('2');
  const right=await check(67.5,2);
  await card.locator('#ordOffset').fill('-2'); await expect(result).toBeEmpty();
  const left=await check(67.5,-2);
  expect(left[2]).toBe(right[6]); expect(left[6]).toBe(right[2]); expect(right[2]).not.toBe(right[6]);
  await card.locator('#ordCustomAngle').fill('120'); await card.locator('#ordOffset').fill('3'); await check(120,3);
  await card.locator('#ordOffset').fill('3.001'); await run(); await expect(result).toContainText('at most 3 in');
  await card.locator('#ordPosition').selectOption('centered'); await check(120,0);
  await card.locator('#ordCustomAngle').fill('180'); await run(); await expect(result).toContainText('less than 180');
});

test('first-piece saddle records retain calculated and fitted marks after reload', async ({page}) => {
  await start(page);
  await tab(page,'pipe','#ordHeaderOD');
  const card = page.locator('#ordinateCard');
  await card.locator('#ordCount').selectOption('16');
  await card.getByRole('button',{name:'Generate ordinates'}).click();
  await expect(card.locator('#ordGuide svg')).toHaveCount(2);
  await card.locator('#ordAdjust summary').click();
  const marks = card.locator('#ordFitRows tbody tr');
  await expect(marks).toHaveCount(16);
  const calc = await marks.nth(3).locator('td').nth(1).textContent();
  await card.getByLabel('Piece or template name').fill('Lateral A');
  const asFit = card.getByRole('textbox',{name:'As-fit station 3',exact:true});
  await asFit.fill('1/0');
  await card.locator('#ordSave').click();
  await expect(card.locator('#ordStatus')).toContainText('station 3');
  await asFit.fill('1 3/8');
  await card.getByLabel('Finished measurement').fill('CL to flange face along branch 18 in');
  await card.locator('#ordSave').click();
  await expect(card.locator('#ordSave')).toBeDisabled();
  await page.reload();
  const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')).at(-1));
  expect(saved.text).toContain('3 | '+calc+' | 1 3/8 | 1 3/8');
  expect(saved.text).toContain('Station 16 closes at 0');
  expect(saved.text).toContain('CL to flange face along branch 18 in');
});

test('procedure shortcuts and grouped setup retain entries across passes',async({page})=>{
  await start(page);
  await tab(page,'procedures');
  const nav=page.getByRole('navigation',{name:'Procedure sections'});
  const second=page.locator('#pg_mat2');
  await expect(second).toBeHidden();
  await page.getByText('Second base metal or thickness',{exact:true}).click();
  await second.selectOption({label:'ASTM A105'});
  await nav.getByText('Weld passes').click();
  await expect(page.locator('#pg-passes')).toBeInViewport();
  await page.locator('#pgp_process').selectOption({label:'FCAW-G'});
  await page.locator('#pg_pass').selectOption({label:'Fill'});
  await page.locator('#pgp_process').selectOption({label:'SMAW'});
  await page.locator('#pg_pass').selectOption({label:'Root'});
  await expect(page.locator('#pgp_process')).toHaveValue('FCAW-G');
  await nav.getByText('Draft review').click();
  await page.getByRole('button',{name:'Build WPS draft'}).click();
  const draft=page.locator('#pg_output');
  for(const value of ['ASTM A105','FCAW-G','SMAW']) await expect(draft).toContainText(value);
});

test('process and both metals drive explicit pass filler choices',async({page})=>{
  await start(page);await tab(page,'procedures');
  await page.locator('#pg_mat').selectOption('Carbon steel');
  await page.locator('#pgp_process').selectOption('SMAW');
  const choices=page.getByLabel('Filler options for this pass');
  await expect(choices).toContainText('E6010');
  await expect(page.locator('#pgp_wire')).toHaveValue('');
  await choices.selectOption('E6010 1/8 in');
  await expect(page.locator('#pgp_wire')).toHaveValue('E6010 1/8 in');
  await page.locator('#pg_pass').selectOption('Fill');
  await page.locator('#pgp_process').selectOption('SMAW');
  await expect(choices).not.toContainText('E6010');
  await page.locator('#pg_pass').selectOption('Root');
  await expect(page.locator('#pgp_wire')).toHaveValue('E6010 1/8 in');
  await page.locator('#pgp_process').selectOption('FCAW-G');
  await expect(page.locator('#pg_guided')).toContainText('backgouging');
  await page.getByText('Second base metal or thickness',{exact:true}).click();
  await page.locator('#pg_mat2').selectOption('Stainless steel 304/304L');
  await page.locator('#pgp_process').selectOption('GTAW');
  await expect(choices).toContainText('ER309L');
  await expect(choices).not.toContainText('ER70S');
});

test('CO2 root fills a linked reference row without replacing entered values',async({page})=>{
  await start(page);await tab(page,'procedures');
  for(const [id,value] of Object.entries({pg_mat:'Carbon steel',pgp_process:'GMAW short circuit',pgp_wire:'ER70S-6 .035 in',pgp_gas:'100% CO2',pgp_pol:'DCEP'}))
    await page.locator('#'+id).selectOption(value);
  await page.getByRole('button',{name:'Fill supported blanks for this pass'}).click();
  await expect(page.locator('#pgp_ctwd')).toHaveValue('3/8–1/2 in');
  await page.getByRole('button',{name:'150 IPM · 19 V · ≈120 A'}).click();
  for(const [key,value] of Object.entries({volts:'19',wfs:'150',amps:'120',gas:'100% CO2',travel:'',flow:'30–50 CFH (product reference range)'}))
    await expect(page.locator('#pgp_'+key)).toHaveValue(value);
  await expect(page.locator('#pgp_basis')).toHaveValue(/Lincoln SuperArc L-56/);
  await page.locator('#pg_pass').selectOption('Fill');
  await expect(page.locator('#pgp_wfs')).toHaveValue('');
  await page.locator('#pg_pass').selectOption('Root');
  await expect(page.locator('#pgp_wfs')).toHaveValue('150');
  await page.locator('#pgp_gas').selectOption('75/25 Ar/CO2');
  await expect(page.locator('#pg_chartChoices button')).toHaveCount(0);
});

test('stainless stick lookup follows rod size and saves a sourced draft', async ({page}) => {
  await start(page);
  await tab(page,'procedures');
  await page.locator('#pg_mat').selectOption('Stainless 304');
  await page.locator('#pgp_process').selectOption('SMAW');
  await page.locator('#pg_pos').selectOption('Flat');
  const rod = page.getByLabel('Lincoln Tech-Rod electrode size');
  const product = 'Lincoln Electric Tech-Rod 308/308L-16 ';
  await rod.selectOption(product+'1/8 in');
  await expect(page.locator('#pg_chartChoices')).toContainText('60–100 A');
  await page.getByRole('button',{name:'Fill supported blanks for this pass'}).click();
  const amps = page.locator('#pgp_amps');
  await expect(amps).toHaveValue('60–100 A (manufacturer range)');
  await expect(page.locator('#pgp_pol')).toHaveValue('DCEP');
  await rod.selectOption(product+'5/32 in');
  await expect(amps).toHaveValue('90–140 A (manufacturer range)');
  await amps.selectOption('100');
  await page.locator('#pgp_pol').selectOption('AC');
  await rod.selectOption(product+'1/8 in');
  await expect(amps).toHaveValue('100');
  await expect(page.locator('#pgp_pol')).toHaveValue('AC');
  page.once('dialog', dialog=>dialog.accept('Shop stainless draft'));
  await page.getByRole('button',{name:'Save draft',exact:true}).click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('procedures')).at(-1));
  expect(saved.passes.Root.amps).toBe('100');
  expect(saved.passes.Root.basis).toContain('C14.10.112');
  await page.reload();
  await tab(page,'records');
  await page.getByText(/Shop stainless draft —/).click();
  await page.getByRole('button',{name:'Open formatted procedure'}).click();
  await expect(amps).toHaveValue('100');
  await expect(page.locator('#pg_output')).toContainText(product+'1/8 in');
  await page.locator('#pg_pos').selectOption('Vertical downhill');
  await expect(rod).toHaveCount(0);
  await expect(page.locator('#pg_chartChoices')).toBeEmpty();
  await expect(amps).toHaveValue('100');
  await expect(page.locator('#pgp_basis')).toHaveValue('');
});

test('stainless stick reference excludes incompatible joints and consumables across passes', async ({page}) => {
  await start(page);await tab(page,'procedures');
  await page.locator('#pg_mat').selectOption('Stainless steel 304/304L');
  await page.locator('#pgp_process').selectOption('SMAW');
  await page.locator('#pg_pos').selectOption('Flat');
  const rod=page.getByLabel('Lincoln Tech-Rod electrode size');
  await rod.selectOption({label:'Lincoln Electric Tech-Rod 308/308L-16 3/32 in'});
  await page.getByRole('button',{name:'Fill supported blanks for this pass'}).click();
  await page.locator('#pg_pass').selectOption('Fill');
  await page.getByText('Second base metal or thickness',{exact:true}).click();
  await page.locator('#pg_mat2').selectOption('Stainless steel 316/316L');
  await page.locator('#pg_pass').selectOption('Root');
  await expect(page.locator('#pgp_amps')).toHaveValue('');
  await expect(page.locator('#pgp_pol')).toHaveValue('');
  await expect(rod).toHaveCount(0);
  await page.locator('#pg_mat2').selectOption('');
  await page.locator('#pgp_wire').selectOption('E7018 1/8 in');
  await expect(page.locator('#pg_chartChoices')).toBeEmpty();
  await page.getByRole('button',{name:'Fill supported blanks for this pass'}).click();
  await expect(page.locator('#pgp_amps')).toHaveValue('');
});

test('all supplied test rows generate distinct offline-ready planning drafts',async({page})=>{
  await start(page);
  await tab(page,'procedures');
  await page.locator('#testDraftPanel summary').click();
  const choice=page.getByLabel('Test or custom procedure');
  const labels=await choice.locator('option').allTextContents();
  expect(labels).toHaveLength(93);
  expect(new Set(labels).size).toBe(labels.length);
  const out=page.locator('#testDraftOutput');
  const coverage=await choice.evaluate(select=>[...select.options].slice(1,-1).map(option=>{
    select.value=option.value;
    select.dispatchEvent(new Event('change'));
    const view=document.querySelector('#testDraftOutput');
    return {id:option.textContent.split(' · ')[0],title:view.querySelector('h2').textContent,links:view.querySelectorAll('a').length,
      hasSettings:/Current \(A\)|Wire feed|Heater|Flux|Current \/ polarity/i.test(view.textContent)};
  }));
  expect(coverage.every(row=>row.links===(row.id==='UA-10' ? 3 : 2) && row.hasSettings)).toBeTruthy();
  expect(new Set(coverage.map(row=>row.title)).size).toBe(91);
  const select=async id=>choice.selectOption({label:labels.find(l=>l.startsWith(id+' ·'))});
  const expected = {
    'UA-1':['F-3: optional. F-1 and F-2: required.','3/32" 40–80; 1/8" 75–125; 5/32" 110–170'],
    'UA-2':['E6010 3/32" or 1/8"','3/32" 70–100; 1/8" 115–165; 5/32" 150–220'],
    'UA-10':['3/32" of ER70S-2','E7018 (F-4), deposited over GTAW weld metal',
      '0.093 in on the form; up to 0.186 in','0.125 in on the form; up to 0.250 in',
      'F-1 through F-4 with backing only','QW-433','signed welder qualification record'],
    'UA-79':['1G rolled','.035" 90–100 - .045" 100–130','15–18','.035" 27–33 - .045" 27–35'],
    'UA-86':['Root (GTAW)','ER70S-2 1/8"','75–175','Balance (FCAW)','E71T-1 .045"','140–430','200–500','22–32']
  };
  for (const [id,facts] of Object.entries(expected)) {
    await select(id);
    const filePromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download test draft',exact:true}).click();
    const file=await filePromise;
    const html=await require('node:fs/promises').readFile(await file.path(),'utf8');
    const exported=await page.evaluate(markup=>new DOMParser().parseFromString(markup,'text/html').body.textContent,html);
    for (const fact of facts) {
      await expect(out).toContainText(fact);
      expect(exported).toContain(fact);
    }
    if(id==='UA-86') expect(exported).not.toContain('E7018');
    if(id==='UA-10') {
      await expect(out.getByRole('link',{name:/ASME BPVC Section IX/})).toHaveAttribute('href',/^https:\/\/www\.asme\.org\//);
      expect(exported).toContain('Qualification evidence · Not supplied with this draft');
    }
    if(id==='UA-79') expect(exported).not.toContain('RMD');
  }
  await select('UA-71');
  await expect(out.getByRole('link',{name:/test specification/i})).toHaveAttribute('href',/jpqt71\.pdf#page=1/);
  await select('PE-5');
  await expect(out).toContainText('12" SDR 11');
  await expect(out).toContainText('400–450 °F');
  await select('UA-52');
  await expect(out).toContainText('Vertical up');
  await select('UA-69');
  await expect(out).toContainText('0.3125"');
  await expect(page.getByLabel('TIG-to-fill handoff')).toBeHidden();
});

test('base metal and process narrow packet choices and discard stale selections',async({page})=>{
  await start(page);await tab(page,'procedures');await page.locator('#testDraftPanel summary').click();
  const choice=page.getByLabel('Test or custom procedure');
  await page.locator('#packetMetal').selectOption('SA-106');
  await page.locator('#packetProcess').selectOption('TIG/FCAW');
  await expect(page.locator('#testDraftOutput h2')).toContainText('UA-86');
  await page.locator('#packetMetal').selectOption('SB-861');
  await expect(page.locator('#testDraftOutput')).toBeEmpty();
  await expect(page.locator('#packetMatches')).toContainText('No packet');
  await page.locator('#packetProcess').selectOption('TIG');
  await expect(page.locator('#testDraftOutput h2')).toContainText('UA-92');
  await page.locator('#packetMetal').selectOption('SA-106');
  await expect(choice).toHaveValue('');
  await expect(page.locator('#testDraftOutput')).toBeEmpty();
});
test('custom six-column procedure saves, reopens and downloads without invented settings',async({page})=>{
  await start(page);await tab(page,'procedures');
  await page.locator('#testDraftPanel summary').click();
  await page.getByLabel('Test or custom procedure').selectOption('custom');
  const fields=page.locator('#testDraftFields');
  for(const [label,text] of [['Test / procedure ID','Shop A'],['Process','GTAW/FCAW-G'],['Size / schedule','6" Sch80'],['Wall / SDR','.432"'],['Filler metal',''],['Table notes','Restricted access']])
    await fields.getByLabel(label,{exact:true}).fill(text);
  await page.getByLabel('TIG-to-fill handoff').selectOption('after-partial');
  await page.getByLabel('Additional confirmed details (optional)').fill('Verify against drawing A before release.');
  await page.getByRole('button',{name:'Save draft copy'}).click();
  await page.reload();await tab(page,'records');
  await page.locator('#savedProcedures summary').filter({hasText:'Shop A'}).click();
  await page.getByRole('button',{name:'Open test draft'}).click();
  await expect(page.locator('#testDraftOutput')).toContainText('Verify against drawing A');
  await expect(page.locator('#testDraftOutput')).toContainText('Pass sequence from table · Not specified');
  await expect(page.locator('#testDraftOutput')).toContainText('TIG partial fill, then flux-core for the remaining fill');
  await expect(page.getByLabel('TIG-to-fill handoff')).toHaveValue('after-partial');
  await expect(fields.getByLabel('Wall / SDR')).toHaveValue('.432"');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download test draft',exact:true}).click();
  expect((await download).suggestedFilename()).toBe('test-procedure-draft.html');
});
test('UA-1 test settings survive offline save and reopen and stay out of custom rows',async({page,context})=>{
  await start(page);
  await page.evaluate(async()=>{
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  });
  await context.setOffline(true);
  await page.reload();
  await tab(page,'procedures');
  await page.locator('#testDraftPanel summary').click();
  await page.getByLabel('Test or custom procedure').selectOption({label:'UA-1 · 6" Sch40 · STICK'});
  await page.getByRole('button',{name:'Save draft copy'}).click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('procedures')).at(-1));
  expect(saved.text).toContain('75–125');
  await tab(page,'records');
  await page.locator('#savedProcedures summary').filter({hasText:'UA-1 ·'}).click();
  await page.getByRole('button',{name:'Open test draft'}).click();
  await expect(page.locator('#testDraftOutput')).toContainText('110–170');
  await page.getByLabel('Test or custom procedure').selectOption('custom');
  const fields=page.locator('#testDraftFields');
  await fields.getByLabel('Test / procedure ID').fill('UA-1');
  await fields.getByLabel('Process',{exact:true}).fill('STICK');
  await expect(page.locator('#testDraftOutput')).not.toContainText('75–125');
});


test('forged elbow deductions use each end reference and actual fit-up', async ({page}) => {
  await start(page);
  await tab(page, 'pipe','#fitDistance');
  const card = page.locator('#fitCard');
  const field = id => card.locator('#'+id);
  const submit = card.getByRole('button', {name: 'Calculate cut length'});
  const result = field('fitResult');
  await field('fitNps').selectOption('1');
  await field('fitA').selectOption('Anvil 2111 threaded 90°');
  await field('fitAdjustmentA').fill('0.5');
  await field('fitB').selectOption('Anvil 2150 socket-weld 90°');
  await expect(field('fitAdjustmentA')).toHaveValue('0.5');
  await field('fitAdjustmentB').fill('0.0625');
  await field('fitDistance').fill('24');
  await submit.click();
  await expect(result).toContainText('21.808 decimal');
  await field('fitUnits').selectOption('mm');
  await expect(result).toBeEmpty();
  await expect(field('fitAdjustmentA')).toHaveValue('12.7');
  await expect(field('fitDistance')).toHaveValue('609.6');
  await submit.click();
  await expect(result).toContainText('553.9105 mm');
  await field('fitAdjustmentA').fill('');
  await submit.click();
  await expect(result).toContainText('thread makeup');
  await field('fitAdjustmentA').fill('12.7');
  await field('fitAdjustmentB').fill('12.7');
  await submit.click();
  await expect(result).toContainText('measured socket depth');
  await field('fitDepthB').fill('13.2');
  await submit.click();
  await expect(result).toContainText('Pipe cut length');
  await field('fitGap').fill('1');
  await submit.click();
  await expect(result).toContainText('already included');
  await field('fitNps').selectOption('6');
  await expect(field('fitAdjustmentA')).toBeEmpty();
  await submit.click();
  await expect(result).toContainText('supported Anvil elbow size');
});

const elbowCatalog = require('../knowledge/fabrication.json').records.find(r => r.id === 'anvil-2111-2150-forged-elbow-takeoffs');
for (const unit of ['in','mm']) {
  test('Anvil elbow catalog rows in inches and millimetres — '+unit, async ({page}) => {
    await start(page);
    await tab(page, 'pipe','#fitDistance');
    const card = page.locator('#fitCard');
    const field = id => card.locator('#'+id);
    const scale = unit === 'mm' ? 25.4 : 1;
    const scaled = inches => Number((inches*scale).toFixed(6));
    const submit = card.getByRole('button', {name:'Calculate cut length'});
    if (unit === 'mm') await field('fitUnits').selectOption(unit);
    await field('fitA').selectOption('Anvil 2111 threaded 90°');
    await field('fitB').selectOption('Anvil 2150 socket-weld 90°');
    await field('fitDistance').fill(String(scaled(24)));
    expect(elbowCatalog.rows.map(row => row[0])).toEqual([
      '1/8','1/4','3/8','1/2','3/4','1','1-1/4','1-1/2','2','2-1/2','3','4'
    ]);
    for (const [size, face, bottom, depth] of elbowCatalog.rows) {
      await field('fitNps').selectOption(size);
      await expect(field('fitBasisA')).toHaveText('Center to face: '+scaled(face)+' '+unit);
      await expect(field('fitBasisB')).toHaveText('Center to socket bottom: '+scaled(bottom)+' '+unit+'. Minimum socket depth: '+scaled(depth)+' '+unit+'.');
      await field('fitAdjustmentA').fill(String(scaled(0.5)));
      await field('fitAdjustmentB').fill(String(scaled(0.0625)));
      await expect(field('fitTA')).toHaveValue(String(scaled(face-0.5)));
      await expect(field('fitTB')).toHaveValue(String(scaled(bottom+0.0625)));
      await submit.click();
      const cut = (24-bottom-0.0625) - (face-0.5);
      const cell = field('fitResult').getByRole('row', {name:/Pipe cut length/}).getByRole('cell').last();
      if (unit === 'mm') {
        await expect(cell).toHaveText(scaled(cut)+' mm');
      } else {
        const match = (await cell.innerText()).match(/in \(([\d.]+) decimal\)/);
        expect(match).toBeTruthy();
        expect(Math.abs(Number(match[1])-cut)).toBeLessThan(0.000501);
      }
    }
    for (const size of ['3-1/2','5']) {
      await field('fitNps').selectOption(size);
      for (const [side, figure] of [['A','2111'],['B','2150']]) {
        await expect(field('fit'+side).locator('option').filter({hasText:figure})).toHaveJSProperty('disabled', true);
        await expect(field('fitT'+side)).toBeEmpty();
      }
    }
  });
}

test('Anvil 2114 tee run ends use the source dimension and independent thread makeup', async ({page}) => {
  await start(page);
  await tab(page, 'pipe','#fitDistance');
  const card = page.locator('#fitCard');
  const field = id => card.locator('#'+id);
  const submit = card.getByRole('button', {name:'Calculate cut length'});
  const tee = 'Anvil 2114 threaded tee — run end';
  const record = require('../knowledge/fabrication.json').records.find(r => r.id === 'anvil-2114-threaded-tee-run-takeoff');
  await field('fitA').selectOption(tee);
  await field('fitB').selectOption(tee);
  expect(record.rows.map(([size]) => size)).toEqual([
    '1/8','1/4','3/8','1/2','3/4','1','1-1/4','1-1/2','2','2-1/2','3','4'
  ]);
  await field('fitDistance').fill('12');
  for (const [size, face] of record.rows) {
    await field('fitNps').selectOption(size);
    await expect(field('fitBasisA')).toContainText('Run center to face: '+face+' in');
    await expect(field('fitForgedLookup')).toContainText('Fig. 2114 run center to face '+face+' in');
    await field('fitAdjustmentA').fill('0.5');
    await field('fitAdjustmentB').fill('0.4375');
    await expect(field('fitTA')).toHaveValue(String(Number((face-0.5).toFixed(4))));
    await expect(field('fitTB')).toHaveValue(String(Number((face-0.4375).toFixed(4))));
    const clearSpan = 12 - 2*face;
    const cut = clearSpan + 0.9375;
    await submit.click();
    const cutCell = field('fitResult').getByRole('row', {name:/Pipe cut length/}).getByRole('cell').last();
    const inchResult = (await cutCell.innerText()).match(/in \(([\d.]+) decimal\)/);
    expect(inchResult).toBeTruthy();
    expect(Math.abs(Number(inchResult[1])-cut)).toBeLessThan(0.000501);
    await field('fitUnits').selectOption('mm');
    await submit.click();
    await expect(cutCell).toHaveText(Number((cut*25.4).toFixed(6))+' mm');
    await field('fitUnits').selectOption('in');
  }
  await field('fitNps').selectOption('3/4');
  await field('fitDistance').fill('12');
  await field('fitAdjustmentA').fill('0.5');
  await submit.click();
  await expect(field('fitResult')).toContainText('Enter the final axial thread makeup');
  await field('fitAdjustmentB').fill('0.4375');
  await submit.click();
  await expect(field('fitResult')).toContainText('9 15/16 in');
  await field('fitUnits').selectOption('mm');
  await submit.click();
  await expect(field('fitResult')).toContainText('252.4125 mm');
  await field('fitB').selectOption('Anvil 2150 socket-weld 90°');
  await expect(field('fitAdjustmentA')).toHaveValue('12.7');
  await expect(field('fitAdjustmentB')).toBeEmpty();
  await field('fitNps').selectOption('3-1/2');
  await expect(field('fitA').locator('option').filter({hasText:'2114'})).toHaveJSProperty('disabled', true);
  await submit.click();
  await expect(field('fitResult')).toContainText('supported Anvil tee size');
});

const couplingRegister = require('../knowledge/fabrication.json').records;
const catalogRows = id => new Map(couplingRegister.find(record => record.id === id).rows.map(([size,...row]) => [size,row]));
const fullThreaded = catalogRows('anvil-2117-full-threaded-coupling');
const fullSocket = catalogRows('anvil-2154-full-socket-coupling');
const branchTee = catalogRows('bonney-forge-3000-threaded-tee-branch');
for (const unit of ['in','mm']) {
  for (const kind of ['threaded coupling','socket coupling','tee branch']) {
    test('Manufacturer cut lengths — '+kind+' in '+unit, async ({page}) => {
      await start(page);
      await tab(page,'pipe','#fitDistance');
      const card = page.locator('#fitCard');
      const f = id => card.locator('#'+id);
      const scale = unit === 'in' ? 1 : 25.4;
      const scaled = n => Number((n*scale).toFixed(7));
      if (unit === 'mm') await f('fitUnits').selectOption(unit);
      const socket = kind === 'socket coupling';
      const endB = socket ? 'Anvil 2154 socket-weld full coupling' : kind === 'tee branch'
        ? 'Bonney Forge threaded tee — branch' : 'Anvil 2117 threaded full coupling';
      await f('fitA').selectOption('Anvil 2111 threaded 90°');
      await f('fitB').selectOption(endB);
      await f('fitDistance').fill(String(scaled(24)));
      expect(fullThreaded.size).toBe(12);
      for (const [size,face] of elbowCatalog.rows) {
        await f('fitNps').selectOption(size);
        const [length] = fullThreaded.get(size), [web,minDepth] = fullSocket.get(size);
        const [branch] = branchTee.get(size);
        await f('fitAdjustmentA').fill(String(scaled(0.25)));
        await f('fitAdjustmentB').fill(String(scaled(socket ? 0.0625 : 0.375)));
        const leftEnd = face - 0.25;
        const rightEnd = socket ? 24 - web/2 - 0.0625 :
          24 - (kind === 'tee branch' ? branch : length/2) + 0.375;
        if (socket) await expect(f('fitBasisB')).toContainText('Minimum socket depth: '+scaled(minDepth)+' '+unit);
        await expect(f('fitTB')).toHaveValue(String(scaled(24-rightEnd)));
        await card.getByRole('button',{name:'Calculate cut length'}).click();
        const cell = f('fitResult').getByRole('row',{name:/Pipe cut length/}).getByRole('cell').last();
        const cut = rightEnd - leftEnd;
        if (unit === 'mm') await expect(cell).toHaveText(scaled(cut)+' mm');
        else {
          const actual = (await cell.innerText()).match(/\(([\d.]+) decimal\)/);
          expect(actual).toBeTruthy();
          expect(Math.abs(Number(actual[1])-cut)).toBeLessThan(0.000501);
        }
      }
      await f('fitNps').selectOption('3-1/2');
      await expect(f('fitB').locator('option').filter({hasText:endB})).toHaveJSProperty('disabled',true);
      await expect(f('fitTB')).toBeEmpty();
    });
  }
}

test('bottom navigation, spool search and backup are reachable on narrow screens', async ({page}) => {
  await page.setViewportSize({width:360,height:740});
  await start(page);
  const active = page.locator('#fieldNav [aria-current="page"]');
  await expect(active).toHaveText('Home');
  await page.locator('#fieldSearch').fill('cut a spool');
  await page.locator('#fieldMatches').getByRole('button',{name:/^Fitting takeoff and cut length/}).click();
  await expect(active).toHaveText('Tools');
  await tab(page,'notes');
  await expect(page.getByRole('button',{name:'Export backup',exact:true})).toBeVisible();
  await expect(active).toHaveText('Records');
  await tab(page,'dashboard');
  await expect(page.locator('#fieldRecent')).toContainText('Fitting takeoff and cut length');
  const bar = await page.locator('#fieldNav').boundingBox();
  expect(bar.x+bar.width).toBeLessThanOrEqual(360);
  expect(bar.y+bar.height).toBe(740);
});

test('field calculator actions and results on phone widths', async ({page}) => {
  await start(page);
  for (const [id,section] of [['fitCard','pipe'],['weldSettingsCard','welding']]) {
    await tab(page,section);
    await page.locator('#'+id+' > summary').click();
    const card = page.locator('#'+id);
    for (const width of [360,390,412]) {
      await page.setViewportSize({width,height:844});
      const action = await card.locator('.calcAction').boundingBox();
      expect(action.x).toBeGreaterThanOrEqual(0);
      expect(action.x+action.width).toBeLessThanOrEqual(width);
      expect(action.height).toBeGreaterThanOrEqual(44);
    }
    if (id === 'fitCard') {
      await card.locator('#fitDistance').fill('24');
      await card.locator('.calcAction').click();
      await expect(card.locator('#fitResult tbody tr').first()).toContainText('Pipe cut length');
    } else if (id === 'weldSettingsCard') {
      await card.locator('.calcAction').click();
      await expect(card.locator('#recResult')).not.toBeEmpty();
      await expect(card.locator('#recResult + .warn')).toContainText('qualified procedure');
      await card.locator('#industrialThickness').selectOption('1/2 in');
      await expect(card.locator('#recResult')).toBeEmpty();
    }
  }
});

test('job folders save offline and survive old and current backup round trips', async ({page,context}) => {
  const fs = require('node:fs/promises');
  await page.setViewportSize({width:360,height:800});
  await start(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await tab(page,'notes');
  await page.getByRole('button',{name:'Create job folder'}).click();
  await page.locator('#jobName').fill('Boiler room');
  await page.locator('#jobSubmit').click();
  await expect(page.locator('#jobFolders')).toContainText('Boiler room (0)');
  const old = {version:2, welds:[{process:'FCAW-G',notes:'Existing weld'}], notes:[], codes:[], automation:[]};
  page.on('dialog',dialog => dialog.accept());
  async function restoreFile(data) {
    await page.locator('#notes input[type=file]').setInputFiles({
      name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    });
    await expect(page.locator('#notes input[type=file]')).toHaveValue('');
  }
  async function exportFile() {
    const download = page.waitForEvent('download');
    await page.getByRole('button',{name:'Export backup'}).click();
    return JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
  }
  await restoreFile(old);
  await expect(page.locator('#allNotes')).toContainText('Existing weld');
  await expect(page.locator('#jobFolders')).toContainText('Boiler room (0)');
  await tab(page,'automation','#scalePath');
  const card = page.locator('#scaleSpeedCard');
  const save = card.getByRole('button',{name:'Save to job'});
  await page.locator('#scalePath').fill('6');
  await page.locator('#scaleSpeed').fill('10');
  await card.getByRole('button',{name:'Convert plate / weld speed'}).click();
  await save.click();
  await page.locator('#jobSubmit').click();
  await expect(card).toContainText('Saved to Boiler room.');
  await page.locator('#scaleSpeed').fill('12');
  await expect(save).toBeHidden();
  await page.reload();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').click();
  await expect(page.locator('#jobFolders')).toContainText('38.75 in/min');
  await expect(page.locator('#jobFolders')).toContainText('10 in/min');
  const exported = await exportFile();
  expect(exported.welds).toEqual(old.welds);
  expect(exported.version).toBe(4);
  expect(exported.jobFolders[0].entries).toHaveLength(1);
  await restoreFile({...exported, jobFolders:[]});
  await expect(page.locator('#jobFolders summary')).toHaveCount(0);
  await restoreFile(exported);
  expect(await exportFile()).toEqual(exported);
  await restoreFile({...exported, welds:[], jobFolders:[{id:'broken'}]});
  expect(await exportFile()).toEqual(exported);
});

test('save fitting and weld snapshots with both ends and qualification intact', async ({page}) => {
  await start(page);
  await tab(page,'pipe','#fitDistance');
  await page.locator('#fitDistance').fill('24');
  await page.locator('#fitCard .calcAction').click();
  await page.locator('#fitCard').getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Header');
  await page.locator('#jobSubmit').click();
  await expect(page.locator('#fitCard')).toContainText('Saved to Header.');
  await tab(page,'welding','#industrialMachine');
  await page.getByRole('button',{name:'Load 16 in rotary fill/cap'}).click();
  await page.locator('#weldSettingsCard').getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobSubmit').click();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').click();
  const jobs = page.locator('#jobFolders');
  await expect(jobs).toContainText('Header (2)');
  await expect(jobs).toContainText('Pipe cut length');
  await expect(jobs).toContainText('Second effective takeoff');
  await expect(jobs).toContainText('Not a qualified WPS');
  await expect(jobs).toContainText('Process: FCAW-G');
});


test('resume restores two fitting ends in order and preserves manual takeoff edits', async ({page}) => {
  await start(page);
  await tab(page,'pipe','#fitDistance');
  const field = id => page.locator('#'+id);
  await field('fitUnits').selectOption('mm');
  await field('fitA').selectOption('Anvil 2111 threaded 90°');
  await field('fitB').selectOption('Anvil 2154 socket-weld full coupling');
  await field('fitAdjustmentA').fill('6.35');
  await field('fitAdjustmentB').fill('1.59');
  await field('fitDepthB').fill('12');
  await field('fitDistance').fill('400');
  const left = await field('fitTA').inputValue(), right = await field('fitTB').inputValue();
  expect(Number(left)).toBeGreaterThan(0);
  expect(Number(right)).toBeGreaterThan(0);
  await page.reload();
  await field('resumeTask').click();
  await expect(field('fitUnits')).toHaveValue('mm');
  await expect(field('fitDepthB')).toHaveValue('12');
  await expect(field('fitTA')).toHaveValue(left);
  await expect(field('fitTB')).toHaveValue(right);
  await page.locator('#fitCard .calcAction').click();
  await expect(field('fitResult')).toContainText('Pipe cut length');
  await field('fitB').selectOption({label:'Custom'});
  await field('fitTB').fill('19.25');
  await page.reload();
  await field('resumeTask').click();
  await expect(field('fitTB')).toHaveValue('19.25');
  await expect(field('fitResult')).toBeEmpty();
});

test('most recent weld task retains the preset and joint details and honors the welding opt-out', async ({page}) => {
  await start(page);
  await tab(page,'pipe','#fitDistance');
  await page.locator('#fitDistance').fill('24');
  await tab(page,'welding','#industrialMachine');
  await page.getByRole('button',{name:'Load 16 in rotary fill/cap'}).click();
  await page.locator('#weldSettingsCard summary').filter({hasText:'Optional joint'}).click();
  await page.locator('#recJoint').selectOption('fillet');
  await page.locator('#recLeg').selectOption('0.25');
  await page.locator('#industrialSource').fill('Shop draft');
  await page.reload();
  await expect(page.locator('#resumeLabel')).toContainText('Welding Settings');
  await page.locator('#resumeTask').click();
  await expect(page.locator('#industrialProcess')).toHaveValue('FCAW-G');
  await expect(page.locator('#indWire')).toHaveValue('E71T-1 .045 in');
  await expect(page.locator('#indGas')).toHaveValue('75% Ar / 25% CO2');
  await expect(page.locator('#industrialSource')).toHaveValue('Shop draft');
  await expect(page.locator('#recLeg')).toBeVisible();
  await expect(page.locator('#recLeg')).toHaveValue('0.25');
  await expect(page.locator('#recResult')).toBeEmpty();
  await tab(page,'dashboard');
  await page.locator('#fieldRemember').uncheck();
  await expect(page.locator('#resumeTask')).toBeHidden();
  await tab(page,'welding','#industrialMachine');
  await page.locator('#industrialSource').fill('Private');
  await page.reload();
  await expect(page.locator('#resumeTask')).toBeHidden();
});

test('miter layout gives full-wrap marks and tangent segment lengths in both units',async({page})=>{
  await start(page);
  await page.locator('#fieldSearch').fill('miter');
  await page.locator('#fieldMatches').getByRole('button',{name:/^Mitered elbow from straight pipe/}).click();
  const card=page.locator('#miterCard'), run=card.getByRole('button',{name:'Calculate miter layout'});
  await card.locator('#miterOD').fill('10');
  await run.click();
  await expect(card.locator('#miterResult')).toContainText('45° from square');
  const stations=card.locator('#miterStations tbody tr');
  await expect(stations).toHaveCount(17);
  for (const [i,value] of [[0,0],[4,5],[8,10],[12,5],[16,0]]) {
    expect(parseFloat(await stations.nth(i).locator('td').nth(2).innerText())).toBeCloseTo(value,7);
  }
  expect(parseFloat(await stations.last().locator('td').nth(1).innerText())).toBeCloseTo(10*Math.PI,5);
  await card.locator('#miterPieces').fill('4');
  await run.click();
  await expect(card.locator('#miterResult')).toContainText('4 pieces · 3 weld joints');
  await expect(card.locator('#miterResult')).toContainText('15° from square');
  await card.locator('#miterPieces').fill('3');
  await card.locator('#miterOD').fill('4.5');
  await card.locator('#miterRadius').fill('6');
  await run.click();
  await expect(card.locator('#miterResult')).toContainText('22.5° from square');
  const lengths=card.locator('#miterLengths tbody tr');
  // tan(22.5 degrees) = sqrt(2) - 1. Intersect the 45-degree bisector with the throat and heel lines.
  for(const [i,r] of [[0,3.75],[1,6],[2,8.25]]){
    const cells=lengths.nth(i).locator('td');
    expect(parseFloat(await cells.nth(1).innerText())).toBeCloseTo(r*(Math.SQRT2-1),6);
    expect(parseFloat(await cells.nth(2).innerText())).toBeCloseTo(2*r*(Math.SQRT2-1),6);
  }
  await card.locator('#miterUnit').selectOption('mm');
  await expect(card.locator('#miterResult')).toBeEmpty();
  await expect(card.locator('#miterOD')).toHaveValue('');
  await card.locator('#miterOD').fill('114.3');
  await card.locator('#miterRadius').fill('152.4');
  await run.click();
  expect(parseFloat(await lengths.nth(1).locator('td').nth(2).innerText())).toBeCloseTo(304.8*(Math.SQRT2-1),5);
  await card.locator('#miterRadius').fill('57.15');
  await run.click();
  await expect(card.locator('#miterResult')).toContainText('positive throat');
  await card.locator('#miterTurn').fill('180');
  await card.locator('#miterPieces').fill('2');
  await run.click();
  await expect(card.locator('#miterResult')).toContainText('Add another piece');
});

test('miter resumes and saves a recalculated layout offline',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  await start(page);
  await tab(page,'pipe');
  await page.getByRole('link',{name:'Fabricate a mitered elbow from straight pipe'}).click();
  const card=page.locator('#miterCard');
  await card.locator('#miterOD').fill('6.625');
  await card.locator('#miterRadius').fill('9');
  await card.locator('#miterPieces').fill('3');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#resumeTask').click();
  await expect(card.locator('#miterOD')).toHaveValue('6.625');
  await card.locator('.calcAction').click();
  await expect(card.locator('#miterStations tbody tr')).toHaveCount(17);
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await card.getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Return elbow');
  await page.locator('#jobSubmit').click();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').click();
  await expect(page.locator('#jobFolders')).toContainText('22.5° from square');
});

test('trim an existing elbow by measured arcs and retained angle, independent of segmented layout',async({page,context})=>{
  await start(page);
  await tab(page,'pipe');
  await page.getByRole('link',{name:'Trim an existing 90° elbow'}).click();
  const card=page.locator('#trimElbowCard'), run=card.locator('.calcAction');
  await card.locator('#trimBasis').selectOption('measured');
  await card.locator('#trimInside').fill('9');
  await card.locator('#trimOutside').fill('18');
  await card.locator('#trimAngle').fill('35');
  await run.click();
  const rows=card.locator('#trimElbowResult tbody tr');
  await expect(rows.nth(0)).toContainText('3.5 in (≈ 3 1/2 in)');
  await expect(rows.nth(1)).toContainText('7 in');
  await expect(rows.nth(1).locator('td').nth(1)).toHaveText('0.2');
  await card.locator('#trimAngle').fill('90');
  await run.click();
  await expect(card.locator('#trimElbowResult')).toContainText('No trim is required');
  await card.locator('#trimUnit').selectOption('mm');
  await expect(card.locator('#trimElbowResult')).toBeEmpty();
  await card.locator('#trimInside').fill('228.6');
  await card.locator('#trimOutside').fill('200');
  await run.click();
  await expect(card.locator('#trimElbowResult')).toContainText('outside arc must be longer');
  await card.locator('#trimOutside').fill('457.2');
  await card.locator('#trimAngle').fill('35');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#resumeTask').click();
  await run.click();
  await expect(rows.nth(0)).toContainText('88.9 mm');
  await expect(rows.nth(1)).toContainText('177.8 mm');
  await card.getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Elbow trim');
  await page.locator('#jobSubmit').click();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').click();
  await expect(page.locator('#jobFolders')).toContainText('88.9 mm');
});

test('trim marks from pipe size and retained angle with long or short radius',async({page})=>{
  await start(page);
  await tab(page,'pipe','#trimAngle');
  const card=page.locator('#trimElbowCard'), run=card.locator('.calcAction');
  const result=card.locator('#trimElbowResult'), rows=result.locator('tbody tr');
  await expect(card.locator('#trimInside')).toBeHidden();
  await card.locator('#trimSize').selectOption('4');
  await card.locator('#trimAngle').fill('30');
  await run.click();
  await expect(rows.first()).toContainText('1.9634954 in (≈ 1 15/16 in)');
  await expect(rows.last()).toContainText('4.3196899 in (≈ 4 5/16 in)');
  await card.locator('#trimBasis').selectOption('sr');
  await expect(result).toBeEmpty();
  await run.click();
  await expect(rows.first()).toContainText('0.91629786 in');
  await expect(rows.last()).toContainText('3.2724923 in');
  await card.locator('#trimUnit').selectOption('mm');
  await page.reload();
  await page.locator('#resumeTask').click();
  await run.click();
  await expect(rows.last()).toContainText('83.121306 mm');
  await card.locator('#trimSize').selectOption('1/2');
  await run.click();
  await expect(result).toContainText('No catalog dimension');
  await card.locator('#trimBasis').selectOption('lr');
  await run.click();
  await expect(result).toContainText('Assumed centerline radius 1.5 in');
});

test('resume an older measured elbow trim draft',async({page})=>{
  await start(page);
  await page.evaluate(()=>localStorage.setItem('tradesLastTaskV1', JSON.stringify({
    card:'trimElbowCard',values:{trimUnit:'in',trimInside:'9',trimOutside:'18',trimAngle:'35'}
  })));
  await page.reload();
  await page.locator('#resumeTask').click();
  await expect(page.locator('#trimBasis')).toHaveValue('measured');
  await page.locator('#trimElbowForm .calcAction').click();
  await expect(page.locator('#trimElbowResult tbody tr').last()).toContainText('7 in');
});

test('unknown-angle offset uses horizontal reference, matching trim marks and two root gaps',async({page,context})=>{
  await start(page);
  await tab(page,'pipe');
  await page.getByRole('link',{name:'Unknown-angle offset'}).click();
  const card=page.locator('#offsetLayoutCard'), result=card.locator('.calcReadout');
  const run=card.getByRole('button',{name:'Calculate offset'});
  const value=label=>result.getByRole('row').filter({hasText:label}).locator('td').last();
  await card.locator('#layoutRise').fill('24');
  await card.locator('#layoutRun').fill('36');
  await card.locator('#layoutSize').selectOption('6');
  await card.locator('#layoutGap').fill('0.125');
  await run.click();
  await expect(value('Angle to keep')).toContainText('33.69');
  await expect(value('Inside trim')).toContainText('3 3/8 in');
  await expect(value('Outside trim')).toContainText('7 1/4 in');
  await expect(value('Straight pipe')).toContainText('37 9/16 in');
  await card.locator('#layoutRise').fill('36');
  await card.locator('#layoutRun').fill('24');
  await expect(result).toBeEmpty();
  await run.click();
  await expect(value('Angle to keep')).toHaveText('56.31°');
  await card.locator('#layoutBasis').selectOption('sr');
  await card.locator('#layoutUnit').selectOption('mm');
  await expect(card.locator('#layoutRise')).toBeEmpty();
  await expect(card.locator('#layoutGap')).toBeEmpty();
  await card.locator('#layoutRise').fill('609.6');
  await card.locator('#layoutRun').fill('0');
  await card.locator('#layoutGap').fill('3.175');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#resumeTask').click();
  await run.click();
  await expect(value('Angle to keep')).toHaveText('90°');
  await expect(value('Straight pipe')).toHaveText('298.45 mm');
  await expect(card.getByRole('button',{name:'Save to job'})).toBeVisible();
  await card.locator('#layoutRise').fill('311.15');
  await run.click();
  await expect(result).toContainText('No straight pipe fits');
  await card.locator('#layoutSize').selectOption('1/2');
  await run.click();
  await expect(result).toContainText('No catalog radius');
});

test('45° offset tape options reproduce the workbook and preserve measured takeouts offline',async({page,context})=>{
  await start(page);
  await tab(page,'pipe');
  await page.getByRole('link',{name:'45° offset cut length'}).click();
  const card=page.locator('#offset45Card'), output=card.locator('.calcReadout');
  const run=card.getByRole('button',{name:'Calculate cut length'});
  const mode=card.locator('#offset45Mode'), tape=card.locator('#offset45Distance');
  await expect(card.locator('#offset45CenterGuide')).toBeVisible();
  await expect(card.locator('#offset45FaceGuide')).toBeHidden();
  await mode.selectOption('face');
  await expect(card.locator('#offset45FaceGuide')).toBeVisible();
  await expect(card.locator('#offset45CenterGuide')).toBeHidden();
  await card.locator('#offset45Series').selectOption('Shaw stainless 45° LR elbow');
  await card.locator('#offset45Size').selectOption('2');
  await expect(card.locator('#offset45A')).toHaveValue('1.375');
  await expect(card.locator('#offset45B')).toHaveValue('1.375');
  await card.locator('#offset45Gap').fill('0.125');
  await tape.fill('33.75');
  await run.click();
  const workbook=await output.locator('tbody tr td:last-child').allTextContents();
  expect(workbook).toEqual(['40.841 in (≈ 40 13/16 in)','43.841 in (≈ 43 13/16 in)','31 in (≈ 31 in)']);
  await mode.selectOption('center');
  await expect(tape).toBeEmpty();
  await expect(output).toBeEmpty();
  await tape.fill('31');
  await run.click();
  expect(await output.locator('tbody tr td:last-child').allTextContents()).toEqual(workbook);
  await card.locator('#offset45B').fill('1.5');
  await card.locator('#offset45Unit').selectOption('mm');
  await expect(card.locator('#offset45B')).toHaveValue('38.1');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#resumeTask').click();
  await run.click();
  await expect(output).toContainText('1034.18 mm');
  await expect(card.getByRole('button',{name:'Save to job'})).toBeVisible();
  await mode.selectOption('face');
  await tape.fill('60');
  await run.click();
  await expect(output).toContainText('must exceed');
  await tape.fill('80');
  await run.click();
  await expect(output).toContainText('No straight pipe fits');
});

test('shared 45° elbow takeouts by series and Audel mirrored rolling spool',async({page,context})=>{
  await start(page);
  await tab(page,'pipe','#fitDistance');
  await page.locator('#offset45Card > summary').click();
  const weldbend='45° LR elbow', shaw='Shaw stainless 45° LR elbow';
  await page.locator('#fitNps').selectOption('3/4');
  await page.locator('#fitA').selectOption(weldbend);
  await page.locator('#offset45Size').selectOption('3/4');
  for (const id of ['fitTA','offset45A','offset45B']) await expect(page.locator('#'+id)).toHaveValue('0.75');
  await page.locator('#fitUnits').selectOption('mm');
  await page.locator('#offset45Unit').selectOption('mm');
  for (const id of ['fitTA','offset45A']) await expect(page.locator('#'+id)).toHaveValue('19.05');
  await page.locator('#fitA').selectOption(shaw);
  await page.locator('#offset45Series').selectOption(shaw);
  for (const id of ['fitTA','offset45A']) await expect(page.locator('#'+id)).toBeEmpty();
  for (const id of ['fit45Notice','offset45Notice']) await expect(page.locator('#'+id)).toContainText('7/16');
  await page.locator('#fitNps').selectOption('2');
  await page.locator('#offset45Size').selectOption('2');
  for (const id of ['fitTA','offset45A']) await expect(page.locator('#'+id)).toHaveValue('34.925');

  await page.getByRole('link',{name:'Rolling offset spool cut'}).click();
  const card=page.locator('#rollingCard'), run=card.locator('.calcAction');
  const value=label=>card.getByRole('row').filter({hasText:label}).locator('td').last();
  await card.locator('#rise').fill('12');
  await card.locator('#roll').fill('9');
  await card.locator('#rollSeries').selectOption(shaw);
  await card.locator('#rollSize').selectOption('2');
  await card.locator('#rollGap').fill('0.125');
  const xs=[];
  for (const side of ['right','left']) {
    await card.locator('#rollSide').selectOption(side);
    await run.click();
    await expect(value('Straight pipe cut length')).toHaveText('18.213 in (≈ 18 3/16 in)');
    await expect(value('Centerline travel')).toContainText('21.213 in');
    await expect(value('Forward advance')).toContainText('15 in');
    await expect(value('Roll from vertical')).toContainText('36.87° '+side);
    xs.push(Number(await card.locator('#rollEnd').getAttribute('cx')));
  }
  expect(xs[0]).toBeGreaterThan(120);
  expect(xs[1]).toBeLessThan(120);
  expect(xs[0]+xs[1]).toBeCloseTo(240);
  await card.locator('#rollUnit').selectOption('mm');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#resumeTask').click();
  await run.click();
  await expect(value('Straight pipe cut length')).toContainText('462.615 mm');
  await expect(value('Roll from vertical')).toContainText('left');
  await card.locator('#angle').fill('30');
  await expect(card.locator('#rollSize')).toBeDisabled();
  await expect(card.locator('#rollA')).toBeEmpty();
  await card.locator('#rollA').fill('500');
  await card.locator('#rollB').fill('500');
  await run.click();
  await expect(card.locator('#offsetResult')).toContainText('No straight pipe fits');
});

test('older Shaw draft preserves a measured override and asks to confirm the disputed default',async({page})=>{
  await start(page);
  await page.evaluate(()=>localStorage.setItem('tradesLastTaskV1',JSON.stringify({
    card:'offset45Card',values:{offset45Mode:'center',offset45Unit:'in',offset45Size:'3/4',
      offset45Distance:'31',offset45A:'0.4375',offset45B:'0.5',offset45Gap:'0.125'}
  })));
  await page.reload();
  await page.locator('#resumeTask').click();
  await expect(page.locator('#offset45Series')).toHaveValue('Shaw stainless 45° LR elbow');
  await expect(page.locator('#offset45A')).toBeEmpty();
  await expect(page.locator('#offset45B')).toHaveValue('0.5');
  await expect(page.locator('#offset45Notice')).toContainText('7/16');
});

test('other fitting series takes measured dimensions without requiring a pipe NPS',async({page})=>{
  await start(page);
  await tab(page,'pipe','#offset45Size');
  const card=page.locator('#offset45Card');
  await card.locator('#offset45Size').selectOption('3/4');
  await card.locator('#offset45Series').selectOption('measured');
  await expect(card.locator('#offset45Size')).toBeDisabled();
  await expect(card.locator('#offset45A')).toBeEmpty();
  await card.locator('#offset45A').fill('1');
  await card.locator('#offset45B').fill('1.5');
  await card.locator('#offset45Distance').fill('10');
  await card.locator('.calcAction').click();
  await expect(card.locator('#offset45Result')).toContainText('11.642 in');
});

test('fillet weld throat opens in Welding from an existing favorite',async({page})=>{
  await start(page);
  await page.evaluate(()=>localStorage.setItem('tradesFieldToolsV1',JSON.stringify({favorites:['pipe:8']})));
  await page.reload();
  await page.locator('#fieldFavorites').getByRole('button',{name:'Fillet weld throat · Welding'}).click();
  const leg=page.locator('#welding #genericLeg');
  await expect(leg).toBeVisible();
  await leg.fill('0.25');
  await page.getByRole('button',{name:'Calculate throat'}).click();
  await expect(page.locator('#genericThroat')).toHaveText('0.1768 in theoretical throat');
  await tab(page,'pipe');
  await expect(page.getByRole('heading',{name:'Pipe joint fit-up'})).toBeVisible();
  await expect(page.locator('#pipe #genericLeg')).toHaveCount(0);
});

test('collapsed tools keep work and open from a formula search',async({page})=>{
  await start(page);
  await tab(page,'pipe');
  const trim=page.locator('#trimElbowCard');
  const title=trim.locator(':scope > summary');
  await expect(trim.locator('#trimAngle')).toBeHidden();
  await title.focus();
  await page.keyboard.press('Enter');
  await trim.locator('#trimAngle').fill('37');
  await title.click();
  await expect(trim.locator('#trimAngle')).toBeHidden();
  await title.click();
  await expect(trim.locator('#trimAngle')).toHaveValue('37');
  await tab(page,'formulas');
  await expect(page.locator('#formulas details[open]')).toHaveCount(0);
  await page.locator('#formulaSearch').fill('circle area');
  await page.locator('#formulas').getByText('Circle area',{exact:true}).click();
  const circle=page.locator('.formulaEntry').filter({has:page.getByText('Circle area',{exact:true})});
  await expect(await calculate(circle,[2])).toContainText('3.14159');
  await tab(page,'dashboard');
  await page.locator('#fieldSearch').fill('square area');
  await page.locator('#fieldMatches').getByRole('button',{name:'Square area · Formulas & Reference'}).click();
  const square=page.locator('.formulaEntry').filter({has:page.getByText('Square area',{exact:true})});
  await expect(await calculate(square,[4])).toContainText('16 in²');
});

for (const legacy of [false,true]) {
  test('offline rolling offset copy preserves its source · '+(legacy?'older text snapshot':'structured snapshot'),async({page,context})=>{
    await start(page);
    await tab(page,'notes');
    await page.getByRole('button',{name:'Create job folder'}).click();
    await page.locator('#jobName').fill('Other work');
    await page.locator('#jobSubmit').click();
    await tab(page,'pipe','#rise');
    const card=page.locator('#rollingCard');
    await card.locator('#rise').fill('12');
    await card.locator('#roll').fill('9');
    await card.locator('#rollSide').selectOption('left');
    await card.locator('#rollSize').selectOption('2');
    await card.locator('#rollA').fill('1.375');
    await card.locator('#rollB').fill('1.375');
    await card.locator('#rollGap').fill('0.125');
    await card.locator('.calcAction').click();
    await card.getByRole('button',{name:'Save to job'}).click();
    await page.locator('#jobSelect').selectOption('');
    await page.locator('#jobName').fill('Boiler header');
    await page.locator('#jobSubmit').click();
    await expect(card).toContainText('Saved to Boiler header.');
    const original=await page.evaluate(legacy=>{
      const folders=get('jobFolders');
      const entry=folders[1].entries[0];
      if(legacy){delete entry.task;put('jobFolders',folders);}
      return entry;
    },legacy);
    expect(original.result).toContain('18.213 in');
    await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await tab(page,'notes');
    await page.locator('#jobFolders summary').filter({hasText:'Boiler header'}).click();
    await page.getByRole('button',{name:'Use as starting point'}).click();
    await expect(card.locator('#roll')).toHaveValue('9');
    await expect(card.locator('#rollSide')).toHaveValue('left');
    await expect(card.locator('#rollA')).toHaveValue('1.375');
    await expect(card.locator('#offsetResult')).toBeEmpty();
    await expect(card.locator('.jobCopyNote')).not.toContainText('could not be matched');
    await card.locator('#roll').fill('11');
    await page.reload();
    await page.getByRole('button',{name:'Resume last task'}).click();
    await expect(card.locator('#roll')).toHaveValue('11');
    await card.locator('.calcAction').click();
    await card.getByRole('button',{name:'Save as new copy'}).click();
    await expect(page.locator('#jobSelect option:checked')).toHaveText('Boiler header');
    await page.locator('#jobCancel').click();
    expect(await page.evaluate(()=>get('jobFolders')[1].entries)).toEqual([original]);
    await card.getByRole('button',{name:'Save as new copy'}).click();
    await page.locator('#jobSubmit').click();
    await expect(card).toContainText('Saved to Boiler header.');
    await page.reload();
    const folders=await page.evaluate(()=>get('jobFolders'));
    expect(folders[0].entries).toHaveLength(0);
    expect(folders[1].entries).toHaveLength(2);
    expect(folders[1].entries[0]).toEqual(original);
    expect(folders[1].entries[1].task.values.roll).toBe('11');
    expect(folders[1].entries[1].result).not.toBe(original.result);
    await tab(page,'notes');
    await page.locator('#jobFolders summary').filter({hasText:'Boiler header (2)'}).click();
    await page.locator('#jobFolders .card').filter({hasText:'18.213 in'}).getByRole('button',{name:'Use as starting point'}).click();
    await expect(card.locator('#roll')).toHaveValue('9');
  });
}

test('older measured trim and pre-series offset job entries reopen with their original basis',async({page})=>{
  await start(page);
  const entries=[
    {title:'Trim an existing 90° elbow',inputs:'Length unit: Inches\nFull 90° inside arc (in): 5.5\nFull 90° outside arc (in): 11\nAngle to keep (degrees): 45'},
    {title:'45° offset cut length',inputs:'What did you measure?: Centerline offset\nCenterline offset (in): 31\nNominal pipe size (NPS, inches): 3/4\nFirst elbow takeout (in): 0.4375\nSecond elbow takeout (in): 0.5\nRoot gap at each spool end (in): 0\nLength unit: Inches'}
  ].map(entry=>({...entry,date:'2026-12-01',result:'Original snapshot'}));
  await page.evaluate(entries=>put('jobFolders',[{id:'old',name:'Older work',entries}]),entries);
  await page.reload();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').click();
  const jobs=page.locator('#jobFolders .card');
  await jobs.filter({hasText:entries[0].title}).getByRole('button',{name:'Use as starting point'}).click();
  await expect(page.locator('#trimBasis')).toHaveValue('measured');
  await expect(page.locator('#trimInside')).toHaveValue('5.5');
  await expect(page.locator('#trimOutside')).toHaveValue('11');
  await tab(page,'notes');
  await jobs.filter({hasText:entries[1].title}).getByRole('button',{name:'Use as starting point'}).click();
  await expect(page.locator('#offset45Series')).toHaveValue('Shaw stainless 45° LR elbow');
  await expect(page.locator('#offset45A')).toHaveValue('');
  await expect(page.locator('#offset45B')).toHaveValue('0.5');
  expect(await page.evaluate(()=>get('jobFolders')[0].entries)).toEqual(entries);
});

test('fitting comparison applies either end and reopens a measured job offline', async ({page,context}) => {
  const errors = await start(page);
  await tab(page,'pipe','#fitDistance');
  const card = page.locator('#fitCard'), panel = card.locator('#fittingCompare');
  await panel.locator('summary').click();
  await card.locator('#fitNps').selectOption('3/4');
  const weldbend = panel.locator('section').filter({hasText:'Weldbend'});
  const shaw = panel.locator('section').filter({hasText:'Shaw'});
  await expect(weldbend.locator('strong')).toHaveText('0.75 in');
  await expect(shaw.locator('strong')).toHaveText('7/16 in');
  await expect(shaw.getByText('Use this takeout')).toHaveCount(0);
  await weldbend.getByText('Use this takeout').click();
  await card.locator('#compareEnd').selectOption('B');
  await shaw.getByRole('button',{name:'Measure this fitting'}).click();
  await expect(card.locator('#fitTB')).toBeFocused();
  await expect(card.locator('#fitTA')).toHaveValue('0.75');
  await card.locator('#fitTB').fill('9/16');
  await card.locator('#fitDistance').fill('12 3/8');
  await card.locator('.calcAction').click();
  await expect(card.locator('#fitResult')).toContainText('11 1/16 in');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await card.getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Boiler spool');
  await page.locator('#jobSubmit').click();
  await expect(card).toContainText('Saved to Boiler spool');
  await page.reload();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').filter({hasText:'Boiler spool'}).click();
  const jobs = page.locator('#jobFolders');
  await expect(jobs).toContainText('First end · Catalog 0.75 in');
  await expect(jobs).toContainText('Second end · Measured 9/16 in');
  await expect(jobs).toContainText('Published 7/16 in · Shaw catalog, p. 24');
  await jobs.getByRole('button',{name:'Use as starting point'}).click();
  await expect(card.locator('#fitTB')).toHaveValue('9/16');
  await card.locator('#fitUnits').selectOption('mm');
  await card.locator('.calcAction').click();
  await expect(card.locator('#fitResult')).toContainText('280.9875 mm');
  await card.getByRole('button',{name:'Save as new copy'}).click();
  await page.locator('#jobSubmit').click();
  const entries = await page.evaluate(()=>get('jobFolders')[0].entries);
  expect(entries.map(entry=>entry.result).join(' ')).toContain('Measured 14.2875 mm');
  expect(entries.map(entry=>entry.result).join(' ')).toContain('Measured 9/16 in');
  await panel.locator('summary').click();
  await expect(shaw.locator('strong')).toHaveText('7/16 in');
  await card.locator('#fitNps').selectOption('2');
  await expect(weldbend.locator('strong')).toHaveText('1.38 in');
  await expect(shaw.locator('strong')).toHaveText('1 3/8 in');
  await shaw.getByText('Use this takeout').click();
  await page.locator('#offset45Card > summary').click();
  await page.locator('#offset45Unit').selectOption('mm');
  await page.locator('#offset45Series').selectOption('Shaw stainless 45° LR elbow');
  await page.locator('#offset45Size').selectOption('2');
  for (const id of ['fitTA','offset45A']) await expect(page.locator('#'+id)).toHaveValue('34.925');
  expect(errors).toEqual([]);
});

test('wire estimates update offline for timed, scaled, and custom wire inputs',async({page,context})=>{
 await start(page);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);
 await page.reload();
 await tab(page,'automation','#planResult');
 const out=page.locator('#planResult');
 const fill=(id,value)=>page.locator('#'+id).fill(value);
 const row=name=>out.getByRole('row').filter({has:page.getByRole('cell',{name,exact:true})}).locator('td').last();
 await fill('travelClass','ER70S-6');
 await fill('planV','18');
 await fill('planWfs','200');
 await expect(row('Travel (IPM)')).toHaveText('4.76');
 await expect(out).toContainText('Approximate travel scaled');
 await page.locator('#planNps').selectOption('16');
 await expect(row('Rotation (RPM)')).toHaveText('0.0946');
 await fill('planWfs','182');
 await expect(out).toContainText('Timed field observation');
 await fill('travelClass','E71T-1C/M');
 await expect(out).toContainText('fill/cap');
 await expect(out).not.toContainText('ER70S-6 root');
 await fill('travelClass','custom wire');
 await expect(out).toContainText('Approximate travel from wire volume');
 await expect(out).toContainText('assumed');
 await fill('travelWireDia','0.04');
 await page.locator('#planModel summary').click();
 await fill('planModelArea','0.02');
 await fill('planModelFactor','0.8');
 await expect(row('Travel (IPM)')).toHaveText('9.15');
 await page.locator('#planPath').selectOption('straight');
 await expect(row('Rotation (RPM)')).toHaveCount(0);
 await fill('planModelArea','0');
 await expect(out).toContainText('positive finite values');
 await fill('planWfs','');
 await expect(out).toBeEmpty();
});

test('published passes give linear travel offline, derive rotation, and keep WPS bands intact', async ({page,context})=>{
 const errors=await start(page);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true); await page.reload();
 await tab(page,'automation','#planResult');
 const result=page.locator('#planResult'), row=page.locator('#publishedRow');
 await page.locator('#planBasis').selectOption('published');
 await row.selectOption('hot');
 await expect(result).toContainText('7.50 in/min');
 await expect(result).not.toContainText('RPM');
 await row.selectOption('fill');
 await expect(result).toContainText('8.30 in/min');
 await page.locator('#planNps').selectOption('12');
 await expect(result).toContainText('0.2072 RPM');
 await row.selectOption('flat'); await expect(result).toContainText('10.00 in/min');
 await row.selectOption('high'); await expect(result).toContainText('4.25 in/min');
 await row.selectOption('low'); await expect(result).toContainText('14.50 in/min');
 await page.locator('#planWfs').fill('500');
 await expect(result).toContainText('16.11 in/min');
 await expect(result).toContainText('Estimated from the published');
 await page.locator('#travelGas').selectOption('c25');
 await expect(result).not.toContainText('Calculated rotation');
 await row.selectOption('fillet500');
 await page.locator('#planV').fill('30');
 await expect(result).toContainText('8.00–15.00 in/min');
 await expect(result).toContainText('0.1997–0.3745 RPM');
 await page.locator('#travelClass').fill('71T-1');
 await page.locator('#planBasis').selectOption('settings');
 await expect(result).toContainText('14.69');
 await result.getByText('Published comparisons (1)').click();
 await result.getByRole('button',{name:/Use Reo/}).click();
 await expect(result).toContainText('8.00–15.00 in/min');
 await page.locator('#planPath').selectOption('straight');
 await page.locator('#planDim').fill('24');
 await expect(result).not.toContainText('RPM');
 await expect(result).toContainText('96.00–180.00 s');
 expect(errors).toEqual([]);
});

test('process scopes, published examples and non-feed calculations work offline', async ({page,context})=>{
 await start(page); await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true); await page.reload(); await tab(page,'automation','#planResult');
 const proc=page.locator('#planProcess'),basis=page.locator('#planBasis'),row=page.locator('#publishedRow'),out=page.locator('#planResult');
 const run=()=>page.getByRole('button',{name:'Calculate suggested travel / rotation'}).click();
 for(const [process,record,speed] of [['FCAW-G','hobart1g','14.00'],['FCAW-S','nrQuarter','14.00'],
  ['FCAW-S','nrFive','10.50'],['GMAW-P','l56','40.00'],['MCAW-P','mc6','35.00'],
  ['SMAW','stickFill','6.30'],['GTAW orbital','orbital','5.50'],['SAW tandem','tandem','32.00']]){
   await proc.selectOption(process);await basis.selectOption('published');await row.selectOption(record);
   await expect(out).toContainText(speed+' in/min');await expect(out).not.toContainText('RPM');
 }
 await proc.selectOption('GTAW orbital');await row.selectOption('orbital');await page.locator('#planDim').fill('16');
 await expect(out).toContainText('differs');await expect(out).not.toContainText('Calculated rotation');
 await proc.selectOption('SMAW');await expect(page.locator('#planWfs')).toBeDisabled();
 await basis.selectOption('time');await page.locator('#planPath').selectOption('straight');
 await page.locator('#planDim').fill('12');await page.locator('#planValue').fill('120');await run();await expect(out).toContainText('6.00');
 await proc.selectOption('GMAW-P');await basis.selectOption('energy');
 await page.locator('#planV').fill('25');await page.locator('#planA').fill('200');await page.locator('#planValue').fill('30');
 await run();await expect(out).toContainText('mean arc power');
 await page.locator('#planPower').fill('4');await run();await expect(out).toContainText('8.00');
});

test('product-specific deposition interpolates bracketed rows only',async({page})=>{
 await start(page);
 const results=await page.evaluate(()=>{
   const data={product:'Lincoln UltraCore 71A85',wire:'71T-1',wireDia:.045,volts:24.5,wfs:290,
    process:'FCAW-G',gas:'c25',polarity:'DCEP',modelArea:.04};
   return [ultraCoreDeposition(data),observedTravel(data).speed,...[{wfs:601},{volts:19},{gas:'co2'},{process:'MCAW'},{wire:'ER70S-6'}].map(d=>ultraCoreDeposition({...data,...d}))];
 });
 expect(results[0]).toBeCloseTo(5.8);expect(results[1]).toBeCloseTo(5.8/(60*.283*.04));
 expect(results.slice(2)).toEqual([null,null,null,null,null]);
 const wires=await page.evaluate(()=>['GTAW wire','other wire'].map(process=>observedTravel({process,wfs:100,wireDia:.04,wire:'ER308L',modelArea:.02,modelFactor:.95}).speed));
 for(const speed of wires)expect(speed).toBeCloseTo(5.969);
 await page.locator('#procedureTravelProcess').evaluate(el=>{el.value='SMAW';el.dispatchEvent(new Event('change'));});
 await expect(page.locator('#procedureTravelSources')).toContainText('5.1 in/min');
});

test('14-inch timed caps and operator-confirmed fill share travel speed offline',async({page,context})=>{
 await start(page);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true); await page.reload(); await tab(page,'automation','#planResult');
 await page.locator('#planProcess').selectOption('FCAW-G');
 await page.locator('#planNps').selectOption('14');
 await page.locator('#travelGas').selectOption('c25');await page.locator('#travelPass').selectOption('cap');
 for(const [id,value] of Object.entries({travelClass:'71T-1',travelWireDia:'.045',planV:'25.4',planWfs:'291',planA:'175'})) await page.locator('#'+id).fill(value);
 const result=page.locator('#planResult');
 for(const text of ['Timed field observation','6.24','0.1418','14:05.97','175 A','Two cap beads']) await expect(result).toContainText(text);
 await page.locator('#travelPass').selectOption('fill'); await expect(result).toContainText('Operator-confirmed fill speed from timed caps'); await expect(result).toContainText('6.24');
 await page.locator('#travelPass').selectOption('root'); await expect(result).not.toContainText('14:05.97');
 await page.locator('#travelPass').selectOption('cap');await page.locator('#travelGas').selectOption('co2');
 await expect(result).not.toContainText('14:05.97');
});

test('every travel planner field offers native choices offline and accepts custom readings',async({page,context})=>{
 await start(page);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await tab(page,'automation','#planResult');
 const picker=id=>page.locator('#'+id+'Choices');
 const unsupported=await page.locator('#travelPlanner input').evaluateAll(inputs=>inputs.filter(input=>!document.getElementById(input.id+'Choices')).map(input=>input.id));
 expect(unsupported).toEqual([]);
 await page.locator('#planProcess').selectOption('FCAW-G');await page.locator('#planNps').selectOption('14');
 await expect(picker('planDim')).toHaveValue('14');
 for(const [id,v] of Object.entries({travelClass:'E71T-1',travelWireDia:'0.045',planV:'25.4',planWfs:'291',planA:'175'}))await picker(id).selectOption(v);
 await page.locator('#travelPass').selectOption('fill');await expect(page.locator('#planResult')).toContainText('6.24');
 await picker('planV').selectOption('custom');await expect(page.locator('#planV')).toBeFocused();await page.locator('#planV').fill('25.37');
 await expect(page.locator('#planV')).toHaveValue('25.37');await picker('planV').selectOption('clear');await expect(page.locator('#planV')).toHaveValue('');
 await picker('planDim').selectOption('12.75');await expect(page.locator('#planNps')).toHaveValue('');
 await page.locator('#planBasis').selectOption('time');await picker('planValue').selectOption('240');await expect(page.locator('#planValue')).toHaveValue('240');
 await page.locator('#planBasis').selectOption('rpm');await expect(picker('planValue').getByRole('option',{name:'240',exact:true})).toHaveCount(0);
 await page.locator('#planProcess').selectOption('SMAW');await expect(picker('planWfs')).toBeDisabled();
});

test('expanded wire charts share paired data across duty and rotary calculators offline',async({page,context})=>{
 const errors=await start(page);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await tab(page,'welding','#dutyMachine');
 const duty=page.locator('#dutyResult');
 for(const [profile,feed,volts,amps] of [['lincoln71','500','30','245'],['frontCO2','290','27','200'],['excelFlat','500','27','260'],
     ['ns115cf','450','31','268.2'],['hynAll','300','25','185'],['hynFlat','440','28','235'],['s717All','300','24','185'],['s717Flat','430','27','235'],
     ['s70Short','305','26','220'],['s70Long','405','29','255'],['l56short45','150','20','165'],['l56spray35','500','29','230'],['l56spray45','500','30','340'],['fab45','420','28','300']]){
   await page.locator('#dutyWire').selectOption(profile);await page.locator('#dutyV').fill(volts);await page.locator('#dutyA').fill(feed);
   await expect(duty).toContainText('about '+amps+' A');
 }
 await page.locator('#dutyWire').selectOption('ultra');await page.locator('#dutyV').fill('35');await page.locator('#dutyA').fill('500');
 await expect(duty).toContainText('27–32 V');await expect(duty).toContainText('No duty schedule');
 await page.locator('#dutyWire').selectOption('lincoln71');
 for(const [volts, supported] of [['26',true],['31',true],['25.99',false],['31.01',false]]){
   await page.locator('#dutyV').fill(volts);
   await expect(duty.getByRole('link',{name:/Lincoln 71/})).toHaveAttribute('href',/ch-delivery.lincolnelectric.com/);
   if(supported)await expect(duty).not.toContainText('No duty schedule');
   else await expect(duty).toContainText('No duty schedule');
 }
 await page.locator('#dutyA').fill('610');
 await expect(duty).toContainText('175–600 IPM');
 await expect(duty).not.toContainText('Estimated weld time');
 await tab(page,'automation','#planResult');const out=page.locator('#planResult'),chart=page.locator('#planWireChart');
 await page.locator('#planNps').selectOption('14');await page.locator('#planModel summary').click();await page.locator('#planModelArea').fill('0.04');
 for(const [proc,profile,feed,volts,speed] of [['FCAW-G','frontCO2','290','27','11.78'],['MCAW','fab45','420','28','16.49']]){
   await page.locator('#planProcess').selectOption(proc);await chart.selectOption(profile);await page.locator('#planV').fill(volts);
   await page.locator('#planWfs').fill(feed);await expect(out).toContainText(speed+' in/min');await expect(out).toContainText('RPM');
 }
 await page.locator('#planV').fill('28.01');await expect(out).toContainText('outside the reference');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#planWfs').fill('800');await expect(out).toContainText('240–725 IPM');
 await chart.selectOption('s70Long');await page.locator('#planWfs').fill('405');await page.locator('#planV').fill('29');
 await expect(out).toContainText('255 A');await expect(out).toContainText('Enter your measured deposited metal rate');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#planDepRate').fill('10');await expect(out).toContainText('14.72 in/min');await expect(out).toContainText('your measured 10 lb/hr');
 await page.locator('#planWfs').fill('330');await expect(out).toContainText('360–405 IPM');
 await page.locator('#planDepRate').fill('');
 await page.locator('#planProcess').selectOption('GMAW');await expect(chart).toHaveValue('');await chart.selectOption('ns115cf');
 await page.locator('#planWfs').fill('450');await page.locator('#planV').fill('31');await expect(out).toContainText('12.50 in/min');
 await expect(out).toContainText('268.2 A');await expect(out).toContainText('0.2842 RPM');await chart.selectOption('l56spray45');
 await page.locator('#planWfs').fill('500');await page.locator('#planV').fill('30');await expect(out).toContainText('13.2 lb/hr melt-off');
 await expect(out).toContainText('measured deposited fraction');await page.locator('#planModelFactor').fill('.9');await expect(out).toContainText('17.49 in/min');
 await page.locator('#travelGas').selectOption('c25');await expect(out).toContainText('setup differs');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#travelGas').selectOption('');await page.locator('#planWfs').fill('');await page.locator('#planV').fill('');
 for(const [proc,id,speed] of [['FCAW-G','csfMixHigh','4.60'],['FCAW-G','csfCo2Low','10.20'],['FCAW-G','excel1g470','13.50'],['GMAW','quantum045','14.60'],['MCAW','fab86low','17.00']]){
   await page.locator('#planProcess').selectOption(proc);await page.locator('#planBasis').selectOption('published');await page.locator('#publishedRow').selectOption(id);
   await expect(out).toContainText(speed+' in/min');
 }
 await page.locator('#planProcess').selectOption('FCAW-G');await page.locator('#publishedRow').selectOption('csfMixLow');
 await page.locator('#travelGas').selectOption('c25');await expect(out).toContainText('10.20 in/min');await expect(out).toContainText('certificate omits wire feed');
 await page.locator('#travelGas').selectOption('co2');await expect(out).toContainText('differs from this baseline');await expect(out.locator('table')).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('FRONTIARC 711 C25 voltage adjustment never supplies current or deposited rate offline',async({page,context})=>{
 const errors=await start(page);
 const notes=[{text:'Synthetic prior note: retain on correction'}];
 await page.evaluate(value=>localStorage.setItem('notes',JSON.stringify(value)),notes);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();
 await tab(page,'welding','#dutyMachine');
 const duty=page.locator('#dutyResult'),feed=page.locator('#dutyA'),volts=page.locator('#dutyV'),measured=page.locator('#dutyMeasuredA');
 await page.locator('#dutyWire').selectOption('front25');await volts.fill('25');await feed.fill('290');
 await expect(duty).toContainText('25–28 V');await expect(duty).toContainText('C25 current is unverified');
 await expect(duty).toContainText('No duty schedule without measured current');
 await expect(duty).not.toContainText('Estimated current:');await expect(duty).not.toContainText('Estimated weld time');
 await measured.fill('180');await expect(duty).toContainText('Using measured current: 180 A');await measured.fill('');
 await feed.fill('291');await expect(duty).toContainText('interpolation held');await expect(duty).not.toContainText('Estimated current:');
 await feed.fill('401');await expect(duty).toContainText('voltage reference covers 140–400 IPM');
 await feed.fill('290');await volts.fill('28.01');await expect(duty).toContainText('outside the reference');
 await tab(page,'welding','#industrialThickness');await page.locator('#browseConsumables').click();
 await page.locator('#consumableQuery').fill('Frontiarc 711 .045 C25');
 const card=page.locator('#consumableResults details:visible').filter({hasText:'Kobelco C25 adjustment'});
 await expect(card).toHaveCount(1);await card.locator('summary').click();
 const rows=card.locator('tbody tr');await expect(rows).toHaveCount(5);
 expect(await rows.evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent)))).toEqual([
   ['140','Unverified','21–24','Unverified'],['200','Unverified','23–26','Unverified'],['290','Unverified','25–28','Unverified'],
   ['330','Unverified','25–28','Unverified'],['400','Unverified','26–28','Unverified']]);
 await card.locator('input').fill('290');await expect(card.getByRole('status')).toContainText('25–28 V · C25 current and deposition unverified');
 await card.locator('input').fill('291');await expect(card.getByRole('status')).toContainText('interpolation held');
 await expect(card.locator('a')).toHaveAttribute('href',/Frontiarc-711-2022.pdf#page=2$/);
 await tab(page,'automation','#planResult');
 const out=page.locator('#planResult');
 await page.locator('#planNps').selectOption('14');await page.locator('#planProcess').selectOption('FCAW-G');
 await page.locator('#travelPass').selectOption('fill');await page.locator('#travelGas').selectOption('c25');
 await page.locator('#planWireChart').selectOption('front25');await page.locator('#planV').fill('25');await page.locator('#planWfs').fill('290');
 await page.locator('#planModel summary').click();await page.locator('#planModelArea').fill('0.04');
 await expect(out).toContainText('C25 current and deposition are unverified');await expect(out).toContainText('Enter your measured deposited metal rate');
 await expect(out).not.toContainText('Estimated travel:');await expect(out).not.toContainText('200 A');
 await page.locator('#planDepRate').fill('10');await expect(out).toContainText('14.72 in/min');await expect(out).toContainText('your measured 10 lb/hr');
 await page.locator('#planV').fill('28.01');await expect(out).toContainText('outside the reference');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#planV').fill('25');await page.locator('#planWfs').fill('291');await expect(out).toContainText('interpolation held');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#planWfs').fill('290');await page.locator('#travelGas').selectOption('co2');await expect(out).toContainText('setup differs');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#travelGas').selectOption('c25');await page.locator('#planDepRate').fill('');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
 expect(errors).toEqual([]);
});

test('FRONTIARC 711 C25 pass-log round trip retains legacy identity and measured current offline',async({page,context})=>{
 const errors=await start(page);
 const notes=[{text:'Synthetic prior note: retain on correction'}];
 await page.evaluate(value=>localStorage.setItem('notes',JSON.stringify(value)),notes);
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();
 await tab(page,'automation','#planResult');
 const out=page.locator('#planResult');
 await page.locator('#planNps').selectOption('14');await page.locator('#planProcess').selectOption('FCAW-G');
 await page.locator('#travelPass').selectOption('fill');await page.locator('#travelGas').selectOption('c25');
 await page.locator('#planWireChart').selectOption('front25');await page.locator('#planV').fill('25');await page.locator('#planWfs').fill('290');
 await page.locator('#planModel summary').click();await page.locator('#planModelArea').fill('0.04');
 await expect(out).toContainText('C25 current and deposition are unverified');
 await expect(out).not.toContainText('Estimated travel:');
 page.on('dialog',d=>d.accept());await page.locator('#planToLog').click();
 const form=page.locator('#rotaryLogForm');
 // The pass-log card is open, but the separate machine settings disclosure starts closed.
 const amps=form.locator('[name=amps]');
 if(!await amps.isVisible())await page.locator('#logSettings > summary').click();
 await expect(amps).toBeVisible();
 await expect(form.locator('[name=wfs]')).toHaveValue('290');await expect(amps).toHaveValue('');
 await expect(form.locator('[name=ampSource]')).toHaveValue('');
 await expect(form.locator('[name=wireProfile]')).toHaveValue('Kobelco Frontiarc-711 · 0.045 in · 75/25 · ¾ in wire stickout · Kobelco C25 adjustment −2 V · DCEP');
 // The legacy label still resolves; an older estimated current is not promoted to a measured input.
 await amps.fill('200');await form.locator('[name=ampSource]').selectOption('Estimated');
 await page.locator('#logToPlan').click();await expect(page.locator('#planWireChart')).toHaveValue('front25');
 await expect(page.locator('#planA')).toHaveValue('');await expect(out).not.toContainText('Estimated travel:');
 await page.locator('#planA').fill('180');await page.locator('#planToLog').click();
 await expect(form.locator('[name=amps]')).toHaveValue('180');await expect(form.locator('[name=ampSource]')).toHaveValue('Measured');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
 expect(errors).toEqual([]);
});

test('twin-arc certificate examples remain reference-only with matching energy offline', async ({page,context})=>{
  await start(page);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await tab(page,'welding','#heatResult');
  const examples=page.locator('#sawHeatExamples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('DCEP twin arc');
  await expect(examples).toContainText('Reference only');
  await expect(examples.getByRole('link')).toHaveAttribute('href', /c0bcaa8c6abc4ab8aff9759fad056c34/);
  const input=page.locator('#v');
  const card=examples.locator('xpath=..');
  await expect(input).toHaveValue('');
  for (const [volts,amps,travel,expected] of [['29.5','750','24','55.313'],['28','500','26','32.308']]) {
    await input.fill(volts);
    await page.locator('#a').fill(amps);
    await page.locator('#s').fill(travel);
    await card.getByRole('button',{name:'Calculate',exact:true}).click();
    await expect(page.locator('#heatResult')).toHaveText(expected);
  }
});

test('Weldbend existing LR90 reference is bounded to NPS 4 and preserves the offline training calculation', async ({page,context}) => {
  const errors = await start(page);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await tab(page,'pipe','#fitDistance');
  const card=page.locator('#fitCard'), f=id=>card.locator('#'+id);
  const lookup=card.locator('details').filter({has:page.locator('#fitLookupResult')});
  const ref=f('fitWeldbendLr90');
  await lookup.locator(':scope > summary').click();
  await f('fitNps').selectOption('4');
  await f('fitA').selectOption('90° SR elbow');
  await f('fitB').selectOption('90° SR elbow');
  await expect(ref).toBeHidden();
  await f('fitA').selectOption('90° LR elbow');
  await f('fitB').selectOption('90° LR elbow');
  await expect(ref).toBeVisible();
  await expect(ref).toContainText('C = 6.00 in (152.4 mm)');
  await expect(ref).toContainText('does not identify the actual manufacturer or schedule');
  await expect(ref.getByRole('link')).toHaveAttribute('href','https://api.ferguson.com/dar-step-service/Query?ASSET_ID=1495631&PRODUCT_ID=12872&USE_TYPE=SPECIFICATION#page=1');
  await expect(f('fitTA')).toHaveValue('6');
  await expect(f('fitTB')).toHaveValue('6');
  await f('fitNps').selectOption('6');
  await expect(ref).toBeHidden();
  await f('fitNps').selectOption('4');
  await expect(ref).toBeVisible();
  await f('fitDistance').fill('48');
  await f('fitGap').fill('1/4');
  await card.locator('.calcAction').click();
  await expect(f('fitResult')).toContainText('35 3/4 in (35.750 decimal)');
  await f('fitUnits').selectOption('mm');
  await card.locator('.calcAction').click();
  await expect(f('fitResult')).toContainText('908.05 mm');
  await f('fitUnits').selectOption('in');
  // Measured override is still honored; the reference remains a training example.
  await f('fitTA').fill('6 1/4');
  await card.locator('.calcAction').click();
  await expect(f('fitResult')).toContainText('35 1/2 in (35.500 decimal)');
  await f('fitTA').fill('6');
  await f('fitDistance').fill('12 1/4');
  await card.locator('.calcAction').click();
  await expect(f('fitResult')).toContainText('nonpositive cut length');
  await f('fitDistance').fill('48');
  await f('fitGap').fill('-1/4');
  await card.locator('.calcAction').click();
  await expect(f('fitResult')).toContainText('nonnegative combined allowance');
  await f('fitGap').fill('1/4');
  await card.locator('.calcAction').click();
  await card.getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Synthetic LR90 training');
  await page.locator('#jobSubmit').click();
  await expect(card).toContainText('Saved to Synthetic LR90 training');
  await page.reload();
  await tab(page,'notes');
  await page.locator('#jobFolders summary').filter({hasText:'Synthetic LR90 training'}).click();
  await expect(page.locator('#jobFolders')).toContainText('35 3/4 in');
  const fs=require('node:fs/promises');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Export backup'}).click();
  const saved=JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
  expect(saved.jobFolders[0].entries).toHaveLength(1);
  page.on('dialog',d=>d.accept());
  const restore=async data=>{
    await page.locator('#notes input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await expect(page.locator('#notes input[type=file]')).toHaveValue('');
  };
  await restore({...saved,jobFolders:[]});
  await expect(page.locator('#jobFolders summary')).toHaveCount(0);
  await restore(saved);
  await page.locator('#jobFolders summary').filter({hasText:'Synthetic LR90 training'}).click();
  await page.locator('#jobFolders').getByRole('button',{name:'Open saved calculation'}).click();
  await expect(f('fitResult')).toContainText('35 3/4 in (35.750 decimal)');
  await expect(f('fitNps')).toHaveValue('4');
  await expect(f('fitA')).toHaveValue('90° LR elbow');
  if(!await lookup.evaluate(el=>el.open)) await lookup.locator(':scope > summary').click();
  await expect(ref).toBeVisible();
  expect(await page.evaluate(()=>get('jobFolders'))).toEqual(saved.jobFolders);
  expect(errors).toEqual([]);
});
