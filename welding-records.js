// Original record layouts. Qualification limits require edition-specific review.
(() => {
 const key='tradesLinkedWeldingRecordsV1';
 const host=document.getElementById('linkedWeldingRecords');
 const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 host.append(make('p','Linked records with revision history. ASME Section IX is the default. Enter the applicable edition and reviewed qualification limits. Saving a record does not approve or certify it.'));
 const reference=make('p','Online format examples only · ASME QW-482 to QW-484B and historical AWS D17.1:2010-AMD1 · ');
 for(const [name,url] of [['ASME Section IX suggested formats','https://www.asme.org/codes-standards/publications-information/asme-data-report-forms'],['AWS D17.1 WPS','https://pubs.aws.org/content/free_downloads/WPS_Sample_Form-D17.1-D17.1M-2010-AMD1.pdf'],['AWS D17.1 PQR','https://pubs.aws.org/content/free_downloads/PQR_from_D17.1-D17.1M-2010-AMD1.pdf'],['AWS D17.1 qualification','https://pubs.aws.org/content/free_downloads/Qualification_Test_Record_from_D17.1-D17.1M-2010-AMD1.pdf']]){const a=make('a',name);a.href=url;a.target='_blank';a.rel='noopener';reference.append(a,' · ');}host.append(reference);
 const status=make('p');status.setAttribute('role','status');
 const form=make('form'),fields=make('div');form.autocomplete="off";form.onsubmit=e=>e.preventDefault();fields.className='grid';
 const input=(label,id,options)=>{const l=make('label',label),e=make(options?'select':'input');e.id='wr_'+id;if(options)options.forEach(v=>{const o=make('option',v);o.value=v;e.append(o)});l.append(e);fields.append(l);return e;};
 const type=input('Record type','type',['WPS','PQR','WPQ','WOPQ']);
 const code=input('Qualification standard','code',['ASME Section IX','AWS D1.1','AWS D17.1','API 1104','Other']);
 const edition=input('Edition / amendments','edition');
 const number=input('Record number','number');number.readOnly=true;
 const organization=input('Organization','organization');
 const reviewer=input('Reviewer / authorizer name','reviewer');
 const disposition=input('Review status for the next revision','disposition',['Draft','Review pending','Approved or qualified per attached evidence','Rejected']);
 const basis=input('Approval / qualification evidence and applicable clauses','basis');
 const links=make('div');
 const body=make('div');
 const schemas={
 WPS:{'Joint design':['Joint type and drawing reference','Root opening / root face / groove angle and units','Backing and backgouging'], 'Base and filler metals':['Material specifications, grades, P-Numbers and Group Numbers','Qualified thickness and diameter limits with basis','Filler classifications, SFA, F-Numbers, A-Numbers and diameters'], 'Welding instructions':['Processes and manual / semiautomatic / mechanized / automatic method','Positions and vertical progression','Pass sequence, process, filler, polarity, amps, volts, WFS, travel and units','Gas / flux, composition, flow and units','Tungsten type / diameter, CTWD and units','Minimum preheat, interpass limits, PWHT temperature / time and units','Technique, cleaning, peening and other requirements']},
 PQR:{'Actual coupon and welding variables':['Coupon drawing, material grades, thickness, diameter and units','Actual processes, deposited thickness per process and fillers','Actual position, progression, backing and joint details','Actual pass settings, current, volts, WFS, travel, gas / flux, CTWD and units','Actual preheat, interpass and PWHT records'], 'Test evidence':['Tensile specimens, dimensions / area, ultimate load / stress, units and failure location','Bend specimen IDs, type, results and report references','Visual, RT, UT, MT, PT and acceptance criteria / results','Fillet / macroetch, toughness and other applicable test results','Welder / operator, laboratory, report numbers, dates and witness'], 'Certification':['Organization certification, responsible person, date and signed document reference']},
 WPQ:{'Welder test':['Welder name, identification and stamp','Test date, WPS revision and test coupon identity','Actual material group, dimensions and units','Actual process, filler, polarity, position and progression','Backing, penetration and deposited thickness by process'], 'Results and qualified limits':['Visual and mechanical / volumetric test results and report references','Qualified processes, material / filler groups, backing, positions and progression','Qualified deposited thickness and diameter minimum / maximum with units and clause basis','Restrictions and continuity dates / supporting records','Qualifier name, date and signed record reference']},
 WOPQ:{'Operator test':['Operator name, identification and stamp','Test date, WPS revision and coupon identity','Actual process, equipment, mechanized / automatic mode and controls','Actual material, dimensions, backing, penetration and position'], 'Results and qualified limits':['Visual and mechanical / volumetric test results and report references','Qualified equipment / process variables and clause basis','Qualified thickness, diameter, positions and restrictions with units','Continuity dates / supporting records','Qualifier name, date and signed record reference']}}

 const approved='Approved or qualified per attached evidence';
 const format='trades-linked-welding-v1';
 const editors=new Map();
 const names=t=>Object.values(schemas[t]).flat();
 let opened=null;
 const nonempty=v=>typeof v==='string' && v.trim().length>0;
 const supported=(el,v)=>[...el.options].some(o=>o.value===v);

 function valid(r){
   if(!r || r.schema!==1 || typeof r.type!=='string' || !Object.hasOwn(schemas,r.type))return false;
   if(![r.id,r.number,r.edition,r.created].every(nonempty) ||
      !Number.isSafeInteger(r.revision) || r.revision<0 ||
      !supported(code,r.code) || !supported(disposition,r.disposition) ||
      ![r.organization,r.reviewer,r.basis].every(x=>typeof x==='string') ||
      (r.disposition===approved && ![r.reviewer,r.basis].every(nonempty)))return false;
   if(!Array.isArray(r.links) || !r.links.every(nonempty) || new Set(r.links).size!==r.links.length)return false;
   if(!r.fields || typeof r.fields!=='object' || Array.isArray(r.fields))return false;
   const expected=names(r.type);
   return Object.keys(r.fields).length===expected.length &&
     expected.every(k=>typeof r.fields[k]==='string' && r.fields[k].length<50000);
 }

 // Check the entire proposed graph before the single storage write, in either file order.
 function validate(records){
   if(!Array.isArray(records) || !records.every(valid))throw Error('Invalid linked records backup. Check fields, edition and review evidence.');
   const byId=new Map(), series=new Map();
   for(const r of records){
     if(byId.has(r.id))throw Error('Duplicate record ID.');
     byId.set(r.id,r);
     const group=series.get(r.number) || {type:r.type, revisions:new Set()};
     if(group.type!==r.type || group.revisions.has(r.revision))throw Error('Conflicting number and revision. Existing records retained.');
     group.revisions.add(r.revision);
     series.set(r.number,group);
   }
   for(const r of records){
     const required=r.type==='WPS'?'PQR':'WPS';
     if(r.links.some(id=>byId.get(id)?.type!==required))throw Error('Missing or incompatible supporting revision. Existing records retained.');
   }
   return records;
 }
 function read(){
   const raw=localStorage.getItem(key);
   if(raw===null)return [];
   try{return validate(JSON.parse(raw));}
   catch{throw Error('Stored linked records need recovery. Download the original data before editing.');}
 }
 function write(records){
   validate(records);
   localStorage.setItem(key,JSON.stringify(records));
 }
 function buildLinks(selected){
   links.replaceChildren(make('p','Link supporting records by exact saved revision. Verify the code and edition for each link.'));
   const required=type.value==='WPS'?'PQR':'WPS';
   for(const r of read()){
     if(r.type!==required)continue;
     const label=make('label'),check=make('input');
     check.type='checkbox';check.value=r.id;check.checked=selected.includes(r.id);
     label.append(check,' '+r.number+' revision '+r.revision+' · '+r.code+' '+r.edition+' · '+r.disposition);
     links.append(label);
   }
 }
 const checked=()=>[...links.querySelectorAll('input:checked')].map(e=>e.value);
 function resetReview(){
   disposition.value='Draft';reviewer.value='';basis.value='';
 }
 function edit(r){
   opened=r;
   if(r){type.value=r.type;code.value=r.code;edition.value=r.edition;organization.value=r.organization;}
   number.value=r?.number || type.value+'-'+crypto.randomUUID().toUpperCase();
   resetReview();
   body.replaceChildren();editors.clear();
   for(const [title,labels] of Object.entries(schemas[type.value])){
     const set=make('fieldset');set.append(make('legend',title));
     for(const name of labels){
       const label=make('label',name),e=make('textarea');
       e.rows=3;e.value=r?.fields[name] || '';label.append(e);set.append(label);editors.set(name,e);
     }
     body.append(set);
   }
   try{
     buildLinks(r?.links || []);
     status.textContent=r?'Opened revision '+r.revision+'. Edits start a new draft.':'New '+type.value+' draft.';
   }catch(e){status.textContent=e.message;}
 }
 type.onchange=()=>edit(null);
 code.onchange=()=>{edition.value='';resetReview();};
 const actions=make('div'), list=make('div');
 const button=(name,fn)=>{
   const b=make('button',name);b.type='button';
   b.onclick=()=>{try{fn();}catch(e){status.textContent=e.message;}};
   actions.append(b);return b;
 };
 function render(){
   list.replaceChildren();
   for(const r of read().reverse()){
     const row=make('div');
     row.append(make('p',r.number+' · '+r.type+' revision '+r.revision+' · '+r.code+' '+r.edition+' · '+r.disposition));
     if(r.reviewer || r.basis)row.append(make('p','Reviewer '+r.reviewer+' · Evidence '+r.basis));
     const b=make('button','Open '+r.number+' revision '+r.revision);
     b.type='button';b.onclick=()=>{edit(r);host.scrollIntoView({block:'start'});};
     row.append(b);list.append(row);
   }
 }
 button('New record',()=>edit(null));
 button('Save new revision',()=>{
   if(!edition.value.trim())throw Error('Enter the governing edition.');
   if(disposition.value===approved && (!basis.value.trim()||!reviewer.value.trim()))throw Error('Record reviewer and approval evidence first.');
   const all=read();
   if(opened && !all.some(r=>r.id===opened.id && JSON.stringify(r)===JSON.stringify(opened)))throw Error('The saved record changed. Reopen it before saving.');
   const rev=all.reduce((n,r)=>r.number===number.value?Math.max(n,r.revision+1):n,0);
   const values=Object.fromEntries([...editors].map(([k,e])=>[k,e.value]));
   if(Object.values(values).some(v=>v.length>=50000))throw Error('Use at most 49,999 characters per detail field. Existing records retained.');
   const r={schema:1,id:crypto.randomUUID(),number:number.value,type:type.value,revision:rev,
     code:code.value,edition:edition.value.trim(),organization:organization.value,reviewer:reviewer.value,
     disposition:disposition.value,basis:basis.value,created:new Date().toISOString(),links:checked(),fields:values};
   write([...all,r]);
   opened=r;resetReview();render();
   status.textContent='Saved '+r.number+' revision '+rev+' on this device. Further edits start a draft.';
 });
 const download=(name,text,mime)=>{const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=make('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 button('Export linked records backup',()=>download('linked-welding-records.json',JSON.stringify({format,records:read()}),'application/json'));
 button('Download printable record (last opened or saved revision)',()=>{if(!opened)throw Error('Save the record before printing.');const r=opened,article=make('article');article.append(make('h1',r.type+' '+r.number+' · revision '+r.revision),make('p',r.code+' · '+r.edition+' · '+r.disposition),make('p','Review status for the next revision supplied by author. Qualification and authorization require supporting evidence.'),make('p','Organization '+r.organization+' · Reviewer '+r.reviewer),make('p','Evidence '+r.basis));const all=read();for(const id of r.links){const x=all.find(x=>x.id===id);article.append(make('p',x?'Linked '+x.type+' '+x.number+' revision '+x.revision:'Missing linked record '+id));}for(const [k,v] of Object.entries(r.fields))article.append(make('h2',k),make('p',v||'Unspecified'));download(r.number+'-r'+r.revision+'.html','<!doctype html><meta charset="utf-8"><title>Welding record</title><style>body{font:14px Arial;margin:2em}p{white-space:pre-wrap;overflow-wrap:anywhere}h2{font-size:16px}</style>'+article.outerHTML,'text/html');});

 const imp=make('input');imp.type='file';imp.accept='.json,application/json';
 imp.setAttribute('aria-label','Import linked records backup');
 imp.onchange=async()=>{
   try{
     const file=imp.files[0];if(!file)return;
     if(file.size>16000000)throw Error('Backup exceeds 16 MB.');
     const data=JSON.parse(await file.text());
     if(data?.format!==format || !Array.isArray(data.records) || !data.records.every(valid))throw Error('Invalid linked records backup.');
     const next=read(), byId=new Map(next.map(r=>[r.id,r]));
     for(const r of data.records){
       const old=byId.get(r.id);
       if(old){
         if(JSON.stringify(old)!==JSON.stringify(r))throw Error('Conflicting record ID. Existing records retained.');
         continue;
       }
       next.push(r);byId.set(r.id,r);
     }
     write(next);render();buildLinks(checked());
     status.textContent='Backup merged. Existing revisions retained.';
   }catch(e){status.textContent=e.message;}
   finally{imp.value='';}
 };
 host.append(form);
 form.append(fields,links,body,actions,status,make('p','Linked record backups are separate from the general app backup. Import a linked records JSON file to merge revisions.'),imp,make('h3','Saved revisions'),list);
 try{edit(null);render();}
 catch(e){
   status.textContent=e.message;
   button('Download original linked data for recovery',()=>download('linked-welding-recovery.txt',localStorage.getItem(key),'text/plain'));
 }
})();
