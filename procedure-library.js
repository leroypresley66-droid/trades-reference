/* Shared historical procedure index. No qualification, settings, or personal record inference. */
(function () {
  'use strict';
  const root = document.getElementById('procedureLibrary');
  if (!root) return;
  const el = id => document.getElementById(id);
  const node = (tag, value, cls) => { const n = document.createElement(tag); if (value !== undefined) n.textContent = value; if (cls) n.className = cls; return n; };
  const known = {
    'nasa-a36-fcaw-aws-revb-2024': ['NASA — A36 structural FCAW','FCAW','Carbon steel','AWS D1.1','1G / 1F','Linked WPS/PQR'],
    'fnal-d0-en461-wps-01-01-03-63-pqr1-1992': ['Fermilab — Carbon steel FCAW','FCAW','Carbon steel','ASME IX','3G uphill (coupon)','Linked WPS/PQR'],
    'umn-division23-pqr-1-1-smaw-1993': ['University of Minnesota — Pipe SMAW','SMAW','Carbon steel','ASME IX','6G uphill (coupon)','Linked WPS/PQR'],
    'lanl-2015-fosc-8-a1-r0': ['Los Alamos — Stainless GTAW','GTAW','Stainless steel','Unknown','Automatic rotary','WPS reference'],
    'lanl-2010-1000-xxxx-1-r1': ['Los Alamos — Carbon steel GTAW/SMAW','GTAW / SMAW','Carbon steel','Unknown','Unknown','WPS reference'],
    'fnal-lmqxf01-pqr-gmaw4-reva-2022': ['Fermilab — Stainless pulsed MIG','GMAW-P','Stainless steel','ASME IX','2G (coupon)','Linked WPS/PQR'],
    'lanl-wps-3001-1-sc-r2-document-check-200703': ['Los Alamos — Short-circuit MIG','GMAW-S','Unknown','Unknown','Unknown','WPS reference'],
    'ua-86-member-test-gtaw-fcaw-202408': ['United Association — UA-86','GTAW / FCAW','Unknown','Unknown','Unknown','Test packet'],
    'ua-10-member-test-process-deposits-201806': ['United Association — UA-10','SMAW','Unknown','ASME IX','Unknown','Test packet']
  };
  // Owner-supplied documents. Public reference copies, never production authorization.
  // Exact duplicate QW-482 uploads collapse to one byte-identical copy.
  const attachment=(file,label)=>({path:'./documents/procedure-library/'+file,label});
  const suppliedForm=(id,title,code,edition,section,kind,attachments,limitations)=>({
    id,title,code,kind,process:'Unknown',material:'Unknown',position:'Unknown',filler:'Unknown',
    range:null,coupon:null,attachments,
    record:{edition,section,applicability:'Document/form reference, not a completed job qualification.',
      limitations,verificationStatus:'Owner-supplied original copy; document identity inspected'}
  });
  const uploadedRows = [{
    id:'uploaded-training-sample-mno-2014', title:'GMAW/FCAW — Uploaded sample WPS',
    process:'GMAW / FCAW', material:'Carbon steel', code:'Unknown', position:'F / V / OH (sample)',
    kind:'Training sample', filler:'ER70S-6 / E70T-7', range:null, coupon:null,
    attachments:[attachment('sample-gmaw-fcaw-a.pdf','Original sample PDF A (revisions 0 and 1)'),attachment('sample-gmaw-fcaw-b.pdf','Original sample PDF B (revisions 0 and 1)')],
    record:{edition:'Sample pages M-N-O revisions 0 and 1, dated 2014-12-01 (two supplied PDF variants)',
      section:'Both pages in each uploaded file. Supporting PQR 789 named; not supplied.',
      applicability:'ASTM A131 Grade A is listed. Training example only, not a verified production procedure.',
      limitations:'Both supplied variants are available. Their extracted text is identical, but PDF bytes differ. The exact filled sample issuer is not independently verified. Sample values and qualification have not been adopted.',
      verificationStatus:'Owner-supplied sample; document read only'}
  },
  suppliedForm('uploaded-asme-qw-482','ASME Section IX — QW-482 WPS blank form','ASME IX','Edition not printed/verified','QW-482, pages 1–2','Blank WPS form',
    [attachment('asme-qw-482-a.pdf','Original blank PDF A'),attachment('asme-qw-482-b.pdf','Original blank PDF B')],
    'Two distinct PDF variants; one identical additional upload deduplicated. Check the job edition before using the form.'),
  suppliedForm('uploaded-aws-d14-wps','AWS D1.4 — WPS blank form','AWS D1.4','2011','Form A-2','Blank WPS form',
    [attachment('aws-d14-2011-wps-blank.pdf','Original blank WPS PDF')],
    'Reinforcing steel form; not evidence of a qualified procedure.'),
  suppliedForm('uploaded-aws-d171-wps','AWS D17.1 — WPS form photo','AWS D17.1','AWS D17.1/D17.1M:2010-AMD1','Figure 5.13, printed page 23','Blank WPS form',
    [attachment('aws-d171-wps-form-p23.webp','Original WPS form image')],
    'Aerospace form example; this is an older edition and the fields are blank.'),
  suppliedForm('uploaded-aws-d171-pqr','AWS D17.1 — PQR form photo','AWS D17.1','AWS D17.1/D17.1M:2010-AMD1','Figure 5.14, printed page 25','Blank PQR form',
    [attachment('aws-d171-pqr-form-p25.webp','Original PQR test-results form image')],
    'Only the supplied test-results page is included. No preceding page, test values, or signed PQR supplied.'),
  suppliedForm('uploaded-aws-d171-wpq','AWS D17.1 — Qualification test form photo','AWS D17.1','AWS D17.1/D17.1M:2010-AMD1','Figure 5.1, printed page 9','Blank WPQ form',
    [attachment('aws-d171-qualification-form-p9.webp','Original qualification test form image')],
    'Blank welder/operator qualification record; not a WPS or PQR and does not establish anyone’s qualification.')
  ];
  const educationalRows=[{
    id:'cwb-welding-procedure-guide',title:'CWB — Welding procedure preparation guide (examples and WPDS)',
    kind:'Training guide',process:'Unknown',material:'Unknown',code:'CSA',position:'Unknown',filler:'Unknown',range:null,coupon:null,
    url:'https://www.cwbgroup.org/sites/default/files/documents/weldingprocedurepreparation.pdf',
    record:{edition:'Publisher-hosted guide; exact edition not asserted',section:'Sections 3–7, including sample WPDS',
      applicability:'Canadian certification context; not a U.S. construction-code job approval.',
      limitations:'Publisher document explains preparation and contains sample data sheets. No sample is imported as a qualified production WPS.',
      verificationStatus:'Original publisher guide located; external PDF requires internet'}
  }];
  const simple = v => v === undefined || v === null || v === '' ? 'Unknown' : typeof v === 'object' ? Array.isArray(v) && v.every(x=>typeof x!=='object') ? v.join(' / ') : JSON.stringify(v,null,2) : String(v);
  const validRange = v => Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0)&&v[0]<=v[1] ? v : null;
  const validCoupon = x => typeof x==='number'&&Number.isFinite(x)&&x>0 ? x : null;
  const validUrl = u => {try{const v=new URL(u);return v.protocol==='https:'?v.href:null}catch{return null}};
  function normalized(r) {
    const p = r.pqr || r.publishedPqr || {};
    const w = r.wps || r.publishedWpsFigure || {};
    const k = known[r.id];
    const inferred = r.type?.includes('historical linked') ? 'Linked WPS/PQR' : r.type?.includes('historical WPS') ? 'WPS reference' : 'Related evidence';
    // Only explicit identifiers from sources; unknowns are never guessed.
    const title=k?.[0]||r.topicFamily||r.type||r.id;
    let coupon = validCoupon(p.couponThicknessIn);
    if(r.id==='fnal-lmqxf01-pqr-gmaw4-reva-2022') coupon=.3125; // source record applicability: nominal 5/16 inch
    return {id:r.id,title,process:k?.[1]||r.process||'Unknown',material:k?.[2]||r.material||'Unknown',
      code:k?.[3]||'Unknown',position:k?.[4]||p.position||'Unknown',kind:k?.[5]||inferred,
      filler:r.filler||p.filler||p.wireClass||w.filler||(Array.isArray(p.fillerDeposits)?p.fillerDeposits.map(f=>f.classification).join(' / '):null)||'Unknown',
      range:validRange(r.thicknessIn)||validRange(w.baseThicknessIn),coupon,record:r,url:validUrl(r.sourceUrl)};
  }
  const label = k => ({record:'Record ID',diameterIn:'Wire diameter (in)',wireDiameterIn:'Wire diameter (in)',couponThicknessIn:'Coupon thickness (in)',volts:'Voltage (V)',voltageV:'Voltage (V)',currentA:'Current (A)',wireFeedIpm:'Wire feed (IPM)',travelIpm:'Travel (IPM)',rootTravelIpm:'Root travel (IPM)',subsequentTravelIpm:'Subsequent travel (IPM)',gasFlowCfh:'Gas flow (CFH)',ctwdIn:'CTWD (in)',baseThicknessIn:'Stated base thickness (in)',minimumPreheatInterpassF:'Min preheat / interpass (°F)',maxInterpassF:'Max interpass (°F)',interpassMaxF:'Max interpass (°F)',tensilePsi:'Tensile (PSI)',testResults:'Reported test results'}[k]||k.replace(/([a-z])([A-Z])/g,'$1 $2'));
  const refs = {search:el('plSearch'),process:el('plProcess'),material:el('plMaterial'),kind:el('plKind'),code:el('plCode'),position:el('plPosition'),thick:el('plThickness')};
  const results=el('plResults'), compareBox=el('plCompare'), status=el('plStatus');
  let rows=[], selected=new Set(), open=new Set();
  function appendLink(parent,url,labelText) {
    const u=validUrl(url); if(!u)return;
    const a=node('a',labelText,'plLink');a.href=u;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);
  }
  function appendAttachment(parent,a) {
    if(!/^\.\/documents\/procedure-library\/[A-Za-z0-9._-]+\.(pdf|webp|png|jpg)$/.test(a.path))return;
    const link=node('a',a.label+' — open original','plLink');
    link.href=a.path;link.target='_blank';link.rel='noopener noreferrer';parent.append(link);
    const download=node('a','Download copy','plLink');download.href=a.path;download.download='';parent.append(download);
    if(/\.(webp|png|jpg)$/.test(a.path)){
      const im=node('img',undefined,'plPhoto');im.src=a.path;im.alt=a.label;im.loading='lazy';parent.append(im);
    }
  }
  function facts(parent, heading, object) {
    if(!object||!Object.keys(object).length)return;
    parent.append(node('h4',heading));
    const dl=node('dl',undefined,'plFacts');
    for(const [k,v] of Object.entries(object)) {
      dl.append(node('dt',label(k)),node('dd',simple(v)));
    } parent.append(dl);
  }
  function line(parent,labelText,value) {
    if(value===undefined||value===null||value==='')return;
    const p=node('p',undefined,'small');p.append(node('strong',labelText+': '),document.createTextNode(simple(value)));parent.append(p);
  }
  function addReference(r) {
    if(!r.url) return;
    const target=el('pg_evidence');
    const note='Historical reference only (not qualification): '+r.id+' | '+r.record.edition+' | '+r.url;
    if(target.value.includes(note)){status.textContent='Reference already in current draft evidence.';return}
    if(!confirm('Append this historical source reference to the draft evidence? Existing entries and welding settings will remain unchanged.'))return;
    target.value=[target.value,note].filter(Boolean).join('\n');
    target.dispatchEvent(new Event('input',{bubbles:true}));status.textContent='Reference added to current draft evidence. Save the draft normally; no values or qualification transferred.';
  }
  function matches(r) {
    const t=refs.thick.value.trim(), q=refs.search.value.trim().toLowerCase();
    const searchable=[r.id,r.title,r.process,r.material,r.code,r.position,r.filler,r.record.edition,r.record.applicability,r.record.pqr?.record,r.record.wps?.record,r.record.publishedPqr?.pqr,r.record.observed?.wps,r.record.section,...(r.attachments||[]).map(a=>a.label)].map(simple).join(' ').toLowerCase();
    const n=t===''?null:Number(t);
    return (!q||searchable.includes(q))&&(!refs.process.value||r.process.split(' / ').includes(refs.process.value))&&
      (!refs.material.value||r.material===refs.material.value)&&(!refs.kind.value||r.kind===refs.kind.value)&&(!refs.code.value||r.code===refs.code.value)&&(!refs.position.value||r.position===refs.position.value)&&
      (n===null||Number.isFinite(n)&&n>0&&(r.range&&n>=r.range[0]&&n<=r.range[1]||r.coupon===n));
  }
  function details(parent,r) {
    const x=r.record;
    line(parent,'Document edition/date',x.edition);line(parent,'Source location',x.section);line(parent,'Evidence status',x.verificationStatus);line(parent,'Source applicability',x.applicability);
    const w=x.wps||x.publishedWpsFigure||(x.thicknessIn?{process:x.process,material:x.material,statedThicknessIn:x.thicknessIn,joint:x.joint,filler:x.filler,pqrReference:x.pqrReference}:null);
    const p=x.pqr||x.publishedPqr;
    facts(parent,'WPS — published procedure fields (historical)',w);
    facts(parent,'PQR — reported coupon actuals and tests (historical)',p);
    if (!p && r.kind==='Linked WPS/PQR') line(parent,'Reported source evidence; WPS and PQR values not automatically paired',x.evidence);
    if(!p && r.kind==='WPS reference') line(parent,'Supporting PQR','Not independently inspected in this record');
    if(x.observed) facts(parent,'Document identity evidence',x.observed);
    // Supporting evidence includes original explanations, not copies of source forms.
    if(r.kind==='Related evidence'||r.kind==='Test packet') line(parent,'Reference summary',x.fieldQuestion||x.summary||x.readiness);
    if(x.limitations)line(parent,'Limitations — review before job use',x.limitations);
    if(x.readiness)line(parent,'Readiness as recorded',x.readiness);
    if(r.url&&r.kind!=='Training guide'){
      const b=node('button','Use as draft reference');b.type='button';b.onclick=()=>addReference(r);parent.append(b);
    }
  }
  function renderCompare() {
    compareBox.replaceChildren();
    if(!selected.size)return;
    const rs=rows.filter(r=>selected.has(r.id));
    const heading=node('h3','Compare selected references');compareBox.append(heading);
    const clear=node('button','Clear comparison');clear.type='button';clear.onclick=()=>{selected.clear();render()};compareBox.append(clear);
    if(rs.length<2){compareBox.append(node('p','Select one more reference.','small'));return}
    const table=node('div',undefined,'plCompareGrid');
    for (const r of rs) {
      const c=node('div',undefined,'plCompareCard');c.append(node('h4',r.title));
      line(c,'Process',r.process);line(c,'Material',r.material);line(c,'Filler',r.filler);line(c,'Code',r.code);line(c,'Position',r.position);
      line(c,'WPS stated range (in)',r.range||'Unknown');line(c,'Coupon (in)',r.coupon??'Unknown');
      details(c,r);table.append(c);
    }
    compareBox.append(node('p','Reference comparison only. Do not combine or average values across these documents.','small'),table);
  }
  function render() {
    const visible=rows.filter(matches);results.replaceChildren();
    el('plCount').textContent=visible.length+' of '+rows.length+' shared references';
    if(!visible.length)results.append(node('p','No matching reference. Unknown thickness, material or code is not a match.'));
    for(const r of visible){
      const d=node('details',undefined,'plCard');d.dataset.refId=r.id;d.open=open.has(r.id);
      const s=node('summary',r.title);d.append(s);
      const b=node('div',undefined,'plBadges');for(const text of [r.kind,r.process,r.material,r.code])b.append(node('span',text,'plBadge'));d.append(b);
      line(d,'Filler',r.filler);line(d,'Position',r.position);
      if(r.range)line(d,'Stated historical WPS thickness (in)',r.range);
      if(r.coupon!==null)line(d,'Reported coupon thickness (in)',r.coupon);
      const l=node('label',undefined,'plCheck');const check=node('input');check.type='checkbox';check.checked=selected.has(r.id);check.disabled=!check.checked&&selected.size>=2;check.setAttribute('aria-label','Compare '+r.title);check.addEventListener('change',()=>{if(check.checked&&selected.size<2)selected.add(r.id);else selected.delete(r.id);render()});l.append(check,document.createTextNode('Compare'));d.append(l);
      if(r.url)appendLink(d,r.url,'Original source (internet required)');
      if(r.attachments?.length){line(d,'Copies','Shared original files — offline after app cache is complete');for(const a of r.attachments)appendAttachment(d,a)}
      details(d,r);d.addEventListener('toggle',()=>{if(d.open)open.add(r.id);else open.delete(r.id)});results.append(d);
    }
    renderCompare();
  }
  function options(select,values){const prior=select.value;for(const v of [...new Set(values)].filter(v=>v&&v!=='Unknown').sort())select.add(new Option(v,v));select.value=prior}
  async function load(){
    try{
      const response=await fetch('./knowledge/procedures.json');
      if(!response.ok)throw new Error('Reference unavailable');
      const data=await response.json();
      if(!Array.isArray(data.records))throw new Error('Invalid register');
      const seen=new Set();
      rows=data.records.filter(r=>r&&typeof r.id==='string'&&!seen.has(r.id)&&seen.add(r.id)).map(normalized).concat(uploadedRows,educationalRows);
      for(const [key,values] of Object.entries({process:rows.flatMap(r=>r.process.split(' / ')),material:rows.map(r=>r.material),kind:rows.map(r=>r.kind),code:rows.map(r=>r.code),position:rows.map(r=>r.position)}))options(refs[key],values);
      status.textContent='Shared reference data loaded. Supplied copies work offline; external source links require internet.';
      render();
    }catch(e){status.textContent='Reference data unavailable. Reconnect, update the app and verify offline availability. No reference values inferred.';results.replaceChildren();}
  }
  for(const w of Object.values(refs))w.addEventListener(w.tagName==='SELECT'?'change':'input',render);
  el('plClear').onclick=()=>{for(const w of Object.values(refs))w.value='';render()};
  load();
})();
