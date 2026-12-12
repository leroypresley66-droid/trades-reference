const {test, expect} = require('@playwright/test');

test('inch tape entries equal decimal inputs through pipe layout calculators', async ({page}) => {
  await page.goto('/index.html');
  const results = await page.evaluate(() => {
    const set = (id, value) => {
      const input = document.getElementById(id);
      input.value = value;
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
    };
    const cases = [
      ['yResult', {yAB:'120', yBC:'120'}, 'yOD', 'Axial setback'],
      ['threadResult', {threadFaceA:'1',threadFaceB:'1',threadEngA:'3/8',threadEngB:'3/8'}, 'threadDistance', 'Pipe cut length'],
      ['ordResult', {ordBranchOD:'4 1/2',ordPosition:'offset',ordOffset:'-1 1/8'}, 'ordHeaderOD', 'Calculated cutback'],
      ['fitResult', {fitA:'Custom',fitB:'Custom',fitTA:'1 1/4',fitTB:'1 1/4',fitGap:'1/8'}, 'fitDistance', 'Pipe cut length'],
      ['straightResult', {offsetAngle:'45'}, 'offsetRise', '17.501'],
      ['cutResult', {takeout1:'1/2',takeout2:'1/8'}, 'centerDist', '11.750'],
      ['circResult', {}, 'od', '38.877'],
      ['offsetResult', {roll:'3/8',angle:'45',rollA:'1 1/4',rollB:'1 1/4',rollGap:'1/8'}, 'rise', 'Straight pipe cut length'],
      ['miterResult', {miterRadius:'18 1/2'}, 'miterOD', 'Short-to-long rise'],
      ['offset45Result', {offset45Series:'measured',offset45A:'1 3/8',offset45B:'1 3/8',offset45Gap:'1/8'}, 'offset45Distance', 'Straight pipe cut length'],
      ['offsetLayoutResult', {layoutSize:'2',layoutRun:'24 1/2',layoutGap:'1/8'}, 'layoutRise', 'Straight pipe cut length'],
      ['trimElbowResult', {trimBasis:'measured',trimInside:'6 1/8',trimAngle:'45'}, 'trimOutside', 'Inside (throat)']
    ];
    return cases.map(([id,initial,measurement,expected]) => {
      Object.entries(initial).forEach(([id,value]) => set(id,value));
      const out = document.getElementById(id), card = out.closest('details.card');
      const action = [...card.querySelectorAll('button')].find(b => /Calculate|Generate ordinates/.test(b.textContent));
      function calculate(value) { set(measurement,value); action.click(); return out.textContent; }
      return {id,expected,decimal:calculate('12.375'),fraction:calculate('12 3/8')};
    });
  });
  for (const {id,expected,decimal,fraction} of results) {
    expect(decimal,id).toContain(expected);
    expect(fraction,id).toBe(decimal);
  }
});

test('tape measurements survive offline job reuse, unit changes and invalid input', async ({page,context}) => {
  await page.goto('/index.html');
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="pipe"]').click();
  await page.getByRole('link',{name:'45° offset cut length'}).click();
  const card = page.locator('#offset45Card'), tape = card.locator('#offset45Distance');
  const unit = card.locator('#offset45Unit'), result = card.locator('#offset45Result');
  const calculate = card.getByRole('button',{name:'Calculate cut length'});
  await card.locator('#offset45Series').selectOption('measured');
  await card.locator('#offset45A').fill('1-3/8');
  await card.locator('#offset45B').fill('1 3/8"');
  await card.locator('#offset45Gap').fill('1/8');
  await tape.fill('12 3/8');
  await expect(tape).toHaveAttribute('inputmode','text');
  await calculate.click();
  await expect(result).toContainText('14.501 in');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await card.getByRole('button',{name:'Save to job'}).click();
  await page.locator('#jobName').fill('Tape measurements');
  await page.locator('#jobSubmit').click();
  await expect(page.locator('#jobDialog')).toBeHidden();
  await page.reload();
  await page.locator('#fieldNav [data-screen="notes"]').click();
  await page.locator('#jobFolders summary').click();
  await page.getByRole('button',{name:'Use as starting point'}).click();
  await expect(tape).toHaveValue('12 3/8');
  await calculate.click();
  await expect(result).toContainText('14.501 in');
  await unit.selectOption('mm');
  await expect(tape).toHaveValue('314.325');
  await expect(tape).toHaveAttribute('inputmode','decimal');
  await tape.fill('12 3/8');
  await calculate.click();
  await expect(result.locator('table')).toHaveCount(0);
  await unit.selectOption('in');
  await expect(tape).toHaveValue('');
  for (const bad of ['12 3/0','12 3/8/2','12x','12 3/8 ft']) {
    await tape.fill(bad);
    await calculate.click();
    await expect(result.locator('table')).toHaveCount(0);
    await expect(card.getByRole('button',{name:'Save as new copy'})).toBeHidden();
  }
});
