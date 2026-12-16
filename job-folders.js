// Job folders have their own storage key so legacy record editors never rewrite a snapshot.
function validateJobFolders(folders) {
  if (!Array.isArray(folders)) throw Error('Invalid job folders in backup.');
  const ids = new Set();
  for (const folder of folders) {
    if (!folder || typeof folder.id !== 'string' || !folder.id || ids.has(folder.id) ||
        typeof folder.name !== 'string' || !folder.name.trim() || !Array.isArray(folder.entries)) {
      throw Error('Invalid job folder in backup.');
    }
    ids.add(folder.id);
    const spoolIds = new Set(), guideIds = new Set();
    for (const entry of folder.entries) {
      if (entry?.spool) {
        if (!spoolCutList.valid(entry.spool) || spoolIds.has(entry.spool.id)) throw Error('Invalid spool cut list in backup.');
        spoolIds.add(entry.spool.id);
      }
      if (entry?.codeGuide !== undefined) {
        if (!jobCodeGuide.valid(entry.codeGuide) || guideIds.has(entry.codeGuide.id))
          throw Error('Invalid boiler boundary review in backup.');
        guideIds.add(entry.codeGuide.id);
      }
      if (entry?.passLog && !rotaryPassLog.valid(entry.passLog)) throw Error('Invalid rotary pass log in backup.');
      if (!entry || !['title','date','result','inputs'].every(key => typeof entry[key] === 'string')) {
        throw Error('Invalid saved calculation in backup.');
      }
    }
  }
}

function readJobFolders() {
  const folders = get('jobFolders');
  validateJobFolders(folders);
  return folders;
}

function withJobLock(change) {
  return navigator.locks ? navigator.locks.request('trades-job-folders', change) : change();
}

async function appendToJob(folderId,entry,prepare) {
  return withJobLock(()=>{
    const folders=readJobFolders(),folder=folders.find(f=>f.id===folderId);
    if(!folder)throw Error('This job folder is unavailable. Choose a job on Home.');
    prepare?.(folder);
    folder.entries.push(entry);
    put('jobFolders',folders);
    return folder;
  });
}

// Older entries stored the displayed measurement labels and select-option text.
function jobInputLabel(field) {
  const label = field.labels?.[0]?.cloneNode(true);
  if (!label) return '';
  label.querySelectorAll('input, select').forEach(control => control.remove());
  const end = field.closest('fieldset')?.querySelector('legend')?.textContent;
  return (end ? end + ' · ' : '') + label.textContent.trim();
}

const formulaReopen = {
  scaleSpeedCard:()=>$('scaleSpeedForm').requestSubmit(),
  pipeFillCard:()=>pipeFill.calculate(),
  rollingCard:()=>offset(),
  fitCard:()=>pipeFitCalc()
};

function useJobEntry(entry, cardId, folder, homeJob, reopen = false) {
  const task = calculatorTasks.valid(entry.task) ? entry.task : null;
  const labels = new Map();
  const review = [];
  if (!task) {
    for (const line of entry.inputs.split('\n')) {
      const split = line.indexOf(': ');
      if (split < 0) { if (line) review.push(line); continue; }
      labels.set(line.slice(0, split), line.slice(split+2));
    }
  }
  const oldShaw = !task && cardId === 'offset45Card' && !labels.has('45° elbow series');
  const measuredTrim = !task && cardId === 'trimElbowCard' && !labels.has('Elbow type') &&
    [...labels.keys()].some(label => label.startsWith('Full 90° inside arc'));
  function readValue(field) {
    if (task) return task.values[field.id];
    if (oldShaw && field.id === 'offset45Series') return shaw45;
    if (measuredTrim && field.id === 'trimBasis') return 'measured';
    const label = jobInputLabel(field);
    const text = labels.get(label);
    if (text === undefined) return '';
    labels.delete(label);
    if (oldShaw && ['offset45A','offset45B'].includes(field.id) &&
        oldShawDefault($('offset45Size').value, $('offset45Unit').value, text)) {
      review.push(label);
      return '';
    }
    if (field.tagName !== 'SELECT') return text;
    const key = text === 'Weldbend STD 45° LR elbow' ? weldbend45 : text;
    const option = Array.from(field.options).find(option => option.textContent === text || option.value === key);
    if (option) return option.value;
    review.push(label + ': ' + text);
    return '';
  }
  const unavailable = calculatorTasks.restore(cardId, readValue, task?.jointOpen, folder.id, task?.rows, task?.takeoutBasis, homeJob);
  review.push(...unavailable, ...labels.keys());
  calculatorTasks.remember(cardId);
  const note = $(cardId).querySelector('.jobCopyNote');
  note.hidden = false;
  const card = $(cardId);
  card.querySelector('.savedFormulaResult')?.remove();
  if (reopen) {
    if (!review.length) formulaReopen[cardId]();
    const saved = document.createElement('details'), heading = document.createElement('summary'), output = document.createElement('pre');
    saved.className = 'savedFormulaResult';
    heading.textContent = 'Original saved result';
    output.textContent = entry.result;
    saved.append(heading,output);
    card.querySelector('.calcReadout').after(saved);
  }
  note.textContent = (reopen ? 'Saved in ' : 'Starting from ') + folder.name + (reopen && !review.length ? '. Save as a new copy to keep changes.' : '. Calculate to save a new copy.');
  if (review.length) note.textContent += ' Review saved inputs that could not be matched: ' + review.join(', ') + '.';
}

