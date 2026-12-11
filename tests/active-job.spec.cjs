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
async function component(page,item,head){
  const row=page.locator('#headRows fieldset').first();
  await page.locator('#headFlow').fill('20');
  await row.locator('[name=item]').fill(item);
  await row.locator('select').selectOption('ft');
  await row.locator('[name=drop]').fill(head);
  await row.locator('[name=rating]').fill('20');
  await row.locator('[name=source]').fill('Component curve');
}
async function saveCircuit(page,name) {
  const card=page.locator('#headCard');
  await card.getByRole('button',{name:'Calculate total head'}).click();
  await card.getByRole('button',{name:'Save to '+name,exact:true}).click();
  await expect(card.getByRole('status')).toHaveText('Saved to '+name+'.');
}
test('Home keeps unfinished circuits and independent saved copies in the selected job offline',async({page,context})=>{
  await offline(page,context);
  await create(page,'Chiller');
  await expect(page.locator('#homeResumeCircuit')).toBeDisabled();
  await page.locator('#homeBlankCircuit').click();
  await component(page,'Evaporator','8');
  await saveCircuit(page,'Chiller');
  const [original]=await folders(page);
  await home(page);await page.locator('#homeBlankCircuit').click();
  await expect(page.locator('#headFlow')).toHaveValue('');
  await component(page,'Distribution coil','3');
  await home(page);await create(page,'Boiler');
  await expect(page.locator('#homeResumeCircuit')).toBeDisabled();
  await page.locator('#homeBlankCircuit').click();
  await component(page,'Boiler coil','5');
  await saveCircuit(page,'Boiler');
  await page.reload();
  await expect(page.locator('#homeJob option:checked')).toHaveText('Boiler');
  await page.locator('#homeJob').selectOption({label:'Chiller'});
  await expect(page.locator('#homeCircuit option:checked')).toHaveText('Unfinished worksheet');
  await page.locator('#homeResumeCircuit').click();
  await expect(page.locator('#headRows [name=item]')).toHaveValue('Distribution coil');
  await saveCircuit(page,'Chiller');
  await home(page);await page.locator('#homeCircuit').selectOption({index:1});
  await page.locator('#homeResumeCircuit').click();
  await expect(page.locator('#headRows [name=item]')).toHaveValue('Evaporator');
  const [chiller,boiler]=await folders(page);
  expect(chiller.entries).toHaveLength(2);expect(chiller.entries[0]).toEqual(original.entries[0]);
  expect(boiler.entries).toHaveLength(1);expect(boiler.entries[0].result).toContain('5 ft of head');
});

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

test('switching active job in another tab keeps an open worksheet bound to its original folder',async({page,context})=>{
  await offline(page,context);
  await create(page,'Shop');await create(page,'Site');
  await page.locator('#homeJob').selectOption({label:'Shop'});
  await page.locator('#homeBlankCircuit').click();
  await component(page,'Shop coil','4');
  const other=await context.newPage();
  await other.goto('index.html');
  await other.locator('#homeJob').selectOption({label:'Site'});
  await expect(page.locator('#homeJob option:checked')).toHaveText('Site');
  await saveCircuit(page,'Shop');
  const [shop,site]=await folders(page);
  expect(shop.entries).toHaveLength(1);expect(site.entries).toHaveLength(0);
});
