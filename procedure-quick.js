// The existing pass editor and WPS record remain the source of truth.
const procedureQuick = (() => {
  const stages = ['Root', 'Hot', 'Fill', 'Cap'];
  const setupFields = [...pgJoint.map(([,key])=>key), ...pgReviewFields.map(([key])=>key), 'method','number','pqr'];
  const setupDefaults = Object.fromEntries(setupFields.map(key=>[key,$('pg_' + key).value]));
  let joint = null;

  function openPass(stage) {
    $('pg_pass').value = stage;
    pgSwitch();
    $('pgp_process').focus();
    $('pgp_process').scrollIntoView({block:'center'});
  }

  function renderPasses() {
    pgStore();
    for (const stage of stages) {
      const pass = pgData[stage];
      const button = $('pg_stage_' + stage);
      const missing = pass?.process
        ? [['wire','filler'], ['pol','polarity'], ['amps','amps'], ['travel','travel'], ['basis','source']]
          .filter(([key]) => !pass[key]).map(([,label]) => label)
        : [];
      button.textContent = stage + (pass?.process ? ' · ' + pass.process : ' · Set up');
      button.setAttribute('aria-pressed', String(pgActive === stage));
      $('pg_stageStatus_' + stage).textContent = pass?.process
        ? (missing.length ? 'Check: ' + missing.join(', ') : 'Pass inputs recorded') : '';
      $('pg_stageBasis_' + stage).textContent = pass?.basis || '';
    }
  }

  function setJoint(value) {
    joint = value && typeof value.key === 'string' && typeof value.label === 'string' ? value : null;
    $('pg_jointContext').textContent = joint?.label || '';
  }

  function jointKey(folderId, link) {
    return JSON.stringify([folderId,link.spoolId,link.pieceId,link.number,link.end]);
  }

  function linkedDraft(folderId, link) {
    const key = jointKey(folderId,link);
    return get('procedures').filter(record => record.format === 'wps-v1' && record.joint?.key === key).at(-1);
  }

  function openJoint(folderId, link) {
    const folder = readJobFolders().find(item => item.id === folderId);
    const source = spoolCutList.procedureContext(folder,link);
    const saved = linkedDraft(folderId,link);
    pgStore();
    const hasEdits = setupFields.some(key => $('pg_' + key).value !== setupDefaults[key]) ||
      stages.some(stage => pgKeys.some(key => pgData[stage]?.[key]));
    if (joint?.key === jointKey(folderId,link)) { showFieldScreen('procedures'); return; }
    if (hasEdits && !confirm('Open a draft for this joint? Save the current draft first to keep its changes.')) return;
    if (saved) { pgOpenRecord(saved); return; }
    for (const key of Object.keys(pgData)) delete pgData[key];
    for (const key of setupFields) $('pg_' + key).value = setupDefaults[key];
    pgOpenedNumber = '';
    $('pg_revision').value = '0';
    $('pg_pass').value = pgActive = 'Root';
    $('pg_output').replaceChildren();
    pgSet($('pg_sch'),source.schedule);
    const sizeIndex = pipeSizes.indexOf(source.nps);
    const wall = sizeIndex < 0 ? undefined : pipeWalls[source.schedule]?.[sizeIndex];
    if (wall > 0) pgSet($('pg_thick'),wall + ' in');
    const label = [source.label, source.nps && 'NPS ' + source.nps, source.schedule && 'Sch ' + source.schedule,
      source.plannedGap && 'Spool calculator gap ' + source.plannedGap, source.allowanceNote].filter(Boolean).join(' · ');
    setJoint({key:jointKey(folderId,link),label});
    pgLoad();
    renderPasses();
    showFieldScreen('procedures');
    $('pg_mat').focus();
  }

  for (const stage of stages) $('pg_stage_' + stage).onclick = () => openPass(stage);
  $('pg_quickNext').onclick = () => openPass(pgActive);
  $('procedures').addEventListener('change',renderPasses);
  $('procedures').addEventListener('click',event => {
    if (event.target.closest('button')) queueMicrotask(renderPasses);
  });
  renderPasses();
  return {renderPasses,setJoint,openJoint,linkedDraft,get joint(){return joint;}};
})();