function renderJobFolders() {
  const container = $('jobFolders');
  const query = $('search').value.trim().toLowerCase();
  const expanded = new Set([...container.querySelectorAll('details[open]')].map(row => row.dataset.id));
  container.replaceChildren();
  const folders=readJobFolders();
  activeJob.render(folders);
  spoolCutList.render(folders);
  jobCodeGuide.render(folders);
  for (const folder of folders) {
    const matchFolder = folder.name.toLowerCase().includes(query);
    const entries = folder.entries.filter(entry => matchFolder ||
      Object.values(entry).join(' ').toLowerCase().includes(query));
    if (!matchFolder && !entries.length) continue;
    const row = document.createElement('details');
    row.dataset.id = folder.id;
    row.open = expanded.has(folder.id) || !!query;
    const heading = document.createElement('summary');
    heading.textContent = folder.name + ' (' + entries.length + ')';
    row.append(heading);
    for (const entry of [...entries].reverse()) {
      const item = document.createElement('div');
      item.className = 'card';
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const snapshot = document.createElement('p');
      snapshot.className = 'jobSnapshot';
      snapshot.textContent = [entry.date, entry.result, entry.inputs].join('\n\n');
      item.append(title, snapshot);
      const cardId = calculatorTasks.valid(entry.task) ? entry.task.card :
        calculatorTasks.cardIds.find(id => $(id).querySelector('h2').textContent === entry.title);
      if (entry.spool) {
        const open = document.createElement('button');
        open.type = 'button';
        open.textContent = 'Open spool cut list';
        open.onclick = () => spoolCutList.open(folder.id,entry.spool.id);
        item.append(open);
      } else if (entry.passLog) {
        const resume = document.createElement('button');
        resume.type = 'button';
        resume.textContent = 'Open pass log';
        resume.onclick = () => rotaryPassLog.open(folder.id,entry.passLog.id);
        item.append(resume);
      } else if (entry.codeGuide) {
        const open = document.createElement('button');
        open.type = 'button';
        open.textContent = 'Open boiler boundary review';
        open.onclick = () => jobCodeGuide.open(folder.id,entry.codeGuide);
        item.append(open);
      } else if (cardId) {
        const reuse = document.createElement('button');
        reuse.type = 'button';
        reuse.textContent = 'Use as starting point';
        reuse.onclick = () => useJobEntry(entry, cardId, folder);
        if (calculatorTasks.valid(entry.task) && Object.hasOwn(formulaReopen,cardId)) {
          const reopen = document.createElement('button');
          reopen.type = 'button';
          reopen.textContent = 'Open saved calculation';
          reopen.onclick = () => useJobEntry(entry,cardId,folder,undefined,true);
          item.append(reopen);
        }
        item.append(reuse);
      }
      row.append(item);
    }
    container.append(row);
  }
}

