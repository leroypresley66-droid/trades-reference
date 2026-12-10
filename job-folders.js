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
    for (const entry of folder.entries) {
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

function renderJobFolders() {
  const container = $('jobFolders');
  const query = $('search').value.trim().toLowerCase();
  const expanded = new Set([...container.querySelectorAll('details[open]')].map(row => row.dataset.id));
  container.replaceChildren();
  for (const folder of readJobFolders()) {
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
      row.append(item);
    }
    container.append(row);
  }
}

(() => {
  const dialog = $('jobDialog'), select = $('jobSelect'), name = $('jobName');
  let pending = null, status = null;
  function chooseFolder() {
    const create = !select.value;
    $('jobNameLabel').hidden = !create;
    name.required = create;
    $('jobError').textContent = '';
  }
  function open(entry, feedback) {
    pending = entry;
    status = feedback;
    select.replaceChildren();
    if (entry) {
      for (const folder of readJobFolders()) select.add(new Option(folder.name, folder.id));
    }
    select.add(new Option('New job folder…', ''));
    $('jobSelectLabel').hidden = !entry;
    $('jobHeading').textContent = entry ? 'Save to job' : 'Create job folder';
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
      const savedName = await withJobLock(() => {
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
        return folder.name;
      });
      renderJobFolders();
      dialog.close();
      if (status) status.textContent = 'Saved to ' + savedName + '.';
    } catch (error) {
      $('jobError').textContent = error.message;
    } finally {
      $('jobSubmit').disabled = false;
    }
  };

  for (const [cardId, resultId] of [['rollingCard','offsetResult'], ['offset45Card','offset45Result'], ['offsetLayoutCard','offsetLayoutResult'], ['trimElbowCard','trimElbowResult'], ['miterCard','miterResult'], ['fitCard','fitResult'], ['hydVelocityCard','hvResult'], ['weldSettingsCard','recResult']]) {
    const card = $(cardId), result = $(resultId);
    const weld = cardId === 'weldSettingsCard';
    const save = document.createElement('button'), message = document.createElement('span');
    save.type = 'button';
    save.textContent = 'Save to job';
    save.hidden = true;
    message.setAttribute('role','status');
    const anchor = weld ? card.querySelector('#recResult + .warn') : card.querySelector('.hydReadout') || result;
    anchor.after(save, message);
    function hasResult() {
      if (weld) return !!result.textContent.trim() && !!$('industrialMaterial').value && !!$('industrialThickness').value;
      if (!weld && cardId !== 'hydVelocityCard') return !!result.querySelector('tbody tr');
      return /^\d/.test(result.textContent);
    }
    new MutationObserver(() => {
      save.hidden = !hasResult();
      message.textContent = '';
    }).observe(result, {childList:true, subtree:true, characterData:true});
    save.onclick = () => {
      if (!hasResult()) return;
      const inputs = [];
      for (const field of card.querySelectorAll('input, select')) {
        if (!field.value || field.closest('[hidden]') || field.id === 'mfgPairSelect') continue;
        const label = field.labels?.[0]?.cloneNode(true);
        if (!label) continue;
        label.querySelectorAll('input, select').forEach(control => control.remove());
        const end = field.closest('fieldset')?.querySelector('legend')?.textContent;
        const value = field.selectedOptions?.[0]?.textContent || field.value;
        inputs.push((end ? end + ' · ' : '') + label.textContent.trim() + ': ' + value);
      }
      const notes = weld ? anchor.textContent : card.querySelector('#hvResultLabel')?.textContent;
      const resultText = weld ? [result.innerText, notes] : [notes, result.innerText];
      open({title:card.querySelector('h2').textContent, date:new Date().toISOString(),
        inputs:inputs.join('\n'), result:resultText.filter(Boolean).join('\n')}, message);
    };
  }
  $('search').addEventListener('input', renderJobFolders);
  window.addEventListener('storage', event => {
    if (event.key === 'jobFolders' || event.key === null) renderJobFolders();
  });
  renderJobFolders();
})();
