// Each current estimate uses a specific consumable or the operator's recorded XMT setup.
function dutyWireEstimate(profile,wfs,voltage) {
  if(profile!=='field')return lookupChartRows(wireCharts[profile],wfs,voltage);
  const points=[timed14Cap,...productionPoints].sort((a,b)=>a.w-b.w);
  const exact=points.filter(p=>p.w===wfs);
  if(exact.length>1)return {observations:exact};
  const below=points.filter(p=>p.w<wfs);
  const above=points.filter(p=>p.w>wfs);
  if(!exact.length){
    const bracket=points.filter(p=>p.w===below.at(-1)?.w || p.w===above[0]?.w);
    if(below.length && above.length && bracket.length>2)return {ambiguous:true};
  }
  return lookupWireRows(points.map(p=>[p.w,p.a,p.v,p.feederV??p.v]),wfs,voltage);
}

function dutyCalculate() {
  const out=$('dutyResult'),machine=$('dutyMachine').value,supply=$('dutySupply').value;
  const volts=Number($('dutyV').value),input=Number($('dutyA').value),wire=$('dutyMode').value==='wire';
  const measuredText=wire?$('dutyMeasuredA').value.trim():'';
  const measured=measuredText===''?null:Number(measuredText);
  out.replaceChildren();
  function line(message){const p=document.createElement('p');p.textContent=message;out.append(p);}
  function link(url,title){const a=document.createElement('a');a.href=url;a.textContent=title;const p=document.createElement('p');p.append(a);out.append(p);}
  if(![volts,input].every(n=>Number.isFinite(n)&&n>0)){line('Enter positive arc voltage and '+(wire?'wire speed.':'current.'));return;}
  if(wire && measuredText!=='' && !(Number.isFinite(measured)&&measured>0)){line('Measured amperage must be a positive number or blank.');return;}
  const d=dutyRatings[machine],rows=d?.[supply],profile=$('dutyWire').value;
  const xmtSingle=machine==='Miller XMT 400 ArcReach' && ['1low','1high'].includes(supply);
  let amps=measured??input;
  if(wire){
    let estimate=null;
    if(!profile){
      if(measured===null){line('Select a wire setup matching your electrode and shielding gas, or enter measured amperage.');return;}
      line('No wire chart selected. The duty schedule uses measured current and arc voltage only.');
    }else if(profile==='field' && machine!=='Miller XMT 400 ArcReach'){
      if(measured===null){line('These field readings are from the XMT 400 ArcReach. Select a matching wire chart or enter measured amperage.');return;}
      line('The selected field readings do not apply to this machine. They are excluded from the duty calculation.');
    }else{
      estimate=dutyWireEstimate(profile,input,volts);
      if(estimate.observations){
        line('Reported field observations at '+input+' IPM:');
        for(const point of estimate.observations)line(point.d+' in pipe · '+point.a+' A · '+point.v+' V');
        if(measured===null){line('Enter measured current to calculate a duty schedule for your setup.');return;}
      }else if(estimate.ambiguous){
        line('Bracketing field observations disagree on current.');
        if(measured===null){line('Enter measured current to calculate a duty schedule.');return;}
      }else if(estimate.exactOnly){
        line('No exact published point; interpolation held. Enter measured current for the duty schedule.');
        if(measured===null)return;
      }else if(profile!=='field' && wireCharts[profile].adjustmentOnly && !estimate.range){
        line('Calculated C25 voltage reference at '+input+' IPM: '+estimate.minV+'–'+estimate.maxV+' V (CO₂ table −2 V). C25 current is unverified. Enter measured current for duty.');
        link(wireCharts[profile].source,wireChartLabel(wireCharts[profile]));
        if(!estimate.comparable)line('Entered voltage is outside the reference at this wire feed.');
        if(measured===null){line('No duty schedule without measured current.');return;}
      }else if(!estimate.amps){
        line('The '+profileName()+(profile!=='field' && wireCharts[profile].adjustmentOnly?' voltage reference covers ':' current data cover ')+estimate.range.join('–')+' IPM. No current was estimated outside that range.');
        if(measured===null){if(d?.source)link(d.source,'Machine rating');return;}
      }else{
        if(measured===null)amps=estimate.amps;
        const feed=estimate.interpolated?'interpolated between '+estimate.lowFeed+' and '+estimate.highFeed+' IPM':estimate.lowFeed+' IPM';
        const voltageRange=[...new Set([estimate.minV,estimate.maxV].map(n=>+n.toFixed(1)))].join('–');
        line('Estimated current: about '+estimate.amps+' A from '+profileName()+' ('+feed+', '+voltageRange+' V).');
        if(profile!=='field')link(wireCharts[profile].source,wireChartLabel(wireCharts[profile]));
        if(profile!=='field'&&wireCharts[profile].exactReference){
          line('Published starting-point comparison only, not a measured machine load. Enter measured current for the duty schedule.');
          if(measured===null)return;
        }
        if(!estimate.comparable){
          line('Entered voltage is outside the reference at this wire feed.');
          if(measured===null){line('No duty schedule from this estimate. Enter measured current.');if(d?.source)link(d.source,'Machine documentation');return;}
          line('The estimated current is excluded from the duty calculation.');
        }
      }
    }
  }
  function profileName(){return profile==='field'?'field readings':wireCharts[profile].product;}
  if(!rows){line('No published rating on file for this machine and input supply. Check its nameplate or manual.');if(d?.source)link(d.source,'Machine documentation');return;}
  if(d.note)line(d.note);
  line(wire?(measured===null?'Using estimated current: '+amps+' A at '+volts+' V · '+input+' IPM.':'Using measured current: '+amps+' A at '+volts+' V · '+input+' IPM.'):'Using measured current: '+amps+' A at '+volts+' V.');
  const rated=dutyPoint(rows,amps,volts);
  // OM-295626 §4-9 uses logarithmic axes. Read the straight 8 AWG single-phase
  // segment between its 300 A / 40% and 190 A / 100% endpoints. Round down in 5% steps.
  let curveDuty=null;
  if(xmtSingle && amps<=300){
    const fraction=Math.log(300/Math.max(190,amps))/Math.log(300/190);
    curveDuty=Math.min(100,5*Math.floor((40*Math.pow(100/40,fraction)+1e-8)/5));
  }
  function schedule(pct){return pct===100?'continuous operation (100% duty)':pct/10+' minutes welding, '+(10-pct/10)+' minutes cooling per 10 minutes';}
  if(rated){
    const useCurve=curveDuty!==null && curveDuty>rated[2] && volts<=14+0.05*Math.max(190,amps);
    const percent=useCurve?curveDuty:rated[2];
    line('Estimated weld time: '+schedule(percent)+'.');
    line(useCurve?'Basis: approximate reading of the factory 8 AWG single-phase curve at '+amps+' A.':'Rating basis: '+rated[0]+' A / '+rated[1]+' V at '+percent+'% duty.');
  }else{
    if(curveDuty!==null){
      line('Current-only estimate at the manual’s rated load: '+schedule(curveDuty)+'.');
      line('The factory 8 AWG single-phase current curve does not establish a weld time at your '+volts+' V / '+amps+' A'+(wire&&measured===null?' estimated.':'.'));
    }else line('No verified weld time for '+volts+' V at '+amps+' A'+(wire&&measured===null?' estimated.':'.'));
    line('Published load points: '+rows.map(r=>r[0]+' A / '+r[1]+' V at '+r[2]+'%').join(', ')+'.');
    if(volts>Math.max(...rows.map(r=>r[1])))line('Entered voltage exceeds the duty-cycle table for this supply.');
  }
  link(d.source,'Machine duty-cycle ratings');
}
(() => {
  const card=$('dutyCard'),mode=$('dutyMode');
  let lastMode=mode.value;
  function update(){
    const wire=mode.value==='wire';
    $('dutyWireLabel').hidden=!wire;
    $('dutyMeasuredLabel').hidden=!wire;
    $('dutyInputLabel').textContent=wire?'Wire speed (IPM)':'Measured amperage (A)';
    if(mode.value!==lastMode){$('dutyA').value='';$('dutyMeasuredA').value='';lastMode=mode.value;}
    if($('dutyV').value && $('dutyA').value)dutyCalculate();
    else $('dutyResult').replaceChildren();
  }
  card.addEventListener('input',update);card.addEventListener('change',update);update();
})();

