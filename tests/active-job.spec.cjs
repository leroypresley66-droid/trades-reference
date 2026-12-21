const {test,expect}=require('@playwright/test');

const home=page=>page.locator('#fieldNav [data-screen="dashboard"]').click();
async function create(page,name){
  await page.locator('#homeJobNew').click();
  await page.locator('#jobName').fill(name);
  await page.locator('#jobSubmit').click();
  await expect(page.locator('#jobDialog')).toBeHidden();
  await expect(page.locator('#homeJob option:checked')).toHaveText(name);
}
async function offline(page,context){
  await page.goto('index.html');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
}
async function folders(page){return page.evaluate(()=>JSON.parse(localStorage.getItem('jobFolders')));}
test('Home creates and continues the selected weld log in its own job offline',async({page,context})=>{
  await offline(page,context);await create(page,'Header');
  const form=page.locator('#rotaryLogForm');
  await page.locator('#homeNextPass').click();
  await page.locator('#logWeld').fill('J1');
  await form.locator('[name=stage]').selectOption('Cap');
  await form.locator('[name=diameter]').fill('14');
  await form.locator('[name=turns]').fill('2');
  await form.locator('[name=passTime]').fill('14:05.97');
  await page.locator('#logSave').click();await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 3');
  await home(page);await create(page,'Pump');
  await page.locator('#homeNextPass').click();await expect(page.locator('#logWeld')).toHaveValue('');
  await page.locator('#logWeld').fill('P1');await form.locator('[name=stage]').selectOption('Root');
  await page.locator('#logSave').click();await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 2');
  await page.reload();await page.locator('#homeJob').selectOption({label:'Header'});
  await page.locator('#homeNextPass').click();await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 3');
  await expect(page.locator('#rotaryPassList')).toContainText('6.24 in/min');
  await form.locator('[name=stage]').selectOption('Repair');
  await page.locator('#logSave').click();await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 4');
  await home(page);await page.locator('#homeLog').selectOption('new');await page.locator('#homeNextPass').click();
  await page.locator('#logWeld').fill('J2');await form.locator('[name=stage]').selectOption('Root');await page.locator('#logSave').click();
  await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 2');
  await home(page);await expect(page.locator('#homeLog option:checked')).toHaveText('J2');
  await page.locator('#homeLog').selectOption({label:'J1'});await page.locator('#homeNextPass').click();
  await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 4');
  const [header,pump]=await folders(page);
  expect(header.entries.map(e=>e.passLog.weld)).toEqual(['J1','J2']);expect(pump.entries[0].passLog.passes).toHaveLength(1);
});

test('an older mixed folder keeps its weld log independent of retired worksheets offline',async({page,context})=>{
  const task={card:'headCard',values:{headFlow:'20',headDensity:''},rows:[]};
  const snapshot={title:'Hydronic circuit head worksheet',inputs:'20 GPM',result:'8 ft',date:'2026-12-14',task};
  const prior=[{id:'j1',name:'Header',entries:[snapshot]}];
  await page.addInitScript(({prior,task})=>{
    if(localStorage.getItem('jobFolders'))return;
    localStorage.setItem('jobFolders',JSON.stringify(prior));
    localStorage.setItem('tradesLastTaskV1',JSON.stringify(task));
    localStorage.setItem('tradesActiveJob','j1');
  },{prior,task});
  await offline(page,context);
  await expect(page.locator('#homeResumeCircuit,#homeBlankCircuit,#homeCircuit,#headCard')).toHaveCount(0);
  await expect(page.locator('#resumePanel')).toBeHidden();
  await expect(page.locator('#homeJob option:checked')).toHaveText('Header');
  await page.locator('#fieldNav [data-screen=notes]').click();
  await page.locator('#jobFolders summary').click();
  await expect(page.locator('#jobFolders button')).toHaveCount(0);
  await home(page);
  await page.locator('#homeNextPass').click();
  await page.locator('#logWeld').fill('J1');
  const form=page.locator('#rotaryLogForm');
  await form.locator('[name=stage]').selectOption('Root');
  await form.locator('[name=diameter]').fill('14');
  await form.locator('[name=turns]').fill('1');
  await form.locator('[name=passTime]').fill('3:00');
  await page.locator('#logSave').click();
  await expect(page.locator('#rotaryNextPass')).toHaveText('Pass 2');
  const [header]=await folders(page);
  expect(header.entries[0]).toEqual(snapshot);
  expect(header.entries[1].passLog.weld).toBe('J1');
});
