const {test, expect} = require('@playwright/test');

test('FabCOR full classification lookup stays exact offline on a phone', async ({page,context}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  const notes=[{text:'Preserve existing spool welding note'}];
  await page.evaluate(value=>localStorage.setItem('notes',JSON.stringify(value)),notes);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await expect(page.locator('#consumableCount')).toHaveText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
  const query=page.locator('#consumableQuery');
  const cards=page.locator('#consumableResults details:visible');
  await query.fill('E70C-6M H4 MCAW .045 C10 DCEP');
  await expect(cards).toHaveCount(2); // MC-6 and FabCOR retain distinct provenance.
  for(const good of ['FabCOR E70C-6M H4 MCAW .045 C10 DCEP flat',
    'Hobart FabCOR 1.2mm 90/10 horizontal', 'FabCOR .045in H4']) {
    await query.fill(good);await expect(cards).toHaveCount(1);
  }
  await cards.locator('summary').click();
  await expect(cards).toContainText('35–50 cfh');
  await expect(cards).toContainText('Transfer mode unknown');
  await expect(cards).toContainText('no interpolation');
  await expect(cards.locator('tbody tr')).toHaveCount(5);
  const expected=[[240,200,24,6],[340,250,26,8.7],[420,300,28,11.2],[570,350,30,15.6],[725,400,33,19.8]];
  expect(await cards.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.cells].map(c=>Number(c.textContent))))).toEqual(expected);
  await expect(cards.locator('a')).toHaveAttribute('href',/Fabcor86R.pdf#page=2$/);
  await expect(cards.locator('input,button')).toHaveCount(0);
  expect(await cards.evaluate(c=>c.scrollWidth<=c.clientWidth+1)).toBe(true);
  for(const bad of ['H4R','H8','C25','C15','DCEN','AC','.052','1.2in','.045mm','vertical','overhead','pulse','SAW']) {
    await query.fill('FabCOR H4 '+bad);await expect(cards).toHaveCount(0);
  }
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await page.reload();
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
});