// Documentary installed-head rating; never feed this into machine duty, rotary or WPS.
// Select from the offline settings register and fail closed if reviewed evidence changes.
(() => {
  const card=$('torchDutyCard'), evidence=$('torchDutyEvidence'), output=$('torchDutyResult');
  let rows=null;
  const source='https://contenthub.itwwelding.com/api/public/content/miller-electric-mfg-llc/spec-sheet/PIM/f6c6fe-ay36-0.pdf#page=3';
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const sizeCommon=['.020','.040','1/16','3/32','1/8'];
  function paragraph(parent,value){const p=document.createElement('p');p.textContent=value;parent.append(p);}
  function link(parent,url,label){const p=document.createElement('p'),a=document.createElement('a');a.href=url;a.textContent=label;p.append(a);parent.append(p);}
  const value=id=>$(id).value;
  function render(){
    output.replaceChildren();
    const message=s=>paragraph(output,s);
    if(!rows){message('Reviewed torch evidence unavailable or changed. No comparison.');return;}
    if(value('torchPackage')!=='WP-150-12-R'||value('torchAssembly')!=='exact'){
      message('Confirm the exact modular package and assembly; ordinary WP-17, other or unconfirmed assemblies are not matched.');return;
    }
    const row=rows.find(r=>r.head===value('torchHead')),mode=value('torchMode'),size=value('torchSize');
    if(!row||!['DC','AC'].includes(mode)){message('Confirm the installed head and published DC or AC type. No polarity or waveform inference.');return;}
    if(row.head==='1726'&&mode==='AC'){message('Hold: 1726 AC 115 A head row vs 105 A series summary. Manufacturer clarification required; no budget.');return;}
    if(row.head==='1726'&&size==='5/32'){message('Hold: 1726 head 5/32 in vs 1/8 in series ceiling. Manufacturer clarification required; no budget.');return;}
    if(!sizeCommon.includes(size)){message('Nominal electrode size outside the confirmed common listing or unknown; no budget.');return;}
    const ampText=value('torchAmps'),secText=value('torchSeconds');
    const amps=Number(ampText), seconds=Number(secText), rated=mode==='DC'?row.dcA:row.acA;
    if(!ampText||!Number.isFinite(amps)||amps<=0||!secText||!Number.isFinite(seconds)||seconds<0||seconds>600){
      message('Enter positive current and total arc-on seconds from 0 through 600.');return;
    }
    if(amps!==rated){message((amps>rated?'Above published head point.':'Below published head point.')+' Exact '+mode+' '+rated+' A point only; no duty extrapolation.');return;}
    const budget=600*row.dutyPct/100;
    message('Documented head point: '+row.head+' · '+mode+' '+rated+' A · '+row.dutyPct+'%.');
    message('Calculated nominal arc budget: '+budget+' s; remainder of window: '+(600-budget)+' s.');
    const difference=Number(Math.abs(seconds-budget).toPrecision(12));
    message(seconds>budget?'Outside nominal arc budget by '+difference+' s.': 'Within nominal arc budget only; '+difference+' s arithmetic difference.');
    message('This is a documentary comparison, not safe operating time or permission to weld.');
  }
  card.addEventListener('input',render);card.addEventListener('change',render);
  settingsRecords.then(records=>{
    const matches=(records||[]).filter(r=>r.id==='miller-weldcraft-a150-modular-head-duty-ay360-202309');
    const r=matches.length===1?matches[0]:null,c=r?.conditions,s=r?.seriesSummary,h=r?.headRatings;
    const signature=h?.map(x=>[x.head,x.angleDeg,x.dcA,x.acA,x.dutyPct,x.electrodeInNominal,x.electrodeMmPrinted]);
    if(r?.sourceUrl!==source||r?.edition!=='Miller Electric Mfg. LLC, Weldcraft Modular Series, Index AY/36.0, issued September 2023; 8 PDF pages'||
      r?.process!=='GTAW'||r?.product!=='Miller Weldcraft A-150 Modular WP-150-12-R'||r?.verificationStatus!=='independently validated'||
      !eq([c?.package,c?.body,c?.cableFt,c?.cableType,c?.cooling,c?.suppliedHeads,c?.suppliedElements],
        ['WP-150-12-R','150TB',12.5,'one-piece rubber','air',['1726','9-70'],['150CE','150SE']])||
      !['gas','gasFlowCfh','dcPolarity','acBalance','acFrequencyHz','waveform','ambientF','testProtocol','voltageV'].every(k=>c?.[k]===null)||
      !eq([s?.dcA,s?.acA,s?.dutyPct,s?.electrodeInNominal,s?.electrodeMmPrinted],[150,105,60,['.020','1/8'],[.5,3.2]])||
      !eq(signature,[['9-70',70,125,100,60,['.020','1/8'],[.5,3.2]],['1726',70,150,115,60,['.020','5/32'],[.5,4]]])||
      !r.conflicts?.some(x=>x.parameter==='1726 AC rating'&&x.series105A===105&&x.head115A===115)||
      !r.conflicts?.some(x=>x.parameter==='1726 electrode size ceiling'&&x.seriesIn==='1/8'&&x.headIn==='5/32')){
      render();return;
    }
    rows=h;
    paragraph(evidence,'AY/36.0 · September 2023 · pp. 1–3. Series summary: DC 150 A, AC 105 A, 60%, .020–1/8 in.');
    for(const row of rows)paragraph(evidence,row.head+' · A-150 Modular column · DC '+row.dcA+' A / AC '+row.acA+' A · '+row.dutyPct+'% · '+row.electrodeInNominal.join('–')+' in (nominal).');
    paragraph(evidence,'1726 AC and above 1/8 in remain held. A-200 and W-225 column values cannot be substituted. Ordinary A-150 / WP-17 is a different package.');
    link(evidence,source,'Miller AY/36.0, p. 3 head columns and duty footnote (pp. 1–2 package)');
    link(evidence,'https://www.millerwelds.com/en-US/accessories-consumables/weldcraft-tig-torches/specialty-torches/weldcraft-a-150-modular-m00499/weldcraft-a-150-modular-rubber-torch-package-12-5-ft-3-8-m-wp-150-12-r','Miller exact WP-150-12-R product');
    link(evidence,'https://contenthub.itwwelding.com/api/public/content/miller-electric-mfg-llc/spec-sheet/PIM/e329ba-ay23-0.pdf#page=1','Miller AY/23.0 June 2026 ordinary WP-17 comparison only');
    link(evidence,'https://www.millerwelds.com/en-us/resources/knowledge-hub/tig-welding/filler-metal-equipment-setup/factors-to-consider-before-making-your-purchase-of-a-mig-gun-or-tig-torch','Miller ten-minute duty definition');
    render();
  }).catch(render);
  render();
})();
