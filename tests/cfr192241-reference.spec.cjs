const {test,expect}=require('@playwright/test');
const id='cfr192241-weld-inspection';
const record=require('../knowledge/codes.json').records.find(r=>r.id===id);
const sources=[
  record.sourceUrl,
  'https://www.govinfo.gov/content/pkg/CFR-2025-title49-vol3/xhtml/CFR-2025-title49-vol3-sec192-241.html',
  'https://www.ecfr.gov/current/title-49/subtitle-B/chapter-I/subchapter-D/part-192/subpart-A/section-192.7',
  'https://www.ecfr.gov/current/title-49/subtitle-B/chapter-I/subchapter-D/part-192/subpart-E/section-192.243'
];
async function codes(page){
  await page.locator('#fieldNav [data-screen=toolDirectory]').click();
  await page.locator('#tabs [data-tab=codes]').click();
}
async function verifyGuide(guide){
  await expect(guide.locator('ol li')).toHaveCount(5);
  for(const phrase of [
    'not a weld acceptance decision','NDT waiver','hold for responsible review',
    'outside Part 192','nominal pipe size (not measured outside diameter)',
    'at or above 20% SMYS','Below 20% does not by itself authorize omission',
    'Both exception routes require qualified visual inspection and approval',
    'strictly below 6 in (152 mm as printed)','strictly below 40% SMYS AND',
    'NPS 6 at 40% SMYS with visual approval and few welds meets neither exception',
    'Without documented qualified visual approval, neither exception is supported',
    'Appendix A cannot be used to accept cracks','no defect limits',
    'edition 21 (Sept 2013), Errata 1–5 and Addenda 1 and 2',
    'Full incorporated API 1104 text and project basis have not been verified',
    'no automated selection, acceptance or waiver','pp. 476–477'
  ]) await expect(guide).toContainText(phrase);
  await expect(guide.locator('input,form,button,trades-pdf-reader,.code-reader,.code-full-pdf')).toHaveCount(0);
  expect(await guide.locator('a').evaluateAll(a=>a.map(x=>x.href))).toEqual(sources);
}
test('Part 192 inspection reference is searchable offline and rejects scope, exception and qualification inference',async({page,context})=>{
  expect(record.section).toBe('192.241(a)-(c)');
  expect(record.status).toBe('pending');
  expect(record.limitations).toContain('No automated acceptance or NDT waiver');
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await codes(page);
  const browse=page.locator('#codeLibraryBrowse');
  await browse.locator('.codeCategory').filter({has:page.locator('.codeLibraryGroup > summary').filter({hasText:/^U.S. pipeline regulations$/})}).locator(':scope > summary').click();
  await browse.locator('.codeLibraryGroup > summary').filter({hasText:/^U.S. pipeline regulations$/}).click();
  const guide=browse.locator('[data-record="'+id+'"]');
  await guide.locator('summary').click();
  await verifyGuide(guide);
  const search=page.locator('#codeLibrarySearch');
  for(const q of ['192.241 weld inspection','Part 192 NDT SMYS','192.241 Appendix A cracks']){
    await search.fill(q);
    const result=page.locator('#codeSearchResults [data-record="'+id+'"]');
    await expect(result).toHaveCount(1);
    await expect(result).toHaveJSProperty('open',true);
    await verifyGuide(result);
    await expect(result.locator('..').locator('trades-pdf-reader,.code-reader')).toHaveCount(0);
  }
  for(const q of ['195.214 hazardous liquid','192.241 2030','B31.3 2020','192.241 automatic waiver']){
    await search.fill(q);
    await expect(page.locator('#codeSearchResults [data-record="'+id+'"]')).toHaveCount(0);
  }
  await page.reload();
  await codes(page);
  await search.fill('192.241 weld inspection');
  await expect(page.locator('#codeSearchResults [data-record="'+id+'"]')).toBeVisible();
});
test('inspection guide leaves annual reader, locally saved PDF and prior record restore independent',async({page,context})=>{
  await page.goto('/index.html');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await codes(page);
  const search=page.locator('#codeLibrarySearch');
  await search.fill('49 CFR 192.241 2025');
  await expect(page.locator('#codeSearchResults [data-record="'+id+'"]')).toHaveCount(0);
  const pdf=page.locator('#codeSearchResults trades-pdf-reader').first();
  await expect(pdf.locator('canvas')).toBeVisible();
  await pdf.locator('input[type=file]').setInputFiles(require('path').resolve(__dirname,'../documents/cfr-2025/192-241.pdf'));
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label',/192-241.pdf, page 1/);
  await pdf.getByRole('button',{name:'Save selected PDFs on this device'}).click();
  await expect(pdf.locator('[data-storage]')).toContainText('Saved on this device');
  const note={type:'Training',date:'2027-01-01',text:'Prior reference note — synthetic'};
  await page.evaluate(n=>put('notes',[n]),note);
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  await codes(page);
  await search.fill('192.241 weld inspection');
  await verifyGuide(page.locator('#codeSearchResults [data-record="'+id+'"]'));
  expect(await page.evaluate(()=>get('notes'))).toEqual([note]);
  page.on('dialog',d=>d.accept());
  const restored=await page.evaluate(async n=>{
    const data={version:3};
    keys.forEach(k=>data[k]=get(k));
    data.notes=[n];
    await restore({files:[new File([JSON.stringify(data)],'test-backup.json')],value:'x'});
    return get('notes');
  },note);
  expect(restored).toEqual([note]);
  await page.reload();
  await codes(page);
  await search.fill('49 CFR 192.241 2025');
  await expect(pdf.locator('[data-saved] select option')).toHaveCount(1);
  await pdf.getByRole('button',{name:'Read saved PDF'}).click();
  await expect(pdf.locator('canvas')).toHaveAttribute('aria-label',/192-241.pdf, page 1/);
  expect(await page.evaluate(()=>get('notes'))).toEqual([note]);
});
