const {test, expect} = require('@playwright/test');

async function mechanical(page) {
  await page.goto('/index.html');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="mechanical"]').click();
}

test('required GPM to circuit head, offline save and editable job copy', async ({page, context}) => {
  await mechanical(page);
  await page.locator('#hydronicCard > summary').click();
  await page.locator('#hydDelta').fill('20');
  await page.locator('#hydLoad').fill('200000');
  await page.getByRole('button', {name:'Calculate required flow'}).click();
  await page.locator('#useHydFlow').click();
  await expect(page.locator('#headFlow')).toHaveValue('20');
  await page.locator('#hydLoad').fill('300000');
  await expect(page.locator('#useHydFlow')).toBeHidden();
  const row = page.locator('#headRows fieldset').first();
  for (const [name,value] of Object.entries({item:'Supply and return',length:'100',bore:'2',factor:'.02',source:'Field survey and friction chart'})) {
    await row.locator('[name="'+name+'"]').fill(value);
  }
  await page.locator('#headAdd').click();
  const coil = page.locator('#headRows fieldset').nth(1);
  await coil.locator('select').selectOption('psi');
  for (const [name,value] of Object.entries({item:'Coil',drop:'2',rating:'20',source:'Coil curve'})) {
    await coil.locator('[name="'+name+'"]').fill(value);
  }
  const calculate = page.getByRole('button',{name:'Calculate total head'});
  await calculate.click();
  await expect(page.locator('#headResult strong')).toHaveText('5.393359 ft of head at 20 US GPM');
  await expect(page.locator('#headResult tbody tr')).toHaveCount(2);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.locator('#headCard').getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Chilled-water loop');
  await page.locator('#jobSubmit').click();
  await expect(page.locator('#jobDialog')).toBeHidden();
  const entries = () => page.evaluate(() => JSON.parse(localStorage.getItem('jobFolders'))[0].entries);
  const original = (await entries())[0];
  await page.reload();
  await page.locator('#fieldNav [data-screen="notes"]').click();
  await page.locator('#jobFolders summary').click();
  await expect(page.locator('#jobFolders')).toContainText('5.393359 ft of head');
  await page.getByRole('button',{name:'Use as starting point'}).click();
  await expect(coil.locator('[name=source]')).toHaveValue('Coil curve');
  await expect(page.locator('#headResult')).toBeEmpty();
  await row.locator('[name=length]').fill('200');
  await calculate.click();
  await expect(page.locator('#headResult strong')).toHaveText('6.171334 ft of head at 20 US GPM');
  await page.getByRole('button',{name:'Save as new copy'}).click();
  await page.locator('#jobSubmit').click();
  await expect.poll(async () => (await entries()).length).toBe(2);
  expect((await entries())[0]).toEqual(original);
});

test('metric flow handoff, component units, missing data and stale ratings', async ({page}) => {
  await mechanical(page);
  await page.locator('#hydVelocityCard > summary').click();
  await page.locator('#hvUnits').selectOption('metric');
  await page.locator('#hvMode').selectOption('flow');
  await page.locator('#hvId').fill('50');
  await page.locator('#hvValue').fill('1');
  await page.locator('#hvCalculate').click();
  await page.locator('#useVelocityFlow').click();
  const flow = page.locator('#headFlow');
  expect(Number(await flow.inputValue())).toBeCloseTo(31.122, 1);
  await flow.fill('20');
  const row = page.locator('#headRows fieldset').first();
  const calculate = page.getByRole('button',{name:'Calculate total head'});
  const result = page.locator('#headResult');
  const save = page.locator('#headCard').getByRole('button',{name:'Save to job'});
  await row.locator('[name=item]').fill('Coil');
  await row.locator('[name=source]').fill('Curve A');
  await row.locator('select').selectOption('kPa');
  await row.locator('[name=drop]').fill('13.789514586336');
  await row.locator('[name=rating]').fill('20');
  await calculate.click();
  await expect(result).toContainText('Fluid density');
  await expect(save).toBeHidden();
  await page.locator('#headDensity').fill('62.4');
  await calculate.click();
  await expect(result.locator('strong')).toContainText('4.615385 ft');
  await flow.fill('30');
  await expect(save).toBeHidden();
  await calculate.click();
  await expect(result).toContainText('rated at 30');
  await row.locator('select').selectOption('pipeMetric');
  await expect(page.locator('#headDensity')).toBeHidden();
  await flow.fill('20');
  await row.locator('[name=length]').fill('30.48');
  await row.locator('[name=bore]').fill('50.8');
  await row.locator('[name=factor]').fill('0.02');
  await calculate.click();
  await expect(result.locator('strong')).toContainText('0.7779746 ft');
  await row.getByRole('button',{name:'Remove item'}).click();
  await calculate.click();
  await expect(result).toContainText('Add at least one');
  await expect(save).toBeHidden();
});

