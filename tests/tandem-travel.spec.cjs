const {test,expect}=require('@playwright/test');
const id='hyundai-s900sp-a2-4mm-x70-tandem-rev03';
const selector='#consumableResults [data-record-id="'+id+'"]';

test('offline tandem travel counts each side once and preserves both poles',async({page,context})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('60 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'Existing shop note'}])));
  const saved=()=>page.evaluate(()=>['notes','jobFolders','welds','procedures'].map(k=>localStorage.getItem(k)));
  const before=await saved();
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=welding]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  const wire=await page.locator('#indWire').inputValue();
  const query=page.locator('#consumableQuery'),card=page.locator(selector);
  for(const good of ['S-900SP A-2 4.0mm SAW','F9A2-EA2-G 4 mm','Hyundai X70 tandem travel','S900SP A2 DC+ AC']){
    await query.fill(good);
    await expect(card).toBeVisible();
  }
  await card.locator('summary').click();
  const rows=card.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  for(const [i,terms] of [[0,['inside','DC+','980 A / 34 V','AC','800 A / 38 V','100 cm/min']],
                           [1,['outside','DC+','1000 A / 39 V','AC','780 A / 40 V','110 cm/min']]]){
    for(const term of terms)await expect(rows.nth(i)).toContainText(term);
  }
  await expect(card).toContainText('Position, CTWD, wire feed, deposition and AC power unknown');
  await expect(card.locator('a').first()).toHaveAttribute('href',/12K.pdf#page=7$/);
  await expect(card.locator('a').last()).toHaveAttribute('href',/eng.pdf#page=174$/);
  const input=card.getByLabel('Seam length on each side'),out=card.locator('output');
  for(const [length,expected] of [['1000','inside 60 s + outside 54.55 s · total 114.55 s'],
    ['1100','inside 66 s + outside 60 s · total 126 s'],['254','inside 15.24 s + outside 13.85 s · total 29.09 s']]){
    await input.fill(length);
    await expect(out).toContainText(expected);
  }
  await card.getByLabel('Length unit').selectOption('in');
  await expect(input).toHaveValue('');
  await expect(out).toBeEmpty();
  await input.fill('10');
  await expect(out).toContainText('total 29.09 s');
  for(const invalid of ['-1','0','1/2','100mm','NaN','1e10']){
    await input.fill(invalid);
    await expect(out).toHaveText('Use a positive decimal length in the selected unit.');
  }
  await input.fill('');
  await expect(out).toBeEmpty();
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  for(const term of ['A-2TiB','M-12K','flat','single','4 in','5/32','4.1mm','DCEN','lead AC','trail DC+','AF-490E']){
    await query.fill('S-900SP '+term);
    await expect(card,term).toBeHidden();
  }
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await expect(page.locator('#indWire')).toHaveValue(wire);
  expect(await saved()).toEqual(before);
});

for(const change of ['inside current','swapped poles','duplicate']){
  test('reject altered tandem record · '+change,async({page})=>{
    await page.route('**/knowledge/settings.json',async route=>{
      const response=await route.fetch(),doc=await response.json();
      const r=doc.records.find(x=>x.id===id),p=r.passConditions[0];
      if(change==='inside current')p.trail.currentA=780;
      if(change==='swapped poles')[p.lead,p.trail]=[p.trail,p.lead];
      if(change==='duplicate')doc.records.push(r);
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');
    await expect(page.locator('#consumableCount')).toHaveText('59 matching charts');
    await expect(page.locator(selector)).toHaveCount(0);
  });
}
