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
  await expect(cards).toHaveCount(7);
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
  await expect(search).toBeFocused();await expect(cards).toHaveCount(7);
  await expect(page.locator('#toolDirectoryEmpty')).toBeHidden();
  await search.fill('B31');await expect(cards).toHaveCount(1);
  await cards.first().click();await expect(page.locator('#codes')).toBeVisible();
  await expect(page.locator('#pipe')).toBeHidden();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await search.fill('GPM');await expect(cards).toHaveCount(1);
  await cards.first().click();await expect(page.locator('#mechanical')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('notes'))).toBe(saved);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.getByRole('button',{name:'Clear search',exact:true}).click();
  for(const id of ['welding','procedures','automation','pipe','mechanical','formulas','codes']){
    await page.locator(`#tabs [data-tab="${id}"]`).click();
    await expect(page.locator('#'+id)).toBeVisible();
    await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  }
});
