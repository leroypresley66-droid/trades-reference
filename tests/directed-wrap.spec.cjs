const {test,expect}=require('@playwright/test');
async function open(page){
 await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
 await page.locator('#tabs [data-tab="formulas"]').click();
 await page.locator('#formulaSearch').fill('directed pipe wrap');
 await page.locator('#formulaWorkflows').getByRole('button',{name:'Directed pipe wrap layout'}).click();
 return page.locator('#wrapLayoutCard');
}
async function fill(card){
 await card.locator('#wrapCirc').fill('50 1/4');
 await card.locator('#wrapDatum').fill('B-16 seam line');
 await card.locator('#wrapMode').selectOption('deg');
 await card.locator('#wrapSweep').fill('25');
 await card.locator('#wrapDirection').selectOption('cw');
 await card.locator('#wrapVerified').selectOption('confirmed');
}
test('directed wrap checks relative angle, complementary mark and rejection boundaries',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/index.html');const card=await open(page),out=card.locator('#wrapResult');
 const calculate=card.getByRole('button',{name:'Calculate surface arc'});
 await fill(card);await calculate.click();
 await expect(out).toContainText('B-16 seam line · Clockwise (view End A → End B)');
 await expect(out).toContainText('50.25 × 25 / 360');
 await expect(out).toContainText('3.48958333333 in');
 await expect(out).toContainText('3 1/2 in');
 await expect(out).toContainText('46.7604166667 in');
 await card.locator('#wrapDirection').selectOption('ccw');await expect(out).toBeEmpty();await calculate.click();
 await expect(out).toContainText('Counterclockwise');await expect(out).toContainText('3.48958333333 in');
 for(const [angle,arc,tape] of [['0','0 in','0 in'],['360','50.25 in','50 1/4 in'],['90','12.5625 in','12 9/16 in'],['35','4.88541666667 in','4 7/8 in']]){
   await card.locator('#wrapSweep').fill(angle);await calculate.click();
   await expect(out.getByRole('row').filter({hasText:'Calculated surface arc'})).toContainText(arc);
   await expect(out.getByRole('row').filter({hasText:'Tape mark'})).toContainText(tape);
 }
 for(const [id,bad,valid,error] of [
  ['wrapMode','percent','deg','verify degree mode'],['wrapMode','','deg','verify degree mode'],
  ['wrapDirection','','cw','establish the reference'],['wrapVerified','hold','confirmed','establish the reference'],
  ['wrapVerified','','confirmed','establish the reference'],['wrapDatum','','B-16 seam line','establish the reference'],
  ['wrapCirc','0','50 1/4','positive measured circumference'],['wrapCirc','-1','50 1/4','positive measured circumference'],
  ['wrapCirc','1/0','50 1/4','positive measured circumference'],['wrapSweep','','25','positive measured circumference'],
  ['wrapSweep','-1','25','positive measured circumference'],['wrapSweep','361','25','positive measured circumference']
 ]){
   const field=card.locator('#'+id),change=async value=>(await field.evaluate(el=>el.tagName))==='SELECT'?field.selectOption(value):field.fill(value);
   await change(bad);await calculate.click();await expect(out).toContainText(error);await expect(out.locator('table')).toHaveCount(0);
   await expect(card.getByRole('button',{name:'Save to job',exact:true})).toBeHidden();await change(valid);
 }
 expect(errors).toEqual([]);
});
test('phone offline directed wrap saves and reopens exact inputs and result without changing prior records',async({page,context})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto('/index.html');
 const notes=[{date:'2026-12-27',type:'Welding',text:'Keep prior note'}];
 const existing={id:'prior-job',name:'Prior job',entries:[]};
 await page.evaluate(({notes,existing})=>{localStorage.setItem('notes',JSON.stringify(notes));localStorage.setItem('jobFolders',JSON.stringify([existing]));},{notes,existing});
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();const card=await open(page);const out=card.locator('#wrapResult');
 await fill(card);await card.getByRole('button',{name:'Calculate surface arc'}).click();
 await expect(out).toContainText('3.48958333333 in');
 await expect(out).toContainText('3 1/2 in');
 await card.locator('details').filter({hasText:'Centering head reference and source'}).locator('summary').click();
 await expect(card).toContainText('0.05° resolution');
 await expect(card.getByRole('link',{name:'Manufacturer guide, sheet 1 (undated)'})).toHaveAttribute('href',/Digital-Centering-Heads-Instruction-Guide.pdf/);
 expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await card.getByRole('button',{name:'Save to job',exact:true}).click();
 await page.locator('#jobSelect').selectOption('');
 await page.locator('#jobName').fill('Wrap layout training');await page.locator('#jobSubmit').click();
 await expect(card).toContainText('Saved to Wrap layout training.');
 await card.locator('#wrapSweep').fill('35');await expect(out).toBeEmpty();await expect(card.getByRole('button',{name:'Save to job',exact:true})).toBeHidden();
 await page.reload();await page.locator('#fieldNav [data-screen="notes"]').click();
 const folder=page.locator('#jobFolders > details').filter({has:page.locator('summary').filter({hasText:'Wrap layout training'})});
 await folder.locator(':scope > summary').click();await folder.getByRole('button',{name:'Open saved calculation'}).click();
 await expect(card.locator('#wrapCirc')).toHaveValue('50 1/4');await expect(card.locator('#wrapDatum')).toHaveValue('B-16 seam line');
 await expect(card.locator('#wrapSweep')).toHaveValue('25');await expect(card.locator('#wrapDirection')).toHaveValue('cw');await expect(card.locator('#wrapMode')).toHaveValue('deg');await expect(card.locator('#wrapVerified')).toHaveValue('confirmed');
 await expect(out).toContainText('3.48958333333 in');await expect(out).toContainText('3 1/2 in');
 await expect(card.getByRole('button',{name:'Save as new copy'})).toBeVisible();
 await expect(card.locator('.savedFormulaResult')).toContainText('3.48958333333 in');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('jobFolders')).find(j=>j.id==='prior-job'))).toEqual(existing);
});
