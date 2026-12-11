// A Home shortcut binds the editor to a folder ID. Changing Home later cannot redirect its save.
const activeJob=(()=>{
  const key='tradesActiveJob', jobs=$('homeJob'), logs=$('homeLog'), circuits=$('homeCircuit');
  const draftKey=id=>'tradesCircuitDraft:'+id;
  function draft(id){
    try{
      const task=JSON.parse(localStorage.getItem(draftKey(id)));
      return task?.homeJob===id && task.card==='headCard' && calculatorTasks.valid(task)?task:null;
    }catch{return null;}
  }
  function active(){return readJobFolders().find(f=>f.id===jobs.value);}
  function render(folders){
    const previous=jobs.value,log=logs.value,circuit=circuits.value;
    const selected=localStorage.getItem(key);
    jobs.replaceChildren(new Option('Choose a job folder',''),...folders.map(f=>new Option(f.name,f.id)));
    jobs.value=folders.some(f=>f.id===selected)?selected:'';
    jobs.disabled=!folders.length;
    const folder=folders.find(f=>f.id===jobs.value);
    $('homeJobActions').hidden=!folder;
    logs.replaceChildren();circuits.replaceChildren();
    if(!folder)return;
    const welds=folder.entries.filter(e=>e.passLog).map(e=>e.passLog)
      .sort((a,b)=>Date.parse(b.passes.at(-1).date)-Date.parse(a.passes.at(-1).date));
    for(const weld of welds)logs.add(new Option(weld.weld,weld.id));
    if(welds.length)logs.add(new Option('New weld log','new'));
    $('homeLogLabel').hidden=!welds.length;
    if(draft(folder.id))circuits.add(new Option('Unfinished worksheet','draft'));
    for(let i=folder.entries.length-1;i>=0;i--){
      const entry=folder.entries[i],task=entry.task;
      if(task?.card!=='headCard'||!calculatorTasks.valid(task))continue;
      const label=[task.rows.find(r=>r.item)?.item || entry.title,task.values.headFlow+' GPM',new Date(entry.date).toLocaleString()].join(' · ');
      circuits.add(new Option(label,String(i)));
    }
    if(previous===folder.id){
      if(log && Array.from(logs.options).some(o=>o.value===log))logs.value=log;
      if(circuit && Array.from(circuits.options).some(o=>o.value===circuit))circuits.value=circuit;
    }
    $('homeCircuitLabel').hidden=circuits.length<2;
    $('homeResumeCircuit').disabled=!circuits.length;
  }
  function choose(id){
    localStorage.setItem(key,id);
    $('homeJobStatus').textContent='';
    renderJobFolders();
  }
  jobs.onchange=()=>{logs.replaceChildren();circuits.replaceChildren();choose(jobs.value);};
  $('homeJobNew').onclick=()=>jobFolderPicker.open(null,$('homeJobStatus'),null,folder=>choose(folder.id));
  $('homeNextPass').onclick=()=>{
    const folder=active();
    if(folder)rotaryPassLog.openForJob(folder,logs.value==='new'?'':logs.value);
  };
  function openCircuit(blank,folder=active()){
    if(!folder)return;
    const working=draft(folder.id),selection=circuits.value;
    if(!blank && selection==='draft' && working){
      calculatorTasks.restore('headCard',el=>working.values[el.id],null,folder.id,working.rows,null,folder.id);
    }else{
      if(working && (working.values.headFlow || working.values.headDensity || working.rows.some(r=>Object.entries(r).some(([k,v])=>k!=='kind'&&v))) &&
        !confirm('Replace the unfinished circuit worksheet in '+folder.name+'? Saved circuits stay in the folder.'))return;
      if(blank){
        calculatorTasks.restore('headCard',()=>'',null,folder.id,undefined,null,folder.id);
      }else{
        const entry=folder.entries[Number(selection)];
        if(!selection || entry?.task?.card!=='headCard' || !calculatorTasks.valid(entry.task)){render(readJobFolders());return;}
        useJobEntry(entry,'headCard',folder,folder.id);
      }
    }
    const note=$('headCard').querySelector('.jobCopyNote');
    note.hidden=false;note.textContent='Job folder: '+folder.name+'. Saving adds a new worksheet.';
    calculatorTasks.remember('headCard');
    $('headFlow').focus();
  }
  $('homeResumeCircuit').onclick=()=>openCircuit(false);
  $('homeBlankCircuit').onclick=()=>openCircuit(true);
  function finishCircuit(id,task){
    const current=draft(id);
    if(current && JSON.stringify(task.values)===JSON.stringify(current.values) && JSON.stringify(task.rows)===JSON.stringify(current.rows)){
      localStorage.removeItem(draftKey(id));
    }
    circuits.replaceChildren();
  }
  document.querySelector('#fieldNav [data-screen=dashboard]').addEventListener('click',()=>{
    render(readJobFolders());
    if(circuits.querySelector('option[value="draft"]'))circuits.value='draft';
  });
  window.addEventListener('storage',event=>{
    if(event.key===key)renderJobFolders();
    else if(event.key?.startsWith('tradesCircuitDraft:'))render(readJobFolders());
  });
  function selectLog(folderId,logId){
    if(jobs.value===folderId)logs.value=logId;
  }
  function blankInJob(id){openCircuit(true,readJobFolders().find(f=>f.id===id)||null);}
  return {render,choose,finishCircuit,selectLog,blankInJob,currentId:()=>jobs.value};
})();
