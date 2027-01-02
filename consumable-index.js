// The chart family is a search aid. Exact product conditions stay with each row.
const consumableIndex = (() => {
  const search = $('consumableQuery');
  const results = $('consumableResults');
  const families = {GMAW: 'ER70S-6', 'FCAW-G': 'E71T-1', MCAW: 'E70C-6M'};
  // Exact product manifests for two existing covered-electrode records. The range
  // evidence stays in the register; verified rows drive one reusable family-card adapter.
  const reviewedRods = new Map([
    ['lincoln-techrod-308-308l-16-smaw-202508', {
      product:'Lincoln Electric Tech-Rod 308/308L-16', classes:['E308-16','E308L-16'],
      grades:['302','304','304L'], settingsMaterial:'Stainless steel 304/304L', sheet:'C14.10.112',
      sheetUrl:'https://ch-delivery.lincolnelectric.com/api/public/content/47ad80ca660543058a6387ee6d0d866e?v=a5963e22#page=1',
      catalogUrl:'https://ch-delivery.lincolnelectric.com/api/public/content/f5e38ae6ebf441829d73d7b1a404818b?v=84bee2da#page=257',
      page:'F-2', leaf:257
    }],
    ['lincoln-techrod-316-316l-16-smaw-202508', {
      product:'Lincoln Electric Tech-Rod 316/316L-16', classes:['E316-16','E316L-16'],
      grades:['316','316L'], settingsMaterial:'Stainless steel 316/316L', sheet:'C14.10.110',
      sheetUrl:'https://ch-delivery.lincolnelectric.com/api/public/content/10c7170642a84b5daf9dbefb844754c0?v=6ca6ba80#page=1',
      catalogUrl:'https://ch-delivery.lincolnelectric.com/api/public/content/f5e38ae6ebf441829d73d7b1a404818b?v=8b8b9e0c#page=266',
      page:'F-11', leaf:266
    }]
  ]);
  const reviewedRodSizes = [[.09375,2.4,40,70],[.125,3.2,60,100],[.15625,4,90,140],[.1875,4.8,120,185]];
  const rodReferences = new Map();
  const entries = [];
  const pairedWireReferences = new Map();
  const normalize = text => text.toLowerCase().replaceAll('₂', '2').replace(/[^a-z0-9]/g, '');

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function sourceLink(url) {
    const link = element('a', 'View product source');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function appendAverageCalculation(parent, lows, highs, unit) {
    const count = lows.length;
    const explain = (label, values) => {
      const sum = values.reduce((total, value) => total + value, 0);
      const mean = +(sum / count).toFixed(2);
      return label + ': (' + values.join(' + ') + ') = ' + sum +
        '; ' + sum + ' / ' + count + ' = ' + mean + ' ' + unit;
    };
    parent.append(element('p', 'Average calculation · ' + explain('Lower endpoints', lows)),
      element('p', explain('Upper endpoints', highs)),
      element('p', 'Equal weight per distinct publication. Round only the result; this calculated reference does not override a WPS or manufacturer limit.'));
  }

  function addEntry(title, context, keywords, headers, rows, url) {
    const panel = document.createElement('details');
    panel.append(element('summary', title), element('p', context));
    const table = document.createElement('table');
    table.className = 'quick-settings';
    const heading = table.createTHead().insertRow();
    for (const label of headers) heading.append(element('th', label));
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    panel.append(table, sourceLink(url));
    entries.push({panel, terms: normalize(title + ' ' + keywords)});
    results.append(panel);
    return panel;
  }

  for (const [key,chart] of Object.entries(wireCharts)) {
    // These two legacy calculator keys remain stable for saved records; the reviewed
    // family card is their single discovery surface.
    if (['s70Short','s70Long'].includes(key)) continue;
    const family = families[chart.process];
    const hasRate = chart.adjustmentOnly || chart.rows.some(row => row.length > 4);
    const headers = chart.adjustmentOnly ? ['Feed IPM', 'C25 current', 'C25 adjusted volts'] : ['Feed IPM', 'Amps', 'Volts'];
    if (hasRate) headers.push(chart.adjustmentOnly ? 'C25 deposit lb/h' : chart.melt ? 'Melt lb/h' : 'Deposit lb/h');
    const rows = chart.rows.map(([feed, amps, low, high, rate]) => {
      const cells = [feed, chart.adjustmentOnly ? 'Unverified' : amps, low === high ? low : low + '–' + high];
      if (hasRate) cells.push(chart.adjustmentOnly ? 'Unverified' : rate ?? '—');
      return cells;
    });
    const context = chart.process + ' · ' + family + ' family comparison. Confirm the exact classification and setup on the product sheet.' + (chart.adjustmentOnly ? ' Calculated voltage adjustment only: CO₂ table −2 V. C25 current and deposition are unverified; no interpolation or equipment setting.' : '');
    const keywords = [chart.process, family, chart.gas, chart.process === 'GMAW' ? 'MIG' : ''].join(' ');
    const panel = addEntry(wireChartLabel(chart), context, keywords, headers, rows, chart.source);
    entries.at(-1).chart = chart;
    if (rows.length < 2) continue;

    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'decimal';
    input.step = 'any';
    input.placeholder = rows[0][0] + '–' + rows.at(-1)[0];
    const label = element('label', 'Check wire feed (IPM)');
    label.append(input);
    const output = document.createElement('p');
    output.setAttribute('role', 'status');
    input.addEventListener('input', () => {
      output.textContent = '';
      if (!input.value) return;
      const point = lookupChartRows(chart, input.valueAsNumber);
      if (point.exactOnly) {
        output.textContent = 'No exact published wire feed; interpolation held.';
        return;
      }
      if (point.range) {
        output.textContent = 'Enter ' + point.range.join('–') + ' IPM for this chart.';
        return;
      }
      const volts = [...new Set([point.minV, point.maxV].map(v => +v.toFixed(2)))].join('–');
      const basis = point.interpolated ? 'Interpolated estimate' : 'Chart point';
      output.textContent = chart.adjustmentOnly ? 'Calculated C25 voltage reference · '+volts+' V · C25 current and deposition unverified' : basis + ' · ' + point.amps + ' A · ' + volts + ' V';
    });
    panel.querySelector('table').before(label, output);
  }

  // Pin reviewed evidence, including conditions and conflicts. New revisions require
  // review before their rows reach the shared read-only stick lookup.
  const stickEvidence = [
    {id:'hobart-pipemaster70-e7010-p1-smaw-210420', product:'Pipemaster 70',
      digest:'f807a52f10e5252ee5846af055690e17a45dbd7ab98a0e65653f3b6683666146',
      names:['pipemaster70','pipemaster','70','hobart','brothers','e7010','7010','e7010p1','7010p1'],
      build: generalCurrent},
    {id:'esab-atomarc7018-125-smaw-20161026-web', product:'Atom Arc 7018', extension:true,
      digest:'b008438d5b8526c88b7702b0810b39e28bfe54d8a8ca352b285ec7986e24d25b',
      names:['esab','atom','arc','atomarc','atomarc7018','7018','e7018','h4r','e7018h4r','7018h4r'],
      build: separateCurrent},
    {id:'hyundai-s9016g-e9016g-smaw-catalog202602', product:'S-9016.G',
      digest:'ce499cd280611c2ef09b2fff4829a8f3b76556a1c6b689dd69a19afe1302e0a3',
      names:['hyundai','welding','s9016g','e9016','9016','e9016g','9016g'],
      build: positionalCurrent}
  ];
  const stickSizes = new Map([[3/32,'3/32'],[1/8,'1/8'],[5/32,'5/32'],[3/16,'3/16'],[15/64,'15/64']]);
  const amps = row => row.minA + '–' + row.maxA + ' A';

  function generalCurrent(r) {
    const arc = r.techniqueReview20261229;
    return {
      context:'DCEP only · General current. Typical arc length 1/8–1/4 in (' +
        [arc.minIn,arc.maxIn].map(n=>+(25.4*n).toFixed(3)).join('–') + ' mm).',
      notes:['The sheet flags a 15% out-of-position reduction and describes higher current and faster travel downhill. No position adjustment is applied. Verify progression with the manufacturer and WPS.',
        'The optimum and deposition test currents differ on 5/32 and 3/16 in. Test volts apply only to the indicated test. Certificate currents are separate. Metric classification unresolved.'],
      links:[...r.sourceTables.map((s,i)=>[['Sheet 210420 · pp 1–2','July 2009 · p 3','Oct 2018 · p 3','2025 · p 67 (text checked)'][i],s.sourceUrl]),
        ['Test certificate · Nov 2025',r.certificate.sourceUrl]],
      rows:r.currentRanges.map(row=>{
        const originals=r.sourceTables.map(s=>s.currentRanges.find(v=>v.diameterIn===row.diameterIn));
        const lows=originals.map(v=>v.minA), highs=originals.map(v=>v.maxA);
        const mean=a=>+(a.reduce((sum,v)=>sum+v,0)/a.length).toFixed(2);
        const shared=Math.max(...lows)<=Math.min(...highs) ? Math.max(...lows)+'–'+Math.min(...highs)+' A' : 'none';
        const dep=r.depositionExamples.find(v=>v.diameterIn===row.diameterIn);
        const cert=r.certificate.testSettings.find(v=>v.diameterIn===row.diameterIn);
        return {...row, label:'General DCEP', value:mean(lows)+'–'+mean(highs)+' A',
          detail:['Calculated average · '+originals.length+' publications. Shared interval '+shared+
            '. All four ranges agree at '+amps(row)+'.',
            'Sheet optimum '+row.optimumA+' A. Deposition test '+dep.currentA+' A at '+dep.voltageMinV+'–'+dep.voltageMaxV+
            ' V. Certificate test '+(cert ? cert.currentA+' A' : 'unavailable')+'.'], lows, highs};
      })
    };
  }

  function separateCurrent(r) {
    const [sheet,web]=r.publishedRangeSets;
    return {
      context:'Two sources · AC and DCEP are listed for the product online. Test polarity and position are unknown. No polarity-specific match.',
      notes:['No average. The 2016 length and matching test conditions are unknown. Repeated rows within one publication carry no extra weight. Voltages are unpaired. Arc length unknown.'],
      links:[['ESAB sheet · Oct 26, 2016 · p 1',sheet.sourceUrl],['ESAB US · Deposition Data',web.sourceUrl]],
      rows:r.comparison.map(c=>{
        const matching=s=>s.ranges.filter(row=>row.diameterIn===c.diameterIn);
        const historical=matching(sheet), current=matching(web);
        return {...c,polarities:[],label:'2016 / US web',value:amps(historical[0])+' / '+amps(current[0]),
          detail:[(c.endpointConflict?'Conflict. ':'')+'Numeric overlap '+c.numericOverlapA.join('–')+
            ' A. 2016 listed optima '+historical.map(v=>v.listedOptimalCurrentA).join(' and ')+' A.',
            ...current.map(v=>'US web · '+v.lengthIn+' in long · '+amps(v)+' · '+
              (v.voltageV==null?'voltage unknown':v.voltageV+' V listed separately'))]};
      })
    };
  }

  function positionalCurrent(r) {
    return {
      context:'AC or DCEP · One publication family. Use horizontal fillet only for HF. No horizontal groove or downhill row. Voltage and arc length unknown.',
      notes:['No vertical-up or overhead range for 15/64 in. The undated loose sheet labels its first group flat only. Position groups follow the current product sheet and February 2026 catalog.'],
      links:[['Product sheet · p 2',r.sourceUrl],['Catalog · Feb 2026 · p 71',r.sourceIdentity.corroboratingCatalog.url]],
      rows:r.publishedRangeSets[0].ranges.map(v=>({...v,nominalDiameterMm:v.diameterMmNominal,
        label:v.positions.join(' / '),value:amps(v),detail:[]}))
    };
  }

  // Only the separately reviewed subset of a publication is eligible for display.
  // Keep these isolated points out of wireCharts, interpolation and equipment lookup.
  const wirePointProfiles = [{
    id:'lincoln-superglaze5356-364-argon-web-20261213',
    digest:'a8c8719ff9da45bdd88f65471b252db0ee7928619ad8ecd510af9a7ce20a93a3',
    evidence:'manufacturerReinspection20261229', review:'documentaryReview20261230',
    aliases:['lincoln','electric','superglaze','superglaze5356','5356','er5356','gmaw','mig','aluminum','aluminium','wire'],
    sheet:'C8.05.4 · Jan 2026 · p. 1 sizes and gas',
    limits:'No procedure point for .072 in. The 3/32 and 1/8 in rows exceed the sheet’s general gas flow and lack matching packaging. Both are held. Do not substitute .045 in for 3/64 in or use the separate historical 208 A fillet example.'
  }];

  // Hash-bound, read-only grouped deposition test evidence. This profile deliberately
  // does not enter wireCharts, recommendation, paired settings, or reverse lookup.
  const depositionProfiles = [{
    id:'esab-ds7100ultra-ca-co2-deposition',
    digest:'6e60c3344623931734155e0038e8ec9c2aecf3a42e75e84a077b290b5304608c',
    manufacturer:'ESAB',
    sizes:[[.035,.9],[.045,1.2],[.052,1.4],[.0625,1.6]],
    aliases:['ESAB','Dual','Shield','DualShield','7100','Ultra','7100Ultra','FCAW-G','FCAW',
      'flux','cored','wire','mild','carbon','steel','deposition','E71T-1','E71T-9',
      'E71T-1C','E71T-9C','CO2','100%CO2'],
    corroborationLabel:'ESAB fact sheet · 237-en_US-FactSheet_Main-01 · 10/26/16 · p. 2'
  }];

  async function addDepositionReference(records,profile) {
    const found=records.filter(r=>r?.id===profile.id);
    if(found.length!==1 || !globalThis.crypto?.subtle)return;
    const record=found[0];
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(record))));
    if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==profile.digest)return;
    const panel=element('details','');
    panel.dataset.recordId=record.id;
    panel.append(element('summary',profile.manufacturer+' '+record.product+' · '+record.gas+' · Deposition data'),
      element('p',record.process+' · '+record.classification.join(' / ')+' · '+record.polarity+' · Mild steel; grade not stated.'),
      element('p','Published deposition test points for 100% CO2 only, not recommended operating ranges or a production WPS. The Canadian web table and dated 2016 fact sheet agree for these 16 rows; same manufacturer, not independent field trials.'));
    const groups=record.groups.map((group,i)=>{
      const section=element('section','');
      section.dataset.diameter=group.diameter;
      section.append(element('h4',group.diameter+' · '+profile.sizes[i][1]+' mm nominal'));
      const table=element('table','');
      table.className='quick-settings';
      const header=table.createTHead().insertRow();
      ['A','V','IPM','Eff. %','lb/h'].forEach(label=>header.append(element('th',label)));
      const body=table.createTBody();
      group.points.forEach((values,j)=>{
        const tr=body.insertRow();
        tr.dataset.sourceRowId=record.id+':'+group.diameter+':'+(j+1);
        values.forEach(value=>tr.insertCell().textContent=value);
      });
      section.append(table);panel.append(section);
      return section;
    });
    const source=sourceLink(record.sourceUrl);
    source.textContent='ESAB Canada · Specifications / Deposition Data · undated';
    const dated=sourceLink(record.corroboration);
    dated.textContent=profile.corroborationLabel;
    panel.append(element('p','Efficiency is published deposition efficiency, not arc-energy or heat-input efficiency. Nominal metric labels are manufacturer size designations, not calculated inch conversions.'),
      element('p','Machine, grade, thickness, joint, test position, transfer, CTWD, travel speed and gas flow are unreported. No C25 substitution, averaged settings, interpolation, duty, rotary or automatic equipment settings. Earlier gas-unbound ESO voltage conflict remains held.'),
      element('p','Compare a single row only; confirm the applicable WPS and equipment rating. Offline reference; original documents need a connection.'),source,element('br',''),dated);
    results.append(panel);
    const terms=[...profile.aliases,...record.classification].map(normalize);
    entries.push({panel,matches:()=>true,updateRows(tokens){
      // Preserve conditions and reject conflicting or unknown inputs; do not
      // treat arbitrary gas percentages or positions as product aliases.
      const parts=tokens.join(' ').replace(/\b100\s*%?\s*co[2₂]\b/g,'100%co2').split(' ').filter(Boolean);
      groups.forEach((group,i)=>{
        const size=electrodeSizeMatcher({diameterIn:profile.sizes[i][0],nominalDiameterMm:profile.sizes[i][1]},[record.polarity],terms,record.classification);
        group.hidden=!parts.every((raw,j)=>raw==='dc+' ||
          (raw==='7100' && !['in','mm','"'].includes(parts[j+1])) ||
          size(raw,normalize(raw),parts[j+1],parts[j-1]));
      });
      return groups.some(group=>!group.hidden);
    }});
  }

  // Two separately reviewed, hash-bound documentary scopes from one dated sheet.
  // These bands are not paired operating points and never enter calculator lookup.
  const gasRangeProfiles = [
    {id:'esab-ds7100ultra-2016-045-gas-ranges',
      digest:'2154457f91cd8ac6ff1c5298150349584d06aeb1dcab0a230f653329354829ab',
      diameterIn:.045,nominalDiameterMm:1.2,label:'.045 in',
      metricWfs:[[381,660],[660,965],[965,1321]],metricTtw:[[9.5,12.7],[12.7,19],[19,25.4]],
      inchTtw:['3/8–1/2','1/2–3/4','3/4–1']},
    {id:'esab-ds7100ultra-2016-1over16-gas-ranges',
      digest:'fab631bb488eedc018a66a141410a73e2bb687e196d6e1a310be1d22ec896480',
      diameterIn:1/16,nominalDiameterMm:1.6,label:'1/16 in',
      metricWfs:[[279,508],[508,762],[762,1067]],metricTtw:[[16,19],[19,25.4],[25.4,31.75]],
      inchTtw:['5/8–3/4','3/4–1','1–1.25']}
  ];

  async function addGasRangeReference(records,profile) {
    const found=records.filter(r=>r?.id===profile.id);
    if(found.length!==1 || !globalThis.crypto?.subtle)return;
    const record=found[0];
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(record))));
    if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==profile.digest)return;
    const panel=element('details','');
    panel.dataset.recordId=record.id;
    panel.append(element('summary','ESAB Dual Shield 7100 Ultra · '+profile.label+' · Gas-specific ranges'),
      element('p','FCAW-G · mild steel, exact grade unknown · '+profile.nominalDiameterMm+' mm manufacturer nominal size · DCEP (publisher product specifications).'),
      element('p','Separate recommended bands from ESAB 237-en_US_FactSheet_Main-01, 10/26/16. Each row contains independent intervals, not paired settings. Shared endpoints retain both bands. No averaging across gas, interpolation or automatic setting.'));
    const groups=record.groups.map((group,i)=>{
      const gas=i===0?'100% CO2':'75% Ar / 25% CO2 (C25)';
      const suffix=i===0?'C':'M';
      const classes=['E71T-1'+suffix,'E71T-9'+suffix,'E71T-1'+suffix+'-DH8','E71T-9'+suffix+'-DH8'];
      const section=element('section','');section.dataset.gas=i===0?'CO2':'C25';
      section.append(element('h4',gas+' · '+classes.slice(2).join(' / ')));
      const table=element('table','');table.className='quick-settings';
      const head=table.createTHead().insertRow();
      ['Band','A','V','WFS (IPM / cm/min)','TTW (in / mm)'].forEach(s=>head.append(element('th',s)));
      const body=table.createTBody();
      group.ranges.forEach((row,j)=>{
        const tr=body.insertRow();tr.dataset.sourceRowId=record.id+':'+section.dataset.gas+':'+(j+1);
        [String(j+1),row[0].join('–'),row[1].join('–'),row[2].join('–')+' / '+profile.metricWfs[j].join('–'),
          profile.inchTtw[j]+' / '+profile.metricTtw[j].join('–')].forEach(v=>tr.insertCell().textContent=v);
      });
      const link=sourceLink(record.sourceUrl+'#page='+(i+2));link.textContent='2016 ESAB sheet · PDF p. '+(i+2);
      section.append(table,link);panel.append(section);
      return {section,classes};
    });
    const source=sourceLink(typeof record.corroboration==='string'?record.corroboration:record.corroboration[0].url);
    source.textContent='ESAB product specifications · polarity';
    panel.append(element('p','TTW is tip-to-work, not bare-wire CTWD. Printed metric labels are retained separately; rounding can differ from exact conversions. One dated publication; the current web table repeats gas groups, so it is not used to assign gas or to average ranges.'),
      element('p','Position, joint, thickness, machine, gas flow, travel speed and measured current are unreported. No deposition inference, rotary/duty estimate, WPS import or equipment setting. Confirm the applicable WPS and manufacturer limits.'),source);
    results.append(panel);
    const baseTerms=['ESAB','Dual','Shield','DualShield','7100','Ultra','7100Ultra','FCAW-G','FCAW','flux','cored','wire','mild','carbon','steel','ranges','range','TTW','E71T-1','E71T-9','71T1','71T9'].map(normalize);
    entries.push({panel,matches:()=>true,updateRows(tokens){
      const parts=tokens.join(' ').replace(/\b75\s*%?\s*ar\s*[-/]?\s*25\s*%?\s*co[2₂]\b/g,'c25')
        .replace(/\b100\s*%?\s*co[2₂]\b/g,'co2').replace(/\b75\s*\/\s*25\b/g,'c25').split(' ').filter(Boolean);
      // A gas qualifier or a gas-specific class must match the same section.
      // Reject conflicting size, gas, polarity, or unknown conditions.
      groups.forEach(({section,classes},i)=>{
        const terms=[...baseTerms,...classes.map(normalize),i===0?'co2':'c25'];
        const match=electrodeSizeMatcher(profile,['DCEP'],terms,classes);
        section.hidden=!parts.every((raw,j)=> raw==='dc+' ||
          (raw==='7100' && !['in','mm','"'].includes(parts[j+1])) ||
          match(raw,normalize(raw),parts[j+1],parts[j-1]));
      });
      return groups.some(({section})=>!section.hidden);
    }});
  }

  // Existing CK Form 116 handoff: tungsten is an electrode reference, not filler,
  // and the separate explicit condition check never writes Settings or WPS inputs.
  const ckId='ck-form116-202312-332-ac-tungsten-balance';
  const ckHash='c2085dfc5a0c12920c7c3a1820b690c05a2a44ccfd451186bd2c670c76a92d10';
  let ckPanel=null;

  function ckExactCurrent(raw,unit,low,high) {
    // Compare decimal strings exactly. Never round a converted current to a
    // boundary or silently accept a different numeric unit.
    const s=raw.trim();
    if (!['A','kA'].includes(unit) || s.length>64 || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
    const [whole,frac='']=s.split('.');
    const scale=10n**BigInt(frac.length);
    const n=BigInt((whole||'0')+frac)*(unit==='kA'?1000n:1n);
    return n>=BigInt(low)*scale && n<=BigInt(high)*scale;
  }
  async function addCkReference(records) {
    const found=records.filter(r=>r?.id===ckId);
    if(found.length!==1 || !globalThis.crypto?.subtle)return;
    const record=found[0], digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(record))));
    if(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')!==ckHash)return;
    const dc=record.dcPolarityReview20261225;
    const rows=record.operatingRanges.map(r=>({...r,polarity:'AC'})).concat({
      id:dc.id,family:dc.family,polarity:dc.polarity,waveform:'Not applicable (DCEN)',currentA:dc.currentA
    });
    const products=new Map(record.identification.products.map(p=>[p.family,p]));
    const panel=addEntry('CK Worldwide · 3/32 in GTAW tungsten current reference',
      'Form 116 · December 2023 · p. 8 · selected grouped-family rows only. Argon; nominal 3/32 in; #8 cup (1/2 in inside diameter).',
      '', ['Family (catalog identification)','Polarity','Source waveform','Typical current (A)'],
      rows.map(r=>[r.family+' · '+products.get(r.family).aws,r.polarity,r.waveform,r.currentA.join('–')]),record.sourceUrl);
    ckPanel=panel;panel.dataset.recordId=record.id;
    panel.querySelector('a').textContent='Form 116 · December 2023 · p. 8';
    const catalog=sourceLink(record.identification.sourceUrl);catalog.textContent='Form 3010 · tungsten identification · p. 22';
    panel.append(catalog,element('p','Catalog identifies 2% ceriated EWCe-2 / WC20 (gray; T3327GC2, T3327GC2-3) and 0.8% zirconiated EWZr-8 / WZ8 (white; T3327GZ, T3327GZ-3). The current guide groups families, not individually rated part numbers. The catalog is not a second current publication.'),
      element('p','Exact 3/32 in = 2.38125 mm. Form 116 p. 8 prints 2.3 mm, p. 6 and the catalog print 2.4 mm. No metric-only selection. One publication per condition, unpaired current ranges only; no averaged or inferred DCEP, voltage, gas flow, position, tip geometry, pulse, travel, frequency, equipment or duty information. Other families are outside this selected subset, not prohibited.'),
      element('p','Waveform labels are source descriptions, not machine balance dial settings. This is arithmetic membership of a typical reference interval, not an equipment limit or job/WPS authorization. Verify procedure and equipment independently. Source documents require a connection.'));
    const tableRows=[...panel.querySelectorAll('tbody tr')];
    tableRows.forEach((tr,i)=>tr.dataset.sourceRowId=rows[i].id);
    const entry=entries.at(-1), common=['ck','worldwide','ckworldwide','gtaw','tig','tungsten','reference','current','argon','ar','3/32','in','cup','#8'];
    const matches=(row,raw)=>{
      if(common.includes(raw))return true;
      const product=products.get(row.family);
      if([row.family,product.aws,product.iso,product.tenPack,product.threePack].some(x=>normalize(x)===normalize(raw)))return true;
      if(raw===row.polarity.toLowerCase())return true;
      return row.polarity==='AC' && ((raw==='70%penetration'&&row.waveform==='70% penetration')||(raw==='50/50balanced'&&row.waveform==='50/50 balanced'));
    };
    entry.matches=()=>true;
    entry.updateRows=tokens=>{
      const parts=tokens.join(' ').replace(/\b70%\s+penetration\b/g,'70%penetration').replace(/50\/50\s+balanced\b/g,'50/50balanced').split(' ').filter(Boolean);
      tableRows.forEach((tr,i)=>tr.hidden=!parts.every(raw=>matches(rows[i],raw)));
      return tableRows.some(tr=>!tr.hidden);
    };

    const check=element('section','');check.dataset.ckConditionCheck='true';
    check.append(element('h4','Check an exact reference condition'),element('p','Choose the actual conditions below; no job or machine values are copied. Unknown or different conditions do not match.'));
    const grid=element('div','');grid.className='grid';check.append(grid);
    const controls={};
    function choice(key,label,options){
      const wrap=element('label',label), select=element('select','');select.dataset.ckField=key;
      for(const [value,title] of [['','Select / unknown'],...options]){const option=element('option',title);option.value=value;select.append(option);}
      wrap.append(select);grid.append(wrap);controls[key]=select;
    }
    choice('manufacturer','Manufacturer',[['CK Worldwide','CK Worldwide'],['Other','Other']]);
    choice('source','Current publication',[['form116','Form 116 Dec 2023 p. 8'],['form3010','Form 3010 identification only'],['Other','Other']]);
    choice('process','Process',[['GTAW','GTAW'],['GMAW','GMAW'],['SAW','SAW']]);
    choice('family','Tungsten family',[['ceriated','Ceriated'],['zirconiated','Zirconiated'],['lanthanated','Lanthanated'],['Other','Other']]);
    choice('size','Nominal size',[['3/32','3/32 in'],['1/8','1/8 in'],['2.3mm','2.3 mm only'],['2.4mm','2.4 mm only']]);
    choice('cup','Cup bore',[['8','#8 (1/2 in)'],['6','#6 (3/8 in)'],['Other','Other']]);
    choice('gas','Shielding gas',[['Argon','Argon'],['Helium','Helium'],['Other','Other or blend']]);
    choice('polarity','Polarity',[['AC','AC'],['DCEN','DCEN'],['DCEP','DCEP']]);
    choice('waveform','Waveform (source label)',[['70% penetration','70% penetration'],['50/50 balanced','50/50 balanced'],['Not applicable (DCEN)','Not applicable (DCEN)'],['dial70','Machine dial 70 / convention unknown']]);
    const currentWrap=element('label','Entered current'),current=element('input','');current.type='text';current.inputMode='decimal';current.dataset.ckField='current';currentWrap.append(current);grid.append(currentWrap);
    choice('unit','Current unit',[['A','A'],['kA','kA'],['Other','Other']]);controls.unit.value='A';
    const out=element('div','');out.dataset.ckResult='true';out.setAttribute('role','status');out.setAttribute('aria-live','polite');check.append(out);panel.append(check);
    const read=k=>controls[k].value;
    function update(){
      delete out.dataset.sourceRowId;
      const matched=read('manufacturer')==='CK Worldwide'&&read('source')==='form116'&&read('process')==='GTAW'&&read('size')==='3/32'&&read('cup')==='8'&&read('gas')==='Argon'
        ?rows.find(r=>r.family===read('family')&&r.polarity===read('polarity')&&r.waveform===read('waveform')):null;
      if(!matched){out.dataset.status='unmatched';out.textContent='No matching reviewed source condition. Confirm every field.';return;}
      const inside=ckExactCurrent(current.value,read('unit'),...matched.currentA);
      if(inside===null){out.dataset.status='invalid-current';out.textContent='Enter a nonnegative finite decimal current in A or kA.';return;}
      out.dataset.status=inside?'inside-reference':'outside-reference';out.dataset.sourceRowId=matched.id;
      out.textContent=(inside?'Inside':'Outside')+' reference: '+current.value.trim()+' '+read('unit')+'; '+matched.currentA.join('–')+' A. Arithmetic only; not a setting or qualification.';
    }
    check.addEventListener('input',update);check.addEventListener('change',update);update();
  }
  $('browseCkTungsten').addEventListener('click',()=>{
    $('consumableIndex').open=true;search.value='CK tungsten';filter();
    if(ckPanel){ckPanel.open=true;ckPanel.scrollIntoView({block:'start'});}
    else {search.focus();$('consumableIndex').scrollIntoView({block:'start'});}
  });

  // Existing Blue Max 308LSi scope: only the independently checked axial-spray
  // rows. Hold short-circuit gas discrepancies and all deposition guidance.
  const blueMaxId='lincoln-blue-max-mig-308lsi-gmaw-202310';
  const blueMaxSizes=[['.035',.035,0.9,'1/2 in'],['.045',.045,1.1,'1/2 in'],['1/16',1/16,1.6,'3/4 in']];
  const blueMaxSections=new Map();
  function blueMaxSection(record,profile,size) {
    const section=element('section','');
    section.dataset.profileId=profile.id;
    section.append(element('h4',size[0]+' in · '+size[2]+' mm manufacturer nominal · CTWD '+size[3]),
      element('p','Axial spray · 98% Ar / 2% O2 · DCEP. Typical published points; current is approximate. No row-specific position, joint, pass, thickness or gas flow is published.'));
    const table=element('table','');table.className='quick-settings';
    const header=table.createTHead().insertRow();
    ['Wire IPM','Approx. A','V','Source deposition status'].forEach(x=>header.append(element('th',x)));
    profile.points.forEach(point=>{
      const tr=(table.tBodies[0]||table.createTBody()).insertRow();
      tr.dataset.sourceRowId=point.id;
      [point.wfs,point.approxAmps,point.volts,point.publishedDeposition.unitConflict?'Unit conflict — held':'Rounding-compatible — reference only'].forEach(x=>tr.insertCell().textContent=x);
    });
    section.append(table);
    return section;
  }
  function blueMaxNotes(record) {
    const notes=[
      element('p','The two dated publications repeat the same operating rows, not independent weld trials. No ranges manufactured from single-voltage points and no interpolation.'),
      element('p','Short-circuit guidance held: the 2020 sheet product gas lists oxygen but its operating table and 2023 catalog list carbon dioxide in the helium blend. All 13 short-circuit rows and ten calculated voltage ranges remain held.'),
      element('p','Across all 27 source rows, 19 deposition unit pairs conflict under the printed-rounding check. No deposition calculation or travel, rotary or duty inference. Exact printed values and conflicts remain in the register; this card does not select a controlling unit.'),
      element('p','All positions is a product listing, not a demonstrated row condition. No qualification, thickness-specific advice, automatic setting or WPS import. Confirm the actual applicable WPS and equipment. Source documents require a connection.')
    ];
    for(const pub of record.publications){
      const link=sourceLink(pub.sourceUrl);link.textContent=pub.edition+' · '+pub.section;const line=element('p','');line.append(link);notes.push(line);
    }
    return notes;
  }
  async function addBlueMaxReference(records) {
    const found=records.filter(r=>r?.id===blueMaxId);
    if(found.length!==1 || !globalThis.crypto?.subtle)return;
    const record=found[0];
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(record))));
    if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!=='13b0765799546bf59bac7a7694c397cdbba9a24b5abae14fcb0b7a4b6d0fbc74')return;
    const panel=element('details','');panel.dataset.recordId=record.id;
    panel.append(element('summary','Lincoln Electric Blue Max MIG 308LSi · Axial spray evidence'),
      element('p','AWS A5.9 ER308Si / ER308LSi · GMAW · 304/304L stainless product reference.'));
    const groups=blueMaxSizes.map((size,i)=>{
      const section=blueMaxSection(record,record.profiles[i+2],size);
      const view=element('section','');view.dataset.recordId=record.id;view.dataset.publishedPaired='true';
      view.append(element('strong','Lincoln Electric Blue Max MIG 308LSi · read-only axial-spray reference'),
        section.cloneNode(true),...blueMaxNotes(record));
      blueMaxSections.set(size[0],view);
      panel.append(section);
      return {size,section};
    });
    panel.append(...blueMaxNotes(record));results.append(panel);
    const terms=['lincoln','electric','blue','max','bluemax','mig','gmaw','308lsi','308si','er308lsi','er308si','stainless','steel','304','304l','axial','spray','wire','reference','evidence','98ar2o2'].map(normalize);
    entries.push({panel,matches:()=>true,updateRows(tokens){
      const parts=tokens.join(' ').replace(/\b98\s*%?\s*ar\s*[-/]?\s*2\s*%?\s*o[2₂]\b/g,'98ar2o2').split(' ').filter(Boolean);
      groups.forEach(({size,section})=>{
        const match=electrodeSizeMatcher({diameterIn:size[1],nominalDiameterMm:size[2]},['DCEP'],terms,record.classification);
        section.hidden=!parts.every((raw,j)=>raw==='dc+'||match(raw,normalize(raw),parts[j+1],parts[j-1]));
      });
      return groups.some(({section})=>!section.hidden);
    }});
  }
  function showBlueMaxReference(wire,process,material) {
    if(!wire.endsWith(' · Blue Max MIG 308LSi'))return false;
    const out=$('recResult'),size=blueMaxSizes.find(x=>wire==='ER308LSi '+x[0]+' in · Blue Max MIG 308LSi');
    if(!size || process!=='GMAW spray'||material!=='Stainless steel 304/304L'||
      $('indGas').value!=='98% Ar / 2% O2'||$('indPol').value!=='DCEP'||
      $('indCTWD').value!==size[3]||$('indTableUse').value!=='reference'||
      $('indTableFlow').value!==''||!['Flat','Horizontal'].includes($('indPos').value)){
      out.textContent='No matching reviewed Blue Max MIG 308LSi reference. For documentary axial spray only select the exact size, 304/304L, 98% Ar / 2% O2, DCEP, specified CTWD ('+(size?.[3]||'unknown')+'), Flat or Horizontal comparison context, Published table reference and no gas-flow override. Row position is unverified. Short circuit and pulse guidance are held.';return true;
    }
    const ref=blueMaxSections.get(size[0]);
    if(ref)out.replaceChildren(ref.cloneNode(true));
    else out.textContent='Reviewed Blue Max MIG 308LSi publication unavailable. Reconnect and reload the settings register.';
    return true;
  }

  // Each pass has a single travel speed shared by its simultaneous electrodes.
  // Bind the review to the complete record, including pole order and source conflicts.
  const tandemProfiles = [{
    id:'hyundai-s900sp-a2-4mm-x70-tandem-rev03',
    digest:'9892d6db761273f53abc203b2b41bcee137bd77715c6cc1e31081d93efc0dc45',
    report:'Rev. 03 · Welding Conditions, p. 7',
    catalog:'English 15th edition · Typical Welding Parameters, p. 173',
    context:'API 5L X70 · 15.9 mm double-V test · room temperature preheat',
    aliases:['Hyundai','Welding','EA2','F9A2-EA2-G','X70','API','5L']
  }];

  function appendPassTime(panel, passes) {
    const length=element('input','');
    length.type='text';
    length.inputMode='decimal';
    length.autocomplete='off';
    const label=element('label','Seam length on each side');
    label.append(length);
    const units=element('select','');
    units.append(new Option('Millimetres','mm'),new Option('Inches','in'));
    const unitLabel=element('label','Length unit');
    unitLabel.append(units);
    const fields=element('div','');
    fields.className='grid';
    fields.append(label,unitLabel);
    const output=element('output','');
    output.setAttribute('aria-live','polite');
    const show=n=>n<0.01?'<0.01 s':Number(n.toFixed(2))+' s';
    function calculate(){
      const raw=length.value.trim();
      const mm=Number(raw)*(units.value==='in'?25.4:1);
      const times=passes.map(p=>mm*6/p.travelCmMin);
      const total=times.reduce((a,b)=>a+b,0);
      if(!raw){output.textContent='';return;}
      if(!/^(?:\d+\.?\d*|\.\d+)$/.test(raw) || !Number.isFinite(total) || times.some(t=>t<=0)){
        output.textContent='Use a positive decimal length in the selected unit.';
        return;
      }
      output.textContent='Calculated travel only · '+passes.map((p,i)=>p.side+' '+show(times[i])).join(' + ')+
        ' · total '+show(total);
    }
    length.addEventListener('input',calculate);
    units.addEventListener('change',()=>{length.value='';calculate();length.focus();});
    panel.append(element('h4','How long for both sides?'),fields,output,
      element('p','Both wires move together. Count each side once. Seconds per side = length in mm × 6 ÷ speed in cm/min. Total uses unrounded times. Excludes starts, stops, handling and setup.'));
  }

  async function addTandemTest(records,profile){
    const found=records.filter(r=>r?.id===profile.id);
    if(found.length!==1 || !globalThis.crypto?.subtle)return;
    const record=found[0];
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(record))));
    if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==profile.digest)return;
    const pair=record.consumable, passes=record.passConditions;
    const pole=p=>p.polarity+' · '+p.currentA+' A / '+p.voltageV+' V';
    const panel=addEntry(record.manufacturer+' · '+pair.flux+' × '+pair.electrode+' · '+pair.diameterMm.toFixed(1)+' mm tandem '+record.process+' · Travel time',
      'Published test only · '+profile.context+'. '+record.classification+'. Follow the approved WPS. No equipment settings are changed.',
      '',['Pass','Lead','Trail','Travel'],passes.map(p=>[p.passNumber+' · '+p.side,pole(p.lead),pole(p.trail),p.travelCmMin+' cm/min']),record.sourceUrl);
    panel.dataset.recordId=record.id;
    panel.querySelectorAll('tbody tr').forEach((tr,i)=>tr.dataset.sourceRowId=record.id+':'+passes[i].side);
    const report=panel.querySelector('a');
    report.textContent=profile.report;
    const catalog=sourceLink(record.publicationEvidence[1].url);
    catalog.textContent=profile.catalog;
    appendPassTime(panel,passes);
    panel.append(element('p','Stick-out in both passes · lead '+passes[0].lead.stickOutMm+' mm, trail '+passes[0].trail.stickOutMm+' mm. Both source tables confirm the trailing currents shown. Earlier text extraction mixed the two sides.'),
      element('p','Separate test points. Position, CTWD, wire feed, deposition and AC power unknown. No averaging, heat input, duty cycle, rotary settings or qualification inferred. Source documents require a connection.'),
      report,element('br',''),catalog);
    const terms=[...profile.aliases,pair.flux,pair.electrode,record.process,'tandem','submerged','arc','travel','time','flux','wire'].map(normalize);
    const match=electrodeSizeMatcher({diameterIn:null,nominalDiameterMm:pair.diameterMm},['AC','DCEP'],terms);
    // Discover the complete pair. No per-pole selection or cross-pass combinations.
    entries.at(-1).matches=(raw,token,next,prev)=>raw==='dc+' || match(raw,token,next,prev);
  }

  async function addWirePoints(records,profile) {
    const found=records.filter(r=>r?.id===profile.id);
    if (found.length!==1 || !globalThis.crypto?.subtle) return;
    const record=found[0], review=record[profile.review], evidence=record[profile.evidence];
    if (review?.verificationStatus!=='independently validated' || !evidence) return;
    const bytes=new TextEncoder().encode(JSON.stringify(record));
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if (Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==profile.digest) return;
    const rows=evidence.rows.filter(r=>review.included.includes(r.id));
    const panel=element('details','');
    panel.dataset.recordId=record.id;
    panel.append(element('summary',evidence.product+' · '+evidence.classification+' · '+evidence.manufacturer),
      element('p',evidence.process+' · Published typical points for comparison only. Each size has one feed, voltage and approximate current. No averaging or interpolation.'),
      element('p','Position, transfer mode, joint, base grade, thickness and travel are unknown. Check your WPS and manufacturer limits. No equipment settings are changed.'));
    const sections=rows.map(row=>{
      const section=element('section','');
      section.dataset.sourceRowId=row.id;
      const range=values=>values.join('–');
      section.append(element('strong',row.nominalDiameterLabelIn+' in · '+row.diameterMmNominal+' mm nominal'),
        element('div',row.wfsIpm+' IPM ('+row.publishedWfsMMin+' m/min) · '+row.voltageV.toFixed(1)+' V · ≈'+row.approxCurrentA+' A'),
        element('div',row.gas+' · '+row.polarity+' · '+range(row.publishedGasFlowCfh)+' CFH ('+range(row.publishedGasFlowLMin)+' L/min)'),
        element('div','CTWD '+range(row.publishedCtwdIn)+' in ('+range(row.publishedCtwdMm)+' mm)'),
        element('p','Package codes · '+row.packagingCodes.join(', ')));
      panel.append(section);
      return section;
    });
    const label=element('label','Arc time (seconds) · check wire fed at constant speed');
    const input=element('input','');
    input.type='number';input.step='any';input.min='0';input.inputMode='decimal';
    label.append(input);
    const output=element('div','');
    output.setAttribute('role','status');
    function calculate(){
      output.replaceChildren();
      if (!input.value && !input.validity.badInput) return;
      const seconds=input.valueAsNumber;
      const lengths=rows.map(r=>r.wfsIpm*seconds/60);
      if (!(seconds>0) || !lengths.every(Number.isFinite)) {
        output.textContent='Enter a positive time in seconds.';
        return;
      }
      const format=n=>n<0.0001 ? '<0.0001' : String(Number(n.toFixed(4)));
      rows.forEach((row,i)=>{
        if (!sections[i].hidden) output.append(element('div',row.nominalDiameterLabelIn+' in wire · '+
          format(lengths[i])+' in fed ('+format(lengths[i]*0.0254)+' m)'));
      });
    }
    input.addEventListener('input',calculate);
    panel.append(label,output,element('p','Calculated wire fed = IPM × seconds ÷ 60. Excludes run-in and burnback. Deposition and weld travel remain unknown.'),
      element('p',profile.limits),element('p','Offline reference. Original documents need a connection.'));
    for (const [title,url] of [['Undated family table · Typical Operating Procedures',review.sourceUrl],[profile.sheet,review.sheetUrl]]) {
      const link=sourceLink(url);link.textContent=title;panel.append(link,element('br',''));
    }
    results.append(panel);
    entries.push({panel,matches:()=>true,updateRows(tokens){
      const parts=tokens.join(' ').replace(/\b100\s*%\s*(argon|ar)\b/g,'100%ar').split(' ').filter(Boolean);
      rows.forEach((row,i)=>{
        const size=electrodeSizeMatcher({diameterIn:row.diameterIn,nominalDiameterMm:row.diameterMmNominal},[row.polarity],[]);
        sections[i].hidden=!parts.every((raw,j)=>{
          if (profile.aliases.includes(raw) || row.packagingCodes.includes(raw.toUpperCase())) return true;
          if (row.gas==='100% Ar' && ['ar','argon','100%ar','100ar'].includes(raw)) return true;
          if (raw==='dc+') return row.polarity==='DCEP';
          return size(raw,normalize(raw),parts[j+1],parts[j-1]);
        });
      });
      calculate();
      return sections.some(section=>!section.hidden);
    }});
  }

  function matchesStickRow(row,names,tokens) {
    const size=electrodeSizeMatcher(row,row.polarities,'');
    const positions=row.positions||[];
    const words=tokens.join(' ').replace(/horizontal fillet/g,'hf').replace(/vertical up(hill)?/g,'vup');
    const filters={flat:'Flat',hf:'Horizontal fillet',horizontalfillet:'Horizontal fillet',
      vup:'Vertical up',verticalup:'Vertical up',verticaluphill:'Vertical up',oh:'Overhead',overhead:'Overhead'};
    const parts=words.split(' ');
    const polarities=new Set(parts.filter(t=>['dc+','dc-','dcep','dcen','ac'].includes(t))
      .map(t=>t==='dc+'?'dcep':t==='dc-'?'dcen':t));
    if (polarities.size>1) return false;
    return parts.every((raw,i)=>{
      const token=normalize(raw);
      if (filters[token]) return positions.includes(filters[token]);
      if (['smaw','stick','rod','electrode','nogas'].includes(token)) return true;
      if (raw==='no' && parts[i+1]==='gas' || raw==='gas' && parts[i-1]==='no') return true;
      if (raw==='dc+' || raw==='dc-') return row.polarities.includes(raw==='dc+'?'DCEP':'DCEN');
      if (names.includes(token) && (!/^\d+$/.test(token) || raw===token) && !['in','mm','"'].includes(parts[i+1])) return true;
      return size(raw,token,parts[i+1],parts[i-1]);
    });
  }

  async function addStickEvidence(records,profile) {
    const found=records.filter(r=>r?.id===profile.id);
    if (found.length!==1 || !globalThis.crypto?.subtle) return;
    const parent=found[0], r=profile.extension ? parent.additionalDiameterEvidence : parent;
    if (!r || r.product!==profile.product || parent.verificationStatus!=='independently validated' ||
        ['manufacturer','process','classification','product'].some(k=>parent[k]!==r[k])) return;
    const bytes=new TextEncoder().encode(JSON.stringify(r));
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if (Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==profile.digest) return;
    const {context,notes,links,rows}=profile.build(r);
    const panel=element('details','');
    panel.dataset.recordId=profile.id;
    panel.append(element('summary',r.product+' · '+r.classification+' · '+r.manufacturer),
      element('p','SMAW · No external gas · '+context));
    const sections=rows.map(row=>{
      const section=element('section','');
      section.append(element('strong',stickSizes.get(row.diameterIn)+' in · '+row.nominalDiameterMm+
        ' mm nominal · '+row.label),element('div',row.value));
      for (const line of row.detail) section.append(element('div',line));
      if (row.lows) {
        const math=element('details','');
        math.append(element('summary','Check the average'));
        appendAverageCalculation(math,row.lows,row.highs,'A');
        section.append(math);
      }
      panel.append(section,element('br',''));
      return section;
    });
    for (const note of notes) panel.append(element('p',note));
    panel.append(element('p','Reference only. No verified travel speed or voltage/current settings for your joint. Follow the approved WPS and product limits. No equipment or draft changes.'));
    for (const [label,url] of links) {
      const link=sourceLink(url);
      link.textContent=label;
      panel.append(link,element('br',''));
    }
    results.append(panel);
    entries.push({panel,matches:()=>true,updateRows(tokens){
      sections.forEach((section,i)=>{
        section.hidden=!matchesStickRow(rows[i],profile.names,tokens);
        section.nextElementSibling.hidden=section.hidden;
      });
      return sections.some(section=>!section.hidden);
    }});
  }

  function filter() {
    const rawTokens = search.value.trim().toLowerCase().split(/\s+/).filter(token => normalize(token));
    const tokens = rawTokens.map(normalize);
    // A dual gas classification search returns the family for comparison.
    const queryTerms = tokens.map(token => /^(e)?71t1cm$/.test(token) ? '71t1' : token);
    let count = 0;
    for (const {panel, terms, matches, updateRows} of entries) {
      panel.hidden = !queryTerms.every((token, index) =>
        matches ? matches(rawTokens[index], token, rawTokens[index + 1], rawTokens[index - 1], rawTokens) : terms.includes(token));
      if (!panel.hidden && updateRows) panel.hidden = !updateRows(rawTokens);
      if (!panel.hidden) count++;
    }
    $('consumableCount').textContent = count ? count + (count === 1 ? ' matching chart' : ' matching charts') : 'No matching charts. Try a shorter name or another size.';
  }

  // Bind both dated source sets to the exact reviewed product, size and polarity.
  // Never combine columns by nominal family name or average different products.
  function reviewedRodRows(record, profile) {
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const evidence=record.indexRangeEvidence;
    const polarities=['DCEP','AC'];
    if (!evidence || record.product!==profile.product || record.process!=='SMAW' ||
        !same(record.classification,profile.classes) || !same(record.materialGrades,profile.grades) ||
        !same(record.polarities,polarities) || record.preferredPolarity!=='DCEP' ||
        record.sourceUrl!==profile.sheetUrl || record.corroboration?.sourceUrl!==profile.catalogUrl ||
        !record.edition?.includes(profile.sheet) || !record.edition?.includes('August 2025') ||
        record.units?.diameter!=='in' || record.units?.current!=='A' ||
        evidence.manufacturer!=='Lincoln Electric' || evidence.process!=='SMAW' ||
        evidence.units?.diameter!=='in' || evidence.units?.nominalDiameter!=='mm' ||
        evidence.units?.current!=='A' || evidence.gas!==null || evidence.flux!=='integral electrode coating' ||
        evidence.positionScope!=='general published current ranges, not position-adjusted' ||
        !same(evidence.positions,['Flat','Horizontal','Vertical-up','Overhead']) ||
        !same(evidence.excludedPositions,['Vertical-down']) ||
        !evidence.unknownFields || !same(Object.keys(evidence.unknownFields),
          ['voltage','travelSpeed','deposition','electrodeExtension','equipment','joint','pass','thickness','qualification']) ||
        Object.values(evidence.unknownFields).some(v=>v!==null)) return null;
    const sets=evidence.sourceSets;
    const sourceKeys=['lincoln:'+profile.sheet+':202508','lincoln:C1.10:202310'];
    const urls=[profile.sheetUrl,profile.catalogUrl];
    const editions=[profile.sheet+' · 08/25','C1.10 · 10/23'];
    const sections=['PDF p. 1 operating current table; p. 2 issue date',
      'Printed '+profile.page+' / PDF p. '+profile.leaf+' operating current table; PDF p. 658 issue date'];
    if (!Array.isArray(sets) || sets.length!==2 || !sets.every((set,i)=>
        set.publicationKey===sourceKeys[i] && set.sourceUrl===urls[i] &&
        set.edition===editions[i] && set.section===sections[i] &&
        Array.isArray(set.ranges) && set.ranges.length===8) ||
        !Array.isArray(record.currentRanges) || record.currentRanges.length!==4 ||
        !Array.isArray(evidence.calculatedRanges) || evidence.calculatedRanges.length!==8) return null;
    const rows=[];
    for (const [i,[diameterIn,nominalDiameterMm,minA,maxA]] of reviewedRodSizes.entries()) {
      const legacy=record.currentRanges[i];
      if (!legacy || legacy.diameterIn!==diameterIn || legacy.minA!==minA || legacy.maxA!==maxA) return null;
      for (const [j,polarity] of polarities.entries()) {
        const index=i*2+j, sources=sets.map(set=>set.ranges[index]);
        if (!sources.every(row=>row && row.diameterIn===diameterIn &&
            row.nominalDiameterMm===nominalDiameterMm && row.polarity===polarity &&
            row.minA===minA && row.maxA===maxA)) return null;
        const lows=sources.map(row=>row.minA), highs=sources.map(row=>row.maxA);
        const n=sources.length, lowSumA=lows.reduce((a,b)=>a+b,0), highSumA=highs.reduce((a,b)=>a+b,0);
        const meanMinA=lowSumA/n, meanMaxA=highSumA/n;
        const commonOverlap=[Math.max(...lows),Math.min(...highs)];
        const conflict=sources.some(row=>row.minA!==commonOverlap[0] || row.maxA!==commonOverlap[1]);
        const calculated={diameterIn,nominalDiameterMm,polarity,sourceCount:n,lowSumA,highSumA,meanMinA,meanMaxA,commonOverlap,conflict};
        if (!evidence.calculatedRanges[index] ||
            Object.keys(calculated).some(k=>!same(calculated[k],evidence.calculatedRanges[index][k]))) return null;
        rows.push({...calculated,sources});
      }
    }
    return {rows,sets,evidence};
  }

  function addRod(record, profile) {
    const reviewed=reviewedRodRows(record,profile);
    if (!reviewed) return;
    const {rows,sets}=reviewed;
    // Both discovery and Settings consume the same verified publication rows.
    rodReferences.set(record.id, {record,...reviewed});
    const title=record.product+' · '+record.classification.join(' / ');
    const context='SMAW · DCEP preferred; AC also published · No external shielding gas · Flat, horizontal, vertical-up or overhead. Vertical-down excluded. '+record.applicability;
    const panel=addEntry(title,context,'',
      ['Nominal size / polarity','Calculated current range','Source ranges / overlap'],
      rows.map(row=>{
        const label=electrodeSize(row)+' · '+row.nominalDiameterMm+' mm · '+row.polarity;
        const mean=row.meanMinA+'–'+row.meanMaxA+' A';
        const calculations='Low: '+row.lowSumA+'/'+row.sourceCount+'; high: '+row.highSumA+'/'+row.sourceCount;
        return [label,mean+' · '+row.sourceCount+' publications · '+calculations,
          '08/25: '+row.sources[0].minA+'–'+row.sources[0].maxA+' A; 10/23: '+row.sources[1].minA+'–'+row.sources[1].maxA+' A. Published ranges agree. Common overlap '+row.commonOverlap.join('–')+' A.'];
      }),record.sourceUrl);
    panel.dataset.recordId=record.id;
    panel.querySelector('a').textContent=sets[0].edition+' · PDF p. 1';
    const catalog=sourceLink(sets[1].sourceUrl);
    catalog.textContent=sets[1].edition+' · '+profile.page;
    panel.append(catalog,element('p','Equal weight per distinct publication. Metric sizes are published nominal aliases, not exact conversions. Current intervals are general, not position-specific adjusted values.'),
      element('p',record.limitations+' No automatic settings or qualification claim. Follow the approved WPS and manufacturer limits. Card available offline; external source documents require a connection.'));
    const terms=['lincoln','electric','tech-rod','techrod','tech','rod','SMAW','stick','stainless','steel','covered','electrode',
      ...profile.grades,...profile.classes,...profile.classes.map(c=>c.slice(1)),
      profile.product.split(' ').at(-1),...profile.classes.map(c=>c.slice(1).split('-')[0]),
      'flat','horizontal','overhead','uphill','vertical-up','vertical-uphill','verticalup','verticaluphill','none'].map(normalize);
    const matchRow=(row,raw,token,next,previous)=>{
      if (raw==='dc+') return row.polarity==='DCEP';
      if (raw==='vertical') return ['up','uphill'].includes(next);
      if (raw==='up') return previous==='vertical';
      if (raw==='no') return next==='gas';
      if (raw==='gas') return previous==='no';
      // Material/product numeric identifiers are not diameter values.
      if ([...profile.grades,...profile.classes.map(c=>c.slice(1).split('-')[0])].includes(raw.toUpperCase()) && !['in','mm','"'].includes(next)) return true;
      return electrodeSizeMatcher(row,[row.polarity],terms,profile.classes)(raw,token,next,previous);
    };
    const lines=[...panel.querySelectorAll('tbody tr')];
    for (const [i,line] of lines.entries()) {
      line.dataset.nominalIn=rows[i].diameterIn;
      line.dataset.polarity=rows[i].polarity;
    }
    const entry=entries.at(-1);
    entry.matches=(raw,token,next,previous)=>rows.some(row=>matchRow(row,raw,token,next,previous));
    entry.updateRows=tokens=>{
      let count=0;
      lines.forEach((line,i)=>{
        line.hidden=!tokens.every((raw,j)=>matchRow(rows[i],raw,normalize(raw),tokens[j+1],tokens[j-1]));
        if (!line.hidden) count++;
      });
      return count>0;
    };
  }

  // Reviewed documentary products share this adapter; they never enter setting lookups.
  const documentaryProfiles = new Map([
    ['uswc-turbaloy625-mc-gtaw-5837-reva', {
      identity: {
        manufacturer: 'United States Welding Corporation', product: 'Turbaloy625', grade: 'MC',
        stockIdentity: '5837-V per manufacturer directory; V=MC', process: 'GTAW',
        classification: 'ERNiCrMo-3 manufacturer SDS family label; exact lot/grade certification not verified',
        sourceUrl: 'https://usweldingcorp.com/TDS/tds5837.pdf#page=1',
        edition: 'USWC Data Sheet5837,RevisionA,undated'
      },
      stock: '5837-V', gas: 'Pure argon', gasText: 'Pure argon required for GTAW',
      aliases: ['USWC', 'Turbaloy625', 'Turbaloy', '625', 'MC', '5837-V', 'ERNiCrMo-3', 'GTAW', 'TIG', 'pure', 'argon', 'nickel'],
      directory: 'https://usweldingcorp.com/technical-data/tds-sds-nickel-base-alloys/',
      sds: 'https://usweldingcorp.com/SDS/sds5837.pdf#page=1'
    }]
  ]);

  function addDocumentaryReference(record, profile) {
    if (!profile || record.verificationStatus !== 'independently validated' ||
        Object.entries(profile.identity).some(([key, value]) => record[key] !== value)) return;
    const gas = record.publishedShieldingGas, accounting = record.publicationAccounting;
    if (!gas || gas.gas !== profile.gas || gas.sourceText !== profile.gasText ||
        gas.flow !== null || gas.quantifiedPurityPercent !== null ||
        !record.unknownOperatingFields || Object.keys(record.unknownOperatingFields).length !== 16 ||
        Object.values(record.unknownOperatingFields).some(value => value !== null) ||
        accounting?.gasPublicationCount !== 1 || accounting.comparablePublishedCurrentRanges !== 0 ||
        accounting.calculatedAverage !== null || accounting.densityAverage !== null ||
        !record.corroboration?.some(source => source.url === profile.directory) ||
        !record.corroboration?.some(source => source.url === profile.sds)) return;
    const panel = addEntry(record.product + ' · ' + record.grade + ' · ' + profile.stock,
      record.manufacturer + ' · ' + record.process + ' · Identification and gas reference only.', '',
      ['Reference', 'Published evidence'], [
        ['Product / stock', record.grade + ' grade · ' + profile.stock + '. Stock suffix V identifies MC; document Revision A is separate.'],
        ['Classification provenance', record.classification],
        ['Shielding gas', profile.gasText + '. Purity percentage and flow unknown.'],
        ['Operating conditions', 'Current, voltage, polarity, diameter, position and travel unknown. No operating range or calculated average.'],
        ['Publication', record.edition + ' · 1 gas publication.']
      ], record.sourceUrl);
    for (const [label, url] of [['Manufacturer stock directory', profile.directory], ['Product-family SDS', profile.sds]]) {
      const link = sourceLink(url); link.textContent = label; panel.append(link);
    }
    panel.append(element('p', 'No automatic equipment settings or qualification claim. Follow the approved procedure and exact product documentation. This card is available offline; external source documents require a connection.'));
    const tokens = new Set([...profile.aliases, ...record.manufacturer.split(/\s+/)].map(normalize));
    entries.at(-1).matches = (raw, token) => tokens.has(token);
  }

  // Reviewed paired documentary tests: no settings/automation lookup or equipment
  // writeback. One manifest fixes source identity and conditions; the shared card
  // uses the same register rows in index and manual energy calculator.
  const documentaryPairProfiles = new Map([
    ['kobelco-us29-af490e-4mm-two-run-kwt2014v17n2', {
      identity:{
        manufacturer:'Kobe Steel Ltd. (KOBELCO)', product:'FAMILIARC US-29 / AF-490E',
        process:'SAW', classification:'AWS A5.17 F7A2-EM12K; F6P4-EM12K (pair classifications; edition not stated)',
        sourceUrl:'https://www.kobelco.co.jp/english/products/welding/weldingtoday/pdf/kwt2014-02.pdf#page=3',
        edition:'KOBELCO Welding Today Vol. 17 No. 2 (2014); AWS A5.17 edition not specified'
      },
      conditions:{
        manufacturer:'Kobe Steel Ltd. (KOBELCO)',process:'SAW',electrode:'US-29',
        electrodeClassification:'EM12K (as constituent of AWS A5.17 named pair classification)',
        flux:'AF-490E',fluxClassification:'ISO 14174 S A AB 1 (separate undated manufacturer handbook)',
        fluxElectrodeClassifications:['F7A2-EM12K','F6P4-EM12K'],diameterMmNominal:4,
        polarity:'DCEP',baseMaterial:'JIS G3106 SM400B',plateMaxThicknessMm:16,plateActualThicknessMm:null,
        position:'flat arrangement shown; test position designation not explicitly printed'
      },
      rows:[[1,750,32,60,30],[2,700,32,55,30]],
      temperature:'room temperature',
      unknown:['wireFeedSpeed','depositionRate','ctwd','fluxDepth','gas','rootOpening','bevelAngle','rootFace',
        'actualJointLength','dutyCycle','rotaryDiameter','measuredEfficiency','operatingRangeEndpoints','actualPlateThickness','numericPreheatInterpass'],
      evidence:[
        ['kobelco-kwt-2014-v17n2','https://www.kobelco.co.jp/english/products/welding/weldingtoday/pdf/kwt2014-02.pdf#page=3','2014 Vol.17 No.2','Article · 2014, pp. 3–4, Fig. 2 & Tables 2/5'],
        ['kobelco-handbook-quick-view-339-undated','https://www.kobelco-welding.jp/handbook/products/view/339/','Undated live product page; accessed 2026-12-28','Manufacturer handbook · identity only'],
        ['dnv-taw000040t-rev1-20231024','https://www.kobelco-welding.jp/company/certification/DNV/US-29%2CAF-490E_FUKUCHIYAMA_DNV_202810.pdf#page=1','DNV TAW000040T rev.1, issued 2023-10-24; printed expiry 2028-10-16','DNV TAW000040T rev. 1 · documentary scope only']
      ],
      conflict:[
        ['https://www.kobelco.co.jp/english/products/welding/weldingtoday/pdf/kwt2014-02.pdf#page=4','2014 Vol.17 No.2','printed p.6 §5 Table 17',[300,350],[1,2]],
        ['https://www.kobelco-welding.jp/handbook/products/view/339/','undated handbook page','Redrying of flux',[200,300],[1,1]]
      ],
      aliases:['KOBELCO','Kobe','Steel','FAMILIARC','US-29','AF-490E','SAW','submerged','arc','EM12K','F7A2-EM12K','F6P4-EM12K','DCEP','flat','SM400B','butt','two-run'],
      description:'Historical two-run butt weld on JIS G3106 SM400B; flat arrangement shown (position designation not printed). 16 mm maximum shown, actual coupon thickness unknown. 30 mm electrode extension (not CTWD); room-temperature preheat/interpass, no numeric temperature.',
      scopeNote:'DNV TAW000040T rev. 1 (2023-10-24; printed expiry 2028-10-16) corroborates the pair and two-run flat scope up to 16 mm. Certificate validity and job approval not confirmed; broader diameter/polarity scope does not extend these test rows.'
    }]
  ]);

  function addDocumentaryPair(record, profile) {
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const matches=(actual,expected)=>actual && Object.keys(expected).every(k=>same(actual[k],expected[k]));
    if (record.verificationStatus!=='independently validated' || !matches(record,profile.identity) ||
        !matches(record.consumable,profile.conditions) ||
        !record.unreported || Object.keys(record.unreported).length!==profile.unknown.length ||
        profile.unknown.some(k=>record.unreported[k]!==null) ||
        !Array.isArray(record.publicationEvidence) || !same(record.publicationEvidence.map(s=>[s.publicationId,s.sourceUrl,s.edition]),profile.evidence.map(s=>s.slice(0,3))) ||
        record.sourceConflict?.status!=='held; no guidance or average' ||
        !Array.isArray(record.sourceConflict.sources) ||
        !same(record.sourceConflict.sources.map(s=>[s.url,s.edition,s.section,s.temperatureC,s.timeHours]),profile.conflict)) return;
    const rows=record.operatingPoints;
    if (!Array.isArray(rows) || !same(rows.map(r=>[r.run,r.nominalCurrentA,r.nominalVoltageV,r.travelCmMin,r.extensionMm]),profile.rows) ||
        rows.some(r=>r.id!==record.id+':run'+r.run ||
          r.wireDiameterMm!==profile.conditions.diameterMmNominal ||
          r.reportedPreheat!==profile.temperature || r.reportedInterpass!==profile.temperature ||
          r.wireFeedInMin!==null || r.ctwdMm!==null || r.depositionRateLbHr!==null)) return;
    const round6=n=>+n.toFixed(6);
    const calculations=rows.map(r=>{
      const mmMin=r.travelCmMin*10, inMin=mmMin/25.4;
      const ae=r.nominalVoltageV*r.nominalCurrentA*60/1000/mmMin;
      return {travelMmMin:mmMin,travelInMin:round6(inMin),
        grossArcEnergyKjMm:round6(ae),grossArcEnergyKjIn:round6(ae*25.4)};
    });
    if (rows.some((r,i)=>!matches(r.calculated,calculations[i]))) return;
    const context=record.manufacturer+' · '+record.process+' · '+record.classification+' · '+
      profile.conditions.diameterMmNominal.toFixed(1)+' mm nominal · '+profile.conditions.polarity+
      '. '+profile.description;
    const panel=addEntry(record.product+' · '+record.process+' · '+profile.conditions.diameterMmNominal.toFixed(1)+' mm',
      context,'',['Run','Published A / V','Travel (published → calculated)','Gross arc energy (calculated)'],
      rows.map((r,i)=>[r.run,r.nominalCurrentA+' A / '+r.nominalVoltageV+' V',
        r.travelCmMin+' cm/min → '+calculations[i].travelInMin.toFixed(6)+' in/min',
        calculations[i].grossArcEnergyKjMm.toFixed(6)+' kJ/mm · '+calculations[i].grossArcEnergyKjIn.toFixed(6)+' kJ/in']),record.sourceUrl);
    panel.dataset.recordId=record.id;
    panel.querySelectorAll('tbody tr').forEach((tr,i)=>tr.dataset.sourceRowId=rows[i].id);
    panel.querySelector('a').textContent=profile.evidence[0][3];
    for(const source of profile.evidence.slice(1)){
      const link=sourceLink(source[1]);link.textContent=source[3];panel.append(element('p',''),link);
    }
    panel.append(element('p',profile.scopeNote),
      element('p','These are two distinct paired test runs, not range endpoints. The slower second run has more nominal arc energy per length despite lower current. For a manual comparison, enter a single row’s V, A and in/min travel with efficiency 1 in Welding Heat Input Calculator. The gross calculation is not measured heat input or a qualification.'),
      element('p','Wire feed, CTWD, actual plate thickness, gas, travel path, deposition, duty, efficiency and geometry details are unreported. No automatic settings, averaging, interpolation, reverse settings, rotary or duty guidance. Exact metric nominal size is not an interchangeable fractional trade size.'),
      element('p','Flux redrying conflict — held, not instructions: 2014 article 300–350 °C / 1–2 h versus undated handbook 200–300 °C / 1 h. Confirm current lot-specific guidance before use.'),
      element('p','Offline reference; original documents need a connection. Use the approved WPS and manufacturer limits.'));
    const conflictLink=sourceLink(profile.conflict[0][0]);conflictLink.textContent='2014 article · p. 6, Table 17 (conflict)';
    panel.append(conflictLink);
    // A metric-only nominal designation; no fractional substitution. Product discovery
    // may omit terms, but every supplied term must agree with the reviewed conditions.
    const terms=profile.aliases.map(normalize);
    entries.at(-1).matches=electrodeSizeMatcher({diameterIn:null,nominalDiameterMm:profile.conditions.diameterMmNominal},
      [profile.conditions.polarity],terms,profile.conditions.fluxElectrodeClassifications);
    const heatContainer=$('sawDocumentaryPairExamples');
    if(heatContainer){
      const copy=panel.cloneNode(true);
      copy.dataset.recordId=record.id;
      heatContainer.append(copy);
    }
  }

  // A source manifest and a shared renderer for documentary, unpaired ranges.
  // These cards are discovery only; they never enter Settings or procedure lookups.
  const documentaryRangeProfiles = new Map([
    ['midalloy-er70s2-gtaw-20131113', {
      identity:{manufacturer:'Midalloy',product:'Midalloy ER70S-2',classification:'ER70S-2',
        process:'GTAW',materialFamily:'Carbon steel',
        sourceUrl:'https://www.midalloy.com/wp-content/uploads/2016/08/Midalloy-ER70S-2.pdf#page=1',
        edition:'Midalloy ER70S-2 Welding Wire Technical Bulletin, printed 11/13/13 (2013-11-13), one page; no separate revision number shown'},
      source:{sourceId:'midalloy-er70s2-tb-20131113-p1',publicationKey:'midalloy:ER70S-2:2013-11-13',
        edition:'Printed 11/13/13',section:'p1 recommended welding parameters GTAW three rows, DIA. OF WIRE',
        sha256:'7b2dcc253f0dd5f190abadb5678c1de69d3b110965d6ce12fbfd17dde0c947b6'},
      rows:[
        ['midalloy-20131113-gtaw-1_16','1/16',.0625,1.5875,50,120,7,13],
        ['midalloy-20131113-gtaw-3_32','3/32',.09375,2.38125,120,200,10,16],
        ['midalloy-20131113-gtaw-1_8','1/8',.125,3.175,150,220,12,18]
      ],
      role:'filler rod',gas:'Ar',
      aliases:['Midalloy','ER70S-2','70S-2','GTAW','TIG','carbon','steel','filler','rod','Ar','argon'],
      unknownFields:['polarity','argonPurityThreshold','gasFlowCfh','tungstenFamily','tungstenDiameterIn',
        'electrodeExtensionIn','arcLengthIn','baseThicknessIn','position','progression','joint',
        'transferOrPulseMode','wireFeedIpm','travelIpm','depositionLbPerHour','dutyCycle','equipment','testConditions'],
      conflict:{field:'UNS',bulletinValue:'K10726',directoryValue:'K10276',
        directorySource:'https://www.midalloy.com/products/mild-low-alloy/'}
    }]
  ]);

  function addDocumentaryRanges(record, profile) {
    if (record.verificationStatus !== 'independently validated' ||
        Object.entries(profile.identity).some(([k,v])=>record[k]!==v)) return;
    const sets=record.publishedRangeSets, unknown=record.unknownOperatingFields, accounting=record.publicationAccounting;
    const conflict=record.identityConflict;
    if (!Array.isArray(sets) || sets.length!==1 ||
        !unknown || Object.keys(unknown).length!==profile.unknownFields.length ||
        profile.unknownFields.some(k=>unknown[k]!==null) ||
        accounting?.distinctParameterPublications!==1 || accounting.averageCurrentA!==null ||
        accounting.averageVoltageV!==null || accounting.commonOverlapAcrossPublications!==null ||
        !Array.isArray(accounting.pairedPoints) || accounting.pairedPoints.length ||
        !conflict || Object.entries(profile.conflict).some(([k,v])=>conflict[k]!==v) ||
        conflict.bulletinSource!==record.sourceUrl || conflict.resolvedValue!==null) return;
    const source=sets[0], rows=source?.ranges;
    if (!source || Object.entries(profile.source).some(([k,v])=>source[k]!==v) ||
        source.sourceUrl!==record.sourceUrl || source.sourcePageCount!==1 ||
        !Array.isArray(rows) || rows.length!==profile.rows.length ||
        JSON.stringify(rows.map(r=>[r.rowId,r.diameterIn,r.diameterDecimalIn,r.diameterMmExact,
          r.minA,r.maxA,r.minV,r.maxV]))!==JSON.stringify(profile.rows) ||
        rows.some(r=>r.diameterRole!==profile.role || r.gasSourceLabel!==profile.gas ||
          r.diameterMmNominal!==null || r.polarity!==null || r.position!==null ||
          r.evidenceType!=='published unpaired parameter ranges' ||
          !Array.isArray(r.pairedPoints) || r.pairedPoints.length ||
          r.currentPublicationCount!==1 || r.voltagePublicationCount!==1)) return;
    const panel=addEntry(record.product+' · '+record.process+' · filler rod',
      record.manufacturer+' · '+record.classification+' · '+record.materialFamily+
      ' · dated documentary reference; gas label '+profile.gas+' (exact purity unknown).',
      '', ['Filler size (in)','Exact mm (calculated)','Current (A)','Voltage (V)'],
      rows.map(r=>[r.diameterIn,r.diameterMmExact,r.minA+'–'+r.maxA,r.minV+'–'+r.maxV]),record.sourceUrl);
    panel.dataset.recordId=record.id;
    panel.querySelector('a').textContent=source.edition+' · p. 1';
    panel.append(element('p','Published independent ranges, not paired operating points. One distinct publication; no calculated average. Filler rod diameter is not tungsten diameter. Exact metric conversions are not published nominal sizes.'),
      element('p','Polarity, position, gas purity/flow, joint, thickness, tungsten, travel, duty and test conditions are unknown. No automatic settings, interpolation or qualification. Use the approved WPS and confirm the product and lot.'),
      element('p','Unresolved '+conflict.field+' identity: bulletin '+conflict.bulletinValue+' vs product directory '+conflict.directoryValue+'. Neither is selected for material matching.'),
      element('p','Card available offline; external source documents require a connection.'));
    const link=sourceLink(conflict.directorySource);link.textContent='Manufacturer product directory';panel.append(link);
    const terms=profile.aliases.map(normalize);
    const lines=[...panel.querySelectorAll('tbody tr')];
    lines.forEach((line,i)=>line.dataset.sourceRowId=rows[i].rowId);
    const matchesRow=(row,raw,token,next,previous)=>{
      // Exact calculated metric values only with explicit mm; no nominal alias.
      if (/^\d+(?:\.\d+)?mm$/.test(raw)) return Number(raw.slice(0,-2))===row.diameterMmExact;
      if (next==='mm' && /^\d+(?:\.\d+)?$/.test(raw)) return Number(raw)===row.diameterMmExact;
      if (raw==='mm') return /^\d+(?:\.\d+)?$/.test(previous||'') && Number(previous)===row.diameterMmExact;
      return electrodeSizeMatcher({diameterIn:row.diameterDecimalIn,nominalDiameterMm:null},[],terms)(raw,token,next,previous);
    };
    const entry=entries.at(-1);
    entry.matches=(raw,token,next,previous)=>rows.some(row=>matchesRow(row,raw,token,next,previous));
    entry.updateRows=tokens=>{
      let count=0;
      lines.forEach((line,i)=>{
        line.hidden=!tokens.every((raw,j)=>matchesRow(rows[i],raw,normalize(raw),tokens[j+1],tokens[j-1]));
        if(!line.hidden)count++;
      });
      return count>0;
    };
  }

  // Only reviewed product/market matches may combine nominal inch and metric rows.
  const comparisonId = 'lincoln-fleetweld-5p-plus-e6010-smaw-c110-202310';
  const comparisons = new Map();
  function currentComparison(record, size, polarity) {
    const sources = [];
    const publications = new Set();
    for (const table of record.sourceTables) {
      const row = table.currentRanges.find(r => r.polarities.includes(polarity) &&
        (r.diameterIn != null ? r.diameterIn === size.diameterIn :
          Number.isFinite(size.nominalDiameterMm) && r.diameterMm === size.nominalDiameterMm));
      if (!row || !Number.isFinite(row.minA) || !Number.isFinite(row.maxA) ||
          row.minA <= 0 || row.minA > row.maxA || !table.edition || !table.sourceUrl) continue;
      const document = table.sourceUrl.split(/[?#]/)[0];
      if (publications.has(document) || sources.some(s => s.table.edition === table.edition || s.table.key === table.key)) continue;
      publications.add(document);
      sources.push({table, row});
    }
    if (!sources.length) return null;
    const section = element('section', '');
    section.append(element('strong', polarity + ' · ' + sources.length + (sources.length === 1 ? ' publication' : ' publications')));
    if (sources.length > 1) {
      const reference = record.calculatedReference;
      const checked = reference.ranges.find(r => r.diameterIn === size.diameterIn);
      if (polarity !== reference.polarity || !checked || sources.length !== checked.count ||
          !sources.every(s => checked.sourceKeys.includes(s.table.key))) return null;
      const lows = sources.map(s => s.row.minA);
      const highs = sources.map(s => s.row.maxA);
      const mean = values => +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(2);
      const low = mean(lows), high = mean(highs);
      const start = Math.max(...lows), end = Math.min(...highs);
      if (low !== checked.meanMinA || high !== checked.meanMaxA) return null;
      const conflict = Math.min(...lows) !== start || Math.max(...highs) !== end;
      section.append(element('p', 'Calculated average ' + low + '–' + high + ' A'),
        element('p', (conflict ? 'Published ranges differ. ' : 'Published ranges agree. ') +
          (start > end ? 'No common range.' : 'Common overlap ' + start + '–' + end + ' A')));
      appendAverageCalculation(section, lows, highs, 'A');
    }
    for (const {table, row} of sources) {
      const line = element('div', row.minA + '–' + row.maxA + ' A · ');
      const link = sourceLink(table.sourceUrl);
      link.textContent = table.edition + (row.diameterMm ? ' · ' + row.diameterMm + ' mm' : '');
      line.append(link);
      section.append(line);
    }
    return section;
  }

  // Use reviewed nominal designations, not rounded unit conversions or substrings.
  function electrodeSizeMatcher(size, polarities, terms, classifications = []) {
    const measurement = /^(\d+\/\d+|\d*\.?\d+)(in|mm|")?$/;
    return (raw, token, next, previous) => {
      if (!['in', 'mm', '"'].includes(next) &&
          classifications.some(value => token === normalize(value).replace(/^e/, ''))) return true;
      const match = raw.match(measurement);
      if (match) {
        const parts = match[1].split('/').map(Number);
        const value = parts.length === 2 ? parts[0] / parts[1] : parts[0];
        const unit = match[2] || next;
        if (match[2] && ['in', 'mm', '"'].includes(next) && match[2] !== next) return false;
        if (!Number.isFinite(value) || value <= 0) return false;
        if (unit === 'mm') return value === size.nominalDiameterMm;
        if (unit === 'in' || unit === '"') return value === size.diameterIn;
        return value === size.diameterIn || value === size.nominalDiameterMm;
      }
      if (raw === 'in' || raw === 'mm') return measurement.test(previous || '');
      if (['ac', 'dcep', 'dcen'].includes(raw)) return polarities.includes(raw.toUpperCase());
      return terms.includes(token);
    };
  }

  function addComparison(record) {
    const catalog = record.sourceTables.find(t => t.key === 'catalog');
    for (const size of catalog.currentRanges) {
      const title = record.product + ' · E6010 ' + electrodeSize(size);
      const panel = element('details', '');
      panel.append(element('summary', title), element('p', record.applicability));
      const options = new Map();
      for (const polarity of size.polarities) {
        const section = currentComparison(record, size, polarity);
        if (!section) continue;
        options.set(polarity, section);
        panel.append(section);
      }
      if (!options.size) continue;
      const note = element('p', 'Comparison only. Each publication counts once per endpoint. Follow the applicable WPS and manufacturer limits. No thickness adjustment or automatic setting.');
      panel.append(note);
      const label = 'E6010 ' + electrodeSize(size) + ' · Fleetweld 5P+';
      comparisons.set(label, {title, options, note});
      const terms = normalize([title, 'SMAW stick all positions mild steel carbon steel', ...options.keys()].join(' '));
      entries.push({panel, matches: electrodeSizeMatcher(size, [...options.keys()], terms, record.classification)});
      results.append(panel);
    }
  }

  // Only explicitly reviewed records with separately published endpoints enter this view.
  const publishedStickIds = new Set(['lincoln-excalibur-7018mr-smaw-average-2014-2023']);
  const reviewedProductIds = new Set(['national-standard-viking-er70s6-045-gmaw-undated']);
  const publishedStickReferences = new Map();
  // Review manifests bind comparable publications to one exact product. The adapter
  // below verifies the register's arithmetic before the shared range renderer runs.
  const averagedStickProfiles = new Map([
    ['hobart-7018xlm-e7018-1-h4r-smaw-20250915', {
      manufacturer: 'Hobart Brothers LLC', product: 'Hobart 7018 XLM', classification: 'E7018-1 H4R',
      process: 'SMAW', materialFamily: 'Mild steel and joining mild steel to low-alloy steels', mode: 'Covered electrode',
      polarities: ['DCEP','AC'], positions: ['Flat','Horizontal','Vertical-up','Overhead'], excludedPositions: ['Vertical-down'],
      rows: [[.09375,2.4,70,110],[.125,3.2,90,160],[.15625,4,110,230],[.1875,4.8,190,300]],
      sources: [
        {sourceId: 'hobart-7018xlm-datasheet-250915', publicationKey: 'hobart:7018xlm:datasheet:250915',
          sourceUrl: 'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/datasheets/7018XLM.pdf?v=1719107517#page=2',
          edition: 'Hobart 7018 XLM datasheet revision 250915, replacing 250911', pageSection: 'PDF p. 2, diameter/current table'},
        {sourceId: 'hobart-filler-metals-catalog-2025-p66', publicationKey: 'hobart:filler-metals-catalog:CAT-FM:REV12/25',
          sourceUrl: 'https://www.hobartbrothers.com/wp-content/uploads/2026/01/24-07559_-_ITW101_-_Hobart_Filler_Metals_Catalog_2025_-_FINAL_Web_Use_2.pdf#page=66',
          edition: 'Hobart Filler Metals Catalog; INDEX CAT-FM REV 12/25 on printed/PDF p3; 2025 in original filename',
          pageSection: 'PDF p. 66, printed p. 66, Hobart 7018XLM available diameters, recommended operating ranges and current type'}
      ],
      conditions: 'DCEP or AC; exact listed nominal diameter; covered electrode with no external shielding gas or external flux. Catalog says all positions; retain datasheet\'s more specific allowed flat/horizontal/vertical-up/overhead and vertical-down exclusion. These are general published current intervals, not position-specific adjusted intervals; do not scale endpoints by15%. Extension/equipment-specific or other unreported-condition requests remain unsupported.',
      note: 'General current ranges only, not position-specific settings. The datasheet reduces optimum amperage by 15% out of position; that note does not change these range endpoints. DCEP-only optimum voltage and deposition data remain separate. No thickness scaling, CTWD adjustment, equipment setting, qualification claim or procedure import.'
    }]
  ]);
  function reviewedAveragedStick(record, profile) {
    const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
    if (!record || record.verificationStatus !== 'independently validated' ||
        !['manufacturer','product','classification','process','materialFamily','mode'].every(k => record[k] === profile[k]) ||
        !['polarities','positions','excludedPositions'].every(k => same(record[k],profile[k])) ||
        record.gas !== null || record.flux !== null || record.units?.current !== 'A' ||
        record.sourceUrl !== profile.sources[0].sourceUrl || record.edition !== profile.sources[0].edition ||
        !Array.isArray(record.publishedRangeSets) || record.publishedRangeSets.length !== profile.sources.length) return null;
    const sets = record.publishedRangeSets;
    if (!sets.every((set,i) => set && Object.keys(profile.sources[i]).every(k => set[k] === profile.sources[i][k]) &&
        Array.isArray(set.ranges) && set.ranges.length === profile.rows.length && set.ranges.every((r,j) => r &&
          same(r.polarities,profile.polarities) && ['diameterIn','diameterMmNominal','minA','maxA'].every((k,n) => r[k] === profile.rows[j][n])))) return null;
    const ref = record.calculatedReference;
    if (!ref || ref.parameter !== 'current' || ref.unit !== 'A' || ref.conditions !== profile.conditions ||
        !Array.isArray(ref.ranges) || ref.ranges.length !== profile.rows.length) return null;
    const currentRanges = [];
    for (const [i,size] of profile.rows.entries()) {
      const checked = ref.ranges[i], rows = sets.map(s => s.ranges[i]);
      const count = rows.length, lowSum = rows.reduce((n,r) => n+r.minA,0), highSum = rows.reduce((n,r) => n+r.maxA,0);
      const minA = lowSum/count, maxA = highSum/count;
      const start = Math.max(...rows.map(r => r.minA)), end = Math.min(...rows.map(r => r.maxA));
      const conflict = rows.some(r => r.minA !== start || r.maxA !== end);
      if (!checked || checked.diameterIn !== size[0] || checked.diameterMmNominal !== size[1] ||
          !same(checked.polarities,profile.polarities) || !same(checked.sourceIds,sets.map(s => s.sourceId)) ||
          checked.sourceCount !== count || checked.lowSumA !== lowSum || checked.highSumA !== highSum ||
          checked.meanMinA !== minA || checked.meanMaxA !== maxA || checked.sharedMinA !== start || checked.sharedMaxA !== end ||
          checked.conflict !== conflict || checked.commonOverlapStatus !== (start > end ? 'No common range' : 'Common range')) return null;
      for (const polarity of profile.polarities) currentRanges.push({diameterIn:size[0],diameterMmNominal:size[1],polarity,
        minA,maxA,sourceCount:count,commonOverlap:{minA:start,maxA:end}});
    }
    return {...record, currentRanges, referenceOnly:true, settingsOnly:true, referenceConditions:profile.note,
      publishedRangeSets:sets.map(set => ({...set,ranges:set.ranges.flatMap(row => row.polarities.map(polarity => ({...row,polarity})))}))};
  }

  // Reviewed manifests with separate polarity rows share the range renderer and settings view.
  const polarityRangeProfiles = new Map([['lincoln-excalibur7018-1mr-125-smaw-201506-202310', {"manufacturer": "Lincoln Electric", "product": "Excalibur 7018-1 MR", "classification": "E7018-1 H4R", "process": "SMAW", "diameterIn": 0.125, "diameterMmNominal": 3.2, "flux": "integral electrode coating", "positionScope": "general published current range; not position-specific", "polarities": ["DCEP", "AC"], "positions": ["Flat", "Horizontal", "Vertical-up", "Overhead"], "excludedPositions": ["Vertical-down"], "rows": [{"diameterIn": 0.125, "diameterMmNominal": 3.2, "polarity": "DCEP", "minA": 90, "maxA": 160}, {"diameterIn": 0.125, "diameterMmNominal": 3.2, "polarity": "AC", "minA": 100, "maxA": 160}], "sources": [{"sourceId": "lincoln-c21010b-201506-p7", "publicationKey": "lincoln:C2.10.10b:201506", "sourceUrl": "https://ch-delivery.lincolnelectric.com/api/public/content/653ac89ef3e94fe28272091c8856cc43#page=7", "edition": "Lincoln Electric C2.10.10b, Issue Date06/15", "section": "PDF/printed7 of8, Excalibur7018-1MR heading, packaging, Typical Operating Procedures and footnote4; actual8 publication date/disclaimers"}, {"sourceId": "lincoln-c110-202310-a4", "publicationKey": "lincoln:C1.10:202310", "sourceUrl": "https://ch-delivery.lincolnelectric.com/api/public/content/f5e38ae6ebf441829d73d7b1a404818b?v=84bee2da#page=21", "edition": "Lincoln Electric C1.10, Issue Date10/23", "section": "ActualPDF21/printedA-4, product/classification/positions/packaging and Typical Operating Procedures/footnote4; actualPDF658 issue date"}], "note": "General current reference, not position-adjusted settings. Machine selection does not change this published range. Voltage, travel, deposition and electrode extension are unknown. No thickness scaling, automatic equipment setting or procedure import. Match the approved WPS and manufacturer limits."}]]);
  // A reviewed extension can add exact nominal sizes to a previously shipped record.
  // Keep the original size available if extension evidence is missing or inconsistent.
  const polarityRangeExtensions = new Map([
    ['lincoln-excalibur7018-1mr-125-smaw-201506-202310', {
      materialFamily:'Mild steel, low hydrogen',
      rows:[['3_32',3/32,2.4,70,110,80,120], ['5_32',5/32,4,130,210,140,210],
        ['3_16',3/16,4.8,180,300,200,300], ['7_32',7/32,5.6,250,330,270,370],
        ['1_4',1/4,6.4,300,400,325,420]],
      calculatedIdPrefix:'excalibur-7018-1mr',
      sourcePages:[[8,7,'14d7fdb4bd4582aeb5a08e2be73c93e089321237324e1090cc45c8dd9a3e382e'],
        [658,21,'385cdf2e8eccd7ff93e4f37733bb26f590463641adffbf6d1646d3fe6fabb557']]
    }]
  ]);
  function reviewedPolarityExtension(record, parent, profile, extension) {
    const e=record.additionalDiameterEvidence, same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    if (!e || e.schema!=='published-current-range-extension-v1' ||
        e.verificationStatus!=='independently validated' || e.parentRecordId!==record.id ||
        !['manufacturer','product','classification','process','flux','positionScope'].every(k=>e[k]===profile[k]) ||
        e.materialFamily!==extension.materialFamily || e.gas!==null || e.preferredPolarity!==profile.polarities[0] ||
        !same(e.publishedPolarities,profile.polarities) || !same(e.positions,profile.positions) ||
        !same(e.excludedPositions,profile.excludedPositions) ||
        !e.unknowns || !same(Object.keys(e.unknowns).sort(),Object.keys(record.unknowns).sort()) ||
        Object.values(e.unknowns).some(v=>v!==null) ||
        e.units?.current!=='A' || e.units?.diameterIn!=='in' ||
        e.units?.diameterMmNominal!=='mm (manufacturer nominal size, not an exact conversion)' ||
        !Array.isArray(e.publishedRangeSets) || e.publishedRangeSets.length!==profile.sources.length ||
        !Array.isArray(e.calculatedRanges)) return null;
    const rows=extension.rows.flatMap(([size,diameterIn,diameterMmNominal,dcLow,dcHigh,acLow,acHigh])=>
      profile.polarities.map((polarity,i)=>({size,diameterIn,diameterMmNominal,polarity,
        minA:i===0?dcLow:acLow,maxA:i===0?dcHigh:acHigh})));
    const keys=rows.map(r=>r.diameterIn+'|'+r.polarity);
    if (new Set(keys).size!==keys.length || rows.some(row=>parent.currentRanges.some(p=>
      p.diameterIn===row.diameterIn && p.polarity===row.polarity)) ||
      e.calculatedRanges.length!==rows.length) return null;
    const sets=e.publishedRangeSets;
    if (!sets.every((set,i)=>set && Object.entries(profile.sources[i]).every(([k,v])=>set[k]===v) &&
        ['pageCount','actualTablePage','sha256'].every((k,j)=>set[k]===extension.sourcePages[i][j]) &&
        Array.isArray(set.ranges) && set.ranges.length===rows.length)) return null;
    const currentRanges=[];
    for (const [i,{size,...row}] of rows.entries()) {
      const values=sets.map(s=>s.ranges[i]);
      if (!values.every((v,j)=>v && Object.entries(row).every(([k,val])=>v[k]===val) &&
          v.rowId===sets[j].sourceId+'-'+size+'-'+row.polarity.toLowerCase())) return null;
      const n=values.length, lows=values.map(r=>r.minA), highs=values.map(r=>r.maxA);
      const lowSumA=lows.reduce((a,b)=>a+b,0), highSumA=highs.reduce((a,b)=>a+b,0);
      const minA=lowSumA/n,maxA=highSumA/n,start=Math.max(...lows),end=Math.min(...highs);
      const ref=e.calculatedRanges[i], conflict=values.some(v=>v.minA!==start || v.maxA!==end);
      if (!ref || ref.rowId!==extension.calculatedIdPrefix+'-'+size+'-'+row.polarity.toLowerCase() ||
          !['diameterIn','diameterMmNominal','polarity'].every(k=>ref[k]===row[k]) ||
          ref.parameter!=='current' || ref.unit!=='A' || ref.rangeType!=='calculated average' ||
          ref.sourceCount!==n || !same(ref.sourceIds,sets.map(s=>s.sourceId)) ||
          !same(ref.sourceRowIds,values.map(v=>v.rowId)) ||
          ref.lowSumA!==lowSumA || ref.highSumA!==highSumA || ref.meanMinA!==minA || ref.meanMaxA!==maxA ||
          ref.commonOverlap?.minA!==start || ref.commonOverlap?.maxA!==end || ref.conflict!==conflict) return null;
      currentRanges.push({...row,minA,maxA,sourceCount:n,commonOverlap:{minA:start,maxA:end}});
    }
    return {...parent,currentRanges,publishedRangeSets:sets.map(s=>({...s,pageSection:s.section}))};
  }

  function reviewedPolarityRanges(record, profile) {
    const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
    if (!record || record.verificationStatus !== 'independently validated' ||
        !['manufacturer','product','classification','process','diameterIn','diameterMmNominal','flux','positionScope'].every(k=>record[k]===profile[k]) ||
        record.gas !== null || record.units?.current !== 'A' ||
        record.sourceUrl !== profile.sources[0].sourceUrl || record.edition !== profile.sources[0].edition ||
        !same(record.observedProductPositions?.positions,profile.positions) ||
        !same(record.observedProductPositions?.excluded,profile.excludedPositions) ||
        !record.unknowns || Object.keys(record.unknowns).length !== 9 || Object.values(record.unknowns).some(v=>v!==null) ||
        !Array.isArray(record.publishedRangeSets) || record.publishedRangeSets.length !== profile.sources.length) return null;
    const sets=record.publishedRangeSets;
    if (!sets.every((s,i)=>s && Object.entries(profile.sources[i]).every(([k,v])=>s[k]===v) &&
        Array.isArray(s.ranges) && s.ranges.length===profile.rows.length && s.ranges.every((row,j)=>row &&
        Object.entries(profile.rows[j]).every(([k,v])=>row[k]===v)))) return null;
    const refs=record.calculatedReference?.ranges;
    if (!Array.isArray(refs) || refs.length!==profile.rows.length ||
        !Array.isArray(record.currentRanges) || record.currentRanges.length!==profile.rows.length) return null;
    const currentRanges=[];
    for (const [i,row] of profile.rows.entries()) {
      const values=sets.map(s=>s.ranges[i]), n=values.length;
      const lows=values.map(v=>v.minA), highs=values.map(v=>v.maxA);
      const lowSumA=lows.reduce((a,b)=>a+b,0), highSumA=highs.reduce((a,b)=>a+b,0);
      const minA=lowSumA/n,maxA=highSumA/n,start=Math.max(...lows),end=Math.min(...highs);
      const ref=refs[i],current=record.currentRanges[i];
      if (!ref || ref.polarity!==row.polarity || ref.parameter!=='current' || ref.unit!=='A' ||
          ref.sourceCount!==n || !same(ref.sourceIds,sets.map(s=>s.sourceId)) || ref.lowSumA!==lowSumA || ref.highSumA!==highSumA ||
          ref.meanMinA!==minA || ref.meanMaxA!==maxA || ref.commonOverlap?.minA!==start || ref.commonOverlap?.maxA!==end ||
          ref.conflict!==values.some(v=>v.minA!==start || v.maxA!==end) || !current ||
          !Object.entries(row).every(([k,v])=>current[k]===v) || current.sourceCount!==n ||
          current.commonOverlap?.minA!==start || current.commonOverlap?.maxA!==end) return null;
      currentRanges.push({...row,minA,maxA,sourceCount:n,commonOverlap:{minA:start,maxA:end}});
    }
    return {...record,currentRanges,positions:profile.positions,referenceOnly:true,exactSizeSearch:true,
      referenceConditions:profile.note,publishedRangeSets:sets.map(s=>({...s,pageSection:s.section}))};
  }

  function addPublishedStickRanges(record) {
    for (const match of record.currentRanges) {
      const publications = new Map();
      for (const source of record.publishedRangeSets) {
        if (!source.sourceUrl || !source.edition) continue;
        const row = source.ranges.find(row => row.diameterIn === match.diameterIn &&
          row.polarity === match.polarity);
        if (!row || !Number.isFinite(row.minA) || !Number.isFinite(row.maxA) ||
          row.minA <= 0 || row.minA > row.maxA) continue;
        const document = source.sourceUrl.split(/[?#]/)[0];
        if (publications.has(document) || [...publications.values()].some(value =>
          value.source.sourceId === source.sourceId || value.source.edition === source.edition)) continue;
        publications.set(document, {source, row});
      }
      const sources = [...publications.values()];
      if (sources.length < 2 || sources.length !== match.sourceCount) continue;
      const lows = sources.map(({row}) => row.minA);
      const highs = sources.map(({row}) => row.maxA);
      const mean = values => +(values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2);
      const low = mean(lows), high = mean(highs);
      const start = Math.max(...lows), end = Math.min(...highs);
      if (low !== match.minA || high !== match.maxA ||
          start !== match.commonOverlap?.minA || end !== match.commonOverlap?.maxA) continue;
      const title = record.product + ' · ' + record.classification + ' · ' +
        electrodeSize(match) + ' · ' + match.polarity;
      const panel = element('details', '');
      const reference = element('section', '');
      if (record.referenceOnly) reference.dataset.publishedStick = 'true';
      reference.append(
        element('p', record.manufacturer + ' · SMAW · No shielding gas · ' + (Array.isArray(record.positions) ? record.positions.join(', ') : record.positions)),
        element('p', 'Calculated average ' + low + '–' + high + ' A · ' + sources.length + ' publications'),
        element('p', (Math.min(...lows) !== start || Math.max(...highs) !== end ?
          'Published ranges differ. ' : 'Published ranges agree. ') +
          (start > end ? 'No common range.' : 'Common overlap ' + start + '–' + end + ' A')));
      if (record.referenceOnly) {
        appendAverageCalculation(reference,lows,highs,'A');
        reference.append(element('p', record.referenceConditions));
      }
      for (const {source, row} of sources) {
        const line = element('div', 'Published ' + row.minA + '–' + row.maxA + ' A · ');
        const link = sourceLink(source.sourceUrl);
        link.textContent = source.edition + ' · ' + source.pageSection;
        line.append(link);
        reference.append(line);
      }
      reference.append(element('p', 'Reference only. Follow the applicable WPS and manufacturer limits. These ranges do not specify voltage, travel speed or thickness-based settings.'));
      panel.append(element('summary', title), reference);
      const filler = record.classification.split(' ')[0] + ' ' + electrodeSize(match) + ' · ' + record.product;
      if (!publishedStickReferences.has(filler)) publishedStickReferences.set(filler, new Map());
      publishedStickReferences.get(filler).set(match.polarity, {title, reference});
      const terms = normalize([title, record.manufacturer,
        'SMAW stick no gas mild steel flat horizontal overhead vertical uphill mm'].join(' '));
      const fraction = electrodeSize(match).split(' ')[0];
      const matches = (raw, token) => {
        if (/^\d+\/\d+$/.test(raw)) return raw === fraction;
        if (/^(?:\d+\.\d+|\.\d+)$/.test(raw)) {
          return Number(raw) === match.diameterIn || Number(raw) === match.diameterMmNominal;
        }
        if (raw === 'ac' || raw === 'dcep' || raw === 'dcen') return raw === match.polarity.toLowerCase();
        return terms.includes(token);
      };
      if (!record.settingsOnly) {
        const exact=electrodeSizeMatcher({diameterIn:match.diameterIn,nominalDiameterMm:match.diameterMmNominal},[match.polarity],terms,[record.classification.split(' ')[0]]);
        entries.push({panel, matches:record.exactSizeSearch ? (raw,token,next,previous)=>{
          if (/^e\d/.test(raw) && token!==normalize(record.classification.split(' ')[0])) return false;
          return exact(raw,token,next,previous);
        } : matches});
        results.append(panel);
      }
    }
  }

  // The register supplies the point. Only expose the setup checked against both editions.
  const reviewedPoints = new Map([
    ['lincoln-mc6-045-200ipm-meltoff-conflict', {
      product: 'Lincoln Metalshield MC-6', classification: 'E70C-6M H4',
      diameterIn: 0.045, nominalMm: 1.1, process: 'MCAW (GMAW-C)', polarity: 'DCEP',
      gas: '90% Ar / 10% CO2', gasAliases: ['C10', '90/10', '90Ar/10CO2', '90%', 'Ar', 'argon', '10%', 'CO2'],
      feed: 200, sheet: '01/12 · p. 2', catalog: 'C1.10 · 10/23 · p. 91',
      catalogVoltage: [21, 23], catalogCtwd: [0.75, 1]
    }]
  ]);

  function addReviewedPoint(record, review) {
    const point = record.operatingPoint;
    const catalog = record.corroboration?.find(source => source.scope && source.edition?.includes('C1.10'));
    const conflict = record.conflict;
    if (!point || !catalog || !record.sourceUrl || !catalog.sourceUrl ||
        record.sourceUrl.split(/[?#]/)[0] === catalog.sourceUrl.split(/[?#]/)[0] ||
        !conflict?.sourceUrl || !Number.isFinite(conflict.publishedMeltOffLbH) ||
        !['diameterIn','process','polarity','gas'].every(key => point[key] === review[key]) ||
        point.wireFeedInMin !== review.feed || point.position !== null || point.transferMode !== null ||
        point.travelSpeed !== null || !['currentApproxA','wireFeedMMin','meltOffLbH','meltOffKgH',
          'depositionLbH','depositionKgH','depositionEfficiencyPercent'].every(key => Number.isFinite(point[key])) ||
        point.depositionLbH > point.meltOffLbH || point.depositionKgH > point.meltOffKgH ||
        conflict.publishedMeltOffLbH >= point.depositionLbH ||
        !Array.isArray(point.ctwdMm) || point.ctwdMm.length !== 2 || !point.ctwdMm.every(Number.isFinite)) return;

    const ranges = [
      ['Voltage', point.voltageRangeV, review.catalogVoltage, 'V'],
      ['CTWD', point.ctwdIn, review.catalogCtwd, 'in']
    ];
    // A revised table requires another applicability review before comparing its ranges.
    if (ranges.some(([,pair,checked]) => !Array.isArray(pair) || pair.length !== 2 ||
        pair.some((value,i) => value !== checked[i]))) return;

    const panel = document.createElement('details');
    panel.append(element('summary', review.product + ' · ' + review.classification + ' · ' +
      point.diameterIn + ' in · ' + point.wireFeedInMin + ' IPM'),
      element('p', point.process + ' · ' + point.polarity + ' · ' + point.gas +
        ' (C10) · nominal ' + review.nominalMm + ' mm'),
      element('p', 'Published point at ' + point.wireFeedInMin + ' in/min (' + point.wireFeedMMin +
        ' m/min) · Approx. ' + point.currentApproxA + ' A · CTWD ' + point.ctwdMm.join('–') + ' mm'),
      element('p', 'Melt-off ' + point.meltOffLbH + ' lb/h (' + point.meltOffKgH + ' kg/h) · Deposition ' +
        point.depositionLbH + ' lb/h (' + point.depositionKgH + ' kg/h) · Published efficiency ' +
        point.depositionEfficiencyPercent + '%'),
      element('p', 'Lincoln reports rounded values in each unit. Converting the displayed lb/h may give a different last digit.'));

    for (const [label, sheet, other, unit] of ranges) {
      const sums = sheet.map((value,i) => value + other[i]);
      const average = sums.map(sum => +(sum / 2).toFixed(2)).join('–');
      const overlap = [Math.max(sheet[0], other[0]), Math.min(sheet[1], other[1])];
      panel.append(element('p', label + ' · Calculated average ' + average + ' ' + unit +
        ' (2 publications) · Common overlap ' + overlap.join('–') + ' ' + unit));
    }
    for (const [edition, url, column] of [[review.sheet, record.sourceUrl, 1], [review.catalog, catalog.sourceUrl, 2]]) {
      const line = element('p', '');
      const link = sourceLink(url);
      link.textContent = edition;
      line.append(link, ' · ' + ranges.map(row => row[column].join('–') + ' ' + row[3]).join(' · '));
      panel.append(line);
    }
    const warning = element('p', 'Excluded melt-off value: ' + conflict.publishedMeltOffLbH +
      ' lb/h conflicts with both PDFs and is below the deposited mass rate. ');
    warning.className = 'warn';
    const disputed = sourceLink(conflict.sourceUrl);
    disputed.textContent = 'Historical regional listing';
    warning.append(disputed);
    panel.append(warning, element('p', 'Position, transfer mode and travel speed unknown for this point. ' +
      'Reference only. No interpolation or automatic settings. Follow the applicable WPS and manufacturer limits.'));

    const terms = new Set([review.product, ...review.product.split(' '), review.classification,
      ...review.classification.split(' '), ...point.process.split(' '), point.polarity, ...review.gasAliases,
      'metal-cored', 'metal', 'cored', 'in', 'mm', 'IPM', String(point.wireFeedInMin),
      point.wireFeedInMin + 'ipm'].map(normalize));
    const matches = (raw, token, next, previous, allTokens) => {
      const size = raw.match(/^(\d*\.\d+)(in|mm|")?$/);
      const unit = size?.[2] || next;
      if (size) return (unit !== 'mm' && Number(size[1]) === point.diameterIn) ||
        (!['in','"'].includes(unit) && Number(size[1]) === review.nominalMm);
      if (raw === '90%' || raw === '10%' || ['co2','ar','argon'].includes(token)) {
        const composition = allTokens.map(part => part.replaceAll('₂', '2')).join(' ');
        if (!/(?:^|\s)90%\s+(?:ar|argon)\s+10%\s+co2(?:\s|$)/.test(composition)) return false;
      }
      if (raw === '90%' || raw === '10%') {
        return raw === '90%' ? ['ar', 'argon'].includes(next) : normalize(next || '') === 'co2';
      }
      if (token === 'co2') return previous === '10%';
      if (token === 'ar' || token === 'argon') return previous === '90%';
      if (raw === String(point.wireFeedInMin) && next === 'mm') return false;
      return terms.has(token);
    };
    entries.push({panel, matches});
    results.append(panel);
  }

  function addReviewedProduct(record) {
    if (record.classification !== 'ER70S-6' || record.process !== 'GMAW' ||
        record.diameterIn !== 0.045 || record.polarity !== 'DCEP' ||
        !Array.isArray(record.operatingRanges) || !record.operatingRanges.length ||
        record.shieldingGasEvidence?.parameterBinding !== null) return;
    const positions = record.positionsForOperatingRanges || [];
    if (!positions.includes('Flat') || !positions.includes('Horizontal')) return;
    const ranges = record.operatingRanges.filter(row => row.transferMode &&
      row.wireFeedInMin?.length === 2 && row.voltageV?.length === 2 &&
      row.approximateCurrentA?.length === 2);
    if (ranges.length !== record.operatingRanges.length) return;

    const title = record.product + ' · ' + record.classification + ' · 0.045 in';
    const panel = element('details', '');
    const summary = element('summary', title);
    const identity = element('p', record.manufacturer + ' · GMAW · DCEP · Flat / Horizontal · CTWD 0.75 in');
    const unknown = element('p', 'Operating-table shielding gas: unknown. The manufacturer product-wide gas list is not bound to either published range.');
    unknown.className = 'warn';
    const table = document.createElement('table');
    table.className = 'quick-settings';
    const heading = table.createTHead().insertRow();
    for (const label of ['Mode', 'Feed IPM', 'Volts', 'Approx. amps']) heading.append(element('th', label));
    const body = table.createTBody();
    for (const row of ranges) {
      const line = body.insertRow();
      for (const value of [row.transferMode, row.wireFeedInMin.join('–'),
        row.voltageV.join('–'), row.approximateCurrentA.join('–')]) line.insertCell().textContent = value;
    }
    const gases = element('p', 'Product-wide gas evidence only: ' +
      record.shieldingGasEvidence.productPageAndCatalog.join('; ') + '. ' +
      record.shieldingGasEvidence.datasheetConflict);
    const limits = element('p', 'Single-publication ranges, not paired setpoints. Do not assign a gas, interpolate amperage, average transfer modes, or use these values as a WPS or automatic equipment setting.');
    const sources = element('div', 'Sources: ');
    const primary = sourceLink(record.sourceUrl);
    primary.textContent = record.edition + ' · ' + record.section;
    sources.append(primary);
    for (const source of record.supplementalSources || []) {
      sources.append(document.createTextNode(' · '));
      const link = sourceLink(source.sourceUrl);
      link.textContent = source.edition + ' · ' + source.section;
      sources.append(link);
    }
    panel.append(summary, identity, unknown, table, gases, limits, sources);
    const terms = normalize([title, record.manufacturer, record.process, 'MIG', record.polarity,
      ...positions, ...ranges.map(row => row.transferMode),
      ...record.shieldingGasEvidence.productPageAndCatalog].join(' '));
    const matches = (raw, token) => {
      if (/^(?:\d+\.\d+|\.\d+)$/.test(raw)) return Number(raw) === record.diameterIn;
      if (raw === 'ac' || raw === 'dcep' || raw === 'dcen') return raw === record.polarity.toLowerCase();
      return terms.includes(token);
    };
    entries.push({panel, matches});
    results.append(panel);
  }

  // Interval-paired documentary profiles: one reviewed source with one stable row per
  // diameter/CTWD/WFS/A/V tuple. Shared by discovery and Settings, never auto-applied.
  const intervalProfiles = new Map([
    ['select-arc-select70c6-c25-20250117',{
      product:'Select 70C-6', manufacturer:'Select-Arc, Inc.', classification:'AWS A5.18 E70C-6M-H4', process:'MCAW',
      source:'https://select-arc.com/wp-content/uploads/documents/Select%2070C-6_Datasheet_1-17-2025_Select-Arc.pdf',
      historical:'https://select-arc.com/wp-content/uploads/documents/Select%2070C-6_Datasheet_9-14-2022_SAI.pdf',
      sha:'c2d13dffe1e5241a99bc1b2755527d8fe394012c33330f06f1df06d9c02fd890',
      copySha:'81d3da62ca589634b0ce0c49a6e0d4ab0bd6bbb7d308d48ec8bdf85ea6f54fad',
      historicalSha:'11360ede98bb84feb323adfe8a1e9350400fd6545c6586bfbc1a42d37d6fb5d5',
      sizes:[['0.035',.035,.9],['0.045',.045,1.2],['0.052',.052,1.3],['1/16',.0625,1.6],['5/64',.078125,2],['3/32',.09375,2.4]],
      rows:[
        [345,8.8,170,25,.5,.625,13,16],[425,10.8,190,26,.5,.625,13,16],[475,12.1,210,27.5,.625,.75,16,19],[570,14.5,225,29,.625,.75,16,19],
        [260,6.6,200,25,.5,.625,13,16],[305,7.7,220,26,.5,.625,13,16],[360,9.1,240,27.5,.625,.75,16,19],[405,10.3,255,29,.625,.75,16,19],
        [235,6,215,25,.625,.75,16,19],[315,8,260,26,.625,.75,16,19],[330,8.4,275,27.5,.75,1,19,25],[345,8.8,295,29,.75,1,19,25],
        [200,5.1,250,25,.625,.75,16,19],[245,6.2,290,26,.625,.75,16,19],[275,7,310,27.5,.75,1,19,25],[285,7.2,330,29,.75,1,19,25],
        [170,4.3,350,25,.75,1,19,25],[185,4.7,370,26,.75,1,19,25],[210,5.3,400,28,1,1.25,25,32],[255,6.5,415,29,1,1.25,25,32],
        [125,3.2,370,25,.75,1,19,25],[140,3.6,390,26,.75,1,19,25],[160,4.1,425,28,1,1.25,25,32],[185,4.7,450,29,1,1.25,25,32]],
      aliases:['Select','Select-Arc','70C-6','E70C-6M','E70C-6M-H4','MCAW','metal','cored','carbon','steel','DCEP','flat','horizontal'],
      legacy:['s70Short','s70Long'], pickerClass:'E70C-6M-H4', gas:'75% Ar / 25% CO2',gasAliases:['c25','75/25','75%ar/25%co2'],
      flow:[40,50], positions:['Flat','Horizontal']
    }],
    ['select-arc-select71t-hyn-c25-20250117',{
      product:'Select 71T-HYN',manufacturer:'Select-Arc, Inc.',classification:'AWS A5.20 E71T-1M-H8',process:'FCAW-G',
      pickerClass:'E71T-1M-H8',source:'https://select-arc.com/wp-content/uploads/documents/Select%2071T-HYN_Datasheet_1-17-2025_Select-Arc.pdf',
      historical:'https://select-arc.com/wp-content/uploads/documents/Select%2071T-HYN_Datasheet_9-20-2022_SAI.pdf',
      sha:'a64c769a2efb399af1c9be8968ffe02063ac021e17cbf29b66a84ef39da99dde',
      copySha:'d290f769d12eb3eb591571f29f422fdb036b1bd395848fb27a88bf8b0504cfe7',
      historicalSha:'c343218a7945b27486c82d2f9cc3d601c01708ebac2e352e4864850502617b64',
      sizes:[['0.045',.045,1.2],['0.052',.052,1.3]],
      rows:[[200,5.1,145,22,.5,.625,13,16],[235,6,160,23,.5,.625,13,16],[300,7.6,185,25,.5,.625,13,16],
        [375,9.5,215,26,.625,.75,16,19],[440,11.2,235,28,.625,.75,16,19],
        [150,3.8,120,20,.625,.75,16,19],[200,5.1,175,22,.625,.75,16,19],[250,6.4,225,24,.625,.75,16,19],
        [310,7.9,250,25,.75,1,19,25],[395,10,280,27,.75,1,19,25]],
      rowGroups:true,aliases:['Select','Select-Arc','71T-HYN','E71T-1','E71T-1M-H8','E71T-9M-H8','E71T-9M','E71T-1M','FCAW-G','flux','cored','carbon','steel','DCEP'],
      legacy:[],gas:'75% Ar / 25% CO2',gasAliases:['c25','75/25','75%ar/25%co2'],flow:[40,50],
      positions:['All Positions','Flat','Horizontal']
    }]
  ]);
  const intervalReferences=new Map();
  const sameArray=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const inchLabel=n=>({.5:'1/2',.625:'5/8',.75:'3/4',.875:'7/8',1:'1',1.25:'1-1/4'})[n]||String(n);
  function profileLegacyRows(profile){return profile.legacy.flatMap(key=>wireCharts[key]?.rows||[]);}
  function reviewedPositionIntervalRows(record,p) {
    const src=record.sourceIdentity, rows=record.operatingPoints, gas=record.gas, conflict=record.conflicts?.[0];
    if(record.verificationStatus!=='independently validated' ||
       ['manufacturer','product','classification','process'].some(k=>record[k]!==p[k]) ||
       record.sourceUrl!==p.source+'#page=2' || record.polarity!=='DCEP' ||
       record.edition!=='Select-Arc Select 71T-HYN product data sheet, revision 1/17/2025, two pages.' ||
       record.transferMode!==null || record.flux!==null || record.specificationEdition!==null ||
       !sameArray(record.positions,p.positions) ||
       !sameArray(record.additionalPublishedClassifications,['AWS A5.20 E71T-9M-H8','ASME SFA 5.20 E71T-1M-H8','ASME SFA 5.20 E71T-9M-H8','MIL-DTL-24403/1F MIL-71T-1-HYN-H8']) ||
       gas?.argonPercent!==75 || gas?.carbonDioxidePercent!==25 ||
       !sameArray([gas?.flowCfh?.min,gas?.flowCfh?.max],p.flow) ||
       src?.publicationCount!==1 || src?.publicationId!==record.id || src?.primary?.url!==p.source ||
       src?.primary?.sha256!==p.sha || src?.primary?.pages!==2 ||
       src?.samePublicationCopy?.sha256!==p.copySha || src?.samePublicationCopy?.pages!==2 ||
       src?.historicalPublication?.url!==p.historical || src?.historicalPublication?.sha256!==p.historicalSha ||
       src?.historicalPublication?.edition!=='9/20/2022' || src?.historicalPublication?.pages!==2 ||
       src?.corroboration?.url!=='https://select-arc.com/products/select-71t-hyn/' ||
       record.conflicts?.length!==1 || conflict?.parameter!=='gas flow' ||
       !sameArray([conflict?.current?.min,conflict?.current?.max,conflict?.current?.unit,conflict?.current?.sourcePage,conflict?.current?.url],[40,50,'CFH',1,p.source]) ||
       !sameArray([conflict?.historical?.min,conflict?.historical?.max,conflict?.historical?.unit,conflict?.historical?.sourcePage,conflict?.historical?.url],[40,50,'CFM',1,p.historical]) ||
       !Array.isArray(rows) || rows.length!==p.rows.length)return null;
    return rows.every((r,i)=>{
      const d=Math.floor(i/5),j=i%5,all=j<3;
      return r.id===record.id+'-d'+(d+1)+'-r'+(j+1) &&
        r.conditionId===record.id+'-d'+(d+1)+(all?'-all':'-fh') &&
        r.sourcePage===2 && r.sourceRow===i+1 && r.valueType==='published paired starting point' &&
        r.positionGroup===(all?'All Positions':'Flat & Horizontal') &&
        sameArray(r.positions,all?['All Positions']:['Flat','Horizontal']) &&
        sameArray([r.nominalDiameterLabelIn,r.diameterIn,r.diameterMmNominal],p.sizes[d]) &&
        sameArray([r.wireFeedIpm,r.wireFeedMMinPublished,r.currentA,r.voltageV,r.ctwdIn?.min,r.ctwdIn?.max,
          r.ctwdMmPublished?.min,r.ctwdMmPublished?.max],p.rows[i]);
    })?rows:null;
  }
  function reviewedIntervalRows(record,p) {
    if(p.rowGroups)return reviewedPositionIntervalRows(record,p);
    const source=record.sourceIdentity, review=record.editionAndReverseReview20261228;
    const rows=record.operatingPoints, gas=record.gas;
    if(record.verificationStatus!=='independently validated' ||
       ['manufacturer','product','classification','process'].some(k=>record[k]!==p[k]) ||
       record.sourceUrl!==p.source+'#page=2' || record.polarity!=='DCEP' ||
       record.transferMode!==null || record.flux!==null || !sameArray(record.positions,p.positions) ||
       gas?.argonPercent!==75 || gas?.carbonDioxidePercent!==25 ||
       !sameArray([gas?.flowCfh?.min,gas?.flowCfh?.max],p.flow) ||
       !record.unreported || Object.keys(record.unreported).length!==9 || Object.values(record.unreported).some(v=>v!==null) ||
       source?.publicationCount!==1 || source?.primary?.url!==p.source || source?.primary?.sha256!==p.sha ||
       source?.samePublicationCopy?.sha256!==p.copySha || source?.primary?.pages!==3 ||
       source?.corroboration?.url!=='https://select-arc.com/products/select-70c-6/' ||
       record.edition!=='Select-Arc Select 70C-6 product data sheet, revision 1/17/2025, three pages.' ||
       review?.historicalPublication?.url!==p.historical || review?.historicalPublication?.sha256!==p.historicalSha ||
       review?.historicalPublication?.flowLiteral?.unit!=='ft³/min (printed CFM)' ||
       !sameArray([review?.historicalPublication?.flowLiteral?.min,review?.historicalPublication?.flowLiteral?.max],[40,50]) ||
       !sameArray(review?.gasFlowUnitConflict?.historicalNormalizedCfh,[2400,3000]) ||
       review?.gasFlowUnitConflict?.commonOverlap!==null || review?.currentEligibleFlowPublications!==1 ||
       review?.distinctDatedPublications!==2 || review?.uniqueOperatingPoints!==p.rows.length ||
       !sameArray(review?.currentPublication?.flowLiteral,{min:40,max:50,unit:'ft³/h (printed CFH)'}) ||
       !Array.isArray(rows) || rows.length!==p.rows.length) return null;
    if(!rows.every((r,i)=>r && r.id===record.id+'-d'+(Math.floor(i/4)+1)+'-r'+(i%4+1) &&
       r.conditionId===record.id+'-d'+(Math.floor(i/4)+1)+'-ctwd'+([.5,.625,.75,1].indexOf(p.rows[i][4])+1) &&
       r.sourcePage===2 && r.sourceRow===i+1 && r.valueType==='published paired starting point' &&
       sameArray([r.nominalDiameterLabelIn,r.diameterIn,r.diameterMmNominal],p.sizes[Math.floor(i/4)]) &&
       sameArray([r.wireFeedIpm,r.wireFeedMMinPublished,r.currentA,r.voltageV,r.ctwdIn?.min,r.ctwdIn?.max,
         r.ctwdMmPublished?.min,r.ctwdMmPublished?.max],p.rows[i]))) return null;
    if(!sameArray(review.historicalPublication.p2RowMapping?.currentStableIds,rows.map(r=>r.id))) return null;
    const known=profileLegacyRows(p);
    if(!sameArray(known,rows.filter(r=>r.diameterIn===.045).map(r=>[r.wireFeedIpm,r.currentA,r.voltageV,r.voltageV])))return null;
    return rows;
  }
  function intervalTable(record,rows) {
    const table=element('table',''); table.className='quick-settings';
    const h=table.createTHead().insertRow();
    for(const name of ['Wire in (mm nominal)','IPM','A','V','CTWD in',...(rows.some(r=>r.positionGroup)?['Published position']:[])]) h.append(element('th',name));
    const body=table.createTBody();
    for(const r of rows) {
      const line=body.insertRow();line.dataset.sourceRowId=r.id;
      for(const value of [r.nominalDiameterLabelIn+' ('+r.diameterMmNominal+')',r.wireFeedIpm,r.currentA,r.voltageV,
          inchLabel(r.ctwdIn.min)+'–'+inchLabel(r.ctwdIn.max),...(r.positionGroup?[r.positionGroup]:[])])line.insertCell().textContent=value;
    }
    return table;
  }
  function intervalNotes(record,profile) {
    const items=profile.rowGroups?[
      element('p','C25 (75% Ar / 25% CO2) · FCAW-G · DCEP · E71T-1M-H8 / E71T-9M-H8. Current January 17, 2025 p. 2 published starting points; nominal metric labels, inclusive CTWD endpoints. All Positions and Flat & Horizontal source rows stay separate; vertical progression is unknown.'),
      element('p','Two dated editions; 10 unique paired rows. Same-edition branded copies count once. 2025 p. 1 recommends 40–50 CFH, not page 2 test flow. September 20, 2022 p. 1 prints 40–50 CFM (2400–3000 CFH): unresolved unit conflict, no overlap or calculated average.'),
      element('p','Read-only reference, not a continuous range or thickness-calibrated setting. No interpolation, transfer mode, field measurement, automatic settings, travel, deposition, duty or qualification inferred. Follow the approved WPS.')
    ]:[
      element('p','C25 (75% Ar / 25% CO2) · MCAW · DCEP · Flat / Horizontal. Current January 17, 2025 page 2 published starting points; nominal mm labels, not exact inch conversions. CTWD intervals include both endpoints.'),
      element('p','Two dated editions; 24 unique paired rows. The two 2025 branded copies count once. 2025 p. 1 product flow reference: 40–50 CFH; actual page 2 test flow and transfer mode unknown. Historical September 14, 2022 p. 1 prints 40–50 CFM: conflicting units, held, no overlap or calculated average.'),
      element('p','Read-only reference, not a continuous range or thickness-calibrated settings. No interpolation, pulse, other-gas adjustment, automatic equipment settings, duty, deposition, travel or qualification from these rows. Follow the approved WPS.'),
    ];
    for(const [label,url] of [['2025 datasheet · p. 2',record.sourceUrl],['2022 historical sheet · p. 1 (flow conflict)',profile.historical+'#page=1'],['Manufacturer product page',record.sourceIdentity.corroboration.url]]){
      const link=sourceLink(url);link.textContent=label;const line=element('p','');line.append(link);items.push(line);
    }
    return items;
  }
  function addIntervalReference(record,profile) {
    const rows=reviewedIntervalRows(record,profile);
    if(!rows)return;
    intervalReferences.set(record.id,{record,profile,rows});
    const panel=element('details','');panel.dataset.recordId=record.id;
    const title=profile.rowGroups?record.product+' · E71T-1M-H8 / E71T-9M-H8 · two wire sizes':record.product+' · E70C-6M-H4 · six wire sizes';
    const notice=element('p','');notice.setAttribute('role','status');
    const table=intervalTable(record,rows);
    panel.append(element('summary',title),notice,table,...intervalNotes(record,profile));
    const terms=profile.aliases.map(normalize);
    const match=(r,raw,token,next,prev)=>{
      const gas=raw.replaceAll('₂','2');
      if(profile.rowGroups){
        if(['flat','horizontal','overhead'].includes(raw))return r.positionGroup==='All Positions'||r.positions.includes(raw[0].toUpperCase()+raw.slice(1));
        if(['all','positions'].includes(raw))return r.positionGroup==='All Positions';
      }
      if(profile.gasAliases.includes(gas))return !['in','mm'].includes(next);
      // Explicit full gas composition, without accepting isolated CO2 as C25.
      if(raw==='75%'&&next==='ar')return true;
      if(raw==='ar'&&prev==='75%')return true;
      if(raw==='25%'&&next?.replaceAll('₂','2')==='co2')return true;
      if(gas==='co2'&&prev==='25%')return true;
      // Exact reverse candidates rather than computed/interpolated points.
      if(/^\d+(?:\.\d+)?$/.test(raw)&&['a','ipm'].includes(next))return Number(raw)===(next==='a'?r.currentA:r.wireFeedIpm);
      if(['a','ipm'].includes(raw))return /^\d+(?:\.\d+)?$/.test(prev||'')&&Number(prev)===(raw==='a'?r.currentA:r.wireFeedIpm);
      return electrodeSizeMatcher({diameterIn:r.diameterIn,nominalDiameterMm:r.diameterMmNominal},['DCEP'],terms)(raw,token,next,prev);
    };
    const lines=[...table.querySelectorAll('tbody tr')];
    entries.push({panel,matches:(raw,token,next,prev)=>rows.some(r=>match(r,raw,token,next,prev)),
      updateRows:tokens=>{
        // Reject a fragmentary gas composition, even if every individual word could match.
        const gasWords=tokens.some(t=>['75%','25%','ar','co2'].includes(t.replaceAll('₂','2')));
        const seq=tokens.join(' ').replaceAll('₂','2');
        const fullGas=/75% ar(?: \/)? 25% co2/.test(seq);
        let count=0;
        lines.forEach((line,i)=>{
          line.hidden=(gasWords&&!fullGas)||!tokens.every((raw,j)=>!normalize(raw)||match(rows[i],raw,normalize(raw),tokens[j+1],tokens[j-1]));
          if(!line.hidden)count++;
        });
        notice.textContent=count+' of '+rows.length+' published rows. Multiple matches are separate candidates; select size and CTWD before comparing. No inferred setting.';
        return count>0;
      }});
    results.append(panel);
  }
  function showIntervalReference(wire,process,material) {
    const selected=[...intervalProfiles.entries()].find(([,p])=>wire.endsWith(' · '+p.product));
    if(!selected)return false;
    const [id,p]=selected,out=$('recResult'),ref=intervalReferences.get(id);
    if(!ref){out.textContent='Reviewed publication unavailable. Reconnect and reload the settings register.';return true;}
    const size=p.sizes.find(([label])=>wire===p.pickerClass+' '+label+' in · '+p.product);
    const ctwd=({'1/2 in':.5,'5/8 in':.625,'3/4 in':.75,'7/8 in':.875,'1 in':1,'1-1/4 in':1.25})[$('indCTWD').value];
    const flow=$('indTableFlow').valueAsNumber;
    if(!size||process!==p.process||material!=='Carbon steel'||$('indGas').value!==p.gas||
      $('indPol').value!=='DCEP'||!(p.rowGroups?['Flat','Horizontal','Overhead']:p.positions).includes($('indPos').value)||$('indTableUse').value!=='reference'||
      ctwd===undefined||!Number.isFinite(flow)||flow<p.flow[0]||flow>p.flow[1]){
      out.textContent='Select the exact product size, '+p.process+' carbon steel, C25, DCEP, '+(p.rowGroups?'Flat, Horizontal or Overhead (vertical progression unknown)':'Flat or Horizontal')+', Published table reference, explicit CTWD and actual flow within current 40–50 CFH product reference. Unknown or mismatched conditions are held; the manufacturer does not publish row test flow or transfer mode.';return true;
    }
    const rows=ref.rows.filter(r=>r.diameterIn===size[1]&&ctwd>=r.ctwdIn.min&&ctwd<=r.ctwdIn.max&&(!p.rowGroups||r.positionGroup==='All Positions'||r.positions.includes($('indPos').value)));
    if(!rows.length){out.textContent='No exact published rows within the selected size and CTWD interval.';return true;}
    const section=element('section','');section.dataset.recordId=id;section.dataset.publishedPaired='true';
    section.append(element('strong',p.product+' · '+size[0]+' in · '+rows.length+' exact published candidates'),
      element('p','Selected CTWD '+inchLabel(ctwd)+' in; your entered flow '+flow+' CFH is a comparison with the current product reference, not a verified page 2 test condition.'),
      intervalTable(ref.record,rows),...intervalNotes(ref.record,p));
    out.replaceChildren(section);return true;
  }

  // Reviewed publication adapters share rendering and matching. No source values are copied to inputs.
  const pairedProfiles = new Map([
    ['lincoln-71-052-c25-fcawg-c31257-202603', {
      filler:'E71T-1 .052 in · Lincoln 71', product:'Lincoln 71', process:'FCAW-G',
      gas:'75% Ar / 25% CO2', diameter:0.052, ctwd:1, ctwdText:'1 in', count:9,
      title:'Lincoln 71 · E71T-1M-H8 / E71T-9M-H8 · 0.052 in',
      context:'Lincoln Electric · FCAW-G · 75% Ar / 25% CO2 · DCEP · 1 in CTWD · all-position product listing',
      note:'The product listing says all positions, but this operating block does not give position-, pass- or joint-specific rows. Follow the applicable WPS and verify on a test coupon.',
      rows:'points', fields:['wfs','approxAmps','volts','deposition'],
      status:'source-checked; original tables visually checked'
    }],
    ['hobart-fabcor86r-045-c10-paired-20261015', {
      filler:'E70C-6M H4 .045 in · FabCOR 86R', product:'FabCOR 86R', process:'MCAW',
      gas:'90% Ar / 10% CO2', diameter:0.045, ctwd:0.75, ctwdText:'3/4 in', count:5,
      title:'Hobart FabCOR 86R · E70C-6M H4 · 0.045 in',
      context:'MCAW · 90% Ar / 10% CO2 · DCEP · CTWD: 3/4 in · Flat / Horizontal · 35–50 cfh',
      note:'Published typical paired points from one publication. Transfer mode unknown. Pulse programs and short-circuit settings are unavailable. The separate C25 voltage note does not create C25 paired rows. Follow the applicable WPS.',
      rows:'operatingPoints', fields:['wireFeedIpm','currentA','voltageV','depositionLbHr'],
      status:'independently validated', positions:['Flat','Horizontal'], flow:[35,50],
      classification:'AWS A5.18 E70C-6M H4', manufacturer:'Hobart Brothers LLC',
      conditions:{transferMode:null},
      rowConditions:{valueType:'published paired operating point',sourcePage:2},
      gasComposition:{argonPercent:90,carbonDioxidePercent:10}
    }],
    ['hobart-fabco316lt1-045-co2-fcawg-20261215', {
      filler:'E316LT1-1/4 .045 in · FabCO 316LT1', product:'FabCO 316LT1', process:'FCAW-G',
      settingsMaterial:'Stainless steel 316/316L',
      positionSelection:{Flat:'flat',Horizontal:'horizontal','Vertical uphill':'vertical-up',Overhead:'overhead'},
      gas:'100% CO2', diameter:0.045, ctwd:0.625, ctwdText:'5/8 in', count:3,
      title:'Hobart FabCO 316LT1 · E316LT1-1/4 · .045 in',
      context:'FCAW-G · DCEP · 100% CO2 · 35–50 cfh · 5/8 in CTWD · nominal 1.2 mm source label',
      note:'Product literature lists joining/cladding 316/316L and CF-3M/CF-8M. Current revision 261215. The separate C25 voltage note does not supply measured C25 paired rows. Historical revision 241227 included a 300 A point; it is absent from the current table and held, not a universal maximum. Transfer mode, joint, thickness, travel and machine duty unknown. One current publication; no comparable range endpoints to average. Follow the applicable WPS.',
      rows:'operatingPoints', fields:['wireFeedIpm','currentA','voltageV','depositionLbHr'],
      status:'independently validated', positions:['flat','horizontal','vertical-up','overhead'], flow:[35,50],
      classification:'AWS A5.22 E316LT1-1/4 (as printed)', manufacturer:'Hobart Brothers LLC',
      conditions:{transferMode:null,flux:null,diameterMmNominal:1.2,
        sourceUrl:'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/datasheets/FabCO_316LT1.pdf#page=2',
        edition:'Hobart FabCO 316LT1 datasheet Revision Date 261215 (2026-12-15), replaces 260401 (2026-04-01, not accessed); 2 pages'},
      rowConditions:{valueType:'published typical paired operating point',sourcePage:2,ctwdIn:0.625,ctwdMmPublished:16},
      gasComposition:{argonPercent:0,carbonDioxidePercent:100},
      reviewedSource:{key:'hobart-fabco316lt1-261215',edition:'261215 replaces 260401',
        sha256:'f7fee28b98c124b586083ba55ddc3b811e7b7befd84274f547f5ec7fdb257809'},
      reviewedRows:[
        [210,140,24,5,['flat','horizontal','vertical-up','overhead'],'140a'],
        [275,160,25,6,['flat','horizontal','vertical-up','overhead'],'160a'],
        [380,200,29,8,['flat','horizontal'],'200a']
      ],
      keywords:['FabCO','316LT1','316L','stainless','FCAW','FCAW-G','fluxcore','DCEP'],
      classificationAliases:['E316LT1-1/4','E316LT1','E316LT1-1','316LT1-1/4','316LT1-1'],
      gasAliases:['CO2','C100','100%CO2','0/100'],
      links:[['Manufacturer product identity','https://www.hobartbrothers.com/product/product-details/fabco-316lt1/']]
    }]
  ]);

  // Source-reviewed, position-specific pairs serve both index and read-only Settings.
  // The source/row gate below is common to both; neither applies values to user inputs.
  function addIndexedPairedRows(record, profile, raw, points) {
    const source = profile.reviewedSource;
    if (!source || record.sourceAccess?.sha256 !== source.sha256 ||
        !Array.isArray(record.publications) ||
        record.publications.filter(p => p?.status === 'current direct PDF').length !== 1 ||
        !record.publications.some(p => p?.key === source.key && p.edition === source.edition &&
          p.sha256 === source.sha256 && p.sourceUrl === record.sourceUrl &&
          p.status === 'current direct PDF' && p.pairedPointCount === profile.count) ||
        record.dataStatus?.currentPublicationCount !== 1 ||
        record.dataStatus?.comparablePublishedEndpointRangesCount !== 0 ||
        record.dataStatus?.averagedRange !== null || record.dataStatus?.interpolation !== null ||
        JSON.stringify(points.map((row,i) => [...row,raw[i].positions,typeof raw[i].id==='string' && raw[i].id.startsWith(record.id+'-') ? raw[i].id.slice(record.id.length+1) : null])) !== JSON.stringify(profile.reviewedRows)) return;
    const terms = [...new Set([record.product, ...record.product.split(/\s+/), ...record.manufacturer.split(/\s+/),
      ...profile.keywords].map(normalize))];
    const sizeMatch = electrodeSizeMatcher({diameterIn:record.diameterIn,
      nominalDiameterMm:record.diameterMmNominal},[record.polarity],terms);
    // Do not strip punctuation from gas compositions or classification suffixes.
    // In particular, "0/100" is a gas alias, not a .100-inch wire.
    const gasTerms = new Set(profile.gasAliases.map(value=>value.toLowerCase().replaceAll('₂', '2')));
    const classificationTerms = new Set(profile.classificationAliases.map(value=>value.toLowerCase()));
    const positionLabels = {flat:'Flat',horizontal:'Horizontal','vertical-up':'Vertical up',overhead:'Overhead'};
    // A bare "vertical" has no verified progression. Recognize only explicit upward terms.
    function positionAt(token, next, previous) {
      if (['flat','horizontal','overhead'].includes(token)) return token;
      if (['vertical-up','vertical-uphill','verticalup','verticaluphill'].includes(token) ||
          (token === 'vertical' && ['up','uphill'].includes(next)) ||
          (['up','uphill'].includes(token) && previous === 'vertical')) return 'vertical-up';
      return null;
    }
    const panel = element('details','');
    panel.dataset.recordId = record.id;
    panel.append(element('summary',profile.title),element('p',profile.context),
      element('p','Published typical pairs, not a continuous operating range. Position-specific rows are retained; no interpolation or automatic equipment settings.'));
    const table = document.createElement('table');
    table.className='quick-settings';
    const header=table.createTHead().insertRow();
    for(const label of ['IPM','A','V','lb/h','Position']) header.append(element('th',label));
    const body=table.createTBody();
    const lines=points.map((values,i)=>{
      const row=body.insertRow();
      row.dataset.sourceRowId=raw[i].id;
      row.dataset.sourcePositions=raw[i].positions.join(',');
      for(const value of [...values, raw[i].positions.map(p=>positionLabels[p]).join(' / ')])
        row.insertCell().textContent=value;
      return row;
    });
    const sourceLinkNode=sourceLink(record.sourceUrl);
    sourceLinkNode.textContent=record.edition+' · p. 2';
    panel.append(table,element('p',profile.note),sourceLinkNode);
    for(const [label,url] of profile.links || []){
      const link=sourceLink(url);link.textContent=label;
      const line=element('p','');line.append(link);panel.append(line);
    }
    // Snapshot the exact same verified rows before search mutates visibility.
    if (profile.filler && profile.positionSelection) {
      const reference=element('section','');
      reference.dataset.recordId=record.id;
      reference.dataset.publishedPaired='true';
      reference.append(element('strong',profile.title),
        ...Array.from(panel.children).slice(1).map(node=>node.cloneNode(true)));
      reference.append(element('p','Read-only published table reference, not thickness-calibrated or a qualified WPS. Selected thickness and machine do not establish suitability. Travel, rotary speed, duty, and automatic procedure import are unavailable.'));
      pairedWireReferences.set(profile.filler,reference);
    }
    const matches=(rawToken,token,next,previous)=>{
      const position=positionAt(rawToken,next,previous);
      if(position) return record.positions.includes(position);
      if(classificationTerms.has(rawToken)) return true;
      if(gasTerms.has(rawToken.replaceAll('₂', '2'))) {
        // CO2 identifier or explicit pure-gas alias, not a fractional composition.
        if(['in','mm','"'].includes(next)) return false;
        if(token==='co2' && previous?.endsWith('%') && previous!=='100%') return false;
        return true;
      }
      if(rawToken==='100%') return normalize(next || '')==='co2' || normalize(previous || '')==='co2';
      return sizeMatch(rawToken,token,next,previous);
    };
    const rowNotice=element('p','');
    rowNotice.setAttribute('role','status');
    table.before(rowNotice);
    const updateRows=tokens=>{
      const positions=tokens.map((token,i)=>positionAt(token,tokens[i+1],tokens[i-1])).filter(Boolean);
      let count=0;
      lines.forEach((line,i)=>{
        line.hidden=!positions.every(position=>raw[i].positions.includes(position));
        if(!line.hidden) count++;
      });
      rowNotice.textContent=count+' of '+lines.length+' current published rows'+(positions.length?' for selected position(s).':'. Select position in search to narrow.');
      return count>0;
    };
    entries.push({panel,matches,updateRows});
    results.append(panel);
  }

  function addReviewedPairedPoints(record) {
    const profile = pairedProfiles.get(record.id);
    if (!profile || record.verificationStatus !== profile.status ||
        record.product !== profile.product || record.process !== profile.process ||
        record.diameterIn !== profile.diameter || record.polarity !== 'DCEP' ||
        record.ctwdIn !== profile.ctwd) return;
    if (profile.flow && (record.manufacturer !== profile.manufacturer ||
        record.classification !== profile.classification ||
        Object.entries(profile.gasComposition).some(([key,value]) => record.gas?.[key] !== value) || record.gas?.flowCfh?.min !== profile.flow[0] ||
        record.gas?.flowCfh?.max !== profile.flow[1] ||
        JSON.stringify(record.positions) !== JSON.stringify(profile.positions))) return;
    if (!profile.flow && record.shieldingGas !== profile.gas) return;
    // A new or missing applicability value needs review before reusing this profile's wording.
    if (Object.entries(profile.conditions || {}).some(([key,value]) => record[key] !== value)) return;
    const raw = record[profile.rows];
    if (!Array.isArray(raw) || raw.length !== profile.count) return;
    if (raw.some(point => !point || typeof point !== 'object' || Array.isArray(point) ||
        Object.entries(profile.rowConditions || {}).some(([key,value]) => point[key] !== value))) return;
    const points = raw.map(point => profile.fields.map(key => point[key]));
    if (points.some(row => row.some(v => typeof v !== 'number' || !Number.isFinite(v) || v <= 0))) return;
    if (new Set(points.map(row => row[0])).size !== points.length) return;
    if (profile.reviewedSource) {
      addIndexedPairedRows(record,profile,raw,points);
      return;
    }
    const reference = element('section', '');
    reference.dataset.recordId = record.id;
    reference.append(element('strong', profile.title), element('p', profile.context));
    const table = document.createElement('table');
    table.className = 'quick-settings';
    const heading = table.createTHead().insertRow();
    for (const label of ['Wire IPM', 'Approx. amps', 'Volts', 'Deposit lb/h']) heading.append(element('th', label));
    const body = table.createTBody();
    for (const values of points) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    const source = sourceLink(record.sourceUrl);
    source.textContent = record.edition + ' · ' + record.section;
    reference.append(table,
      element('p', 'Published paired rows from one manufacturer publication. Select an exact row only; no interpolation, thickness adjustment, travel speed, duty cycle or automatic equipment setting is supplied.'),
      element('p', profile.note), source);
    pairedWireReferences.set(profile.filler, reference);
    // Upgrade an existing chart only when every published tuple and source agree.
    // The same adapter can serve later reviewed products without duplicate cards.
    const entry = entries.find(({chart}) => chart && chart.source === record.sourceUrl &&
      chart.process === record.process && chart.dia === record.diameterIn &&
      chart.gas === 'c' + profile.gasComposition?.carbonDioxidePercent &&
      JSON.stringify(chart.rows) === JSON.stringify(points.map(([w,a,v,d]) => [w,a,v,v,d])));
    if (entry) {
      const terms = new Set([record.product, ...record.product.split(' '), record.manufacturer,
        ...record.manufacturer.split(' '), ...record.classification.split(' '), record.process,
        record.polarity, ...record.positions, 'in', 'mm', 'c' + record.gas.carbonDioxidePercent,
        record.gas.argonPercent + '/' + record.gas.carbonDioxidePercent].map(normalize));
      entry.panel.replaceChildren(element('summary', profile.title), reference.cloneNode(true));
      entry.matches = (raw, token, next) => {
        const size = raw.match(/^(\d*\.\d+)(in|mm|\")?$/);
        if (size) {
          const unit = size[2] || next;
          return (unit !== 'mm' && Number(size[1]) === record.diameterIn) ||
            (!['in','"'].includes(unit) && Number(size[1]) === record.diameterMmNominal);
        }
        return terms.has(token);
      };
    }
  }

  // Reviewed unpaired stick tables share one adapter; they never become setpoints.
  const stickTableProfiles = new Map([
    ['hobart-pipemaster-60-e6010-smaw-130809', {
      manufacturer: 'Hobart Brothers', product: 'Pipemaster 60', classification: 'E6010',
      process: 'SMAW', materialFamily: 'Mild steel',
      sourceUrl: 'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/datasheets/Pipemaster60.pdf#page=2',
      edition: 'Hobart Pipemaster 60 sheet 612-A, revision code 130809 (August 9, 2013), replaces 130607',
      rows: [[.09375,2.4,'DCEP',40,50,70],[.125,3.2,'DCEP',65,100,130],
        [.15625,4,'DCEP',90,140,175],[.1875,4.8,'DCEP',140,170,225]],
      notes: {
        outOfPosition: 'The page 2 footnote calls for a 15% reduction from the displayed amperage in out-of-position welding. It does not print separate position-specific endpoints.',
        verticalDown: 'Page 1 also gives a qualitative higher-current instruction for vertical down without defining a comparison baseline. Preserve both notes and do not derive a vertical-down setting.'
      }
    }]
  ]);
  const stickTableReferences = new Map();
  function reviewedStickTable(record, profile) {
    if (!record || record.verificationStatus !== 'independently validated' ||
        !['manufacturer','product','classification','process','materialFamily','sourceUrl','edition']
          .every(key => record[key] === profile[key]) ||
        record.publicationCount !== 1 || record.average !== null || record.gas !== null || record.flux !== null ||
        JSON.stringify(record.polarities) !== JSON.stringify(['DCEP']) ||
        !record.positionNotes || !Object.keys(profile.notes).every(key => record.positionNotes[key] === profile.notes[key]) ||
        !Array.isArray(record.currentRanges) || record.currentRanges.length !== profile.rows.length) return null;
    const fields = ['diameterIn','diameterMmNominal','polarity','minA','optimumA','maxA'];
    if (!record.currentRanges.every((row,i) => row &&
        fields.every((key,j) => row[key] === profile.rows[i][j]))) return null;
    return record;
  }
  function showPublishedStickTable(wire, process, material) {
    const profile = [...stickTableProfiles.values()].find(p => wire.endsWith(' · ' + p.product));
    if (!profile) return false;
    const out = $('recResult');
    const record = stickTableReferences.get(profile.product);
    if (!record) {
      out.textContent = 'The reviewed ' + profile.product + ' historical record is unavailable. Reconnect and reload the settings register.';
      return true;
    }
    const row = record.currentRanges.find(row => wire === profile.classification + ' ' + electrodeSize(row) + ' · ' + profile.product);
    if (process !== profile.process || material !== 'Carbon steel' || !row ||
        $('indGas').value !== 'None' || $('indPol').value !== row.polarity) {
      out.textContent = 'Match the exact ' + profile.product + ' size, SMAW, carbon steel, None for gas and DCEP to view its historical table.';
      return true;
    }
    if ($('indTableUse').value !== 'reference' || $('indPos').value !== 'Flat' || $('indCTWD').value !== '') {
      out.replaceChildren(element('p', 'Select Published table reference, Flat and Automatic reference for CTWD to view the original table only. Position-specific settings and CTWD adjustments remain held.'),
        element('p', profile.notes.outOfPosition), element('p', profile.notes.verticalDown), sourceLink(profile.sourceUrl));
      return true;
    }
    const reference = element('section', '');
    reference.dataset.publishedStick = 'true';
    reference.append(element('strong', profile.product + ' · ' + electrodeSize(row) + ' · Historical published table reference'),
      element('p', 'SMAW · DCEP · No shielding gas · One publication · Unpaired current values; no calculated average.'),
      element('p', record.edition + ' · PDF page 2. Current availability and newer equivalent publications are unverified.'));
    const table = document.createElement('table'); table.className = 'quick-settings';
    const heading = table.createTHead().insertRow();
    for (const label of ['Minimum current (A)', 'Published typical optimum (A)', 'Maximum current (A)']) heading.append(element('th',label));
    const cells = table.createTBody().insertRow();
    for (const value of [row.minA,row.optimumA,row.maxA]) cells.insertCell().textContent = value;
    reference.append(table, element('p', record.positionNotes.outOfPosition), element('p', record.positionNotes.verticalDown),
      element('p', 'Reference only: position-specific settings remain held. No 15% adjustment, thickness scaling, voltage/deposition pairing, equipment setting or procedure import. Follow the applicable WPS and manufacturer limits.'),
      sourceLink(record.sourceUrl));
    out.replaceChildren(reference);
    return true;
  }

  // A reviewed documentary profile is intentionally separate from paired operating points.
  const ttwProfiles = new Map([['esab-ds7100ultra-035-gas-ranges-conflict', {
    filler: 'E71T-1 .035 in · ESAB Dual Shield 7100 Ultra',
    product: 'Dual Shield 7100 Ultra', process: 'FCAW-G', diameter: '0.035 in',
    gas: '75% Ar / 25% CO2', sourceGas: '75% Ar - 25% CO2', polarity: 'DCEP',
    sourceUrl: 'https://www.weldershelper.com/weldershelper.com/powerware2/spec-sheets/248001141.pdf#page=3',
    productUrl: 'https://esab.com/ca/nam_en/products-solutions/product/filler-metals/mild-steel/gas-shielded-flux-cored-wires-fcaw-mcaw/dual-shield-7100-ultra/',
    edition: '237-en_US-FactSheet_Main-01.pdf 10/26/16',
    // Eighth-inch integers make conversion of boundaries exact at displayed decimal precision.
    eighths: [[3,4],[4,5],[5,6]], inchLabels: ['3/8–1/2','1/2–5/8','5/8–3/4'],
    metricLabels: [['9.5','12.7'],['12.7','16'],['16','19']],
    current: [[115,145],[145,165],[165,190]],
    voltage: [[23,25],[24,27],[25,30]], wfs: [[440,550],[440,550],[440,550]]
  }]]);
  const ttwReferences = new Map();
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  function reviewedTtwRows(record, profile) {
    const review = record.integrationReview20261226T08;
    const decision = record.imperialReferenceConsumer20261226T12;
    if (record.verificationStatus !== 'source-checked' || record.sourceUrl !== profile.productUrl ||
        record.process !== profile.process || record.product !== profile.product ||
        record.polarity !== profile.polarity || review?.source?.url !== profile.sourceUrl ||
        review?.source?.edition !== profile.edition ||
        review?.applicability?.quantity !== 'TTW / tip-to-work; not plate thickness or electrical extension' ||
        review?.applicability?.gas !== profile.gas ||
        decision?.basis !== 'published-inch' || decision?.scope !== 'documentary comparison only' ||
        decision?.source !== profile.sourceUrl || decision?.polaritySource !== profile.productUrl ||
        !same(record.ttwUnitBasisReview20261226?.applicability?.sourceMetricMm,profile.metricLabels) ||
        !Array.isArray(record.publishedConflictRows) || record.publishedConflictRows.length !== profile.eighths.length) return null;
    const rows=record.publishedConflictRows;
    if (!rows.every((row,i) => row && row.diameter === profile.diameter && row.gas === profile.sourceGas &&
        row.readiness === 'published-range-only' && same(row.ttwIn,profile.eighths[i].map(n=>n/8)) &&
        same(row.currentA,profile.current[i]) && same(row.voltageV,profile.voltage[i]) &&
        same(row.wfsIpm,profile.wfs[i]))) return null;
    return rows;
  }

  function showTtwReference(wire, process, material) {
    const profile=[...ttwProfiles.values()].find(p=>p.filler===wire);
    if (!profile) return false;
    const out=$('recResult'), rows=ttwReferences.get(wire);
    if (!rows) {
      out.textContent='The reviewed ESAB TTW record is unavailable. Reconnect and reload the settings register.';
      return true;
    }
    if (process!==profile.process || material!=='Carbon steel' ||
        $('indGas').value!==profile.gas || $('indPol').value!==profile.polarity ||
        $('indTableUse').value!=='reference' || $('indCTWD').value!=='' || $('indTableFlow').value!=='') {
      out.textContent='Match exact .035 in ESAB product, FCAW-G, carbon steel, 75% Ar / 25% CO2, DCEP and Published table reference; leave generic CTWD and gas flow unset. Other conditions are not verified by these rows.';
      return true;
    }
    const raw=$('indTtw').value, unit=$('indTtwUnit').value;
    const value=['in','mm'].includes(unit)?parseLayoutLength(raw,unit):NaN;
    if (!Number.isFinite(value)||value<=0) {
      out.textContent='Enter a positive measured source tip-to-work distance (TTW) in inches or millimeters.';
      return true;
    }
    // Compare in the entered unit against exact inch-derived boundaries; display rounding never selects a row.
    const matches=profile.eighths.map((bounds,i)=>({i,bounds:bounds.map(n=>unit==='in'?n/8:n*254/80)}))
      .filter(({bounds:[lo,hi]})=>value>=lo&&value<=hi).map(({i})=>i);
    // Compare printed-mm labels in the entered unit, retaining both endpoints.
    const printed=profile.metricLabels.flatMap(([lo,hi],i)=>
      value>=(unit==='mm'?Number(lo):Number(lo)/25.4)&&value<=(unit==='mm'?Number(hi):Number(hi)/25.4)?[i]:[]);
    const reference=element('section',''); reference.dataset.publishedTtw='true';
    const list=indices=>indices.length?indices.map(i=>'Band '+(i+1)).join(' + '):'None';
    reference.append(element('strong','ESAB Dual Shield 7100 Ultra · .035 in · C25 · DCEP'),
      element('p','Published inch basis · TTW entered: '+raw+' ('+unit+'). '+(unit==='mm'?'Exact conversion to inch boundaries before display rounding.':'Inch boundaries used directly.')),
      element('p', 'Inch match: '+list(matches)+'. Printed metric-label comparison: '+list(printed)+'.'+
        (!same(matches,printed)?' Unit labels differ; inch basis controls this documentary comparison.':' Both labels identify the same band(s).')),
      element('p','Printed metric TTW bands (mm): '+profile.metricLabels.map((pair,i)=>'Band '+(i+1)+' '+pair.join('–')).join('; ')+'. These are source labels, not exact inch conversions.'),
      element('p', 'One publication · '+profile.edition+' · PDF page 3, first three C25 bands. AWS A5.20 E71T-1M-DH8 / E71T-9M-DH8; product-wide DCEP from publisher.'));
    if (matches.length) {
      const table=document.createElement('table');table.className='quick-settings';
      const head=table.createTHead().insertRow();
      for (const label of ['Band / TTW (in)','Printed TTW (mm)','Current (A)','Voltage (V)','WFS (IPM)']) head.append(element('th',label));
      const body=table.createTBody();
      for (const i of matches) {
        const row=rows[i], tr=body.insertRow();tr.dataset.ttwBand=String(i+1);
        for (const value of ['Band '+(i+1)+' · '+profile.inchLabels[i],profile.metricLabels[i].join('–'),
          row.currentA.join('–'),row.voltageV.join('–'),row.wfsIpm.join('–')]) tr.insertCell().textContent=value;
      }
      reference.append(table);
    } else reference.append(element('p','No published inch band includes the entered TTW. No extrapolation or substitute settings.'));
    reference.append(element('p','ESAB prints 440–550 IPM in all three bands. Independent ranges, not paired setpoints or a current/WFS curve. Shared endpoints retain both bands. No calculated average, tolerance, interpolation or automatic equipment setting.'),
      element('p','Position, joint, thickness, machine, gas flow, travel speed and measured current are unreported for these bands. The selected job position/thickness do not establish applicability. No CTWD or electrical-extension substitution, rotary/duty estimate, or WPS import. Verify the applicable manufacturer data and WPS.'),
      sourceLink(profile.sourceUrl), element('p','Original artwork is linked, not reproduced.'));
    const link=sourceLink(profile.productUrl);link.textContent='ESAB product / polarity source';reference.append(link);
    out.replaceChildren(reference);return true;
  }

  // Retain legacy saved filler values; the display label identifies the exact
  // product, and neither a missing record nor a mismatched condition may fall
  // through to a generic setting. This is a current-only documentary reference.
  function showRodReference(wire, process, material) {
    const selection = [...reviewedRods].flatMap(([id,profile]) =>
      reviewedRodSizes.map(([diameterIn]) => ({id,profile,diameterIn,
        key:profile.classes[1]+' '+electrodeSize({diameterIn})}))).find(item=>item.key===wire);
    if (!selection) return false;
    const {id,profile,diameterIn}=selection, out=$('recResult');
    const polarity=$('indPol').value, position=$('indPos').value;
    if (!['Flat','Horizontal','Vertical uphill','Overhead'].includes(position)) {
      out.textContent='Confirm progression and position. Tech-Rod excludes vertical down; unspecified vertical or pipe progression is not a match.';
      return true;
    }
    if (process!=='SMAW' || material!==profile.settingsMaterial ||
        $('indGas').value!=='None' || !['DCEP','AC'].includes(polarity) ||
        $('indCTWD').value!=='' || $('indTableUse').value!=='reference' ||
        $('indTableFlow').value!=='') {
      out.textContent='Match '+profile.product+', '+profile.settingsMaterial+
        ', SMAW, None for gas, DCEP or AC and Published table reference. Leave CTWD and gas flow unset. No paired settings are available for a mismatch.';
      return true;
    }
    const reviewed=rodReferences.get(id), row=reviewed?.rows.find(r=>r.diameterIn===diameterIn && r.polarity===polarity);
    if (!row) {
      out.textContent='Reviewed '+profile.product+' current reference unavailable. Reconnect and reload the verified register; no substitute range is supplied.';
      return true;
    }
    const {record,sets}=reviewed, section=element('section','');
    section.dataset.publishedStick='true';
    section.append(
      element('strong',record.product+' · '+electrodeSize(row)+' · '+row.nominalDiameterMm+' mm nominal · '+polarity),
      element('p','SMAW · No external shielding gas · '+position+' · DCEP preferred; AC also published.'),
      element('p','Calculated average '+row.meanMinA+'–'+row.meanMaxA+' A · '+row.sourceCount+' publications'),
      element('p',(row.conflict?'Published ranges differ. ':'Published ranges agree. ')+
        (row.commonOverlap[0]>row.commonOverlap[1]?'No common range.':'Common overlap '+row.commonOverlap.join('–')+' A')));
    appendAverageCalculation(section,row.sources.map(r=>r.minA),row.sources.map(r=>r.maxA),'A');
    for (const [i,source] of sets.entries()) {
      const line=element('div','Published '+row.sources[i].minA+'–'+row.sources[i].maxA+' A · ');
      const link=sourceLink(source.sourceUrl);
      link.textContent=source.edition+' · '+source.section;
      line.append(link);
      section.append(line);
    }
    section.append(element('p',record.applicability+' '+record.limitations),
      element('p','General current range, not adjusted for selected position, machine or thickness. Nominal metric size is a published alias, not an exact conversion. No voltage, travel, deposition or electrode-extension value is supplied. Reference only; no automatic setup or WPS transfer.'));
    out.replaceChildren(section);
    return true;
  }

  function showStickRange() {
    const process = $('industrialProcess').value;
    const material = $('industrialMaterial').value;
    const wire = $('indWire').value;
    if (showBlueMaxReference(wire, process, material)) return true;
    if (showRodReference(wire, process, material)) return true;
    if (showIntervalReference(wire, process, material)) return true;
    if (showTtwReference(wire, process, material)) return true;
    const averaged = [...averagedStickProfiles.values(), ...polarityRangeProfiles.values()].find(p => wire.endsWith(' · ' + p.product));
    if (averaged) {
      const out = $('recResult');
      if (process !== averaged.process || material !== 'Carbon steel' || $('indGas').value !== 'None' ||
          !averaged.polarities.includes($('indPol').value) ||
          !['Flat','Horizontal','Vertical uphill','Overhead'].includes($('indPos').value) ||
          $('indCTWD').value !== '' || $('indTableUse').value !== 'reference' || $('indTableFlow').value !== '') {
        out.textContent = 'Match the exact ' + averaged.product + ' size, SMAW, carbon steel, None for gas, DCEP or AC, and Flat, Horizontal, Vertical uphill or Overhead. Select Published table reference with no CTWD or gas-flow override. Vertical down and unknown progression are unsupported. ' + averaged.note;
        return true;
      }
      const entry = publishedStickReferences.get(wire)?.get($('indPol').value);
      if (entry) out.replaceChildren(element('strong',entry.title),entry.reference.cloneNode(true));
      else out.textContent = 'The reviewed ' + averaged.product + ' publications or exact size are unavailable. Reconnect and reload the settings register.';
      return true;
    }
    if (showPublishedStickTable(wire, process, material)) return true;
    const profile = [...pairedProfiles.values()].find(p => p.filler === wire);
    if (profile) {
      const out = $('recResult');
      const expectedMaterial=profile.settingsMaterial || 'Carbon steel';
      if (process !== profile.process || material !== expectedMaterial ||
          $('indGas').value !== profile.gas || $('indPol').value !== 'DCEP') {
        out.textContent = 'Match ' + profile.product + ' ' + profile.diameter + ' in with ' + expectedMaterial.toLowerCase() + ', ' + profile.gas + ' and DCEP to view the reviewed publication.';
        return true;
      }
      if ($('indCTWD').value !== profile.ctwdText) {
        out.textContent = 'The reviewed ' + profile.product + ' ' + profile.diameter + ' in rows require ' + profile.ctwdText + ' CTWD. Change the selected actual CTWD or use another verified source.';
        return true;
      }
      const position = $('indPos').value;
      const sourcePosition = profile.positionSelection && Object.hasOwn(profile.positionSelection, position) ? profile.positionSelection[position] : null;
      const allowedPositions = profile.positionSelection ? Object.keys(profile.positionSelection) : profile.positions;
      if (allowedPositions && !allowedPositions.includes(position)) {
        out.textContent = 'Match ' + allowedPositions.join(' or ') + ' to view these ' + profile.product + ' rows.';
        return true;
      }
      if (profile.flow && ($('indTableUse').value !== 'reference' ||
          !Number.isFinite($('indTableFlow').valueAsNumber) ||
          $('indTableFlow').valueAsNumber < profile.flow[0] ||
          $('indTableFlow').valueAsNumber > profile.flow[1])) {
        out.textContent = 'Select Published table reference and enter actual gas flow of 35–50 cfh. Pulse, short-circuit or unknown conditions have no paired settings here.';
        return true;
      }
      const reference = pairedWireReferences.get(wire);
      if (reference) {
        const view=reference.cloneNode(true);
        if (profile.positionSelection) {
          for (const row of view.querySelectorAll('tbody tr')) {
            if (!row.dataset.sourcePositions?.split(',').includes(sourcePosition)) row.remove();
          }
          if (!view.querySelector('tbody tr')) {
            out.textContent='No reviewed rows for the selected position.';
            return true;
          }
          view.prepend(element('p',view.querySelectorAll('tbody tr').length+' of '+profile.count+' current published rows for '+position+'.'));
        }
        out.replaceChildren(view);
      } else out.textContent = 'The reviewed ' + profile.product + ' ' + profile.diameter + ' in record is unavailable. Reconnect and reload the settings register.';
      return true;
    }
    if (process !== 'SMAW') return false;
    if (material === 'Carbon steel' && wire.endsWith(' · Excalibur 7018 MR')) {
      const out = $('recResult');
      if ($('indGas').value !== 'None') {
        out.textContent = 'Select None for shielding gas to view the Excalibur 7018 MR SMAW reference.';
        return true;
      }
      if (!['Flat', 'Horizontal', 'Overhead', 'Vertical uphill'].includes($('indPos').value)) {
        out.textContent = 'The Excalibur 7018 MR publication excludes vertical down. Select Vertical uphill for upward progression, or another supported position.';
        return true;
      }
      const entry = publishedStickReferences.get(wire)?.get($('indPol').value);
      if (entry) out.replaceChildren(element('strong', entry.title), entry.reference.cloneNode(true));
      else out.textContent = 'No reviewed Excalibur 7018 MR range available for this size and polarity.';
      return true;
    }
    if ($('indGas').value !== 'None') return false;
    if (material === 'Carbon steel' && wire.endsWith(' · Fleetweld 5P+')) {
      const entry = comparisons.get(wire);
      const section = entry?.options.get($('indPol').value);
      const out = $('recResult');
      if (section) out.replaceChildren(element('strong', entry.title), section.cloneNode(true), entry.note.cloneNode(true));
      else out.textContent = 'No reviewed Fleetweld 5P+ range available for this size and polarity.';
      return true;
    }
    return false;
  }

  $('browseConsumables').addEventListener('click', () => {
    $('consumableIndex').open = true;
    search.focus();
    $('consumableIndex').scrollIntoView({block: 'start'});
  });
  search.addEventListener('input', filter);
  filter();
  settingsRecords.then(async records => {
    if (!records) {
      results.before(element('p', 'Electrode data unavailable. Reconnect and reload to refresh the register.'));
      return;
    }
    for (const record of records) {
      if (ttwProfiles.has(record.id)) {
        const profile=ttwProfiles.get(record.id), rows=reviewedTtwRows(record,profile);
        if (rows) ttwReferences.set(profile.filler,rows);
      }
      if (documentaryProfiles.has(record.id)) addDocumentaryReference(record, documentaryProfiles.get(record.id));
      if (documentaryPairProfiles.has(record.id)) addDocumentaryPair(record, documentaryPairProfiles.get(record.id));
      if (documentaryRangeProfiles.has(record.id)) addDocumentaryRanges(record, documentaryRangeProfiles.get(record.id));
      if (polarityRangeProfiles.has(record.id)) {
        const reviewed=reviewedPolarityRanges(record,polarityRangeProfiles.get(record.id));
        if (reviewed) {
          addPublishedStickRanges(reviewed);
          const extension=polarityRangeExtensions.get(record.id);
          const extra=extension && reviewedPolarityExtension(record,reviewed,polarityRangeProfiles.get(record.id),extension);
          if (extra) addPublishedStickRanges(extra);
        }
      }
      if (averagedStickProfiles.has(record.id)) {
        const reviewed = reviewedAveragedStick(record,averagedStickProfiles.get(record.id));
        if (reviewed) addPublishedStickRanges(reviewed);
      }
      if (stickTableProfiles.has(record.id)) {
        const profile = stickTableProfiles.get(record.id);
        const reviewed = reviewedStickTable(record, profile);
        if (reviewed) stickTableReferences.set(profile.product, reviewed);
      }
      if (record.id === comparisonId && record.verificationStatus.startsWith('source-checked')) addComparison(record);
      if (reviewedRods.has(record.id) && /^(source-checked|independently validated)/.test(record.verificationStatus)) {
        addRod(record, reviewedRods.get(record.id));
      }
      if (publishedStickIds.has(record.id) && record.verificationStatus === 'independently validated') {
        addPublishedStickRanges(record);
      }
      if (reviewedPoints.has(record.id) && record.verificationStatus === 'independently validated') {
        addReviewedPoint(record, reviewedPoints.get(record.id));
      }
      if (reviewedProductIds.has(record.id) && record.verificationStatus === 'source-checked') {
        addReviewedProduct(record);
      }
      if (intervalProfiles.has(record.id)) addIntervalReference(record,intervalProfiles.get(record.id));
      if (pairedProfiles.has(record.id)) {
        addReviewedPairedPoints(record);
      }
    }
    await Promise.all([
      ...tandemProfiles.map(profile=>addTandemTest(records,profile)),
      ...stickEvidence.map(profile=>addStickEvidence(records,profile)),
      ...wirePointProfiles.map(profile=>addWirePoints(records,profile)),
      ...depositionProfiles.map(profile=>addDepositionReference(records,profile)),
      ...gasRangeProfiles.map(profile=>addGasRangeReference(records,profile)),
      addBlueMaxReference(records),
      addCkReference(records)
    ]);
    filter();
  });
  return {showStickRange};
})();
