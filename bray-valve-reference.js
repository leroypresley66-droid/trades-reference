// Existing research handoff bray-30-31-nps4-disc-fit-201903.
// SR 30/31-2/12-in (03_2019), printed p6. Printed metric values are not conversions.
const brayValveReference = (() => {
  const rows = [
    ['2',50,'1.62','41.2','1.32','34'],
    ['2-1/2',65,'1.75','44.5','1.91','49'],
    ['3',80,'1.75','44.5','2.55','65'],
    ['4',100,'2.00','50.8','3.57','91'],
    ['5',125,'2.12','54.0','4.63','118'],
    ['6',150,'2.12','54.0','5.45','138'],
    ['8',200,'2.50','63.5','7.45','189'],
    ['10',250,'2.50','63.5','9.53','242'],
    ['12',300,'3.00','76.2','11.47','291']
  ].map(([nps,dn,bIn,bMm,kIn,kMm])=>Object.freeze({nps,dn,bIn,bMm,kIn,kMm}));
  const rat=(n,d=1n)=>({n,d});
  const plus=(a,b)=>rat(a.n*b.d+b.n*a.d,a.d*b.d);
  const minus=(a,b)=>rat(a.n*b.d-b.n*a.d,a.d*b.d);
  const times=(a,b)=>rat(a.n*b.n,a.d*b.d);
  const cmp=(a,b)=>a.n*b.d>b.n*a.d?1:a.n*b.d<b.n*a.d?-1:0;
  const min=(a,b)=>cmp(a,b)<=0?a:b;
  const half=a=>rat(a.n,a.d*2n);
  const fail=message=>{throw Error(message);};
  function parse(raw,unit,{zero=false,signed=false}={}) {
    if(typeof raw!=='string'||!['in','mm'].includes(unit))fail('Enter a dimension and its explicit unit.');
    const s=raw.trim();if(!s||s.length>40)fail('Dimension missing or outside supported format.');
    let a,m;
    if((m=/^(-?)(\d+)(?:\.(\d+))?$/.exec(s))||(m=/^(-?)()\.(\d+)$/.exec(s))){
      const d=10n**BigInt((m[3]||'').length);
      a=rat((m[1]? -1n:1n)*(BigInt(m[2]||'0')*d+BigInt(m[3]||'0')),d);
    } else if(unit==='in'&&(m=/^(-?)(?:(\d+)[ -])?(\d+)\/(\d+)$/.exec(s))){
      const d=BigInt(m[4]);if(!d)fail('Invalid fraction denominator.');
      const part=BigInt(m[3]);if(m[2]&&part>=d)fail('Mixed-inch fraction must be proper.');
      a=rat((m[1]?-1n:1n)*(BigInt(m[2]||'0')*d+part),d);
    } else fail('Use decimal dimensions, or inch fractions such as 1/16 or 3 1/2.');
    if(!signed&&(a.n<0n||(!zero&&a.n===0n)))fail('Enter a positive dimension; only reviewed allowances can be zero.');
    if(unit==='in')a=times(a,rat(127n,5n)); // exact conversion to millimetres
    if(cmp(a,rat(1000000n))>0||cmp(a,rat(-1000000n))<0)fail('Dimension outside training range.');
    return a;
  }
  function format(a,unit) {
    if(unit==='in')a=times(a,rat(5n,127n));
    const sign=a.n<0n?'-':'',n=a.n<0n?-a.n:a.n,scale=1000000000n;
    const k=(n*scale*2n+a.d)/(2n*a.d);
    if(k===0n&&n!==0n)return sign?'−<0.000000001':'<0.000000001';
    const decimal=(k%scale).toString().padStart(9,'0').replace(/0+$/,'');
    return sign+(k/scale).toString()+(decimal?'.'+decimal:'');
  }
  function lookup(series,nps) {
    if(!['30','31'].includes(series))fail('Select Series 30 wafer or Series 31 lug.');
    const row=rows.find(r=>r.nps===nps);if(!row)fail('Select an exact published NPS 2–12 row.');
    return row;
  }
  function documented(d,identity,allowZero=false,signed=false) {
    if(!d||d.documented!==true||!identity||d.identity!==identity)fail('Hold: missing or mismatched same-example evidence.');
    return parse(d.value,d.unit,{zero:allowZero,signed});
  }
  function bounds(d,identity) {
    if(!d||!Array.isArray(d.values)||d.values.length!==2)fail('Hold: both bounds are required.');
    const a=d.values.map(value=>documented({...d,value},identity));
    if(cmp(a[0],a[1])>0)fail('Hold: lower bound exceeds upper bound.');
    return a;
  }
  function screen({left,right,chord,identity}) {
    const a=bounds(left,identity),b=bounds(right,identity),k=bounds(chord,identity);
    const lo=minus(min(a[0],b[0]),k[1]),hi=minus(min(a[1],b[1]),k[0]);
    return {lo,hi,status:lo.n>0n?'Positive preliminary interval only':hi.n<=0n?'Nonpositive — hold':'Crosses or touches zero — hold'};
  }
  function axial({span,body,endA,endB,identity,compatible}) {
    if(compatible!==true)fail('Hold: common aligned axial datums not established.');
    const s=documented(span,identity),b=documented(body,identity),a=documented(endA,identity,true),z=documented(endB,identity,true);
    const remaining=minus(minus(minus(s,b),a),z);
    if(remaining.n<=0n)fail('Hold: no positive remaining straight length.');
    return {remaining};
  }
  function placement({span,chord,shift,identity}) {
    const d=documented(span,identity),k=documented(chord,identity),e=documented(shift,identity,true,true);
    const halfGap=half(minus(d,k)),left=plus(halfGap,e),right=minus(halfGap,e);
    return {total:minus(d,k),left,right,status:left.n>0n&&right.n>0n?'Positive line endpoints only':'Contact or overlap in line model — hold'};
  }
  return {lookup,screen,axial,placement,parse,format};
})();
if(typeof module!=='undefined')module.exports=brayValveReference;
if(typeof document!=='undefined')(()=>{
  const form=$('brayValveForm'),out=$('brayValveResult'),mode=$('brMode');
  const modes=['screen','axial','placement'];
  function clear(){out.replaceChildren();}
  function update(){for(const id of modes)$('br'+id).hidden=mode.value!==id;
    $('brEvidenceBox').hidden=mode.value==='lookup';clear();}
  form.addEventListener('input',clear);form.addEventListener('change',update);update();
  const row=(label,value)=>[label,value];
  const textPair=(a,unit)=>brayValveReference.format(a,unit)+' '+unit;
  function calculate(){
    clear();
    try{
      const ref=brayValveReference.lookup($('brSeries').value,$('brNps').value);
      if(!['lookup',...modes].includes(mode.value))throw Error('Select a supported reference mode.');
      const data=[row('Reference',($('brSeries').value==='30'?'Series 30 wafer':'Series 31 lug')+' · NPS '+ref.nps+' / DN '+ref.dn),
        row('Nominal B — axial face-to-face',ref.bIn+' in · '+ref.bMm+' mm (printed)'),
        row('Nominal K — chord at valve face',ref.kIn+' in · '+ref.kMm+' mm (printed)'),
        row('Calculated inch-to-mm B',textPair(brayValveReference.parse(ref.bIn,'in'),'mm')+' (not substituted for printed value)'),
        row('Calculated inch-to-mm K',textPair(brayValveReference.parse(ref.kIn,'in'),'mm')+' (not substituted for printed value)')];
      if(mode.value!=='lookup'){
        const identity=$('brIdentity').value.trim(),documented=$('brEvidence').value==='yes',u=$('brOutputUnit').value;
        if(!identity||!documented||!['in','mm'].includes(u))throw Error('Hold: enter training example identity, explicit output unit and reviewed input evidence.');
        const dim=id=>({value:$(id).value,unit:$(id+'Unit').value,identity,documented});
        const bound=id=>({values:[$(id+'Lo').value,$(id+'Hi').value],unit:$(id+'Unit').value,identity,documented});
        const format=a=>textPair(a,u);
        data.push(row('Training example',identity));
        if(mode.value==='screen'){
          const r=brayValveReference.screen({left:bound('brA'),right:bound('brB'),chord:bound('brK'),identity});
          data.push(row('Lower difference',format(r.lo)),row('Upper difference',format(r.hi)),row('Screen',r.status));
        } else if(mode.value==='axial'){
          const r=brayValveReference.axial({span:dim('brSpan'),body:dim('brBody'),endA:dim('brEndA'),endB:dim('brEndB'),identity,compatible:$('brDatums').value==='yes'});
          data.push(row('Combined remaining straight length',format(r.remaining)),row('Individual cut marks','Held — station, end interfaces and takeoffs not established'));
        } else {
          const r=brayValveReference.placement({span:dim('brLineSpan'),chord:dim('brLineK'),shift:dim('brShift'),identity});
          data.push(row('Total scalar difference',format(r.total)),row('End A signed endpoint gap',format(r.left)),row('End B signed endpoint gap',format(r.right)),row('Line example',r.status));
        }
      }
      const table=pipeTable('brayValveResult',['Evidence / training result','Value'],data);
      const caution=document.createElement('p');caution.textContent='Training reference only — not installation, clearance or cut approval. Order-specific ES drawing, actual bores, alignment, full travel, sealing and qualified job approval remain required. Source SR 30/31-2/12-in, 03_2019 p6; Bray IOM ©2025 §§3.0–3.1 and 4.1–4.2.';out.append(caution);
      return table;
    }catch(e){out.textContent=e.message;return null;}
  }
  form.onsubmit=e=>{e.preventDefault();calculate();};
  window.brayValveCalculate=calculate;
})();
