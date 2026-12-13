const { test, expect } = require('@playwright/test');

const cases = [
  ['General weight (lb)', [1000], 1000, 'kg', 0.45359237],
  ['Any metal pipe (lb/ft)', [4, 0.25], 12 * Math.PI * (4 ** 2 - 3.5 ** 2) / 4, 'kg/m', 0.45359237 / 0.3048],
  ['Plate weight (lb)', [50, 40, '1/2'], 1000, 'kg', 0.45359237],
  ['Material plate (lb/ft²)', ['1/2'], 72, 'kg/m²', 0.45359237 / 0.3048 ** 2],
  ['Angle iron (lb/ft)', [4, 3, 0.25], 12 * (4 * 0.25 + 3 * 0.25 - 0.25 ** 2), 'kg/m', 0.45359237 / 0.3048],
  ['I / H beam (lb/ft)', [4, 0.5, 8, 0.25], 12 * (4 + 7 * 0.25), 'kg/m', 0.45359237 / 0.3048],
  ['Rectangular tube (lb/ft)', [4, 6, 0.25], 12 * (4 * 6 - 3.5 * 5.5), 'kg/m', 0.45359237 / 0.3048],
  ['Material pipe full of water (lb/ft)', [4, 0.25], 12 * Math.PI * (4 ** 2 - 3.5 ** 2) / 4, 'kg/m', 0.45359237 / 0.3048, Math.PI * 3.5 ** 2 / 4 * 12 * 62.4 / 1728],
];

test('all material weight results stay cleared after input changes and unit switches offline', async ({ page, context }) => {
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="formulas"]').click();
  for (const [title, dimensions, volume, metric, factor, water = 0] of cases) {
    await test.step(title, async () => {
      const card = page.locator('#formulas .formulaEntry').filter({ has: page.getByText(title, { exact: true }) });
      const group = card.locator('xpath=..');
      if (!await group.evaluate(node => node.open)) await group.locator(':scope > summary').click();
      await card.locator(':scope > summary').click();

      const material = card.locator('select').first();
      const outputUnit = card.locator('form select').last();
      const out = card.locator('form .result');
      const calculate = card.getByRole('button', { name: 'Calculate', exact: true });
      const inputs = card.locator('form input');
      for (const [i, value] of dimensions.entries()) await inputs.nth(i).fill(String(value));

      for (const [label, density] of [
        ['Aluminum 6061 — 0.0975 lb/in³', 0.0975],
        ['Carbon steel (field convention) — 0.283 lb/in³', 0.283],
        ['Custom measured / supplier density', 0.15],
        ['Aluminum 6061 — 0.0975 lb/in³', 0.0975],
      ]) {
        await material.selectOption({ label });
        if (label.startsWith('Custom')) await inputs.last().fill(String(density));
        await expect(out).toBeEmpty();
        await outputUnit.selectOption(await outputUnit.locator('option').first().getAttribute('value'));
        await outputUnit.selectOption(metric);
        await expect(out).toBeEmpty();
        await calculate.click();
        expect(parseFloat((await out.innerText()).replaceAll(',', ''))).toBeCloseTo((volume * density + water) * factor, 4);
      }
    });
  }
});
