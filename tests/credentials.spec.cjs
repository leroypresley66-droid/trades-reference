const {test,expect} = require('@playwright/test');
const fs = require('node:fs/promises');

async function fixture(page, color) {
  const png = await page.evaluate(color => {
    const canvas = document.createElement('canvas');
    canvas.width = 80; canvas.height = 45;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0,0,80,45);
    return canvas.toDataURL('image/png').split(',')[1];
  },color);
  return {name:'sample.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
}
async function addCard(page,name,front,back) {
  await page.getByRole('button',{name:'Add credential',exact:true}).click();
  await page.getByLabel('Credential name').fill(name);
  await page.getByLabel('Expiration date (optional)').fill('2028-12-31');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Take photo for front'}).click();
  const camera = await picker;
  expect(await camera.element().getAttribute('capture')).toBe('environment');
  await camera.setFiles(front);
  if (back) {
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button',{name:'Choose photo for back'}).click();
    const gallery = await picker;
    expect(await gallery.element().getAttribute('capture')).toBeNull();
    await gallery.setFiles(back);
  }
  await page.getByRole('button',{name:'Save credential'}).click();
  await expect(page.locator('#credentialEditor')).toBeHidden();
  await expect(page.locator('#credentialList')).toContainText(name);
}
async function download(page) {
  const event = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export backup',exact:true}).click();
  return JSON.parse(await fs.readFile(await (await event).path(),'utf8'));
}
async function restore(page,data) {
  await page.locator('#notes input[type=file]').setInputFiles({
    name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
  });
  await expect(page.locator('#notes input[type=file]')).toHaveValue('');
}

test('front and back, pinned order and full-screen viewing survive offline restart from both entry points', async ({page,context}) => {
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const red = await fixture(page,'red'), blue = await fixture(page,'blue');
  await context.setOffline(true);
  await page.getByRole('button',{name:'Licenses & Certifications'}).click();
  await addCard(page,'Alpha license',red);
  await addCard(page,'Welder cert',red,blue);
  await page.getByRole('button',{name:'Pin Welder cert'}).click();
  await expect(page.locator('.credOpen').first()).toContainText('Welder cert');
  await page.reload();
  await page.locator('#fieldNav [data-screen=notes]').click();
  await page.getByRole('button',{name:'Licenses & Certifications'}).click();
  await expect(page.locator('.credOpen').first()).toContainText('Welder cert');
  await page.locator('.credOpen').first().click();
  const image = page.locator('#credentialImage');
  async function pixel() {
    return image.evaluate(async img => {
      await img.decode();
      const c = document.createElement('canvas'), ctx = c.getContext('2d');
      ctx.drawImage(img,0,0); return Array.from(ctx.getImageData(2,2,1,1).data).slice(0,3);
    });
  }
  expect((await pixel())[0]).toBeGreaterThan(240);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  expect((await pixel())[2]).toBeGreaterThan(240);
  await page.getByRole('button',{name:'Zoom in'}).click();
  await expect(page.getByRole('button',{name:'Fit to screen'})).toBeVisible();
  await page.locator('#credentialViewer [data-close]').click();
  await page.getByRole('button',{name:'Unpin Welder cert'}).click();
  await expect(page.locator('.credOpen').first()).toContainText('Alpha license');
});

test('backup excludes all credential data by default and opted-in photos round-trip',async({page})=>{
  await page.goto('/index.html');
  const red = await fixture(page,'red'), blue = await fixture(page,'blue');
  const external = [];
  page.on('request',request => { if (request.method() !== 'GET' || (request.url().startsWith('http') && new URL(request.url()).origin !== new URL(page.url()).origin)) external.push(request.url()); });
  await page.getByRole('button',{name:'Licenses & Certifications'}).click();
  await addCard(page,'Example credential',red,blue);
  await page.getByRole('button',{name:'Pin Example credential'}).click();
  await expect(page.getByRole('button',{name:'Unpin Example credential'})).toBeVisible();
  await page.locator('#credentialWallet [data-close]').click();
  await page.locator('#fieldNav [data-screen=notes]').click();
  const plain = await download(page);
  expect(plain).not.toHaveProperty('credentials');
  expect(JSON.stringify(plain)).not.toMatch(/Example credential|data:image/);
  await page.getByLabel('Include credentials and photos in this backup').check();
  const included = await download(page);
  expect(included.credentials[0]).toMatchObject({name:'Example credential',pinned:true,expiry:'2028-12-31'});
  for (const side of ['front','back']) expect(included.credentials[0][side]).toMatch(/^data:image\/jpeg;base64,/);
  expect(await download(page)).toEqual(plain);
  page.on('dialog', dialog => dialog.accept());
  await restore(page,plain);
  await page.getByRole('button',{name:'Licenses & Certifications'}).click();
  await page.locator('.credOpen').click();
  await page.getByRole('button',{name:'Delete credential',exact:true}).click();
  await expect(page.locator('.credOpen')).toHaveCount(0);
  await page.locator('#credentialWallet [data-close]').click();
  await restore(page,included);
  await page.getByLabel('Include credentials and photos in this backup').check();
  expect((await download(page)).credentials).toEqual(included.credentials);
  const invalid = JSON.parse(JSON.stringify(included));
  invalid.credentials[0].back='https://example.invalid/photo.jpg';
  invalid.notes=[{type:'example',text:'invalid restore',date:'test'}];
  await restore(page,invalid);
  expect(await download(page)).toEqual(plain);
  const failed = await page.evaluate(async data => {
    const cards = await credentialWallet.importCards(data.credentials);
    cards[0].name = 'Uncommitted replacement';
    const before = localStorage.getItem('notes');
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (key === 'procedures') throw Error('Simulated quota exceeded');
      return setItem.call(this,key,value);
    };
    try {
      await credentialWallet.restoreWithRecords(cards,[['notes','[]'],['procedures','[]']]);
    } catch (error) {
      return {message:error.message,recordsIntact:localStorage.getItem('notes') === before};
    } finally { Storage.prototype.setItem = setItem; }
  }, included);
  expect(failed.recordsIntact).toBe(true);
  expect(failed.message).toContain('Simulated quota exceeded');
  await page.getByLabel('Include credentials and photos in this backup').check();
  expect((await download(page)).credentials).toEqual(included.credentials);
  expect(external).toEqual([]);
});
