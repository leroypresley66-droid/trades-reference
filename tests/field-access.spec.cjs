const {test,expect}=require('@playwright/test');

test.beforeEach(async ({page,context})=>{
  await page.goto('/index.html');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Keep this mark'}])));
  await context.setOffline(true);
  await page.reload();
});

test('quick access, task groups and a favorite work offline without a job',async({page})=>{
  const home=()=>page.locator('#fieldNav [data-screen=dashboard]').click();
  const buttons=page.locator('#quickAccess button');
  await expect(buttons).toHaveCount(6);
  for(const width of [320,360,412]){
    await page.setViewportSize({width,height:640});
    const metrics=await buttons.evaluateAll(items=>{
      const top=document.getElementById('fieldNav').getBoundingClientRect().top;
      return items.map(b=>({height:b.getBoundingClientRect().height,visible:b.getBoundingClientRect().bottom<top}));
    });
    for(const m of metrics){
      expect(m.visible).toBe(true);
      expect(m.height).toBeGreaterThanOrEqual(48);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  for(const [label,selector] of [['Weld settings','#weldSettingsCard[open]'],['Wire & rods','#consumableIndex[open]'],
    ['Rolling offset','#rollingCard[open]'],['Stud & wrench','[data-tool-key="pipe:5"][open]'],['Formulas','#formulas'],['Cut length','#fitCard[open]']]){
    await page.locator('#quickAccess').getByRole('button',{name:label,exact:true}).click();
    await expect(page.locator(selector)).toBeVisible();
    if(label!=='Cut length')await home();
  }
  await page.locator('#fitCard > .toolPin').click();
  await page.locator('#pipe .taskLinks').getByText('Flanges & valves').click();
  await expect(page.getByRole('heading',{name:'Bolting, valves & fittings'})).toBeFocused();
  await page.reload();
  await page.locator('#fieldFavorites').getByRole('button',{name:/^Fitting takeoff/}).click();
  await expect(page.locator('#fitCard[open]')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('notes'))).toBe('[{"text":"Keep this mark"}]');
});

test('field terms go to the right tool, preserving the query on return',async({page})=>{
  const input=page.locator('#fieldSearch');
  for(const [term,title] of [['stud chart','Flange stud'],['what size wrench for flange bolts','Flange stud'],
    ['cut length','Fitting takeoff'],['rolling offset','Rolling offset · Pipefitting'],['fishmouth','Pipe ordinates'],
    ['duty cycle','Continuous welding time'],['how much does pipe weigh','Pipe weight per foot']]){
    await input.fill(term);
    await expect(page.locator('#fieldMatches [data-return-tool]').first(),term).toContainText(title);
  }
  await input.fill('stud chart');
  await input.press('Enter');
  await expect(page.locator('[data-tool-key="pipe:5"][open]')).toBeVisible();
  await page.locator('#returnToResults').click();
  await expect(input).toHaveValue('stud chart');
  await expect(page.locator('#fieldMatches [data-return-tool]').first()).toBeFocused();
});

test('7018 opens the actual index with size and polarity intact from both searches',async({page})=>{
  await page.locator('#fieldSearch').fill('7018');
  await page.locator('#fieldMatches [data-return-tool]').first().click();
  const charts=page.locator('#consumableResults > details:visible > summary');
  await expect(charts.filter({hasText:'Excalibur 7018 MR'}).first()).toBeVisible();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  const query=page.locator('#toolDirectorySearch');
  for(const size of ['1/8','9/17']){
    await query.fill('7018 rod '+size+' DCEP');
    await page.locator('#directoryResults [data-return-tool]').first().click();
    await expect(page.locator('#consumableQuery')).toHaveValue('7018 '+size+' dcep');
    if(size==='1/8'){
      await expect(charts.filter({hasText:/Excalibur 7018 MR.*1\/8 in.*DCEP/})).toHaveCount(1);
      await expect(charts.filter({hasText:/3\/32 in|· AC$/})).toHaveCount(0);
    }else await expect(page.locator('#consumableCount')).toContainText('No matching charts');
    await page.locator('#returnToResults').click();
    await expect(query).toBeVisible();
  }
  await page.locator('#toolDirectoryClear').click();
  await expect(page.locator('#directoryResults button')).toHaveCount(0);
});
