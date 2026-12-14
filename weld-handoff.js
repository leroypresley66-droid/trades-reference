// Keep the displayed travel and its origin together, including published ranges.
function markPlanTravel(out,origin,speeds,product) {
  const line=document.createElement('p');
  line.dataset.travelOrigin=origin;
  line.textContent=origin+' travel · '+speeds.map(n=>n.toFixed(2)).join('–')+' in/min'+(product?' · '+product:'');
  out.prepend(line);
}
(() => {
  const val=id=>$(id).value;
  function set(id,value) {
    const el=$(id);
    if(el.value===String(value))return;
    el.value=value;
    el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  for(const [plan,duty] of [['planMachine','dutyMachine'],['planSupply','dutySupply']]){
    $(plan).replaceChildren(...Array.from($(duty).options,o=>o.cloneNode(true)));
    $(plan).value=val(duty);
    $(plan).onchange=()=>set(duty,val(plan));
    $(duty).addEventListener('change',()=>set(plan,val(duty)));
  }
  $('dutyWire').add(new Option('Choose a matching wire setup',''));
  const family={'GMAW':'ER70S-6','FCAW-G':'E71T-1','MCAW':'E70C-6M'};
  function selectedProfile() {
    const x={process:val('planProcess'),gas:val('travelGas'),wire:val('travelClass'),product:val('travelBrand'),
      wireDia:Number(val('travelWireDia'))||null,position:val('travelPosition'),polarity:val('travelPol')};
    const chart=val('planBasis')==='settings'?val('planWireChart'):'';
    if(chart)return matchesWireSetup(wireCharts[chart],x)?chart:'';
    const prev=val('dutyWire');
    if(prev && prev!=='field' && matchesWireSetup(wireCharts[prev],x) && x.product)return prev;
    const field={process:'FCAW-G',gas:'c25',dia:.045,product:''};
    return x.wire && x.wireDia===.045 && x.gas==='c25' && matchesWireSetup(field,x) && val('dutyMachine')==='Miller XMT 400 ArcReach'?'field':'';
  }
  let transferredProfile=null;
  function toDuty() {
    set('dutyWire',selectedProfile());
    const hasWire=!$('planWfs').disabled && val('planWfs');
    set('dutyMode',hasWire?'wire':'amps');
    set('dutyV',val('planV'));
    set('dutyA',hasWire?val('planWfs'):val('planA'));
    set('dutyMeasuredA',hasWire?val('planA'):'');
    transferredProfile=val('dutyWire');
    if(val('dutyA') && val('dutyV'))dutyCalculate();
  }
  function fromDuty() {
    const wire=val('dutyMode')==='wire',id=val('dutyWire');
    if(wire && id && id!==transferredProfile){
      const chart=wireCharts[id] || {process:'FCAW-G',dia:.045,gas:'c25'};
      set('planProcess',chart.process);
      if(!matchesWireSetup(chart.product?chart:{...chart,product:''},{wire:val('travelClass'),product:''}))set('travelClass',family[chart.process]);
      if(!val('travelClass'))set('travelClass',family[chart.process]);set('travelWireDia',chart.dia);
      set('travelGas',chart.gas);set('travelBrand',chart.product||'');
      set('planWireChart',chart.product?id:'');
    }
    transferredProfile=id;
    set('planV',val('dutyV'));
    if(wire){set('planA',val('dutyMeasuredA'));set('planWfs',val('dutyA'));}
    else set('planA',val('dutyA'));
    planAutomation();
  }
  function reveal(id) {
    const el=$(id);
    showFieldScreen(el.closest('section').id);
    for(let parent=el;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
    el.scrollIntoView({block:'center'});el.focus({preventScroll:true});
  }
  function logPlan() {
    planAutomation();
    const profile=selectedProfile(), chart=wireCharts[profile];
    const proc=val('planProcess')||chart?.process||'';
    const gas=val('travelGas')||chart?.gas||'';
    const path=val('planPath'),dim=Number(val('planDim'));
    let amps=val('planA'),ampSource=amps?'Measured':'';
    const wfs=$('planWfs').disabled?'':val('planWfs');
    if(!amps && profile && Number(wfs)>0 && Number(val('planV'))>0){
      const estimate=dutyWireEstimate(profile,Number(wfs),Number(val('planV')));
      if(estimate.comparable && estimate.amps){amps=String(estimate.amps);ampSource='Estimated';}
    }
    rotaryPassLog.useSetup({stage:$('travelPass').selectedOptions[0]?.textContent,
      process:proc,unit:'in',diameter:dim>0 && path!=='straight'?String(path==='diameter'?dim:dim/Math.PI):'',
      filler:val('travelClass')||(chart?family[proc]:''),wire:val('travelWireDia')||String(chart?.dia||''),
      gas:gas?Array.from($('travelGas').options).find(o=>o.value===gas)?.text||'':'',
      gasFlow:val('travelGasFlow'),polarity:val('travelPol'),volts:val('planV'),wfs,amps,ampSource,
      position:val('travelPosition'),machine:val('dutyMachine'),supply:$('dutySupply').selectedOptions[0].text,wireProfile:chart?wireChartLabel(chart):val('travelBrand'),
      planTravel:$('planResult').querySelector('[data-travel-origin]')?.textContent||''});
  }
  function fromLog() {
    const f=$('rotaryLogForm').elements;
    const supply=Array.from($('dutySupply').options).find(o=>o.text===f.supply.value);
    if(supply)set('planSupply',supply.value);
    if(f.machine.value)set('planMachine',f.machine.value);
    const amount=(field,unit)=>{const n=parseLayoutLength(field.value,unit);return Number.isFinite(n)?n:'';};
    set('planPath','diameter');
    const diameter=amount(f.diameter,f.unit.value);
    set('planDim',diameter!=='' && f.unit.value==='mm'?diameter/25.4:diameter);
    set('planProcess',f.process.value==='Other'?'other':f.process.value);
    set('travelPass',f.stage.value.toLowerCase());
    set('planV',f.volts.value);set('planWfs',f.wfs.value);
    set('planA',f.ampSource.value==='Measured'?f.amps.value:'');
    set('travelClass',f.filler.value);set('travelWireDia',amount(f.wire,'in'));
    const gas=f.gas.value.trim().toLowerCase(), aliases={'75/25':'c25','90/10':'c10','85/15':'c15','co2':'co2','100% co2':'co2'};
    const match=Array.from($('travelGas').options).find(o=>o.text.toLowerCase()===gas);
    set('travelGas',gas?(match?.value||aliases[gas]||'other'):'');
    set('travelGasFlow',f.gasFlow.value);set('travelPol',f.polarity.value);
    const profile=Object.entries(wireCharts).find(([,chart])=>wireChartLabel(chart)===f.wireProfile.value);
    set('travelBrand',profile?profile[1].product:f.wireProfile.value);
    set('planWireChart',profile?profile[0]:'');
    set('travelPosition',f.position.value);
    planAutomation();
  }
  $('logToPlan').onclick=()=>{fromLog();reveal('planProcess');};
  $('logToDuty').onclick=()=>{fromLog();toDuty();reveal('dutyMachine');};
  $('planToDuty').onclick=()=>{toDuty();reveal('dutyMachine');};
  $('dutyToPlan').onclick=()=>{fromDuty();reveal('planProcess');};
  $('planToLog').onclick=logPlan;
  $('dutyToLog').onclick=()=>{fromDuty();logPlan();};
})();
