const {test,expect}=require('@playwright/test');
const {measuredArcEnergy}=require('../arc-energy.js');
const training={basis:'mean',source:'Training instrument A',capture:'run-1',lengthCapture:'run-1',plane:'arc',power:5250,powerUnit:'W',seconds:1,length:.2,lengthUnit:'in'};
test('single interval measured arc energy exact arithmetic and reject unsupported evidence',()=>{
  const run=x=>measuredArcEnergy({...training,...x});
  for(const x of [{},{power:5.25,powerUnit:'kW'},{length:5.08,lengthUnit:'mm'},{basis:'total',energy:5250,energyUnit:'J'},{basis:'total',energy:5.25,energyUnit:'kJ'}]){
    expect(run(x).perIn).toBeCloseTo(26.25,10);
    expect(run(x).perMm).toBeCloseTo(26.25/25.4,10);
  }
  expect(run({plane:'calibrated'}).plane).toContain('estimated');
  for(const x of [{basis:'unknown'},{plane:''},{plane:'terminal'},{source:''},{capture:''},{lengthCapture:'another run'},{power:0},{power:-1},{seconds:0},{length:0},{lengthUnit:'ft'},{powerUnit:'MW'},{basis:'total',energy:0,energyUnit:'J'},{power:Infinity}]){
    expect(run(x).ok).toBe(false);
  }
  expect(run({lengthCapture:'another run'}).message).toContain('Conflict');
  expect(run({plane:'terminal'}).message).toContain('not arc energy');
});
test('phone offline measured arc energy modes, provenance and conventional regression',async({page,context})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/index.html');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const saved=[{text:'Protected pre-existing field note'}];
  await page.evaluate(n=>localStorage.setItem('notes',JSON.stringify(n)),saved);
  await context.setOffline(true);
  await page.reload();
  await page.locator('#fieldNav [data-screen="toolDirectory"]').click();
  await page.locator('#tabs [data-tab="welding"]').click();
  await page.locator('#heatResult').evaluate(el=>el.closest('details').open=true);
  const set=(id,x)=>page.locator('#'+id).fill(String(x));
  const choose=(id,x)=>page.locator('#'+id).selectOption(x);
  const result=page.locator('#heatResult'),detail=page.locator('#arcEnergyDetail');
  const calc=()=>page.locator('button[onclick="heat()"]').click();
  await set('v',25);await set('a',200);await set('s',10);await set('e',.8);await calc();
  await expect(result).toHaveText('24.000');await expect(detail).toContainText('Efficiency-adjusted nominal');
  await choose('arcEnergyBasis','unknown');await calc();await expect(result).toContainText('Unknown');
  await choose('arcEnergyBasis','mean');await expect(result).toHaveText('—');await calc();await expect(result).toContainText('Unknown');
  await set('arcSource','Training instrument A');await set('arcCapture','run-1');await set('arcLengthCapture','run-2');
  await choose('arcPlane','arc');await set('arcPower',5250);await choose('arcPowerUnit','W');await set('arcSeconds',1);await set('arcLength',.2);
  await calc();await expect(result).toContainText('Conflict');
  await set('arcLengthCapture','run-1');await calc();await expect(result).toHaveText('26.250');await expect(detail).toContainText('1.033 kJ/mm');
  await choose('arcPlane','terminal');await expect(result).toHaveText('—');await calc();await expect(result).toContainText('not arc energy');
  await choose('arcPlane','calibrated');await calc();await expect(result).toHaveText('26.250');await expect(detail).toContainText('Calibrated estimated');
  await choose('arcPlane','');await calc();await expect(result).toContainText('Unknown');
  await choose('arcPlane','arc');await set('arcLength',5.08);await choose('arcLengthUnit','mm');await calc();
  await expect(result).toHaveText('26.250');
  await choose('arcEnergyBasis','total');await set('arcTotal',5250);await choose('arcTotalUnit','J');await calc();
  await expect(result).toHaveText('26.250');await expect(detail).toContainText('5250 J / 5.08 mm');
  await expect(detail).toContainText('interval run-1');
  await expect(detail).toContainText('no efficiency applied');
  await set('arcLength',0);await calc();await expect(result).toContainText('positive');
  await choose('arcEnergyBasis','nominal');await expect(page.locator('#v')).toHaveValue('25');await expect(page.locator('#e')).toHaveValue('0.8');await calc();
  await expect(result).toHaveText('24.000');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notes')))).toEqual(saved);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
