const {test, expect} = require('@playwright/test');

test('offline wire search and interpolation preserve the settings form', async ({page, context}) => {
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
  await expect(query).toBeFocused();
  await expect(page.locator('#consumableCount')).toContainText('20 matching charts');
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
  await expect(result.locator('tbody tr')).toHaveCount(4);
  await expect(result.locator('a')).toHaveAttribute('href', /10c7170642a84b5daf9dbefb844754c0/);
  await expect(page.locator('#consumableIndex')).toBeInViewport();
});

test('SMAW ranges match product, material, diameter, gas, polarity and position', async ({page}) => {
  await page.goto('/index.html');
  await expect(page.locator('#consumableCount')).toContainText('20 matching charts');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#weldSettingsCard > summary').click();
  const select = (id, value) => page.locator('#' + id).selectOption(value);
  const calculate = page.getByRole('button', {name:'Calculate starting settings', exact:true});
  const output = page.locator('#recResult');
  await select('industrialProcess', 'SMAW');
  await select('industrialThickness', '3/8 in');
  await select('indPos', 'Flat');
  for (const [material, grade] of [['304','308'], ['316','316']]) {
    await select('industrialMaterial', 'Stainless steel ' + material + '/' + material + 'L');
    for (const polarity of ['AC','DCEP']) {
      for (const [size, amps] of [['3/32','40–70'],['1/8','60–100'],['5/32','90–140'],['3/16','120–185']]) {
        await select('indWire', 'E' + grade + 'L-16 ' + size + ' in');
        await select('indGas', 'None');
        await select('indPol', polarity);
        await calculate.click();
        await expect(output).toContainText('Tech-Rod ' + grade + '/');
        await expect(output).toContainText(amps + ' A · ' + polarity);
      }
    }
  }
  await page.reload();
  await expect(page.locator('#consumableCount')).toContainText('20 matching charts');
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
