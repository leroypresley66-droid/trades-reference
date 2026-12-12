const {test,expect} = require('@playwright/test');

test('boiler boundary evidence stays job-scoped and unresolved offline', async ({page,context}) => {
  await page.goto('index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.locator('#fieldNav [data-screen=dashboard]').click();
  await page.locator('#homeJobNew').click();
  await page.locator('#jobName').fill('Boiler room');
  await page.locator('#jobSubmit').click();
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
  const guide = page.locator('#jobCodeGuide');
  await expect(guide).toHaveJSProperty('open', false);
  await guide.locator(':scope > summary').click();
  const fill = (field,value) => guide.locator('[name='+field+']').fill(value);
  const status = guide.locator('#jobCodeStatus');
  const save = guide.getByRole('button',{name:'Save review offline'});
  await expect(guide.locator('#jobCodeFolder option:checked')).toHaveText('Boiler room');
  await fill('scope','B-01 · main steam');
  await fill('contract','Section I 2023 · B31.1 2022');
  await fill('reports','Boiler data report M-101 · executed P-4A 17');
  await expect(status).toHaveText('Boundary unresolved');
  await expect(guide.locator('#jobCodeMissing')).toContainText('Approved drawing and revision');
  await save.click();
  await expect(guide.locator('#jobCodeFeedback')).toHaveText('Saved to Boiler room.');

  await page.reload();
  await page.locator('#fieldNav [data-screen=notes]').click();
  await page.locator('#jobFolders summary').filter({hasText:'Boiler room'}).click();
  await page.getByRole('button',{name:'Open boiler boundary review'}).click();
  await expect(guide).toHaveJSProperty('open', true);
  await expect(guide.locator('[name=contract]')).toHaveValue('Section I 2023 · B31.1 2022');
  await expect(guide.locator('[name=adopted]')).toHaveValue('');
  await fill('jurisdiction','Training case · see rule log J-01');
  await fill('adopted','Training case · Section I 2021 · B31.1 2020');
  await fill('drawing','Steam isometric MS-01 Rev C');
  await fill('limit','Review V-17 and joint W-5');
  await fill('conflicts','W-5 tag differs from Rev C');
  await expect(status).toHaveText('Boundary unresolved');
  await expect(guide.locator('#jobCodeMissing')).toHaveText('Resolve recorded conflicts or open questions');
  await fill('conflicts','');
  await expect(status).toHaveText('Evidence entered · boundary pending responsible-party confirmation');
  await save.click();
  await expect(guide.locator('#jobCodeFeedback')).toHaveText('Saved to Boiler room.');

  const evidence=await page.evaluate(() => readJobFolders()[0].entries.map(entry=>entry.codeGuide));
  expect(evidence).toHaveLength(1);
  expect(evidence[0].evidence.drawing).toBe('Steam isometric MS-01 Rev C');
  expect(evidence[0].evidence.adopted).not.toBe(evidence[0].evidence.contract);
  expect(errors).toEqual([]);
});
