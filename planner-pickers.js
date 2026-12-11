// Native menus share the existing inputs, including values typed or loaded by other tools.
(() => {
  const planner = document.getElementById('travelPlanner');
  const range = (first,last,step) => Array.from({length:Math.floor((last-first)/step)+1},(_,i)=>first+i*step);
  const numbers = (...values) => [...new Set(values.flat())].sort((a,b)=>a-b);
  const sizes = [1/32,1/16,3/32,1/8,5/32,3/16,1/4,5/16,3/8,1/2,5/8,3/4,1];
  const areas = [.005,.01,.015625,.02,.025,.03125,.04,.05,.0625,.1,.125,.25];
  const rates = [.5,1,2,3,4,5,5.8,6,7,8,9,10,12,15,20];
  const densities = [.098,.283,.284,.289];
  const feeds = numbers(range(50,700,10),175,182,265,275,291,395,398,405,499);
  const speeds = numbers(range(1,20,1),4.33,6.24,7.5,8.3,10.5,25,30,35,40);
  const lengths = [1,2,3,4,6,8,12,18,24,36,48,60,72,96,120];
  const angles = [10,15,20,22.5,25,30,35,37.5,40,45,50,60,70,75,90];
  const diameters = numbers([.5,1],pipeOD);
  const basisValues = {energy:[5,10,15,20,25,30,35,40,45,50,60,75,100],ratio:speeds,
    deposition:rates,time:[30,60,90,120,180,190,212.86,240,300,360,422.985,480,600,696.87,900],
    travel:speeds,rpm:[.05,.075,.1,.125,.15,.2,.25,.3,.4,.5,.75,1,2,3,5]};
  const options = {
    planDim:()=> $('planPath').value==='diameter'?diameters:lengths,
    travelClass:['ER70S-6','E71T-1','E71T-1C/M','E71T-1M','E71T-1C','E71T-8','E70C-6M',
      'ER308L','ER308LSi','ER309L','ER316L','ER4043','ER5356','E6010','E6011','E7018','E7018-1','EM12K'],
    travelBrand:[...new Set(processExamples.map(r=>r.product).concat(Object.values(wireCharts).map(chart=>chart.product),'Hobart Excel-Arc 71'))].sort(),
    travelWireDia:numbers([.023,.024,.030,.035,.040,.045,.047,.052,.0625,5/64,3/32,1/8,5/32,3/16,1/4]),
    planV:numbers(range(10,50,.5),25.4,28.4,29.6),planWfs:feeds,planRatioWfs:feeds,
    planA:numbers(range(25,600,25),85,90,95,130,165,220,227,228,235,244,265,280,750,900),
    travelGasFlow:range(5,80,5),planPower:[1,2,3,4,5,6,8,10,12,15,20,30,40,50,60],
    planDepRate:rates,planValue:()=>basisValues[$('planBasis').value] || [],planArea:areas,
    planModelArea:areas,planModelFactor:[.5,.6,.7,.75,.8,.85,.9,.95,1],planDensity:densities,
    jointLegA:sizes,jointLegB:sizes,jointThickness:numbers(sizes,[1.25,1.5,2]),jointGap:[0,...sizes],
    jointDepthA:sizes,jointDepthB:sizes,jointAngleA:angles,jointAngleB:angles,
    jointDensity:densities,jointRate:rates,jointShare:[5,10,15,20,25,30,40,50,60,75,100],
    jointProfileA:[0,...sizes],jointProfileB:[0,...sizes]
  };
  const fields = [];
  function attach(input) {
    const id=input.id, label=input.closest('label'), field=document.createElement('div');
    field.className='picker-field';
    label.before(field);
    if (label.id) {field.id=label.id;label.removeAttribute('id');}
    field.hidden=label.hidden;label.hidden=false;
    field.append(label);
    label.htmlFor=id;
    const control=document.createElement('div'), trigger=document.createElement('span'), menu=document.createElement('select');
    control.className='picker-control';trigger.className='picker-trigger';menu.id=id+'Choices';
    field.append(control);control.append(input,trigger);trigger.append(menu);
    input.removeAttribute('list');
    const profile=id==='jointProfileA'||id==='jointProfileB';
    function refresh() {
      const values=typeof options[id]==='function'?options[id]():options[id];
      menu.replaceChildren(new Option('Choose a value',''),...values.map(value=>new Option((profile?'Add width ':'')+value,String(value))),
        new Option('Enter custom value…','custom'),new Option('Clear value','clear'));
      sync();
    }
    function sync() {
      menu.disabled=input.disabled;
      menu.setAttribute('aria-label','Choose '+label.textContent.trim());
      const current=input.value;
      menu.value=!profile && current!=='' ? (Array.from(menu.options).find(option=>option.value===current ||
        (input.type==='number' && option.value!=='' && Number(option.value)===Number(current)))?.value || '') : '';
    }
    menu.addEventListener('change',()=>{
      const choice=menu.value;
      if(choice==='custom') {input.focus();input.select();sync();return;}
      if(!choice)return;
      input.value=choice==='clear'?'':profile && input.value.trim()?input.value.trim()+', '+choice:choice;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      sync();
    });
    input.addEventListener('input',sync);
    fields.push({id,refresh,sync});
    refresh();
  }
  for(const id of Object.keys(options)) attach($(id));
  planner.addEventListener('change',event=>{
    if (!['planBasis','planProcess','planPath','planNps','jointGeometryType'].includes(event.target.id)) return;
    for (const item of fields) {
      if(item.id==='planValue' || item.id==='planDim')item.refresh();
      else item.sync();
    }
  });
  // Programmatic transfers can fill an input without firing input/change.
  planner.addEventListener('focusin',event=>{
    const item=fields.find(f=>f.id+'Choices'===event.target.id);
    if(item)item.sync();
  });
})();
