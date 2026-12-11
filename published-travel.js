// Linear travel in inches/minute. Keep each speed paired with its source conditions.
const publishedTravel = (() => {
  const training = {product:'Lincoln UltraCore 71A85', gas:'c25', position:'2G',
    context:'VRTEX 55 training exercise, 6-inch pipe, ⅜-inch wall, DCEP, 40–50 CFH.',
    source:'Lincoln VRTEX 360, PDF p. 60',
    url:'https://ch-delivery.lincolnelectric.com/api/public/content/a6319d75cef346c8a072aca578ab95a8?v=55643d1f#page=60'};
  const lincoln = {product:'Lincoln UltraCore 71A85', gas:'c25', position:'1G',
    context:'Low heat input qualification test, lot 13772071, 185 A, DCEP, 1-inch CTWD.',
    source:'Lincoln certificate, PDF p. 2',
    url:'https://ch-delivery.lincolnelectric.com/api/public/content/04f58086496a45ad8f0ea4e3e894a2c6?v=4989aa91#page=2'};
  const hobart = {product:'Hobart Excel-Arc 71', gas:'co2',
    context:'Qualification test, lot S609122403191, AWS D1.8 waveform test. Position unspecified on this certificate.',
    source:'Hobart Excel-Arc 71 certificate, p. 1',
    url:'https://hobartstaging.wpengine.com/wp-content/uploads/hobart-catalog/product-approvals/AWSD1.8-Hobart_Excel-Arc_71_045_CO2_3LotsDDesignator.pdf#page=1'};
  const reo = {product:'Reo Welding', gas:'either', context:'FCAW3143 structural fillet WPS. For mixed gas the document allows an approximate 1–2 V reduction. Displayed voltage bands are as printed.',
    source:'Reo Welding WPS FCAW3143, p. 1',url:'https://wpsamerica.com/members/temp/wps%20Reo.pdf#page=1'};
  const rows = [
    {...training,id:'hot',label:'2G pipe hot pass',passes:['hot'],v:[24,26],feed:[270,280],speed:[7.5]},
    {...training,id:'fill',label:'2G pipe fill/cap',passes:['fill','cap'],v:[24,26],feed:[270,280],speed:[8.3]},
    {...lincoln,id:'flat',label:'1G flat groove test',v:[26],feed:[325],speed:[10]},
    {...hobart,id:'high',label:'High heat input test · 225 A',v:[25],feed:[385],speed:[4.25]},
    {...hobart,id:'low',label:'Low heat input test · 250 A',v:[27],feed:[450],speed:[14.5]},
    {...reo,id:'fillet350',label:'Fillet · 350–400 IPM',v:[27,29],feed:[350,400],speed:[8,15]},
    {...reo,id:'fillet500',label:'Fillet · 420–500 IPM',v:[29,31],feed:[420,500],speed:[8,15]}
  ];
  const selector = $('publishedRow');
  for (const row of rows) selector.add(new Option(row.product+' · '+row.label,row.id));
  const inside = (n,band) => n >= band[0] && n <= band[band.length-1];
  function range(numbers, precision) {
    return numbers.map(n=>precision == null ? n : n.toFixed(precision)).join('–');
  }
  function contextMatches(row,x) {
    const key = x.wire.trim().toUpperCase().replace(/[\s-]+/g,'');
    const wire = /^(?:E)?71T1(CM|C\/M|C|M)?(?:H[48])?$/.exec(key);
    if (key && !wire || x.wireDia != null && x.wireDia !== .045) return false;
    const gas = row.gas === 'either' ? x.gas : row.gas;
    if (x.gas && gas !== x.gas || gas === 'co2' && wire?.[1] === 'M' || gas === 'c25' && wire?.[1] === 'C') return false;
    if (row.gas === 'either' && x.gas && !['c25','co2'].includes(x.gas)) return false;
    if (row.position && x.position && row.position !== x.position || row.passes && x.pass && !row.passes.includes(x.pass)) return false;
    if (x.polarity && x.polarity !== 'DCEP') return false;
    return true;
  }
  function sourceNote(row) {
    const p = document.createElement('p'), link = document.createElement('a');
    const gas = {c25:'75% Ar / 25% CO₂',co2:'100% CO₂',either:'CO₂ or 75–80% Ar / balance CO₂'}[row.gas];
    p.textContent = row.product+' · '+row.label+' · 0.045 in · '+gas+' · '+range(row.v)+' V / '+
      range(row.feed)+' IPM wire feed · published travel '+range(row.speed)+' in/min. '+row.context+' ';
    link.href = row.url; link.textContent = row.source; p.append(link);
    return p;
  }
  function compare(out,x) {
    if (!x.wire.trim() || x.volts == null || x.wfs == null) return;
    const matches = rows.filter(r=>inside(x.volts,r.v) && inside(x.wfs,r.feed) && contextMatches(r,x));
    if (!matches.length) return;
    const details = document.createElement('details'), title = document.createElement('summary');
    title.textContent = 'Published comparisons ('+matches.length+')'; details.append(title);
    for (const row of matches) {
      const use = document.createElement('button');
      use.type = 'button'; use.textContent = 'Use '+row.product+' · '+row.label;
      use.onclick = () => {
        $('planBasis').value = 'published'; selector.value = row.id;
        planBasisChanged(); planAutomation();
      };
      details.append(sourceNote(row),use);
    }
    out.append(details);
  }
  function calculate(out,x) {
    const row = rows.find(r=>r.id===selector.value);
    if (!row) { out.textContent='Choose a published pass or test.'; return; }
    out.replaceChildren(sourceNote(row));
    const note = document.createElement('p'); out.append(note);
    if (!contextMatches(row,x)) {
      note.textContent='The entered wire, gas, diameter, pass, position or polarity differs from this baseline. Choose a comparable baseline or use Wire settings and timed passes.'; return;
    }
    let speeds = row.speed;
    if (row.speed.length > 1) {
      if (x.volts != null && !inside(x.volts,row.v) || x.wfs != null && !inside(x.wfs,row.feed)) {
        note.textContent='Entered settings are outside this fillet WPS band.'; return;
      }
      note.textContent='Published fillet travel range. The WPS does not pair either endpoint with an individual machine setting.';
    } else if (x.wfs != null && !inside(x.wfs,row.feed)) {
      speeds = [...row.feed].reverse().map(feed=>row.speed[0]*(x.wfs/feed));
      note.textContent='Estimated from the published travel speed using the wire-feed ratio. Assumes comparable wire, deposited bead area and recovery.';
    } else {
      note.textContent='Travel speed from the selected published pass or test.';
    }
    if (x.volts != null && !inside(x.volts,row.v)) note.textContent+=' Entered voltage differs from the published setting.';
    const plans = speeds.map(value=>solveAutomationPlan({...x,basis:'travel',value}));
    const results = [['Travel speed',range(speeds,2)+' in/min']];
    if (plans[0].rpm != null) results.push(['Calculated rotation',range(plans.map(p=>p.rpm),4)+' RPM']);
    if (plans[0].seconds != null) results.push([x.path==='straight'?'Time for weld':'Time per revolution',range(plans.map(p=>p.seconds).reverse(),2)+' s']);
    const table = document.createElement('table'); table.className='quick-settings';
    for (const cells of results) { const tr=table.insertRow(); for (const cell of cells) tr.insertCell().textContent=cell; }
    out.prepend(table);
  }
  return {compare,calculate};
})();
