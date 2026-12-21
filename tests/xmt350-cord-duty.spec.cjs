const {test,expect}=require('@playwright/test');

async function openDuty(page,context){
  await page.goto('/index.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.evaluate(()=>localStorage.setItem('notes',JSON.stringify([{date:'2026-12-14',type:'Mechanical',text:'Retained prior field note'}])));
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#dutyCard > summary').click();
  await page.locator('#dutyMachine').selectOption('Miller XMT 350');
  await page.locator('#dutyMode').selectOption('amps');
  await page.locator('#dutyV').fill('32');
  await page.locator('#dutyA').fill('300');
}

test('XMT 350 supplied cord uses four minutes for both single-phase choices offline',async({page,context})=>{
  await openDuty(page,context);
  for(const supply of ['1low','1high']){
    await page.locator('#dutySupply').selectOption(supply);
    const result=page.locator('#dutyResult');
    await expect(result).toContainText('4 minutes welding, 6 minutes cooling per 10 minutes');
    await expect(result).toContainText('300 A / 32 V at 40% duty');
    await expect(result).toContainText('supplied 8 AWG cord');
    await expect(result).toContainText('OM-2247AH (2020-05)');
    await expect(result.locator('a').last()).toHaveAttribute('href',/o2247ah_mil.pdf#page=19$/);
  }
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual([{date:'2026-12-14',type:'Mechanical',text:'Retained prior field note'}]);
});

test('XMT 350 retains three-phase rating and rejects unsupported load and supply offline',async({page,context})=>{
  await openDuty(page,context);
  const out=page.locator('#dutyResult');
  await page.locator('#dutySupply').selectOption('3');
  await page.locator('#dutyV').fill('34');await page.locator('#dutyA').fill('350');
  await expect(out).toContainText('6 minutes welding, 4 minutes cooling');
  await expect(out).toContainText('Rating basis: 350 A / 34 V at 60% duty');
  await page.locator('#dutySupply').selectOption('1low');
  await page.locator('#dutyV').fill('32');await page.locator('#dutyA').fill('301');
  await expect(out).toContainText('No verified weld time');
  await expect(out).not.toContainText('Estimated weld time');
  await page.locator('#dutyA').fill('300');await page.locator('#dutyV').fill('32.01');
  await expect(out).toContainText('No verified weld time');
  await page.locator('#dutySupply').selectOption('3high');
  await expect(out).toContainText('No published rating on file');
  await expect(out).not.toContainText('Estimated weld time');
});

test('XMT 350 rotary handoff preserves measured inputs and supplied-cord duty offline',async({page,context})=>{
  await openDuty(page,context);
  await page.locator('#dutySupply').selectOption('1high');
  await page.locator('#dutyToPlan').click();
  await expect(page.locator('#planMachine')).toHaveValue('Miller XMT 350');
  await expect(page.locator('#planSupply')).toHaveValue('1high');
  await expect(page.locator('#planA')).toHaveValue('300');
  await expect(page.locator('#planV')).toHaveValue('32');
  await page.locator('#planToDuty').click();
  await expect(page.locator('#dutyA')).toHaveValue('300');
  await expect(page.locator('#dutyV')).toHaveValue('32');
  await expect(page.locator('#dutyResult')).toContainText('4 minutes welding, 6 minutes cooling');
});