test('new blank worksheet saves an independent circuit to a second job offline', async ({page, context}) => {
  await mechanical(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.locator('#headCard > summary').click();

  const card = page.locator('#headCard');
  const row = card.locator('fieldset').first();
  const calculate = card.getByRole('button', {name:'Calculate total head'});
  const save = card.getByRole('button', {name:'Save to job', exact:true});
  const folders = page.locator('#jobFolders');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('jobFolders')));
  async function enterComponent(name, flow, unit, drop) {
    await page.locator('#headFlow').fill(flow);
    await row.locator('[name=item]').fill(name);
    await row.locator('select').selectOption(unit);
    await row.locator('[name=drop]').fill(drop);
    await row.locator('[name=rating]').fill(flow);
    await row.locator('[name=source]').fill(name + ' curve');
  }
  async function saveJob(name) {
    await save.click();
    await expect(page.locator('#jobSelect')).toHaveValue('');
    await page.locator('#jobName').fill(name);
    await page.locator('#jobSubmit').click();
    await expect(page.locator('#jobDialog')).toBeHidden();
  }
  await enterComponent('Boiler coil','20','psi','2');
  await page.locator('#headDensity').fill('62.4');
  await calculate.click();
  await saveJob('Boiler Room');
  const [original] = await saved();
  await page.locator('#fieldNav [data-screen="notes"]').click();
  await folders.getByText('Boiler Room (1)', {exact:true}).click();
  await folders.getByRole('button', {name:'Use as starting point'}).click();
  await calculate.click();
  await expect(card.getByRole('button', {name:'Save as new copy'})).toBeVisible();

  await card.getByRole('button', {name:'New blank worksheet'}).click();
  await expect(page.locator('#headFlow')).toBeFocused();
  await expect(page.locator('#headFlow')).toHaveValue('');
  await expect(page.locator('#headDensity')).toHaveValue('');
  await expect(card.locator('.jobCopyNote')).toBeHidden();
  await expect(card.locator('fieldset')).toHaveCount(1);
  await expect(row.locator('select')).toHaveValue('pipe');
  for (const field of await row.locator('input').all()) await expect(field).toHaveValue('');
  await expect(page.locator('#headResult')).toBeEmpty();
  await expect(save).toBeHidden();

  await page.reload();
  await page.locator('#resumeTask').click();
  await expect(page.locator('#headFlow')).toHaveValue('');
  await enterComponent('Chiller evaporator','40','ft','8');
  await calculate.click();
  await saveJob('Chiller Loop');
  await page.reload();
  await page.locator('#fieldNav [data-screen="notes"]').click();
  const [boiler, chiller] = await saved();
  expect(boiler).toEqual(original);
  expect(chiller.entries).toHaveLength(1);
  expect(chiller.id).not.toBe(boiler.id);
  for (const [name,total] of [['Boiler Room','4.615385 ft of head at 20 US GPM'],['Chiller Loop','8 ft of head at 40 US GPM']]) {
    const folder = folders.locator('details').filter({hasText:name});
    await folder.locator('summary').click();
    await expect(folder.locator('.jobSnapshot')).toContainText(total);
  }
});
