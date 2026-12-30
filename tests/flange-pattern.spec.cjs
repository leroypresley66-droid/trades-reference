const { test, expect } = require('@playwright/test');

test('offline NPS 4 flange guide separates bolt circle, clocking and stud selection', async ({page, context, isMobile}) => {
  if (isMobile) await page.setViewportSize({width:360, height:800});
  const saved = {
    notes: [{date:'2026-12-29', type:'Pipefitting', text:'Retain layout'}],
    jobFolders: [{id:'prior', name:'B-12', entries:[]}]
  };
  await page.goto('/index.html');
  await page.evaluate(data => {
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, JSON.stringify(value));
  }, saved);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldSearch').fill('bolt circle');
  await page.locator('#fieldMatches').getByRole('button', {name:/^Flange stud/}).click();
  const chart = page.locator('#flangeChartResult');
  const before = await chart.textContent();
  const guide = page.locator('#flangePatternGuide');
  await guide.locator(':scope > summary').click();
  await expect(guide).toContainText('Training only');
  await expect(guide).toContainText('An adjacent pair gives a shorter chord');
  await expect(guide.locator('tbody tr').first().locator('th,td')).toHaveText(['150','9.00','0.75','7.50']);
  await expect(guide.locator('tbody tr').last().locator('th,td')).toHaveText(['300','10.00','0.88','7.88']);
  for (const [circle,hole] of [[750,75],[788,88]]) {
    const inches = n => (n/100).toFixed(2);
    await expect(guide).toContainText('('+inches(circle+hole)+' + '+inches(circle-hole)+') ÷ 2 = '+inches(circle));
  }
  await expect(guide).toContainText('7 7/8 in (7.875 in)');
  await guide.getByText(/Check clocking/).click();
  await expect(guide.getByRole('img')).toHaveCount(2);
  await expect(guide).toContainText('22.5° on either side');
  await expect(guide).toContainText('End A, End B');
  await expect(guide).toContainText('Neither hole diameter nor BCD is given');
  await expect(guide).toContainText('cannot establish rating, fit, stud size or drilling approval');
  const links = await guide.getByRole('link').evaluateAll(els => els.map(a => a.href));
  expect(links).toEqual([
    "https://mazzei.net/wp-content/uploads/2009/04/Perf-Curves-Drawings_Flash-Reactor_FRF01522A_SECURED.pdf#page=1",
    "https://texasflange.com/wp-content/uploads/2025/08/ANSI-B16_5-150-1_TexasFlange.pdf#page=1",
    "https://texasflange.com/wp-content/uploads/2019/05/ANSI-B16-300-1.pdf#page=1",
    "https://catalog.coastalflange.com/Asset/150-WN.pdf#page=1",
    "https://catalog.coastalflange.com/Asset/300-WN.pdf#page=1"
  ]);
  expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth+1)).toBe(true);
  expect(await chart.textContent()).toBe(before);
  const training = await guide.textContent();
  await page.locator('#flangeClass').selectOption('600');
  await expect(chart).not.toHaveText(before);
  await expect(guide).toContainText('Class 600 is outside its scope');
  expect(await guide.textContent()).toBe(training);
  await expect(guide.locator('input,select,button')).toHaveCount(0);
  for (const [key, value] of Object.entries(saved)) {
    expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)).toEqual(value);
  }
});
