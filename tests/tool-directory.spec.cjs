const {test,expect}=require('@playwright/test');

test('descriptive directory searches offline without changing routes or saved records',async({page,context})=>{
  const saved=JSON.stringify([{title:'Existing field note',text:'Keep this record',date:'2026-12-14'}]);
  await page.addInitScript(saved=>{if(localStorage.getItem('notes')===null)localStorage.setItem('notes',saved);},saved);
  await page.goto('/index.html');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);await page.reload();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  const cards=page.locator('#tabs button[data-menu-terms]:visible');
  const search=page.getByRole('searchbox',{name:'Find tools'});
  await expect(cards).toHaveCount(8);
  for(const width of [360,390,412]){
    await page.setViewportSize({width,height:800});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    for(const card of await cards.all()){
      const box=await card.boundingBox();expect(box.width).toBeGreaterThan(250);
      expect(box.height).toBeGreaterThanOrEqual(100);
      expect(await card.locator('.toolCopy').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    }
  }
  await search.fill('wire');await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAccessibleName('Welding');
  await page.getByRole('button',{name:'Welding',exact:true}).click();
  await expect(page.locator('#welding')).toBeVisible();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await search.fill('not-a-real-tool');await expect(cards).toHaveCount(0);
  await expect(page.locator('#toolDirectoryEmpty')).toBeVisible();
  await page.getByRole('button',{name:'Clear search',exact:true}).click();
  await expect(search).toBeFocused();await expect(cards).toHaveCount(8);
  await expect(page.locator('#toolDirectoryEmpty')).toBeHidden();
  await search.fill('B31');await expect(cards).toHaveCount(1);
  await cards.first().click();await expect(page.locator('#codes')).toBeVisible();
  await expect(page.locator('#pipe')).toBeHidden();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await search.fill('GPM');await expect(cards).toHaveCount(0);
  await expect(page.locator('#mechanical,[data-tab=mechanical],#hydVelocityCard,#darcyCard,#hydronicCard')).toHaveCount(0);
  await search.fill('spool cut');
  await expect(cards).toHaveCount(1);
  await cards.first().click();await expect(page.locator('#pipe')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('notes'))).toBe(saved);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.getByRole('button',{name:'Clear search',exact:true}).click();
  for(const id of ['welding','procedures','automation','pipe','materials','formulas','codes','notes']){
    await page.locator(`#tabs [data-tab="${id}"]`).click();
    await expect(page.locator('#'+id)).toBeVisible();
    await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  }
});

async function offline(page,context){
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
}
test('shop search terms still reach their sections offline after regrouping',async({page,context})=>{
  await offline(page,context);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  const search=page.getByRole('searchbox',{name:'Find tools'});
  const terms={
    welding:'wire electrode consumables filler settings amps voltage gas',
    procedures:'wps pqr draft procedure joint passes',
    automation:'rotary rpm rotation travel speed arc time passes',
    pipe:'spool cut length fitting takeoff offset layout flange threaded valve weight',
    formulas:'formula reference capacity filled weight water volume material geometry conversions',
    codes:'code standard asme aws api b31 library source edition boiler'
  };
  for(const [route,keywords] of Object.entries(terms)){
    const card=page.locator('#tabs [data-tab="'+route+'"]');
    for(const term of keywords.split(' ')){
      await search.fill(term);
      await expect(card,term+' should include '+route).toBeVisible();
    }
  }
  await search.fill('  AMPS  wire ');
  await expect(page.locator('#tabs button:visible')).toHaveCount(1);
  await expect(page.locator('#tabs [data-tab=welding]')).toBeVisible();
  await search.fill('GPM');
  await expect(page.locator('#toolDirectoryEmpty')).toBeVisible();
});

