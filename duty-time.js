// Each current estimate uses a specific consumable or the operator's recorded XMT setup.
const dutyCurrentProfiles = {
  field() {
    const points = [timed14Cap,...productionPoints].sort((a,b)=>a.w-b.w || b.a-a.a);
    // At an identical wire speed retain the higher observed load for planning.
    return points.filter((p,i)=>!i || p.w!==points[i-1].w).map(p=>[p.w,p.a,p.v,p.feederV??p.v]);
  },
  ultra() {
    const current=[125,150,165,190,205,225,245,265,280];
    return ultraCoreRates.map(([w,minV,maxV],i)=>[w,current[i],minV,maxV]);
  },
  solid() {return [[100,80,18,18],[150,120,19,19],[250,175,22,22]];}
};

function dutyWireEstimate(profile,wfs,voltage) {
  const rows=dutyCurrentProfiles[profile]();
  // The recorded 499 IPM pass is also a comparison for the rounded 500 IPM dial setting.
  const rounded=profile==='field' && wfs===500;
  const feed=rounded?499:wfs;
  if(feed<rows[0][0] || feed>rows[rows.length-1][0])return {range:[rows[0][0],rows[rows.length-1][0]]};
  const i=rows.findIndex(row=>row[0]>=feed),hi=rows[i],lo=hi[0]===feed?hi:rows[i-1];
  const fraction=lo===hi?0:(feed-lo[0])/(hi[0]-lo[0]);
  const blend=k=>lo[k]+fraction*(hi[k]-lo[k]);
  const minV=blend(2),maxV=blend(3);
  return {amps:Math.ceil(blend(1)-1e-9),minV,maxV,comparable:voltage>=minV-.05 && voltage<=maxV+.05,
    rounded,interpolated:lo!==hi,lowFeed:lo[0],highFeed:hi[0]};
}

function dutyCalculate() {
  const out=$('dutyResult'),machine=$('dutyMachine').value,supply=$('dutySupply').value;
  const volts=Number($('dutyV').value),input=Number($('dutyA').value),wire=$('dutyMode').value==='wire';
  out.replaceChildren();
  function line(message){const p=document.createElement('p');p.textContent=message;out.append(p);}
  function link(url,title){const a=document.createElement('a');a.href=url;a.textContent=title;const p=document.createElement('p');p.append(a);out.append(p);}
  if(![volts,input].every(n=>Number.isFinite(n)&&n>0)){line('Enter positive arc voltage and '+(wire?'wire speed.':'current.'));return;}
  const d=dutyRatings[machine],rows=d?.[supply],profile=$('dutyWire').value;
  const xmtSingle=machine==='Miller XMT 400 ArcReach' && ['1low','1high'].includes(supply);
  let amps=input,comparable=true;
  if(wire){
    if(profile==='field' && machine!=='Miller XMT 400 ArcReach'){line('These field readings are from the XMT 400 ArcReach. Select a matching wire chart or enter measured amperage.');return;}
    const estimate=dutyWireEstimate(profile,input,volts);
    if(!estimate.amps){line('The '+profileName()+' current data cover '+estimate.range.join('–')+' IPM. Select a matching wire setup or enter measured amperage.');if(d?.source)link(d.source,'Machine rating');return;}
    amps=estimate.amps;comparable=estimate.comparable;
    const feed=estimate.interpolated?'interpolated between '+estimate.lowFeed+' and '+estimate.highFeed+' IPM':estimate.lowFeed+' IPM';
    const voltageRange=[...new Set([estimate.minV,estimate.maxV].map(n=>+n.toFixed(1)))].join('–');
    line('Estimated current: about '+amps+' A from '+profileName()+' ('+feed+', '+voltageRange+' V).'+(estimate.rounded?' Using the recorded 499 IPM pass for 500 IPM.':''));
    if(!comparable)line('The reference voltage differs from '+volts+' V. Actual running current may differ.');
    if(profile==='ultra')link('https://qacd10.lincolnelectric.com/en/Products/ultracore71a85_fcawg?sku=ED031886','Lincoln UltraCore operating data');
    if(profile==='solid')link('https://images.thdstatic.com/catalog/pdfImages/9f/9f4ce029-e229-404b-bdff-fe0b0d658819.pdf#page=2','Lincoln SuperArc operating data');
  }
  function profileName(){return {field:'field readings',ultra:'the UltraCore 71A85 chart',solid:'the L-56 chart'}[profile];}
  if(!rows){line('No published rating on file for this machine and input supply. Check its nameplate or manual.');if(d?.source)link(d.source,'Machine documentation');return;}
  const rated=dutyPoint(rows,amps,volts);
  // OM-295626 §4-9 uses logarithmic axes. Read the straight 8 AWG single-phase
  // segment between its 300 A / 40% and 190 A / 100% endpoints. Round down in 5% steps.
  let curveDuty=null;
  if(xmtSingle && amps<=300){
    const fraction=Math.log(300/Math.max(190,amps))/Math.log(300/190);
    curveDuty=Math.min(100,5*Math.floor((40*Math.pow(100/40,fraction)+1e-8)/5));
  }
  function schedule(pct){return pct===100?'continuous operation (100% duty)':pct/10+' minutes welding, '+(10-pct/10)+' minutes cooling per 10 minutes';}
  if(rated && comparable){
    const useCurve=curveDuty!==null && curveDuty>rated[2] && volts<=14+0.05*Math.max(190,amps);
    const percent=useCurve?curveDuty:rated[2];
    line('Estimated weld time: '+schedule(percent)+'.');
    line(useCurve?'Basis: approximate reading of the factory 8 AWG single-phase curve at '+amps+' A.':'Rating basis: '+rated[0]+' A / '+rated[1]+' V at '+percent+'% duty.');
  }else{
    if(curveDuty!==null){
      line('Current-only estimate at the manual’s rated load: '+schedule(curveDuty)+'.');
      line('The factory 8 AWG single-phase current curve does not establish a weld time at your '+volts+' V / '+amps+' A'+(wire?' estimated.':'.'));
    }else line('No verified weld time for '+volts+' V at '+amps+' A'+(wire?' estimated.':'.'));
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
    $('dutyInputLabel').textContent=wire?'Wire speed (IPM)':'Measured amperage (A)';
    if(mode.value!==lastMode){$('dutyA').value='';lastMode=mode.value;}
    if($('dutyV').value && $('dutyA').value)dutyCalculate();
    else $('dutyResult').replaceChildren();
  }
  card.addEventListener('input',update);card.addEventListener('change',update);update();
})();
