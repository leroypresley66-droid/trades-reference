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
      }else if(!estimate.amps){
        line('The '+profileName()+' current data cover '+estimate.range.join('–')+' IPM. No current was estimated outside that range.');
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
