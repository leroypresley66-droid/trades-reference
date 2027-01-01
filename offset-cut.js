// All geometry and deductions use the same length unit. Round only at display.
const offsetCut = (() => {
  function solve(x) {
    const rise=x.rise, roll=x.roll, trueOffset=Math.hypot(rise,roll);
    if (![rise,roll].every(Number.isFinite)||rise<0||roll<0||!(trueOffset>0))
      throw Error('Enter nonnegative rise and roll, with at least one greater than zero.');
    let angle,travel,advance;
    if (x.mode==='run') {
      if (!Number.isFinite(x.run)||x.run<0) throw Error('Enter a forward run of zero or more.');
      advance=x.run; travel=Math.hypot(trueOffset,advance);
      angle=Math.atan2(trueOffset,advance)*180/Math.PI;
    } else if (x.mode==='angle') {
      if (!Number.isFinite(x.angle)||x.angle<=0||x.angle>90) throw Error('Enter an angle greater than zero and no more than 90 degrees.');
      angle=x.angle; const radians=angle*Math.PI/180;
      travel=trueOffset/Math.sin(radians); advance=angle===90?0:trueOffset/Math.tan(radians);
    } else throw Error('Select a geometry method.');
    if (![travel,advance].every(Number.isFinite)||!Number.isSafeInteger(Math.round(travel*64)))
      throw Error('Dimensions are outside the supported range.');
    const allowances=[x.takeA,x.takeB,x.gapA,x.gapB];
    if (!allowances.every(n=>Number.isFinite(n)&&n>=0))
      throw Error('Enter both takeouts and both gaps. Zero is known; blank is unknown.');
    const cut=travel-x.takeA-x.takeB-x.gapA-x.gapB;
    if (!(cut>4*Number.EPSILON*travel)) throw Error('No positive straight pipe remains after takeouts and gaps.');
    return {trueOffset,travel,advance,angle,cut,closure:cut+allowances.reduce((a,b)=>a+b,0)};
  }
  function parse(text,unit='in') {
    text=text.trim();
    if(unit==='in') {
      const feet=/^(\d+)\s*(?:'|′|ft)\s*(.*)$/i.exec(text);
      if(feet) {
        const inches=feet[2].trim()?parseLayoutLength(feet[2],'in'):0;
        return inches>=0&&inches<12?Number(feet[1])*12+inches:NaN;
      }
    }
    return parseLayoutLength(text,unit);
  }
  return {solve,parse};
})();
if(typeof module!=='undefined') module.exports=offsetCut;
if(typeof document!=='undefined') (()=>{
  const form=$('offsetCutForm'),out=$('offsetCutResult');
  const lengths=['ocRise','ocRoll','ocRun','ocTakeA','ocTakeB','ocGapA','ocGapB'];
  const unit=$('ocUnit'),mode=$('ocMode');let previous=unit.value;
  for(const nps of pipeSizes)$('ocNps').add(new Option(nps,nps));
  const clear=()=>{out.replaceChildren();delete out.dataset.calculated;$('ocToFittings').hidden=true;$('ocTransferStatus').textContent='';};
  function modeLabels(){
    $('ocRunLabel').hidden=mode.value!=='run';$('ocAngleLabel').hidden=mode.value!=='angle';
    $('ocRun').disabled=mode.value!=='run';$('ocAngle').disabled=mode.value!=='angle';
  }
  mode.addEventListener('change',modeLabels);modeLabels();
  unit.addEventListener('change',()=>{
    if(previous===unit.value)return;
    const scale=unit.value==='mm'?25.4:1/25.4;
    for(const id of lengths){const n=offsetCut.parse($(id).value,previous);$(id).value=Number.isFinite(n)?String(Number((n*scale).toPrecision(15))):'';}
    form.querySelectorAll('.ocUnit').forEach(el=>el.textContent=unit.value);previous=unit.value;
  });
  form.addEventListener('input',clear);form.addEventListener('change',clear);
  function input(){
    const n=id=>offsetCut.parse($(id).value,unit.value);
    return {mode:mode.value,rise:n('ocRise'),roll:n('ocRoll'),run:n('ocRun'),angle:parseLayoutLength($('ocAngle').value),
      takeA:n('ocTakeA'),takeB:n('ocTakeB'),gapA:n('ocGapA'),gapB:n('ocGapB')};
  }
  function calculate(){
    clear();
    try{
      const x=input(),r=offsetCut.solve(x),den=Number($('ocPrecision').value);
      const length=n=>Number(n.toFixed(6))+' '+unit.value+(unit.value==='in'?' (≈ '+ordinateFraction(n,den)+' in)':'');
      const table=pipeTable('offsetCutResult',['Measurement / deduction','Value'],[
        ['Straight pipe cut length',length(r.cut)],['Centerline travel',length(r.travel)],
        ['True offset √(rise² + roll²)',length(r.trueOffset)],['Forward run / advance',length(r.advance)],
        ['Bend angle from run',Number(r.angle.toFixed(6))+'°'],
        ['End A takeout deducted',length(x.takeA)],['End B takeout deducted',length(x.takeB)],
        ['End A gap deducted',length(x.gapA)],['End B gap deducted',length(x.gapB)],
        ['Reverse check: cut + takeouts + gaps',length(r.closure)]
      ]);
      table.dataset.cutLength=String(r.cut);table.dataset.travel=String(r.travel);
      const p=document.createElement('p');p.textContent='Cut = travel − takeout A − takeout B − gap A − gap B. '+
        'Takeouts are supplied measurements from centerline intersection to mating end face, along the connecting pipe. '+
        'Both gaps are at the straight piece ends; no shrinkage or saw kerf included. '+
        (unit.value==='in'?'Fractions rounded to 1/'+den+' in; saved calculations retain full precision. ':'')+
        'Fitting basis: '+$('ocFitting').selectedOptions[0].textContent+'. '+
        'Source / measurement: '+($('ocSource').value.trim()||'Not recorded; verify actual fittings before cutting.');
      out.append(p);out.dataset.calculated='true';$('ocToFittings').hidden=false;
      return r;
    }catch(error){out.textContent=error.message;return null;}
  }
  form.onsubmit=event=>{event.preventDefault();calculate();};
  $('ocToFittings').onclick=()=>{
    const r=calculate();if(!r)return;
    if(!$('ocNps').value){$('ocTransferStatus').textContent='Select NPS before sending this piece to the fitting workflow.';return;}
    const values={fitUnits:unit.value,fitNps:$('ocNps').value,fitA:'Custom',fitB:'Custom',fitEndMode:'ends',
      fitTapeStep:$('ocPrecision').value,fitFromA:'reference',fitFromB:'reference',fitConnectionA:'weld',fitConnectionB:'weld',
      fitTA:$('ocTakeA').value,fitTB:$('ocTakeB').value,fitEndGapA:$('ocGapA').value,fitEndGapB:$('ocGapB').value,
      fitDistance:String(r.travel),fitPortA:'Offset End A',fitPortB:'Offset End B'};
    // Pass numeric values to the older fitter parser, which has no feet notation.
    for(const id of ['fitTA','fitTB','fitEndGapA','fitEndGapB'])values[id]=String(offsetCut.parse(values[id],unit.value));
    for(const [id,value] of Object.entries(values)){const field=$(id);field.value=value;field.dispatchEvent(new Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));}
    showFieldScreen('pipe');$('fitCard').open=true;pipeFitCalc();
    const note=$('fitCard').querySelector('.jobCopyNote');note.hidden=false;
    note.textContent='From offset-to-cut-length: rise '+$('ocRise').value+', roll '+$('ocRoll').value+' '+unit.value+
      '; angle '+r.angle.toFixed(6)+'°. '+$('ocFitting').selectedOptions[0].textContent+'. '+$('ocSource').value+
      ' Takeouts remain operator supplied. Save the original offset calculation to retain its full layout inputs.';
    $('fitCard').scrollIntoView({block:'start'});
  };
  window.offsetCutCalculate=calculate;
  if(location.hash==='#offsetCutCard'){showFieldScreen('formulas');$('offsetCutCard').open=true;}
})();