const jobFolderPicker = (() => {
  const dialog = $('jobDialog'), select = $('jobSelect'), name = $('jobName');
  let pending = null, status = null, onSaved = null;
  function chooseFolder() {
    const create = !select.value;
    $('jobNameLabel').hidden = !create;
    name.required = create;
    $('jobError').textContent = '';
  }
  function open(entry, feedback, sourceFolder, afterSave) {
    onSaved = afterSave;
    pending = entry;
    status = feedback;
    select.replaceChildren();
    if (entry) {
      for (const folder of readJobFolders()) select.add(new Option(folder.name, folder.id));
    }
    select.add(new Option('New job folder…', ''));
    if (sourceFolder) select.value = Array.from(select.options).some(option => option.value === sourceFolder) ? sourceFolder : '';
    else if(entry && activeJob.currentId())select.value=activeJob.currentId();
    else if (entry?.task?.card === 'headCard') select.value = '';
    $('jobSelectLabel').hidden = !entry;
    $('jobHeading').textContent = entry ? (sourceFolder ? 'Save new copy to job' : 'Save to job') : 'Create job folder';
    $('jobSubmit').textContent = entry ? 'Save' : 'Create';
    name.value = '';
    chooseFolder();
    dialog.showModal();
    (select.value ? select : name).focus();
  }
  select.onchange = chooseFolder;
  $('jobCancel').onclick = () => dialog.close();
  $('newJobFolder').onclick = () => open(null, null);
  $('jobForm').onsubmit = async event => {
    event.preventDefault();
    if ($('jobSubmit').disabled) return;
    $('jobSubmit').disabled = true;
    try {
      const selected = select.value, entered = name.value.trim(), entry = pending;
      const savedFolder = await withJobLock(() => {
        const folders = readJobFolders();
        let folder = folders.find(item => item.id === selected);
        if (!selected) {
          if (!entered) throw Error('Enter a job name.');
          if (folders.some(item => item.name.toLowerCase() === entered.toLowerCase())) throw Error('A folder with this name already exists.');
          folder = {id:crypto.randomUUID(), name:entered, entries:[]};
          folders.push(folder);
        }
        if (!folder) throw Error('This job folder has changed. Reopen the folder picker.');
        if (entry) folder.entries.push(entry);
        put('jobFolders', folders);
        return {id:folder.id, name:folder.name};
      });
      renderJobFolders();
      dialog.close();
      if (status) status.textContent = 'Saved to ' + savedFolder.name + '.';
      if (onSaved) onSaved(savedFolder);
    } catch (error) {
      $('jobError').textContent = error.message;
    } finally {
      $('jobSubmit').disabled = false;
    }
  };

  for (const [cardId, resultId] of [['scaleSpeedCard','scaleSpeedResult'], ['threadCard','threadResult'], ['rollingCard','offsetResult'], ['offset45Card','offset45Result'], ['offsetLayoutCard','offsetLayoutResult'], ['trimElbowCard','trimElbowResult'], ['miterCard','miterResult'], ['fitCard','fitResult'], ['pipeFillCard','fillResult'], ['hydVelocityCard','hvResult'], ['headCard','headResult'], ['weldSettingsCard','recResult']]) {
    const card = $(cardId), result = $(resultId);
    const weld = cardId === 'weldSettingsCard';
    const save = document.createElement('button'), message = document.createElement('span');
    const copyNote = document.createElement('p');
    copyNote.className = 'small jobCopyNote';
    copyNote.hidden = true;
    card.querySelector('summary').after(copyNote);
    save.type = 'button';
    save.textContent = 'Save to job';
    save.hidden = true;
    message.setAttribute('role','status');
    const anchor = weld ? card.querySelector('#recResult + .warn') : card.querySelector('.hydReadout') || result;
    anchor.after(save, message);
    function hasResult() {
      if (cardId === 'scaleSpeedCard') return result.dataset.calculated === 'true';
      if(cardId==='fitCard'&&$('fitEndMode').value==='ends'&&result.textContent.trim())return true;
      if (cardId === 'rollingCard') return result.dataset.calculated === 'true' && !!result.textContent.trim();
      if (weld) return !!result.textContent.trim() && !!$('industrialMaterial').value && !!$('industrialThickness').value;
      if (!weld && cardId !== 'hydVelocityCard') return !!result.querySelector('tbody tr');
      return /^\d/.test(result.textContent);
    }
    new MutationObserver(() => {
      save.hidden = !hasResult();
      save.textContent = cardId==='pipeFillCard' && pipeFill.worksheet() ? 'Save worksheet revision' :
        calculatorTasks.sourceFolder(cardId) ? 'Save as new copy' : 'Save to job';
      if(cardId==='headCard' && calculatorTasks.homeCircuitJob()){
        const folder=readJobFolders().find(f=>f.id===calculatorTasks.homeCircuitJob());
        save.textContent=folder?'Save to '+folder.name:'Job folder unavailable';
      }
      message.textContent = '';
    }).observe(result, {childList:true, subtree:true, characterData:true});
    save.onclick = async () => {
      if (!hasResult()) return;
      const inputs = [];
      for (const field of card.querySelectorAll('input, select')) {
        if (!field.value || field.closest('[hidden]') || field.closest('#fittingCompare') || field.id === 'mfgPairSelect') continue;
        const label = jobInputLabel(field);
        if (!label) continue;
        const value = field.selectedOptions?.[0]?.textContent || field.value;
        inputs.push(label + ': ' + value);
      }
      const notes = weld ? anchor.textContent : card.querySelector('#hvResultLabel')?.textContent;
      const resultText = weld ? [result.innerText, notes] : [notes, result.innerText];
      resultText.push(...fittingComparison.sources(cardId));
      const entry={title:card.querySelector('h2').textContent, date:new Date().toISOString(),
        inputs:inputs.join('\n'), result:resultText.filter(Boolean).join('\n'),
        task:calculatorTasks.capture(cardId)};
      const worksheet=cardId==='pipeFillCard' && pipeFill.worksheet();
      const destination=worksheet?.jobId || (cardId==='headCard' && calculatorTasks.homeCircuitJob());
      if(!destination){open(entry,message,calculatorTasks.sourceFolder(cardId));return;}
      if(save.disabled)return;
      save.disabled=true;
      try{
        const prepare=worksheet ? folder=>spoolWorksheet.prepareRevision(folder,entry,worksheet) : undefined;
        const folder=await appendToJob(destination,entry,prepare);
        if (cardId==='headCard') activeJob.finishCircuit(destination,entry.task);
        renderJobFolders();
        message.textContent=worksheet ? 'Saved revision '+entry.worksheetRevision+' to '+folder.name+'.' :
          'Saved to '+folder.name+'.';
      }catch(error){message.textContent=error.message;}
      finally{save.disabled=false;}
    };
  }
  $('search').addEventListener('input', renderJobFolders);
  window.addEventListener('storage', event => {
    if (event.key === 'jobFolders' || event.key === null) renderJobFolders();
  });
  renderJobFolders();
  return {open};
})();