test('material shortcuts share the original offline formula inputs and favorites',async({page,context})=>{
  await offline(page,context);
  const home=()=>page.locator('#fieldNav [data-screen=dashboard]').click();
  const materials=()=>page.locator('#fieldShortcuts [data-field-tab=materials]').click();
  const plate=page.locator('#materialTools').getByRole('button',{name:'Plate weight (lb)',exact:true});
  await page.locator('#fieldShortcuts [data-field-tab=formulas]').click();
  await page.locator('#formulaSearch').fill('circle');
  await home();await materials();await plate.click();
  const entry=page.locator('#formulas .formulaEntry').filter({has:page.getByText('Plate weight (lb)',{exact:true})});
  await expect(entry).toBeVisible();
  await expect(page.locator('#formulaSearch')).toHaveValue('');
  for(const [i,v] of ['50','40','1/2'].entries())await entry.locator('form input').nth(i).fill(v);
  await entry.locator('select').first().selectOption({label:'Carbon steel (field convention) — 0.283 lb/in³'});
  await entry.getByRole('button',{name:'Calculate',exact:true}).click();
  await expect(entry.locator('form .result')).toContainText('283 lb');
  await home();await materials();await plate.click();
  await expect(entry.locator('form input').nth(2)).toHaveValue('1/2');
  await expect(entry.locator('form .result')).toContainText('283 lb');
  await home();await expect(page.locator('#fieldRecent')).toContainText('Plate weight');
  await materials();await page.locator('#materialTools').getByRole('button',{name:'Pipe capacity and filled weight',exact:true}).click();
  await expect(page.locator('#fillLength')).toBeVisible();
});

test('legacy favorites open shop tools without aliasing the fillet throat or pipe weight',async({page,context})=>{
  await page.addInitScript(()=>{
    if(!localStorage.getItem('tradesFieldToolsV1'))localStorage.setItem('tradesFieldToolsV1',JSON.stringify({
      favorites:['mechanical:0','mechanical:1','mechanical:2','mechanical:7','pipe:8','pipe:7'],
      recent:['mechanical:0','mechanical:4'],history:[{title:'Plate',time:'2026-12-01',result:'283 lb'}]
    }));
  });
  await offline(page,context);
  const keys=await page.locator('main > section:not(#dashboard) [data-tool-key]').evaluateAll(nodes=>nodes.map(n=>n.dataset.toolKey));
  expect(new Set(keys).size).toBe(keys.length);
  const fav=page.locator('#fieldFavorites');
  await expect(fav).toContainText('Fillet weld throat');
  await expect(fav).toContainText('Fitting takeoff');
  await expect(fav).not.toContainText('Hydronic');
  await expect(page.locator('#fieldRecent')).toContainText('Surface speed');
  await fav.getByRole('button',{name:/^Surface speed/}).click();
  await page.locator('#rotDia').fill('12');
  await page.locator('#rotRPM').fill('60');
  const surface=page.locator('[data-tool-key=shop-surface-speed]');
  await surface.getByRole('button',{name:'Calculate'}).click();
  await expect(page.locator('#surfaceResult')).toHaveText('188.496');
  await page.locator('#rotRPM').fill('0');
  await surface.getByRole('button',{name:'Calculate'}).click();
  await expect(page.locator('#surfaceResult')).toContainText('positive');
  await page.reload();
  await expect(page.locator('#fieldHistory')).toContainText('283 lb');
  await fav.getByRole('button',{name:/^Torque/}).click();
  await page.locator('#motorHP').fill('100');
  await page.locator('#motorRPM').fill('1000');
  await page.locator('[data-tool-key=shop-torque]').getByRole('button',{name:'Calculate',exact:true}).click();
  await expect(page.locator('#torqueResult')).toHaveText('525.200');
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await page.locator('#fieldSearch').fill('pipe weight per foot');
  await page.locator('#fieldMatches').getByRole('button',{name:'Add favorite: Pipe weight per foot',exact:true}).click();
  await expect(fav).toContainText('Pipe weight per foot');
  await expect(fav).toContainText('Fillet weld throat');
});

test('shop speed draft reopens offline in metric units and can be cleared',async({page,context})=>{
  await offline(page,context);
  await page.locator('#fieldShortcuts [data-field-heading="Plate scale"]').click();
  await page.locator('#scaleUnit').selectOption('mm');
  await page.locator('#scalePath').fill('152.4');
  await page.locator('#scaleSpeed').fill('254');
  await page.reload();
  await page.locator('#resumeTask').click();
  await expect(page.locator('#scaleUnit')).toHaveValue('mm');
  await expect(page.locator('#scalePath')).toHaveValue('152.4');
  await expect(page.locator('#scaleSpeedResult')).toBeEmpty();
  await page.locator('#scaleSpeed').fill('127');
  await page.locator('#scaleSpeedCard .calcAction').click();
  await expect(page.locator('#scaleSpeedResult')).toContainText('492.125 mm/min');
  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await page.locator('#forgetTask').click();await page.reload();
  await expect(page.locator('#resumePanel')).toBeHidden();
});
