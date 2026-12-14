// Named measurement points and allowances belong to each physical end.
const cutEnds = (() => {
  const card=$('fitCard'), mode=$('fitEndMode');
  const fields=['fitEndMode','fitTapeStep',...['A','B'].flatMap(s=>['fitFrom'+s,'fitConnection'+s,'fitEndGap'+s,'fitPort'+s])];
  function named(values){return values.fitEndMode==='ends';}
  function refresh(){
    const active=mode.value==='ends';
    $('fitSeparateEnds').hidden=!active;
    $('fitCombinedGap').hidden=active;
    $('fitEndExplanation').textContent=active?'Name the points spanned by the tape. A pipe mating face deducts zero takeoff. A flange sealing face is a fitting reference point. Enter a separate gap at each weld. Zero is known. A blank is unknown.':'Combined allowance retained for existing calculations. Its split between End A and End B is unknown.';
  }
  function sketch(){
    const a=$('fitFromA').value==='face'?110:30,b=$('fitFromB').value==='face'?370:450;
    $('fitPointA').setAttribute('cx',a);$('fitPointB').setAttribute('cx',b);
    $('fitSpanLine').setAttribute('d','M'+a+' 65V25H'+b+'V65');
    for(const side of ['A','B'])$('fitPoint'+side).style.opacity=$('fitFrom'+side).value?'1':'.2';
  }
  mode.addEventListener('change',refresh);
  card.addEventListener('change',sketch);
  card.addEventListener('change',()=>{$('fitResult').replaceChildren();});
  function solve(distance,takeoffs,unit){
    const deductions=[],gaps=[],rows=[];
    for(const [i,side] of ['A','B'].entries()){
      const from=$('fitFrom'+side).value,connection=$('fitConnection'+side).value;
      if(!from||!connection)throw Error('Confirm the measurement point and connection at End '+side+'. Save to job to keep an incomplete draft.');
      const type=$('fit'+side).value,threaded=isThreadedFit(type),socket=isSocketFit(type);
      if((threaded&&connection!=='threaded')||(socket&&connection!=='socket'))throw Error('End '+side+' connection must match the selected fitting.');
      if((threaded||socket||['threaded','socket','grooved'].includes(connection))&&from==='face')throw Error('Use the fitting reference point for the effective takeoff at End '+side+'.');
      const gap=layoutLength($('fitEndGap'+side));
      if(!Number.isFinite(gap)||gap<0)throw Error('Enter a known nonnegative gap at End '+side+'.');
      if(connection!=='weld'&&gap!==0)throw Error('End '+side+' has no additional butt-weld gap. Enter zero. Thread makeup and socket clearance belong in its effective takeoff.');
      const takeoff=from==='face'?0:takeoffs[i];
      deductions.push(takeoff);gaps.push(gap);
      const name=$('fitPort'+side).value.trim();
      rows.push(['End '+side+(name?' · '+name:''),type+' · '+$('fitConnection'+side).selectedOptions[0].textContent]);
      rows.push(['End '+side+' measurement point',$('fitFrom'+side).selectedOptions[0].textContent]);
      rows.push(['End '+side+' takeoff deducted',fitDisplay(takeoff)+' '+unit],['Gap at End '+side,fitDisplay(gap)+' '+unit]);
    }
    return {length:distance-deductions[0]-deductions[1]-gaps[0]-gaps[1],rows,deductions,gaps};
  }
  function label(values,side){
    return 'End '+side+(values['fitPort'+side]?' · '+values['fitPort'+side]:'')+' · '+values['fit'+side]+' · '+values['fitConnection'+side]+' · '+(values['fitFrom'+side]==='face'?'pipe mating face':'fitting reference')+' · gap '+values['fitEndGap'+side];
  }
  refresh();sketch();
  return {fields,named,solve,label};
})();
