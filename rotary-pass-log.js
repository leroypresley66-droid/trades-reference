// Each save appends one field observation to the selected job's weld log.
const rotaryPassLog = (() => {
  const form = $('rotaryLogForm'), card = $('rotaryLogCard'), status = $('rotaryLogStatus');
  const fields = Array.from(form.elements).filter(field => field.name);
  const setupKeys=['stage','process','unit','diameter','volts','wfs','amps','ampSource','gas','wire','filler','polarity','gasFlow','ctwd','machine','supply','position','wireProfile','planTravel'];
  const processMenu=form.elements.process;
  for(const option of $('planProcess').options){
    if(option.value && !Array.from(processMenu.options).some(o=>o.value===option.value))processMenu.add(new Option(option.text,option.value));
  }
  const stageNames = Array.from(form.elements.stage.options, option => option.value).filter(Boolean);
  let homeFolderId=null, joint=null;
  let active = null, dirty = false, writing = false, previousUnit = 'in';

  function seconds(raw) {
    if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
    const clock = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(raw);
    return clock ? Number(clock[1])*60 + Number(clock[2]) : NaN;
  }
  function groupTiming(pass) {
    if(!pass.turns)return null;
    const turns=Number(pass.turns),elapsed=seconds(pass.passTime||''),diameter=parseLayoutLength(pass.diameter||'',pass.unit);
    if(!Number.isInteger(turns)||turns<1||turns>1000)throw Error('Enter a whole number of rotations from 1 to 1000.');
    if(!(elapsed>0 && Number.isFinite(elapsed) && diameter>0))throw Error('Enter the weld-path diameter and total timed run for these rotations.');
    const rpm=60*turns/elapsed,travel=Math.PI*diameter*(pass.unit==='mm'?1/25.4:1)*rpm;
    if(!Number.isFinite(travel)||travel<=0)throw Error('Timed travel is outside the supported range.');
    return {turns,elapsed,rpm,travel};
  }
  function timingLine(group) {
    return 'Measured average travel · '+group.travel.toFixed(2)+' in/min · '+group.rpm.toFixed(4)+' RPM · '+group.turns+
      ' full rotation'+(group.turns===1?'':'s')+' in '+group.elapsed+' s';
  }
  function measurements(pass) {
    if (!stageNames.includes(pass.stage)) throw Error('Select the pass type.');
    for (const [key,label] of [['revTime','one full revolution'],['passTime','the complete pass']]) {
      const time = seconds(pass[key]);
      if (pass[key] && !(Number.isFinite(time) && time > 0)) throw Error('Enter positive seconds or m:ss for ' + label + '.');
    }
    for (const [key,label] of [['travelIpm','travel speed'],['volts','voltage'],['wfs','wire feed'],['amps','current'],['gasFlow','gas flow']]) {
      if (pass[key] && !(Number.isFinite(Number(pass[key])) && Number(pass[key]) > 0)) throw Error('Enter a positive ' + label + ' or leave it blank.');
    }
    if (pass.amps && !['Measured','Estimated'].includes(pass.ampSource)) throw Error('Mark the current as measured or estimated.');
    if (!pass.amps && pass.ampSource) throw Error('Enter the current or clear its source.');
    if (!['in','mm'].includes(pass.unit)) throw Error('Select a weld-path diameter unit.');
    for (const [key,unit] of [['diameter',pass.unit],['wire','in'],['ctwd','in']]) {
      if (pass[key] && !(parseLayoutLength(pass[key],unit) > 0)) throw Error('Enter a positive ' + key + ' measurement or leave it blank.');
    }
    const rpm = pass.revTime ? 60/seconds(pass.revTime) : null;
    const travel = rpm && pass.diameter ? Math.PI*parseLayoutLength(pass.diameter,pass.unit)*rpm : null;
    const pathDiameter = pass.diameter ? parseLayoutLength(pass.diameter,pass.unit) : null;
    const fromTravel = pass.travelIpm && pathDiameter ? Number(pass.travelIpm)*(pass.unit === 'mm' ? 25.4 : 1)/(Math.PI*pathDiameter) : null;
    if ([rpm,travel,fromTravel].some(n => n !== null && !(Number.isFinite(n) && n > 0))) throw Error('Rotation or travel is outside the supported range.');
    return {rpm,travel,fromTravel,group:groupTiming(pass)};
  }
  function sameJoint(a,b) {
    return a && b && a.spoolId === b.spoolId && a.pieceId === b.pieceId && a.number === b.number && a.end === b.end;
  }
  function validJoint(link) {
    return link && [link.spoolId,link.pieceId,link.label].every(v => typeof v === 'string' && v.trim()) &&
      Number.isSafeInteger(link.number) && link.number > 0 && ['A','B'].includes(link.end);
  }
  function valid(log) {
    return log && (log.complete === undefined || (log.joint && typeof log.complete === 'boolean')) && (log.joint === undefined || validJoint(log.joint)) && typeof log.id === 'string' && !!log.id && typeof log.weld === 'string' && !!log.weld.trim() &&
      typeof log.wps === 'string' && Array.isArray(log.passes) && log.passes.length > 0 &&
      log.passes.every(pass => {
        if (!pass || typeof pass.date !== 'string' || !Number.isFinite(Date.parse(pass.date)) ||
            !fields.every(field => pass[field.name] === undefined || typeof pass[field.name] === 'string')) return false;
        try { measurements(pass); return true; } catch { return false; }
      });
  }
  const fmt = n => Number(n.toPrecision(5));
  function describe(pass,index) {
    const {rpm,travel,fromTravel,group} = measurements(pass);
    const lines = [(group && group.turns>1?'Passes '+(index+1)+'–'+(index+group.turns):'Pass '+(index+1)) + ' · ' + [pass.stage,pass.process].filter(Boolean).join(' · ') + ' · Logged ' + new Date(pass.date).toLocaleString()];
    if (pass.machine || pass.supply) lines.push([pass.machine,pass.supply].filter(Boolean).join(' · '));
    if (pass.wireProfile) lines.push(pass.wireProfile);
    if (pass.planTravel) lines.push('Planner: '+pass.planTravel);
    if (group) lines.push(timingLine(group));
    if (pass.travelIpm) lines.push('Entered travel: ' + pass.travelIpm + ' in/min' + (fromTravel ? ' · Calculated rotation: '+fmt(fromTravel)+' RPM' : ''));
    if (pass.diameter) lines.push('Weld path: ' + pass.diameter + ' ' + pass.unit);
    if (rpm) lines.push('Measured · One revolution: ' + seconds(pass.revTime) + ' s · ' + fmt(rpm) + ' RPM' + (travel ? ' · ' + fmt(travel) + ' ' + pass.unit + '/min travel' : ''));
    if (pass.passTime && !group) lines.push('Total pass time: ' + seconds(pass.passTime) + ' s');
    const settings = [pass.volts && pass.volts+' V',pass.wfs && pass.wfs+' in/min WFS',pass.amps && pass.amps+' A ('+pass.ampSource.toLowerCase()+')',pass.polarity,pass.position];
    if (settings.some(Boolean)) lines.push(settings.filter(Boolean).join(' · '));
    const consumables = [pass.filler,pass.wire && pass.wire+' in wire/electrode',pass.gas,pass.gasFlow && pass.gasFlow+' CFH',pass.ctwd && pass.ctwd+' in CTWD'];
    if (consumables.some(Boolean)) lines.push(consumables.filter(Boolean).join(' · '));
    if (pass.notes) lines.push(pass.notes);
    return lines.join('\n');
  }
  function describePasses(passes) {
    let count=0;
    const lines=passes.map(pass=>{
      const line=describe(pass,count);
      count+=Number(pass.turns)||1;
      return line;
    });
    return {lines,count};
  }
  function entry(log) {
    return {title:'Rotary weld pass log · '+log.weld, date:log.passes[0].date, passLog:log,
      inputs:[log.joint?.label,log.wps && 'WPS / revision: '+log.wps].filter(Boolean).join('\n'), result:describePasses(log.passes).lines.join('\n\n')+(log.complete ? '\nJoint marked complete' : '')};
  }
  function display(log,folder,newJoint) {
    joint=log?.joint || newJoint || null;
    homeFolderId=folder?.id||null;
    form.reset();
    previousUnit = form.elements.unit.value;
    form.elements.unit.dispatchEvent(new Event('change',{bubbles:true}));
    $('logWeld').value = log?.weld || joint?.label || '';
    $('logWps').value = log?.wps || '';
    $('logWeld').readOnly = $('logWps').readOnly = !!log;
    active = log ? {folderId:folder.id,logId:log.id,complete:!!log.complete} : null;
    $('rotaryLogLocation').textContent = folder ? 'Job folder: ' + folder.name + (joint ? ' · ' + joint.label : '') : 'Choose a job folder when you save the first pass.';
    const passes = log?.passes || [];
    const {lines,count}=describePasses(passes),last=passes.at(-1);
    if(last?.machine)applySetup(last);
    updatePreview();
    $('rotaryNextPass').textContent = log?.complete ? 'Joint marked complete' : 'Pass ' + (count+1);
    const procedure = $('jointProcedure');
    procedure.hidden = !joint;
    const draft = joint && procedureQuick.linkedDraft(folder.id,joint);
    procedure.textContent = draft
      ? 'Open draft · ' + draft.fields.number + ' rev ' + (draft.fields.revision || '0')
      : 'Draft procedure for this joint';
    procedure.onclick = () => procedureQuick.openJoint(folder.id,joint);
    $('jointCompletion').hidden = !log?.joint;
    $('jointCompletion').textContent = log?.complete ? 'Reopen joint' : 'Mark joint complete';
    $('logSave').disabled = !!log?.complete;
    $('rotaryHistory').hidden = !passes.length;
    $('rotaryHistoryLabel').textContent = 'Recorded passes ('+count+')';
    $('rotaryPassList').replaceChildren(...lines.map(text => {
      const line = document.createElement('p'); line.textContent = text; return line;
    }));
    $('logSave').textContent = log ? 'Save next pass' : folder ? 'Save to '+folder.name : 'Save pass to job';
    dirty = false;
  }
  function applySetup(setup) {
    form.elements.unit.value=setup.unit||'in';
    previousUnit=form.elements.unit.value;
    for(const key of setupKeys){
      if(Object.hasOwn(setup,key))form.elements[key].value=setup[key]||'';
    }
  }
  function updatePreview() {
    const pass=Object.fromEntries(fields.map(field=>[field.name,field.value.trim()]));
    $('logSetupSummary').textContent=[pass.machine,pass.supply,pass.wireProfile,pass.planTravel].filter(Boolean).join(' · ');
    try {
      const group=groupTiming(pass);
      $('logTimedPreview').textContent=group?timingLine(group):'';
    }catch(error){$('logTimedPreview').textContent=error.message;}
  }
  function useSetup(setup) {
    if(writing)return;
    if(dirty && setupKeys.some(k=>Object.hasOwn(setup,k) && form.elements[k].value && form.elements[k].value!==(setup[k]||'')) &&
       !confirm('Replace the setup on this unsaved pass?'))return;
    applySetup(setup);dirty=true;status.textContent='';updatePreview();reveal();
  }
  function reveal() {
    showFieldScreen('automation');
    card.open = true;
    card.querySelector('summary').focus();
    card.scrollIntoView({block:'start'});
  }
  function openForJob(folder,logId) {
    if(writing)return;
    if(homeFolderId===folder.id && (active?.logId||'')===(logId||'') && (logId || !joint) && (dirty || !logId)){reveal();return;}
    if(logId){open(folder.id,logId);return;}
    if(dirty && !confirm('Discard the unsaved pass and start a log in '+folder.name+'?'))return;
    display(null,folder);status.textContent='';reveal();$('logWeld').focus();
  }
  function openJoint(folderId,link) {
    if (writing) return;
    const folder = readJobFolders().find(f => f.id === folderId);
    try {
      const label = spoolCutList.jointInfo(folder,link);
      if (homeFolderId === folderId && sameJoint(joint,link) && dirty) { reveal(); return; }
      const saved = folder.entries.find(e => sameJoint(e.passLog?.joint,link));
      if (saved) { open(folderId,saved.passLog.id); return; }
      if (dirty && !confirm('Discard the unsaved pass and open ' + label + '?')) return;
      display(null,folder,{...link,label});
      status.textContent = ''; reveal(); form.elements.stage.focus();
    } catch (error) { $('spoolStatus').textContent = error.message; }
  }
  function open(folderId,logId) {
    if (writing || (dirty && !confirm('Discard the unsaved pass and open this log?'))) return;
    const folder = readJobFolders().find(f => f.id === folderId);
    const log = folder?.entries.find(e => e.passLog?.id === logId)?.passLog;
    reveal();
    if (!log) { status.textContent = 'This log is no longer in the folder.'; return; }
    display(log,folder); $('rotaryHistory').open = true; status.textContent = '';
  }
  $('jointCompletion').onclick = async () => {
    if (writing || !active || !joint) return;
    if (dirty && !confirm('Discard unsaved pass edits and change the joint status?')) return;
    const complete = !active.complete;
    writing = true;
    try {
      await withJobLock(()=>{
        const folders = readJobFolders(), folder = folders.find(f=>f.id === active.folderId);
        const record = folder?.entries.find(e=>e.passLog?.id === active.logId);
        if (!record?.passLog.joint) throw Error('Joint unavailable. Reopen the spool.');
        spoolCutList.jointInfo(folder,record.passLog.joint);
        const log = {...record.passLog,complete};
        Object.assign(record,entry(log));
        put('jobFolders',folders);
        display(log,folder); renderJobFolders();
        status.textContent = complete ? 'Joint marked complete.' : 'Joint reopened.';
      });
    } catch (error) { status.textContent = error.message; }
    finally { writing = false; }
  };
  $('openRotaryLog').onclick = reveal;
  $('newRotaryLog').onclick = () => {
    if (writing || (dirty && !confirm('Discard the unsaved pass and start a new weld log?'))) return;
    display(null,null); status.textContent = ''; $('logWeld').focus();
  };
  for (const event of ['input','change']) form.addEventListener(event,event => { dirty = true; status.textContent = ''; if(setupKeys.includes(event.target.name))form.elements.planTravel.value=''; updatePreview(); });
  form.elements.unit.addEventListener('change',() => {
    const unit = form.elements.unit.value;
    if (unit === previousUnit) return;
    const d = parseLayoutLength(form.elements.diameter.value,previousUnit);
    form.elements.diameter.value = Number.isFinite(d) ? fitDisplay(d*(unit==='mm' ? 25.4 : 1/25.4)) : '';
    previousUnit = unit;
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (writing) return;
    try {
      const weld = $('logWeld').value.trim(), wps = $('logWps').value.trim();
      if (!weld) throw Error('Enter the weld or joint ID.');
      const pass = Object.fromEntries(fields.map(field => [field.name,field.value.trim()]));
      pass.date = new Date().toISOString();
      measurements(pass);
      if (!active) {
        const log = {id:crypto.randomUUID(),weld,wps,passes:[pass]};
        if(homeFolderId){
          writing=true;$('logSave').disabled=true;
          let folder;
          if (joint) {
            const link = joint;
            folder = await withJobLock(() => {
              const folders = readJobFolders(), target = folders.find(f => f.id === homeFolderId);
              spoolCutList.jointInfo(target,link);
              if (target.entries.some(e => sameJoint(e.passLog?.joint,link)))
                throw Error('Another pass was saved for this joint. Reopen it from the spool to review the existing log.');
              log.joint = link;
              target.entries.push(entry(log));
              put('jobFolders',folders);
              return target;
            });
          } else { folder=await appendToJob(homeFolderId,entry(log)); }
          display(log,folder);renderJobFolders();activeJob.selectLog(folder.id,log.id);status.textContent='Saved to '+folder.name+'.';return;
        }
        jobFolderPicker.open(entry(log),status,null,folder => {
          display(log,folder); status.textContent = (Number(pass.turns)>1?pass.turns+' passes':'Pass 1')+' saved to '+folder.name+'.';
        });
        return;
      }
      writing = true; $('logSave').disabled = true;
      await withJobLock(() => {
        const folders = readJobFolders(), folder = folders.find(f => f.id === active.folderId);
        const record = folder?.entries.find(e => e.passLog?.id === active.logId);
        if (!record) throw Error('This log is no longer in the folder. Open a saved log or start a new one.');
        if (record.passLog.joint) spoolCutList.jointInfo(folder,record.passLog.joint);
        if (record.passLog.complete) throw Error('Reopen the joint before saving another pass.');
        const log = {...record.passLog,passes:[...record.passLog.passes,pass]};
        Object.assign(record,entry(log));
        put('jobFolders',folders);
        display(log,folder); renderJobFolders();
        status.textContent = 'Pass ' + describePasses(log.passes).count + ' saved to ' + folder.name + '.';
      });
    } catch (error) { status.textContent = error.message; }
    finally { writing = false; $('logSave').disabled = false; }
  };
  return {open,openForJob,openJoint,valid,useSetup};
})();
