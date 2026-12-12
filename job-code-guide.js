// Job evidence is a draft review, not an automatic jurisdiction determination.
const jobCodeGuide = (() => {
  const form = $('jobCodeForm'), folder = $('jobCodeFolder'), saved = $('jobCodeSaved');
  const required = {
    scope:'Boiler tag and line or service',
    jurisdiction:'Jurisdiction and adoption reference',
    contract:'Contract editions',
    adopted:'Adopted or incorporated editions',
    reports:'Boiler and piping data reports',
    drawing:'Approved drawing and revision',
    limit:'Field tags and proposed limit'
  };
  const fields = [...Object.keys(required), 'conflicts'];
  let original = null;
  let folderId = '';

  function values() {
    return Object.fromEntries(fields.map(key => [key, form.elements[key].value.trim()]));
  }

  function valid(record) {
    return record?.kind === 'boiler-boundary-v1' && typeof record.id === 'string' &&
      !!record.id && fields.every(key => typeof record.evidence?.[key] === 'string');
  }

  function assess(evidence) {
    const missing = Object.entries(required).filter(([key]) => !evidence[key]).map(([,label]) => label);
    if (evidence.conflicts) missing.push('Resolve recorded conflicts or open questions');
    return {
      missing,
      status: missing.length ? 'Boundary unresolved' : 'Evidence entered · boundary pending responsible-party confirmation'
    };
  }

  function updateStatus() {
    const {missing,status} = assess(values());
    $('jobCodeStatus').textContent = status;
    $('jobCodeMissing').replaceChildren(...missing.map(label => {
      const item = document.createElement('li');
      item.textContent = label;
      return item;
    }));
  }

  function load(record = null) {
    original = record;
    for (const key of fields) form.elements[key].value = record?.evidence[key] || '';
    updateStatus();
  }

  function loadChoices(folders) {
    const entries = folders.find(item => item.id === folderId)?.entries || [];
    saved.replaceChildren(new Option('New boiler review',''), ...entries.filter(entry => entry.codeGuide)
      .map(entry => new Option(entry.title,entry.codeGuide.id)));
    saved.value = original?.id || '';
  }

  function render(folders) {
    const implicit = !folderId;
    if (implicit) folderId = activeJob.currentId();
    folder.replaceChildren(new Option('Choose a job folder',''), ...folders.map(item => new Option(item.name,item.id)));
    folder.value = folderId;
    $('jobCodeSave').disabled = !folder.value;
    loadChoices(folders);
  }

  function confirmSwitch() {
    const dirty = Object.entries(values()).some(([key,value]) => value !== (original?.evidence[key] || ''));
    return !dirty || confirm('Discard unsaved changes to this boiler review?');
  }

  folder.addEventListener('change', () => {
    if (!confirmSwitch()) { folder.value = folderId; return; }
    folderId = folder.value;
    load();
    render(readJobFolders());
    $('jobCodeFeedback').textContent = '';
  });
  saved.addEventListener('change', () => {
    if (!confirmSwitch()) { saved.value = original?.id || ''; return; }
    const selected = readJobFolders().find(item => item.id === folderId)
      ?.entries.find(entry => entry.codeGuide?.id === saved.value);
    load(selected?.codeGuide);
    $('jobCodeFeedback').textContent = '';
  });
  form.addEventListener('input',updateStatus);
  form.addEventListener('submit',async event => {
    event.preventDefault();
    const button = $('jobCodeSave'), feedback = $('jobCodeFeedback');
    if (button.disabled || !folderId) return;
    const destination = folderId, prior = original, evidence = values();
    if (!evidence.scope) {
      feedback.textContent = 'Enter a boiler tag and line or service before saving.';
      form.elements.scope.focus();
      return;
    }
    const {missing,status} = assess(evidence);
    const codeGuide = {kind:'boiler-boundary-v1',id:prior?.id || crypto.randomUUID(),evidence};
    const entry = {
      title:'Boiler boundary · ' + evidence.scope,
      date:new Date().toISOString(),
      inputs:[evidence.jurisdiction,evidence.contract,evidence.adopted,evidence.drawing].filter(Boolean).join('\n'),
      result:[status,...missing].join('\n'),
      codeGuide
    };
    button.disabled = true;
    try {
      const job = await withJobLock(() => {
        const folders = readJobFolders();
        const target = folders.find(item => item.id === destination);
        if (!target) throw Error('This job folder is no longer available.');
        if (prior) {
          const index = target.entries.findIndex(item => item.codeGuide?.id === prior.id);
          if (index < 0 || JSON.stringify(target.entries[index].codeGuide) !== JSON.stringify(prior))
            throw Error('This review changed elsewhere. Reopen it before saving.');
          target.entries[index] = entry;
        } else target.entries.push(entry);
        put('jobFolders',folders);
        return target;
      });
      if (folderId === destination && original === prior) original = codeGuide;
      renderJobFolders();
      feedback.textContent = 'Saved to ' + job.name + '.';
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = !folder.value;
    }
  });

  function open(jobId, record) {
    if (!confirmSwitch()) return;
    folderId = jobId;
    load(record);
    showFieldScreen('codes');
    const guide = $('jobCodeGuide');
    guide.open = true;
    guide.scrollIntoView({block:'start'});
  }

  updateStatus();
  return {render,open,valid};
})();
