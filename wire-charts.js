// One operating table per product, wire size, gas, transfer and extension.
// Row units: wire IPM, amps, min/max volts, then deposited (or explicitly melted) lb/hr.
const wireCharts = (() => {
  const front={product:'Kobelco Frontiarc-711',process:'FCAW-G',dia:.045,detail:'¾ in wire stickout',
    source:'https://www.kobelcowelding.com/wp-content/uploads/brochures/Frontiarc-711-2022.pdf#page=2'};
  const frontRows=[[140,120,23,26,4],[200,160,25,28,6],[290,200,27,30,8],[330,220,27,30,9],[400,250,28,30,10.5]];
  const excel={product:'Hobart FabCO Excel-Arc 71',process:'FCAW-G',dia:.045,gas:'co2',
    source:'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/datasheets/FabCO_Excel_Arc71.pdf#page=2'};
  const l56={product:'Lincoln SuperArc L-56',process:'GMAW',melt:true,
    source:'https://images.thdstatic.com/catalog/pdfImages/9f/9f4ce029-e229-404b-bdff-fe0b0d658819.pdf#page=2'};
  const fab={product:'Hobart FabCOR 86R',process:'MCAW',gas:'c10',flat:true,
    source:'https://www.hobartbrothers.com/wp-content/uploads/hobart-catalog/datasheets/Fabcor86R.pdf#page=2'};
  const selectHyn={product:'Select-Arc Select 71T-HYN',process:'FCAW-G',dia:.045,gas:'c25',source:'https://select-arc.com/products/select-71t-hyn/'};
  const select717={product:'Select-Arc Select 717',process:'FCAW-G',dia:.045,gas:'c10',source:'https://select-arc.com/products/select-717/'};
  const select70={product:'Select-Arc Select 70C-6',process:'MCAW',dia:.045,gas:'c25',flat:true,exactReference:true,source:'https://select-arc.com/wp-content/uploads/documents/Select%2070C-6_Datasheet_1-17-2025_Select-Arc.pdf#page=2'};
  const short='all positions · ½–⅝ in CTWD',flatShort='flat/horizontal · ½–⅝ in CTWD',flatLong='flat/horizontal · ⅝–¾ in CTWD';
  const ns115=processExamples.find(example=>example.id==='ns115cf');
  const ultraAmps=[125,150,165,190,205,225,245,265,280];
  return {
    ultra:{product:'Lincoln UltraCore 71A85',process:'FCAW-G',dia:.045,gas:'c25',detail:'1 in CTWD',
      source:'https://qacd10.lincolnelectric.com/en/Products/ultracore71a85_fcawg?sku=ED031886',
      rows:ultraCoreRates.map(([w,lo,hi,rate],i)=>[w,ultraAmps[i],lo,hi,rate])},
    lincoln71:{product:'Lincoln 71',process:'FCAW-G',dia:.045,gas:'c25',detail:'1 in CTWD',
      source:'https://ch-delivery.lincolnelectric.com/api/public/content/e869bbc220104093bc910ad0086fad9f?v=19930c40#page=2',
      rows:[[175,135,20,25,3.5],[250,150,21,26,5],[300,165,22,27,6],[350,190,23,28,7],[400,205,24,29,8],
        [450,225,25,30,9],[500,245,26,31,10],[550,265,27,32,10.9],[600,285,27,33,11.9]]},
    // The sheet specifies only a voltage adjustment for C25; no independently verified C25 current or deposition.
    // Preserve the legacy chart key and label for saved records.
    front25:{...front,gas:'c25',detail:front.detail+' · Kobelco C25 adjustment −2 V',adjustmentOnly:true,exactReference:true,rows:frontRows.map(([w,,lo,hi])=>[w,null,lo-2,hi-2])},
    frontCO2:{...front,gas:'co2',rows:frontRows},
    excelFlat:{...excel,flat:true,detail:'flat/horizontal · ¾ in CTWD',rows:[[500,260,27,27,8.9],[590,300,29,29,12.3]]},
    hynAll:{...selectHyn,detail:short,rows:[[200,145,22,22],[235,160,23,23],[300,185,25,25]]},
    hynFlat:{...selectHyn,flat:true,detail:flatLong,rows:[[375,215,26,26],[440,235,28,28]]},
    s717All:{...select717,detail:short,rows:[[235,160,22,22],[300,185,24,24]]},
    s717Flat:{...select717,flat:true,detail:flatLong,rows:[[375,215,25,25],[430,235,27,27]]},
    s70Short:{...select70,detail:flatShort,rows:[[260,200,25,25],[305,220,26,26]]},
    s70Long:{...select70,detail:flatLong,rows:[[360,240,27.5,27.5],[405,255,29,29]]},
    ns115cf:{product:ns115.product,process:ns115.process,dia:ns115.dia,gas:ns115.gas,detail:'heat W65085 · ¾ in CTWD',source:ns115.url,
      example:ns115,rows:[[ns115.feed[0],ns115.amps[0],ns115.v[0],ns115.v[0]]]},
    solid:{...l56,dia:.035,gas:'co2',detail:'short circuit · ⅜–½ in CTWD',rows:[[100,80,18,18,1.6],[150,120,19,19,2.4],[250,175,22,22,4.0]]},
    l56short45:{...l56,dia:.045,gas:'co2',detail:'short circuit · ½–¾ in CTWD',rows:[[125,145,19,19,3.4],[150,165,20,20,4],[200,200,21,21,5.4]]},
    l56spray35:{...l56,dia:.035,gas:'c10',detail:'spray · ½–¾ in CTWD',rows:[[375,195,23,23,6],[500,230,29,29,8],[600,275,30,30,9.6]]},
    l56spray45:{...l56,dia:.045,gas:'c10',detail:'spray · ½–¾ in CTWD',rows:[[350,285,27,27,9.2],[475,335,30,30,12.5],[500,340,30,30,13.2]]},
    fab35:{...fab,dia:.035,detail:'flat/horizontal · ½ in CTWD',rows:[[490,200,25,25,7.1],[680,250,27,27,10.7],[780,300,29,29,12.5]]},
    fab45:{...fab,dia:.045,detail:'flat/horizontal · ¾ in CTWD',rows:[[240,200,24,24,6],[340,250,26,26,8.7],[420,300,28,28,11.2],[570,350,30,30,15.6],[725,400,33,33,19.8]]}
  };
})();
function wireChartLabel(chart) {
  const gas={co2:'CO₂',c25:'75/25',c10:'90/10'}[chart.gas];
  return chart.product+' · '+chart.dia+' in · '+gas+' · '+chart.detail+' · DCEP';
}
function lookupWireRows(rows,feed,volts) {
  if(!Number.isFinite(feed)||feed<rows[0][0] || feed>rows[rows.length-1][0])return {range:[rows[0][0],rows[rows.length-1][0]]};
  const i=rows.findIndex(row=>row[0]>=feed),hi=rows[i],lo=hi[0]===feed?hi:rows[i-1];
  const fraction=lo===hi?0:(feed-lo[0])/(hi[0]-lo[0]);
  const blend=k=>lo[k]+fraction*(hi[k]-lo[k]);
  const minV=blend(2),maxV=blend(3);
  return {amps:lo[1]==null||hi[1]==null?null:lo===hi?lo[1]:Math.ceil(blend(1)-1e-9),minV,maxV,comparable:Number.isFinite(volts)&&volts>=minV&&volts<=maxV,
    rate:Number.isFinite(lo[4])&&Number.isFinite(hi[4])?blend(4):null,interpolated:lo!==hi,lowFeed:lo[0],highFeed:hi[0]};
}
function lookupChartRows(chart,feed,volts) {
  const point=lookupWireRows(chart.rows,feed,volts);
  // Documentary exact rows and voltage-only adjustments do not establish interpolation.
  if(chart.exactReference && point.interpolated)return {exactOnly:true};
  return point;
}
function matchesWireSetup(chart,x) {
  const key=text=>text.toUpperCase().replace(/[^A-Z0-9]/g,'');
  const classification={GMAW:/^(ER)?70S6$/,MCAW:/^(E)?70C6M(H[48])?$/,'FCAW-G':/^(E)?71T1(CM|M|C)?(H[48])?$/};
  const family=key(x.wire), product=key(x.product);
  return !((x.process && x.process!==chart.process) || (x.gas && x.gas!==chart.gas) || (x.wireDia!=null && x.wireDia!==chart.dia) ||
      (x.polarity && x.polarity!=='DCEP') || (chart.flat && x.position && !['1G','2G'].includes(x.position)) ||
      (family && (!classification[chart.process].test(family) || (chart.gas==='co2' && /71T1M(H[48])?$/.test(family)) ||
      (chart.gas!=='co2' && /71T1C(H[48])?$/.test(family)))) || (product && !key(chart.product).endsWith(product)));
}
function rotaryWireChart(out,x,chart) {
  out.replaceChildren();
  const link=document.createElement('a');link.href=chart.source;link.textContent=wireChartLabel(chart);out.append(link);
  const line=text=>{const p=document.createElement('p');p.textContent=text;out.append(p);};
  if(!matchesWireSetup(chart,x)){
    line('The entered setup differs from this chart. Match the wire, gas, process, position and polarity or select another chart.');return;
  }
  if(!x.wfs || !x.volts){line('Enter positive arc voltage and wire feed.');return;}
  const point=lookupChartRows(chart,x.wfs,x.volts);
  if(point.exactOnly){line('No exact published point at this wire feed; interpolation held. Enter measured travel or use a verified source.');return;}
  if(point.range){line('Chart coverage: '+point.range.join('–')+' IPM.');return;}
  if(chart.adjustmentOnly)line('Calculated C25 voltage reference at '+x.wfs+' IPM: '+point.minV+'–'+point.maxV+' V (CO₂ table −2 V). C25 current and deposition are unverified.');
  else line((point.interpolated?'Interpolated chart comparison':'Published chart point')+' at '+x.wfs+' IPM: '+point.amps+' A, '+
    [...new Set([point.minV,point.maxV].map(v=>+v.toFixed(2)))].join('–')+' V'+
    (point.rate==null?'.':', '+Number(point.rate.toFixed(2))+' lb/hr '+(chart.melt?'melt-off.':'deposited.')));
  if(!point.comparable){line('Entered voltage is outside the reference at this wire feed. Travel from this chart is unavailable.');return;}
  if(chart.example){publishedTravel.calculate(out,x,chart.example);return;}
  if(chart.exactReference)line('Reference only; travel is supported only by your independently measured deposited metal rate and area, not by this chart.');
  if(point.rate==null && !(x.depositionRate>0)){line('Enter your measured deposited metal rate (lb/hr) and deposited pass area to estimate travel.');return;}
  if(!(x.modelArea>0)){line('Enter the deposited area of this pass under Bead estimate assumptions to calculate travel.');return;}
  if(chart.melt && !(x.modelFactor>0 && x.modelFactor<=1)){line('Enter the measured deposited fraction of the solid wire (greater than 0 and up to 1) under Bead estimate assumptions.');return;}
  const deposited=point.rate==null?x.depositionRate:point.rate*(chart.melt?x.modelFactor:1);
  const plan=solveAutomationPlan({...x,basis:'travel',value:deposited/(60*.283*x.modelArea)});
  line('Estimated travel: '+plan.speed.toFixed(2)+' in/min'+(plan.rpm==null?'':' · '+plan.rpm.toFixed(4)+' RPM')+
    (plan.seconds==null?'':' · '+plan.seconds.toFixed(2)+' s per '+(x.path==='straight'?'weld':'revolution'))+'.');
  markPlanTravel(out,'Estimated',[plan.speed],chart.product);
  line('Based on '+(point.rate==null?'your measured '+deposited+' lb/hr, ':'')+x.modelArea+' in² of deposited bead per pass and a steel density of 0.283 lb/in³.');
}
for(const [id,chart] of Object.entries(wireCharts)) $('dutyWire').add(new Option(wireChartLabel(chart),id));
function populateTravelCharts(){
  const menu=$('planWireChart'),selected=menu.value,proc=$('planProcess').value;
  menu.options.length=1;
  for(const [id,chart] of Object.entries(wireCharts)){
    if(!proc || proc===chart.process)menu.add(new Option(wireChartLabel(chart),id));
  }
  if([...menu.options].some(o=>o.value===selected))menu.value=selected;
}
populateTravelCharts();
$('planProcess').addEventListener('change',populateTravelCharts);
