const {test,expect}=require('@playwright/test');

async function openIndex(page,context) {
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('59 matching charts');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{text:'retain test note'}])));
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await page.locator('#browseConsumables').click();
  await expect(page.locator('#consumableCount')).toHaveText('59 matching charts');
  const query=page.locator('#consumableQuery');
  const panel=page.locator('#consumableResults > details:visible');
  return {
    async find(text) {
      await query.fill(text);
      await expect(panel).toHaveCount(1);
      if (!await panel.evaluate(p=>p.open)) await panel.locator(':scope > summary').click();
      return panel;
    },
    async reject(inputs) {
      for (const text of inputs) {
        await query.fill(text);
        await expect(panel,text).toHaveCount(0);
      }
    }
  };
}

test('SMAW offline by position, exact nominal labels, absent and mismatched conditions',async({page,context})=>{
  const {find,reject}=await openIndex(page,context);
  const card=await find('Stick E9016 5/32');
  await expect(card.locator('summary')).toContainText('S-9016.G · E9016-G');
  await expect(card.locator('section:visible')).toHaveCount(2);
  await expect(card.locator('a')).toHaveCount(2);
  const matrix=[];
  for (const [size,flat,up] of [['3/32','55–90','50–80'],['1/8','90–130','85–120'],
    ['5/32','130–180','110–170'],['3/16','180–240','150–200'],['15/64','250–310',null]]) {
    for (const [condition,range] of [['flat AC',flat],['horizontal fillet DCEP',flat],['vertical uphill DC+',up],['OH AC',up]]) {
      const search='Hyundai E9016-G '+size+' in '+condition;
      matrix.push([search,range?[range+' A']:[]]);
    }
  }
  // Exercise the same input event for every size and position without browser round trips.
  const actual=await page.locator('#consumableQuery').evaluate((input,queries)=>queries.map(value=>{
    input.value=value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return Array.from(document.querySelectorAll('#consumableResults > details:not([hidden]) section:not([hidden]) > div:first-of-type'),
      cell=>cell.textContent);
  }),matrix.map(([value])=>value));
  expect(actual).toEqual(matrix.map(([,expected])=>expected));
  await find('S-9016.G SMAW 4.0mm v-up');
  await expect(card.locator('section:visible')).toContainText('5/32 in');
  await expect(card.locator('section:visible')).toContainText('110–170 A');
  await reject(['E9016-G 5/32 DCEN','E9016-G 5/32 horizontal groove','E9016-G vertical down','E9016-G 3.96875mm',
    'E9016-G 5/32 mm','E9016-G 5/32 argon','E9016-G 5/32 GMAW','Hyundai E9016-B3','E9016-G 7/32','Hyundai 15/64 overhead','E9016-G AC DCEP']);
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.notes))).toEqual([{text:'retain test note'}]);
});

test('SMAW offline keeps calculated means, optimum, deposition and test currents distinct',async({page,context})=>{
  const {find,reject}=await openIndex(page,context);
  const before=await page.locator('#indWire').inputValue();
  for (const [size,range,opt,dep,cert] of [['1/8','70–140',110,110,'unavailable'],['5/32','80–190',160,140,'140 A'],['3/16','120–230',190,180,'175 A']]) {
    const card=await find('Pipemaster 70 E7010-P1 '+size+' DCEP');
    const row=card.locator('section:visible');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Calculated average · 4 publications. Shared interval '+range+' A');
    await expect(row).toContainText('optimum '+opt+' A. Deposition test '+dep+' A at 26–28 V. Certificate test '+cert);
    await expect(card).toContainText('3.175–6.35 mm');
    await expect(card.locator('a')).toHaveCount(5);
    await expect(card.locator('input, button')).toHaveCount(0);
    await row.locator('summary').click();
    await expect(row.locator('details')).toContainText(' / 4 = '+range.split('–')[0]+' A');
  }
  await reject(['Pipemaster 70 AC','E7010-P1 DC-','E7010-P1 7/32','Pipemaster 70 vertical down','Pipemaster 70 E6010','Pipemaster 70 5/32 CO2']);
  await expect(page.locator('#indWire')).toHaveValue(before);
});

test('Atom Arc offline compares unlike publications without averaging or binding volts',async({page,context})=>{
  const {find,reject}=await openIndex(page,context);
  const panel=await find('ESAB Atom Arc 7018 3/32');
  const row=panel.locator('section:visible');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('70–100 A / 70–110 A');
  await expect(row).toContainText('Conflict. Numeric overlap 70–100 A');
  await expect(panel).toContainText('No average');
  await find('ESAB E7018 H4R 4 mm');
  await expect(row).toContainText('130–220 A / 130–220 A');
  await expect(row).toContainText('24.3 V listed separately');
  await expect(row).toContainText('17.7 in long · 130–220 A · voltage unknown');
  await expect(panel.locator('a')).toHaveCount(2);
  await reject(['Atom Arc 5/32 DCEP','Atom Arc 5/32 overhead','Atom Arc 3/32 DCEN','Atom Arc E7018-1']);
});

test('reviewed SMAW cards reject modified endpoint, provenance and duplicated evidence',async({page})=>{
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch(), doc=await response.json();
    const rows=doc.records;
    rows.find(r=>r.product==='S-9016.G').publishedRangeSets[0].ranges[0].minA++;
    rows.find(r=>r.product==='Atom Arc 7018').additionalDiameterEvidence.publishedRangeSets[1].sourceUrl='https://example.invalid/';
    rows.push(rows.find(r=>r.product==='Pipemaster 70'));
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('56 matching charts');
  await expect(page.locator('#consumableResults > details > summary').filter({hasText:/Pipemaster 70|Atom Arc 7018|S-9016.G/})).toHaveCount(0);
});
