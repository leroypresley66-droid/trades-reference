// A Home shortcut binds the editor to a folder ID. Changing Home later cannot redirect its save.
const activeJob=(()=>{
  const key='tradesActiveJob', jobs=$('homeJob'), logs=$('homeLog');
  function active(){return readJobFolders().find(f=>f.id===jobs.value);}
  function render(folders){
    const previous=jobs.value,log=logs.value;
    const selected=localStorage.getItem(key);
    jobs.replaceChildren(new Option('Choose a job folder',''),...folders.map(f=>new Option(f.name,f.id)));
    jobs.value=folders.some(f=>f.id===selected)?selected:'';
    jobs.disabled=!folders.length;
    const folder=folders.find(f=>f.id===jobs.value);
    $('homeJobActions').hidden=!folder;
    logs.replaceChildren();
    if(!folder)return;
    const welds=folder.entries.filter(e=>e.passLog).map(e=>e.passLog)
      .sort((a,b)=>Date.parse(b.passes.at(-1).date)-Date.parse(a.passes.at(-1).date));
    for(const weld of welds)logs.add(new Option(weld.weld,weld.id));
    if(welds.length)logs.add(new Option('New weld log','new'));
    $('homeLogLabel').hidden=!welds.length;
    if(previous===folder.id && log && Array.from(logs.options).some(o=>o.value===log))logs.value=log;
  }
  function choose(id){
    localStorage.setItem(key,id);
    $('homeJobStatus').textContent='';
    renderJobFolders();
  }
  jobs.onchange=()=>{logs.replaceChildren();choose(jobs.value);};
  $('homeJobNew').onclick=()=>jobFolderPicker.open(null,$('homeJobStatus'),null,folder=>choose(folder.id));
  $('homeNextPass').onclick=()=>{
    const folder=active();
    if(folder)rotaryPassLog.openForJob(folder,logs.value==='new'?'':logs.value);
  };
  document.querySelector('#fieldNav [data-screen=dashboard]').addEventListener('click',()=>{
    render(readJobFolders());
  });
  window.addEventListener('storage',event=>{
    if(event.key===key)renderJobFolders();
  });
  function selectLog(folderId,logId){
    if(jobs.value===folderId)logs.value=logId;
  }
  return {render,choose,selectLog,currentId:()=>jobs.value};
})();
