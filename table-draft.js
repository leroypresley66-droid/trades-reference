'use strict';

const procedureTableDrafts = (() => {
  const fields = [
    ['test','Test / procedure ID'], ['process','Process'], ['size','Size / schedule'],
    ['wall','Wall / SDR'], ['filler','Filler metal'], ['notes','Table notes']
  ];
  const catalog = procedureTestSheets.flatMap(sheet => sheet.rows.split('\n').map(line => {
    const row = Object.fromEntries(line.split('|').map((value,i) => [fields[i][0],value]));
    row.source = ['User-supplied test table', sheet.file, sheet.corrections?.[row.test]].filter(Boolean).join(' · ');
    return row;
  }));
  const form = $('testDraftForm'), picker = $('testDraftChoice'), output = $('testDraftOutput');
  const custom = 'custom';
  let current = null;
  const inputs = new Map();
  const missing = 'Not specified';
  const value = text => text && text !== '—' ? text : missing;

  const metal = $('packetMetal'), processFilter = $('packetProcess');
  const metalNames = {'SA-106':'Carbon steel · SA-106','SA-312':'Stainless steel · SA-312',
    'SB-241 Alloy Type 6061':'Aluminum · 6061','SB-861':'Titanium · SB-861',
    'SB-75 Seamless Tube':'Copper · SB-75'};
  const processNames = {TIG:'TIG (GTAW)',STICK:'Stick (SMAW)',MIG:'MIG (GMAW)',
    BCW:'Polyethylene butt fusion','TIG/STICK':'TIG / stick','TIG/FCAW':'TIG / flux-core','MIG/FCAW':'MIG / flux-core'};
  const processKey = row => row.process === 'GTAW' ? 'TIG' : row.process;
  const metalKey = row => uaPackets[row.test].base;
  function fillFilter(select, keys, names) {
    for (const key of [...new Set(keys)].sort()) select.add(new Option(names[key] || key,key));
  }
  fillFilter(metal,catalog.map(metalKey),metalNames);
  fillFilter(processFilter,catalog.map(processKey),processNames);
  function refreshChoices() {
    picker.replaceChildren(new Option('Select a test…',''));
    const matches = [];
    for (const [index,row] of catalog.entries()) {
      if (metal.value && metalKey(row) !== metal.value) continue;
      if (processFilter.value && processKey(row) !== processFilter.value) continue;
      matches.push(index);
      const suffix = (metal.value || processFilter.value) ? ' · ' + uaPackets[row.test].position : '';
      picker.add(new Option(row.test + ' · ' + row.size + ' · ' + row.process + suffix,String(index)));
    }
    picker.add(new Option('Enter another procedure…',custom));
    if (matches.length === 1) picker.value = String(matches[0]);
    $('packetMatches').textContent = !matches.length ? 'No packet matches this combination.' :
      matches.length === 1 ? 'One matching packet.' : matches.length + ' matching packets.';
    selectRow();
  }
  metal.addEventListener('change',refreshChoices);
  processFilter.addEventListener('change',refreshChoices);
  for (const [key,name] of fields) {
    const label = document.createElement('label'), input = document.createElement('input');
    label.append(name,input);
    $('testDraftFields').append(label);
    inputs.set(key,input);
  }

  function panel(title, entries) {
    const box = document.createElement('section'), heading = document.createElement('h3');
    box.className = 'wpsPanel';
    heading.textContent = title;
    box.append(heading);
    for (const [label,text] of entries) {
      const line = document.createElement('p'), strong = document.createElement('b');
      strong.textContent = label + ' · ';
      line.append(strong,value(text));
      box.append(line);
    }
    return box;
  }

  function tigPartner(process) {
    const match = /^(?:TIG|GTAW)\s*[/+-]\s*(STICK|SMAW|FCAW(?:-[GS])?|FLUX[ -]?CORE(?:D)?)$/i.exec(process || '');
    if (match) return /^(STICK|SMAW)$/i.test(match[1]) ? 'Stick' : 'Flux-core';
  }

  function renderDraft() {
    const row = current;
    const reference = picker.value !== custom && row ? uaPackets[row.test] : null;
    const partner = reference ? null : tigPartner(row?.process);
    const listedSequence = /half tig \/ fill & cap stick/i.test(row?.notes || '');
    $('testDraftHandoffGroup').hidden = !partner || listedSequence;
    if (row && (!partner || listedSequence)) delete row.handoff;
    $('testDraftHandoff').value = row?.handoff || '';
    output.replaceChildren();
    $('testDraftActions').hidden = !row?.test || !row?.process;
    if ($('testDraftActions').hidden) return;
    const sheet = document.createElement('article'), title = document.createElement('h2');
    sheet.className = 'wpsSheet';
    title.textContent = row.test + ' · ' + row.process + ' procedure draft';
    const notice = document.createElement('p');
    notice.className = 'wpsNotice';
    notice.textContent = reference ? 'UA member test preparation only · use the test center’s applicable issue' : 'Preliminary planning draft · approval and test instructions required';
    sheet.append(title,notice);
    if (reference) {
      sheet.append(panel('Test coupon',[
        ['Base metal',reference.base],['Coupon',reference.coupon],['Process',row.process],
        ['Position',reference.position],...reference.setup
      ]));
      for (const pass of reference.passes) sheet.append(panel(pass.stage,pass.values));
      if (reference.qualification) sheet.append(panel('Qualification ranges on the blank form',reference.qualification));
      const sources = panel('Test documents',[['Test sheet revision',reference.revision]]);
      const documentLink = (file,page,label) => {
        const line = document.createElement('p'), link = document.createElement('a');
        link.href = 'https://legacy.uanet.org/pdfaccess/pdf/' + file + '.pdf#page=' + page;
        link.textContent = label + ' · page ' + page;
        line.append(link);
        sources.append(line);
      };
      documentLink(reference.file,reference.page,'UA test specification · ' + row.test);
      documentLink(reference.recordFile || reference.file,reference.recordPage,'Welder or operator qualification record');
      if (reference.codeReference) {
        const line = document.createElement('p'), link = document.createElement('a');
        link.href = reference.codeReference.url;
        link.textContent = reference.codeReference.label;
        line.append(link);
        sources.append(line);
      }
      sheet.append(sources);
    } else {
      sheet.append(panel('Test coupon',[
        ['Size / schedule',row.size],['Wall / SDR',row.wall],['Process',row.process],
        ['Filler metal as listed',row.filler],['Notes as listed',row.notes]
      ]));
    }
    const notes = row.notes || '';
    const arc = /^(TIG|STICK|MIG|FCAW|GTAW|GMAW|SMAW|SAW)(?:[ /+-]+(?:TIG|STICK|MIG|FCAW|GTAW|GMAW|SMAW|SAW))*$/i.test(row.process);
    if (!reference && (arc || partner)) {
      const positions = notes.match(/\b[1-6][GF]\b/gi)?.join(' and ');
      const sequence = listedSequence ? notes : '';
      const progression = /root-down \/ balance-up|downhill/i.exec(notes)?.[0];
      const gas = notes.match(/\d+%\s*Argon\s*\/\s*\d+%\s*CO2/i)?.[0];
      sheet.append(panel('Setup and passes',[
        ['Position',positions],['Progression',progression],
        ['Pass sequence from table',sequence],
        ['Joint / backing',notes.match(/Backing Ring|Aluminum Chill Ring|Aluminum J-Bevel|Narrow Groove|Structural Fillet/i)?.[0]],
        ['Shielding gas',gas]
      ]));

    }
    if (partner) {
      const split = row.handoff === 'after-partial' ? 'TIG partial fill, then ' + partner.toLowerCase() + ' for the remaining fill' :
        row.handoff === 'after-hot' ? partner + ' begins fill after the TIG hot pass' :
        listedSequence ? notes : 'Confirm whether TIG runs partial fill before switching to ' + partner.toLowerCase();
      sheet.append(panel('Typical industry pass sequence',[
        ['Root','TIG'],['Hot pass','TIG'],['Fill',split],['Cap',partner],
        ['Confirm the handoff','Follow the applicable WPS or test instructions.']
      ]));
    }
    const process = row.process.toUpperCase();
    if (!reference && (arc || partner)) {
      sheet.append(panel('Variables requiring a procedure source',[
        ['Base material specification / grade',''],['Joint dimensions and root opening',''],
        ['Electrode / wire diameter',''],['Current / polarity',''],['Voltage / travel speed',''],
        ['Preheat / interpass limits','']
      ]));
    } else if (!reference && process === 'BCW') {
      sheet.append(panel('Plastic fusion setup',[
        ['Pipe material designation',''],['Fusion equipment / method details',''],['Facing and alignment',''],
        ['Heater temperature',''],['Fusion pressure and timing',''],['Cooling time','']
      ]));
    } else if (!reference && ['BRAZING','SOLDER'].includes(process)) {
      sheet.append(panel(process === 'BRAZING' ? 'Brazing setup' : 'Soldering setup',[
        ['Tube / fitting materials',''],['Joint clearance',''],['Flux',''],
        ['Heating method',/Manual Torch Brazing/i.test(notes) ? 'Manual torch' : ''],
        ['Heating limits','']
      ]));
    }
    sheet.append(panel('Procedure review',[
      ...(!reference ? [['Governing document / edition','']] : []),['Examination and acceptance criteria',reference ? 'See the linked test packet for inspection and acceptance requirements.' : ''],
      ['Additional details entered by the user',row.details],
      ['Source',reference ? 'United Association · ' + row.test : row.source],
      ['Qualification evidence','Not supplied with this draft']
    ]));
    output.append(sheet);
  }

  function selectRow() {
    const isCustom = picker.value === custom;
    $('testDraftFields').hidden = !isCustom;
    current = isCustom ? {source:'User-entered table row'} : picker.value === '' ? null : {...catalog[Number(picker.value)]};
    for (const input of inputs.values()) input.value = '';
    $('testDraftDetails').value = '';
    $('testDraftDetailsGroup').hidden = !current;
    $('testDraftStatus').textContent = '';
    renderDraft();
  }

  picker.addEventListener('change',selectRow);
  form.addEventListener('input',event => {
    if (!current || event.target === picker) return;
    if (picker.value === custom) {
      for (const [key,input] of inputs) current[key] = input.value.trim();
    }
    if (event.target === $('testDraftHandoff')) current.handoff = event.target.value;
    current.details = $('testDraftDetails').value.trim();
    $('testDraftStatus').textContent = '';
    renderDraft();
  });
  $('testDraftSave').onclick = () => {
    if (!current?.test || !current.process) return;
    const title = current.test + ' · ' + [current.size,current.process].filter(Boolean).join(' · ');
    const rows = get('procedures');
    rows.push({...current, title, date:new Date().toLocaleString(), format:'table-draft-v1', text:output.innerText});
    put('procedures',rows);
    render();
    $('testDraftStatus').textContent = 'Saved in Welding Records: ' + title;
  };
  $('testDraftDownload').onclick = () => pgFile(output.innerHTML,'Test procedure draft','test-procedure-draft.html');
  function open(saved) {
    document.querySelector('#tabs button[data-tab="procedures"]').click();
    $('testDraftPanel').open = true;
    const i = catalog.findIndex(row => row.source === saved.source && fields.every(([key]) => row[key] === saved[key]));
    metal.value = '';
    processFilter.value = '';
    refreshChoices();
    picker.value = i < 0 ? custom : String(i);
    selectRow();
    current = Object.fromEntries(fields.map(([key])=>[key,saved[key] || '']));
    current.source = saved.source;
    current.details = saved.details || '';
    if (saved.handoff) current.handoff = saved.handoff;
    for (const [key,input] of inputs) input.value = current[key];
    $('testDraftDetails').value = current.details;
    renderDraft();
    $('testDraftPanel').scrollIntoView({block:'start'});
  }
  refreshChoices();
  return {open};
})();