for (const mismatch of ['source','tuple']) test('FabCOR classification search rejects changed ' + mismatch, async ({page}) => {
  await page.route('**/knowledge/settings.json',async route=>{
    const response=await route.fetch();const doc=await response.json();
    const record=doc.records.find(r=>r.id==='hobart-fabcor86r-045-c10-paired-20261015');
    if(mismatch==='tuple')record.operatingPoints[3].voltageV=31;
    else record.sourceUrl='https://example.com/unreviewed.pdf';
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toHaveText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#browseConsumables').click();
  await page.locator('#consumableQuery').fill('FabCOR H4 .045');
  await expect(page.locator('#consumableResults details:visible')).toHaveCount(0);
});

test('offline wire search and interpolation preserve the settings form', async ({page, context}) => {
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#consumableCount')).toContainText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await page.locator('#browseConsumables').click();
  const query = page.locator('#consumableQuery');
  await expect(query).toBeFocused();
  await expect(page.locator('#consumableCount')).toContainText('54 matching charts');
  await query.fill('E71T-1 .045 C25 Lincoln 71');
  const result = page.locator('#consumableResults details:visible');
  await expect(result).toHaveCount(2);
  const lincoln = result.filter({hasText: 'Lincoln 71 ·'});
  await lincoln.locator('summary').click();
  const feed = lincoln.locator('input');
  await feed.fill('350');
  await expect(lincoln.getByRole('status')).toHaveText('Chart point · 190 A · 23–28 V');
  await feed.fill('375');
  await expect(lincoln.getByRole('status')).toHaveText('Interpolated estimate · 198 A · 23.5–28.5 V');
  await feed.fill('601');
  await expect(lincoln.getByRole('status')).toHaveText('Enter 175–600 IPM for this chart.');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await query.fill('E71T-1 .045 Lincoln 71 CO2');
  await expect(result).toHaveCount(0);
  await query.fill('316L-16 5/32');
  await expect(result).toHaveCount(1);
  await result.locator('summary').click();
  await expect(result.locator('tbody tr:visible')).toHaveCount(2); // one nominal size, both published polarities
  await expect(result.locator('a').first()).toHaveAttribute('href', /10c7170642a84b5daf9dbefb844754c0/);
  await expect(page.locator('#consumableIndex')).toBeInViewport();
});

test('phone offline Viking lookup keeps gas evidence unbound and rejects mismatches', async ({page, context}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await page.locator('#browseConsumables').click();
  const query = page.locator('#consumableQuery');
  const result = page.locator('#consumableResults details:visible');

  await query.fill('NS ARC ER70S-6 .045 GMAW DCEP flat CO2');
  await expect(result).toHaveCount(1);
  await result.locator('summary').click();
  await expect(result).toContainText('Viking copper-coated welding wire');
  await expect(result).toContainText('Operating-table shielding gas: unknown');
  await expect(result).toContainText('Short circuit');
  await expect(result).toContainText('125–450');
  await expect(result).toContainText('Spray');
  await expect(result).toContainText('350–500');
  await expect(result.locator('tbody tr')).toHaveCount(2);
  await expect(result.locator('a')).toHaveCount(4);
  await expect(result.locator('a').first()).toHaveAttribute('href', /Viking\.pdf#page=2$/);
  await expect(page.locator('#indWire option', {hasText: 'Viking'})).toHaveCount(0);
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');

  for (const accepted of ['Viking .045 horizontal spray', 'Viking .045 75% Ar', 'Viking .045 100% CO2']) {
    await query.fill(accepted);
    await expect(result).toHaveCount(1);
  }
  for (const rejected of ['Viking .035', 'Viking .045 DCEN', 'Viking .045 vertical', 'Viking .045 overhead', 'Viking .045 SAW', 'Viking .045 flux']) {
    await query.fill(rejected);
    await expect(result).toHaveCount(0);
  }
});

test('phone offline Welding Settings keeps Lincoln 71 .052 paired rows exact', async ({page, context}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto('/index.html');
  const savedNotes = [{date:'2026-12-16', type:'Welding', text:'Retain prior Lincoln 71 note'}];
  await page.evaluate(notes => localStorage.setItem('notes', JSON.stringify(notes)), savedNotes);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#consumableCount')).toContainText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  const select = (id, value) => page.locator('#' + id).selectOption(value);
  const calculate = page.getByRole('button', {name: 'Calculate starting settings', exact: true});
  const output = page.locator('#recResult');
  const filler = 'E71T-1 .052 in · Lincoln 71';
  await select('industrialProcess', 'FCAW-G');
  await select('industrialMaterial', 'Carbon steel');
  await select('industrialThickness', '3/8 in');
  await select('indWire', filler);
  await select('indGas', '75% Ar / 25% CO2');
  await select('indPol', 'DCEP');
  await select('indPos', 'Vertical uphill');
  await expect(page.locator('#indCTWD')).toHaveValue('');
  await calculate.click();
  await expect(output).toContainText('require 1 in CTWD');
  await expect(output.locator('table')).toHaveCount(0);
  await expect(page.locator('#indCTWD')).toHaveValue('');
  await select('indCTWD', '1 in');
  await calculate.click();
  await expect(output).toContainText('Lincoln 71 · E71T-1M-H8 / E71T-9M-H8 · 0.052 in');
  await expect(output.locator('tbody tr')).toHaveCount(9);
  await expect(output.locator('tbody tr').first()).toHaveText('16018524.54.7');
  await expect(output.locator('tbody tr').last()).toHaveText('4703953814.2');
  await expect(output).toContainText('no interpolation');
  await expect(output).toContainText('does not give position-, pass- or joint-specific rows');
  await expect(output).not.toContainText('Travel IPM');
  await expect(output.locator('a')).toHaveAttribute('href', /e869bbc220104093bc910ad0086fad9f/);

  await select('indCTWD', '3/4 in');
  await calculate.click();
  await expect(output).toContainText('require 1 in CTWD');
  await expect(output.locator('table')).toHaveCount(0);
  await select('indCTWD', '1 in');
  await select('indGas', '100% CO2');
  await calculate.click();
  await expect(output).toContainText('75% Ar / 25% CO2 and DCEP');
  await expect(output.locator('table')).toHaveCount(0);
  await select('indGas', '75% Ar / 25% CO2');
  await select('indPol', 'DCEN');
  await calculate.click();
  await expect(output).toContainText('75% Ar / 25% CO2 and DCEP');
  await select('indPol', 'DCEP');
  await calculate.click();
  await expect(output.locator('tbody tr')).toHaveCount(9);
  await page.reload();
  await expect(page.locator('#indWire')).toHaveValue(filler);
  await expect(page.locator('#indCTWD')).toHaveValue('1 in');
  await expect(page.locator('#indPos')).toHaveValue('Vertical uphill');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await select('indCTWD', '');
  await calculate.click();
  await expect(output).toContainText('require 1 in CTWD');
  await expect(output.locator('table')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#indCTWD')).toHaveValue('');
  await expect(page.locator('#indWire')).toHaveValue(filler);
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await expect(page.locator('#indGas')).toHaveValue('75% Ar / 25% CO2');
  await expect(page.locator('#indPol')).toHaveValue('DCEP');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await calculate.click();
  await expect(output).toContainText('require 1 in CTWD');
  await expect(output.locator('table')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('notes')))).toEqual(savedNotes);
});

test('SMAW ranges match product, material, diameter, gas, polarity and position', async ({page}) => {
  test.setTimeout(90000);
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toContainText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  const select = (id, value) => page.locator('#' + id).selectOption(value);
  const calculate = page.getByRole('button', {name:'Calculate starting settings', exact:true});
  const output = page.locator('#recResult');
  await select('industrialProcess', 'SMAW');
  await select('industrialThickness', '3/8 in');
  await select('indPos', 'Flat');
  await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
  await select('indTableUse','reference');
  for (const [material, grade] of [['304','308'], ['316','316']]) {
    await select('industrialMaterial', 'Stainless steel ' + material + '/' + material + 'L');
    for (const polarity of ['AC','DCEP']) {
      for (const [size, amps] of [['3/32','40–70'],['1/8','60–100'],['5/32','90–140'],['3/16','120–185']]) {
        await select('indWire', 'E' + grade + 'L-16 ' + size + ' in');
        await select('indGas', 'None');
        await select('indPol', polarity);
        await calculate.click();
        await expect(output).toContainText('Tech-Rod ' + grade + '/');
        await expect(output).toContainText('Calculated average ' + amps + ' A · 2 publications');
        await expect(output.locator('strong')).toContainText(polarity);
        await expect(output.locator('a')).toHaveCount(2);
      }
    }
  }
  await page.reload();
  await expect(page.locator('#consumableCount')).toContainText('54 matching charts');
  await expect(page.locator('#indWire')).toHaveValue('E316L-16 3/16 in');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  if (!await page.locator('#weldSettingsCard').evaluate(el => el.open)) await page.locator('#weldSettingsCard > summary').click();
  await select('indPos','Vertical');
  await calculate.click();
  await expect(output).toContainText('Confirm progression');
  await select('indPos','Flat');
  await select('indPol','DCEN');
  await calculate.click();
  await expect(output).not.toContainText('120–185');
  await select('indPol','DCEP');
  await select('indGas','100% Argon');
  await calculate.click();
  await expect(output).not.toContainText('120–185');
});

test('offline Fleetweld comparisons keep distinct editions, polarity and saved selection', async ({page, context}) => {
  test.setTimeout(90000);
  await page.setViewportSize({width:360, height:800});
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#consumableCount')).toContainText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  const select = (id, value) => page.locator('#' + id).selectOption(value);
  const calculate = page.getByRole('button', {name:'Calculate starting settings', exact:true});
  const output = page.locator('#recResult');
  await select('industrialProcess', 'SMAW');
  await select('industrialMaterial', 'Carbon steel');
  await select('industrialThickness', '3/8 in');
  await select('indPos', 'Vertical');
  await select('indPol', 'DCEP');
  await select('indWire', 'E6010 1/8 in');
  await calculate.click();
  await expect(output).not.toContainText('Calculated average');
  for (const [size, average, overlap, count] of [
    ['3/32','45–77.5','50–70',2],['5/32','93.33–175','100–175',3],
    ['3/16','140–225','140–225',2],['1/8','68.33–131.67','75–130',3]
  ]) {
    await select('indWire', 'E6010 ' + size + ' in · Fleetweld 5P+');
    await select('indGas', 'None');
    await select('indPol', 'DCEP');
    await calculate.click();
    await expect(output).toContainText('Calculated average ' + average + ' A');
    await expect(output).toContainText('Common overlap ' + overlap + ' A');
    if (size === '1/8') {
      await expect(output).toContainText('Lower endpoints: (75 + 65 + 65) = 205; 205 / 3 = 68.33 A');
      await expect(output).toContainText('Upper endpoints: (135 + 130 + 130) = 395; 395 / 3 = 131.67 A');
      expect(await output.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    }
    await expect(output.locator('a')).toHaveCount(count);
    await expect(output.locator('table')).toHaveCount(0);
    await select('indPol', 'DCEN');
    await calculate.click();
    await expect(output).not.toContainText('Calculated average');
    await expect(output).not.toContainText('Average calculation');
    await expect(output).toContainText(size === '3/16' ? 'No reviewed' : 'DCEN · 1 publication');
  }
  await select('indPol','AC');
  await calculate.click();
  await expect(output).toContainText('No reviewed');
  await select('indPol','DCEP');
  await calculate.click();
  await expect(output).toContainText('Published ranges differ');
  await expect(output.locator('section div').filter({hasText:'65–130 A'})).toHaveCount(2);
  await expect(output).toContainText('75–135 A');
  const rendered = await output.locator('section').textContent();
  await page.locator('#browseConsumables').click();
  await page.locator('#consumableQuery').fill('Lincoln 5P+ 1/8 DCEP');
  const result = page.locator('#consumableResults details:visible');
  await expect(result).toHaveCount(1);
  await result.locator('summary').click();
  await expect(result.locator('section').first()).toHaveText(rendered);
  await expect(result.locator('section').last()).toContainText('DCEN · 1 publication');
  await page.locator('#consumableQuery').fill('5P+ 3/16 DCEN');
  await expect(result).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#indWire')).toHaveValue('E6010 1/8 in · Fleetweld 5P+');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
});

test('offline Excalibur E7018 search preserves source ranges and rejects unsupported matches', async ({page, context}) => {
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await page.locator('#browseConsumables').click();
  const query = page.locator('#consumableQuery');
  const result = page.locator('#consumableResults details:visible');
  await query.fill('Lincoln E7018 1/8 DCEP SMAW flat');
  await expect(result).toHaveCount(1);
  await result.locator('summary').click();
  await expect(result).toContainText('Calculated average 90–160 A · 2 publications');
  await expect(result).toContainText('Common overlap 90–160 A');
  await expect(result.locator('div').filter({hasText: 'Published 90–160 A'})).toHaveCount(2);
  await expect(result.locator('a').first()).toHaveAttribute('href', /#page=18$/);
  await expect(result.locator('a').last()).toHaveAttribute('href', /#page=1$/);
  await query.fill('E7018 .125 DCEP');
  await expect(result).toHaveCount(1);
  await query.fill('E7018 3.2 mm DCEP');
  await expect(result).toHaveCount(1);
  await query.fill('E7018 7/32 AC');
  await expect(result).toHaveCount(1);
  await result.locator('summary').click();
  await expect(result).toContainText('Calculated average 270–370 A');
  for (const rejected of ['E7018 1/8 DCEN', 'E7018 9/64 DCEP', 'E7018 .129 DCEP', 'E7018 1/8 vertical down', 'E7018 1/8 argon']) {
    await query.fill(rejected);
    await expect(result).toHaveCount(0);
  }
  await page.reload();
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
});

test('Welding Settings reuses the exact Excalibur reference offline', async ({page, context}) => {
  // Several offline reloads and final saved-input restoration can exceed 45 s under parallel load.
  test.setTimeout(90000);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#consumableCount')).toHaveText('54 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  const select = (id, value) => page.locator('#' + id).selectOption(value);
  const calculate = page.getByRole('button', {name: 'Calculate starting settings', exact: true});
  const output = page.locator('#recResult');
  const filler = 'E7018 1/8 in · Excalibur 7018 MR';
  await select('industrialProcess', 'SMAW');
  await select('industrialMaterial', 'Carbon steel');
  await select('industrialThickness', '3/8 in');
  await select('indWire', filler);
  await select('indGas', 'None');
  await select('indPos', 'Flat');
  await select('indPol', 'DCEP');
  await calculate.click();
  await expect(output).toContainText('Calculated average 90–160 A · 2 publications');
  await expect(output).toContainText('Common overlap 90–160 A');
  await expect(output.locator('a')).toHaveCount(2);
  await expect(output.locator('table')).toHaveCount(0);
  const displayed = await output.locator('section').innerText();
  await page.locator('#browseConsumables').click();
  await page.locator('#consumableQuery').fill('Excalibur 1/8 DCEP');
  const result = page.locator('#consumableResults details:visible');
  await expect(result).toHaveCount(2); // Both distinct Excalibur product variants match the broad query.
  await page.locator('#consumableQuery').fill('E7018 Excalibur 1/8 DCEP');
  await expect(result).toHaveCount(1);
  await expect(result.locator('summary')).toContainText('Excalibur 7018 MR');
  await expect(result.locator('summary')).not.toContainText('7018-1');
  await result.locator('summary').click();
  await expect(result.locator('section')).toHaveText(displayed, {useInnerText: true});

  await select('indPol', 'AC');
  await calculate.click();
  await expect(output).toContainText('Calculated average 100–160 A · 2 publications');
  await select('indPol', 'DCEN');
  await calculate.click();
  await expect(output).toHaveText('No reviewed Excalibur 7018 MR range available for this size and polarity.');
  await select('indPol', 'DCEP');
  await select('indGas', '100% Argon');
  await calculate.click();
  await expect(output).toContainText('Select None for shielding gas');
  await select('indGas', 'None');
  await select('indPos', 'Vertical');
  await calculate.click();
  await expect(output).toContainText('excludes vertical down');
  await expect(output.locator('a')).toHaveCount(0);
  await select('indPos', 'Vertical uphill');
  await calculate.click();
  await expect(output).toContainText('Calculated average 90–160 A · 2 publications');
  await expect(output.locator('a')).toHaveCount(2);
  await select('indPol', 'AC');
  await calculate.click();
  await expect(output).toContainText('Calculated average 100–160 A · 2 publications');
  await page.reload();
  await expect(page.locator('#indPos')).toHaveValue('Vertical uphill');
  await expect(page.locator('#indWire')).toHaveValue(filler);
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(card => { card.open = true; });
  await calculate.click();
  await expect(output).toContainText('Calculated average 100–160 A · 2 publications');
  await page.getByRole('button', {name: 'Prepare setting record', exact: true}).click();
  await expect(page.locator('#wpos')).toHaveValue('Vertical uphill');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await select('indPos', 'Vertical');
  await page.reload();
  await expect(page.locator('#indPos')).toHaveValue('Vertical');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard').evaluate(card => { card.open = true; });
  await calculate.click();
  await expect(output).toContainText('Select Vertical uphill');
  await select('indPos', 'Overhead');
  await select('indWire', 'E7018 1/8 in');
  await calculate.click();
  await expect(output).not.toContainText('Excalibur');
  await select('indWire', 'E7018 7/32 in · Excalibur 7018 MR');
  await select('indPol', 'AC');
  await calculate.click();
  await expect(output).toContainText('Calculated average 270–370 A · 2 publications');
  await page.reload();
  await expect(page.locator('#indWire')).toHaveValue('E7018 7/32 in · Excalibur 7018 MR');
  await expect(page.locator('#indPol')).toHaveValue('AC');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
});

test('MC-6 offline lookup separates published rates and keeps the pulsed example out', async ({page, context}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto('/index.html');
  const savedNotes = [{date:'2026-12-16', type:'Welding', text:'Prior MC-6 field note: retain unchanged'}];
  await page.evaluate(notes => localStorage.setItem('notes', JSON.stringify(notes)), savedNotes);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await page.locator('#browseConsumables').click();
  const query = page.locator('#consumableQuery');
  const cards = page.locator('#consumableResults details:visible');
  await query.fill('MC-6 E70C-6M H4 MCAW .045 C10 DCEP');
  await expect(cards).toHaveCount(1);
  await cards.locator('summary').click();
  for (const value of ['Metalshield MC-6', '90% Ar / 10% CO2', '200 in/min (5.1 m/min)',
    'Approx. 170 A', 'Melt-off 5.6 lb/h (2.5 kg/h)', 'Deposition 5.2 lb/h (2.3 kg/h)',
    'Published efficiency 92%', 'rounded values in each unit', 'Excluded melt-off value: 4.6 lb/h',
    'Calculated average 21–23 V (2 publications) · Common overlap 21–23 V',
    'Calculated average 0.75–1 in (2 publications) · Common overlap 0.75–1 in',
    'Position, transfer mode and travel speed unknown']) await expect(cards).toContainText(value);
  await expect(cards.locator('a')).toHaveCount(3);
  await expect(cards.locator('a').nth(0)).toHaveAttribute('href', /48dfde6e#page=2$/);
  await expect(cards.locator('a').nth(1)).toHaveAttribute('href', /f5e38ae6ebf441829d73d7b1a404818b#page=91$/);
  await expect(cards.locator('input, button')).toHaveCount(0);
  expect(await cards.evaluate(card => card.scrollWidth <= card.clientWidth + 1)).toBe(true);
  for (const good of ['MC6 1.1 mm GMAW-C 90/10', 'Lincoln MC-6 0.045in 200 IPM', 'Metalshield 90% Ar / 10% CO₂']) {
    await query.fill(good);
    await expect(cards).toHaveCount(1);
  }
  for (const bad of ['C25', 'CO2', 'argon', '100% CO2', '90% CO2 10% Ar', '75/25', 'DCEN', 'AC', '.052', '1.2mm', '.045 mm',
    '1.1 in', 'vertical', 'flat', 'spray', 'MCAW-P', '550 IPM', 'E70C-6C', 'SAW',
    '90% Ar', '10% CO2', 'C10 90% Ar', '200 mm']) {
    await query.fill('MC-6 ' + bad);
    await expect(cards).toHaveCount(0);
  }
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await page.reload();
  await expect(page.locator('#consumableCount')).toHaveText('54 matching charts');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('notes')))).toEqual(savedNotes);
});

test('FabCOR paired table requires exact conditions and preserves offline inputs', async ({page, context}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  const notes = [{text:'Retain FabCOR field notes'}];
  await page.evaluate(value => localStorage.setItem('notes',JSON.stringify(value)),notes);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  async function openSettings() {
    await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
    await page.locator('#tabs [data-tab="welding"]').click();
    await page.locator('#weldSettingsCard > summary').click();
  }
  await openSettings();
  const select = (id,value) => page.locator('#'+id).selectOption(value);
  const calculate = page.getByRole('button',{name:'Calculate starting settings',exact:true});
  const output = page.locator('#recResult');
  const filler = 'E70C-6M H4 .045 in · FabCOR 86R';
  await select('industrialProcess','MCAW');
  await select('industrialMaterial','Carbon steel');
  await select('industrialThickness','3/8 in');
  await select('indWire',filler);
  await select('indGas','90% Ar / 10% CO2');
  await select('indPol','DCEP');
  await select('indPos','Flat');
  await calculate.click();
  await expect(output).toContainText('require 3/4 in CTWD');
  await select('indCTWD','3/4 in');
  await calculate.click();
  await expect(output).toContainText('Select Published table reference');
  await page.locator('#indTableUse').locator('..').locator('..').locator('summary').click();
  await select('indTableUse','reference');
  await page.locator('#indTableFlow').fill('45');
  await calculate.click();
  await expect(output.locator('tbody tr')).toHaveCount(5);
  const expected = [[240,200,24,6],[340,250,26,8.7],[420,300,28,11.2],[570,350,30,15.6],[725,400,33,19.8]];
  for (let i=0;i<expected.length;i++) {
    expect(await output.locator('tbody tr').nth(i).locator('td').allTextContents()).toEqual(expected[i].map(String));
  }
  await expect(output).toContainText('Transfer mode unknown');
  await expect(output).toContainText('one manufacturer publication');
  await expect(output).toContainText('no interpolation');
  await expect(output).toContainText('revision 261015');
  await expect(output.locator('a')).toHaveAttribute('href',/Fabcor86R.pdf#page=2$/);
  await expect(output.locator('input,button')).toHaveCount(0);
  // Stale results disappear immediately, including changes to new conditions.
  await page.locator('#indTableFlow').fill('34.9');
  await expect(output).toBeEmpty();
  await calculate.click();
  await expect(output.locator('table')).toHaveCount(0);
  for (const flow of ['','50.1']) {
    await page.locator('#indTableFlow').fill(flow); await calculate.click();
    await expect(output).toContainText('35–50 cfh');
    await expect(output.locator('table')).toHaveCount(0);
  }
  for (const flow of ['35','50','45']) {
    await page.locator('#indTableFlow').fill(flow); await calculate.click();
    await expect(output.locator('tbody tr')).toHaveCount(5);
  }
  for (const [id,invalid,valid] of [
    ['indTableUse','pulse','reference'],['indTableUse','short','reference'],['indTableUse','','reference'],
    ['indCTWD','1/2 in','3/4 in'],['indCTWD','','3/4 in'],
    ['indPos','Vertical uphill','Flat'],['indPos','Overhead','Flat'],
    ['indGas','75% Ar / 25% CO2','90% Ar / 10% CO2'],['indGas','85% Ar / 15% CO2','90% Ar / 10% CO2'],
    ['indPol','DCEN','DCEP']
  ]) {
    // Inject a gas option to exercise rejection even when normal filtering omits it.
    await page.evaluate(({id,invalid})=>{
      const el=document.getElementById(id);
      if(![...el.options].some(o=>o.value===invalid))el.add(new Option(invalid,invalid));
    },{id,invalid});
    await select(id,invalid); await calculate.click();
    await expect(output.locator('table')).toHaveCount(0);
    await select(id,valid);
  }
  await select('indPos','Horizontal'); await calculate.click();
  await expect(output.locator('tbody tr')).toHaveCount(5);
  await page.reload();
  await expect(page.locator('#indWire')).toHaveValue(filler);
  await expect(page.locator('#indCTWD')).toHaveValue('3/4 in');
  await expect(page.locator('#indTableFlow')).toHaveValue('45');
  await expect(page.locator('#indTableUse')).toHaveValue('reference');
  await expect(page.locator('#indPos')).toHaveValue('Horizontal');
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await openSettings(); await calculate.click();
  await expect(output.locator('tbody tr')).toHaveCount(5);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
});

test('malformed reviewed wire data stays unavailable in Welding Settings', async ({page}) => {
  await page.route('**/knowledge/settings.json', async route => {
    const response = await route.fetch();
    const doc = await response.json();
    const record = doc.records.find(r=>r.id==='hobart-fabcor86r-045-c10-paired-20261015');
    record.operatingPoints[0].voltageV = '24';
    await route.fulfill({response,json:doc});
  });
  await page.goto('/index.html');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  for (const [id,value] of [
    ['industrialProcess','MCAW'],['industrialMaterial','Carbon steel'],
    ['industrialThickness','3/8 in'],['indWire','E70C-6M H4 .045 in · FabCOR 86R'],
    ['indGas','90% Ar / 10% CO2'],['indPol','DCEP'],['indPos','Flat'],['indCTWD','3/4 in']
  ]) await page.locator('#'+id).selectOption(value);
  await page.locator('#indTableUse').locator('..').locator('..').locator('summary').click();
  await page.locator('#indTableUse').selectOption('reference');
  await page.locator('#indTableFlow').fill('45');
  await page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();
  await expect(page.locator('#recResult')).toContainText('record is unavailable');
  await expect(page.locator('#recResult table')).toHaveCount(0);
});

for (const mutation of ['pulse','missing-mode','field-value','missing-page','null-row']) {
  test('FabCOR calculator holds changed publication applicability: ' + mutation, async ({page}) => {
    const errors=[]; page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/knowledge/settings.json', async route => {
      const response=await route.fetch(); const doc=await response.json();
      const r=doc.records.find(r=>r.id==='hobart-fabcor86r-045-c10-paired-20261015');
      if(mutation==='pulse') r.transferMode='pulsed spray';
      if(mutation==='missing-mode') delete r.transferMode;
      if(mutation==='field-value') r.operatingPoints[0].valueType='reported field observation';
      if(mutation==='missing-page') delete r.operatingPoints[0].sourcePage;
      if(mutation==='null-row') r.operatingPoints[0]=null;
      await route.fulfill({response,json:doc});
    });
    await page.goto('/index.html');
    await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
    await page.locator('#tabs [data-tab="welding"]').click();
    await page.locator('#weldSettingsCard').evaluate(c=>c.open=true);
    for(const [id,value] of [['industrialProcess','MCAW'],['industrialMaterial','Carbon steel'],
      ['industrialThickness','3/8 in'],['indWire','E70C-6M H4 .045 in · FabCOR 86R'],
      ['indGas','90% Ar / 10% CO2'],['indPol','DCEP'],['indPos','Flat'],['indCTWD','3/4 in']])
      await page.locator('#'+id).selectOption(value);
    await page.locator('#indTableUse').evaluate(el=>el.closest('details').open=true);
    await page.locator('#indTableUse').selectOption('reference');
    await page.locator('#indTableFlow').fill('45');
    await page.getByRole('button',{name:'Calculate starting settings',exact:true}).click();
    await expect(page.locator('#recResult')).toContainText('record is unavailable');
    await expect(page.locator('#recResult table')).toHaveCount(0);
    expect(errors).toEqual([]);
    await expect(page.locator('#indWire')).toHaveValue('E70C-6M H4 .045 in · FabCOR 86R');
    await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  });
}

test('Fleetweld diameter aliases stay exact offline and preserve saved settings', async ({page,context}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  const notes=[{text:'Prior electrode field note'}];
  await page.evaluate(value=>localStorage.setItem('notes',JSON.stringify(value)),notes);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true); await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  await page.locator('#industrialThickness').selectOption('3/8 in');
  await page.locator('#browseConsumables').click();
  const query=page.locator('#consumableQuery');
  const cards=page.locator('#consumableResults details:visible');
  for(const size of ['1/8','.125','0.125in','1/8in','1/8 in','3.2 mm','3.2mm']) {
    await query.fill('6010 5P+ '+size+' DCEP SMAW'); await expect(cards).toHaveCount(1);
    await expect(cards.locator('summary')).toContainText('1/8 in');
  }
  await cards.locator('summary').click();
  await expect(cards).toContainText('Calculated average 68.33–131.67 A');
  await expect(cards).toContainText('3 publications');
  await expect(cards.locator('section').first().locator('a')).toHaveCount(3);
  for(const [size,title] of [['2.4mm','3/32'],['4mm','5/32'],['4.8mm','3/16']]) {
    await query.fill('5P+ '+size+' DCEP');await expect(cards).toHaveCount(1);
    await expect(cards.locator('summary')).toContainText(title);
  }
  for(const bad of ['.125mm','3.2in','1/8mm','2.5mm','5.0mm','0.126in','9/64','1/8 AC','3/16 DCEN',
    '1/8in mm','3.2mm in','.125in mm','6010mm','6010 mm']) {
    await query.fill('5P+ '+bad);await expect(cards).toHaveCount(0);
  }
  await query.fill('5P+ 3.2mm DCEN'); await expect(cards).toHaveCount(1);
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  await page.reload();
  await expect(page.locator('#industrialThickness')).toHaveValue('3/8 in');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(notes);
});
