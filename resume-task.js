function oldShawDefault(size, unit, value) {
  return size === '3/4' && Number(value) === (unit === 'mm' ? 11.1125 : 0.4375);
}

// The working draft and job copies share one ordered set of editable inputs.
const calculatorTasks = (() => {
  const key = 'tradesLastTaskV1';
  // Parent selectors precede the fields whose options, labels or units they control.
  const tools = {
    brayValveCard: ['brSeries', 'brNps', 'brMode', 'brIdentity', 'brEvidence', 'brOutputUnit', 'brALo', 'brAHi', 'brAUnit', 'brBLo', 'brBHi', 'brBUnit', 'brKLo', 'brKHi', 'brKUnit', 'brSpan', 'brSpanUnit', 'brBody', 'brBodyUnit', 'brEndA', 'brEndAUnit', 'brEndB', 'brEndBUnit', 'brDatums', 'brLineSpan', 'brLineSpanUnit', 'brLineK', 'brLineKUnit', 'brShift', 'brShiftUnit'],
    offsetCutCard: ['ocUnit','ocMode','ocFitting','ocNps','ocRise','ocRoll','ocRun','ocAngle','ocTakeA','ocTakeB','ocGapA','ocGapB','ocPrecision','ocSource'],
    threadCard: ['threadCatalog','threadNps','threadA','threadB','threadFaceA','threadFaceB','threadEngA','threadEngB','threadDistance'],
    rollingCard: ['rollUnit','angle','rollSeries','rollSize','rise','roll','rollSide','rollA','rollB','rollGap'],
    offset45Card: ['offset45Mode','offset45Unit','offset45Series','offset45Size','offset45Distance','offset45A','offset45B','offset45Gap'],
    offsetLayoutCard: ['layoutUnit','layoutRise','layoutRun','layoutSize','layoutBasis','layoutGap'],
    trimElbowCard: ['trimBasis','trimSize','trimUnit','trimInside','trimOutside','trimAngle'],
    miterCard: ['miterUnit','miterOD','miterTurn','miterPieces','miterRadius','miterDivisions'],
    pipeFillCard: ['fillUnits','fillMode','fillBasis','fillId','fillOd','fillWall','fillLength','fillCapacity',
      'fillMaterial','fillDensity','fillSpoolCuts'],
    fitCard: ['fitUnits','fitNps','fitA','fitB','fitAdjustmentA','fitDepthA','fitTA',
      'fitAdjustmentB','fitDepthB','fitTB','fitDistance','fitGap'],
    weldSettingsCard: ['industrialMachine','industrialProcess','industrialMaterial','industrialThickness',
      'industrialSource','indWire','indGas','indPol','indCTWD','indPos','recJoint','recLeg','recEff'],
    scaleSpeedCard: ['scaleUnit','scaleMode','scalePlate','scalePath','scaleSpeed','scaleDistance','scaleSeconds'],
    wrapLayoutCard: ['wrapCirc','wrapDatum','wrapMode','wrapSweep','wrapDirection','wrapVerified'],
  };
  const optional={fitCard:cutEnds.fields};
  const defaults={fitEndMode:'total',fitTapeStep:'16'};
  let restoring = false;
  const sourceFolders = new Map();

  function valid(task) {
    return task && Object.hasOwn(tools, task.card) && task.values &&
      tools[task.card].every(id => typeof task.values[id] === 'string') &&
      (optional[task.card]||[]).every(id=>task.values[id]===undefined||typeof task.values[id]==='string');
  }

  function capture(card) {
    const values = Object.fromEntries([...tools[card],...(optional[card]||[])].map(id => [id, $(id).value]));
    const task = {card, values};
    const bases = fittingComparison.capture(card);
    if (bases) task.takeoutBasis = bases;
    if (card === 'weldSettingsCard') task.jointOpen = $('recJoint').closest('details').open;
    return task;
  }

  function read() {
    try {
      const draft = JSON.parse(localStorage.getItem(key));
      if (draft?.card === 'offset45Card' && draft.values && !Object.hasOwn(draft.values, 'offset45Series')) {
        const v = draft.values;
        v.offset45Series = shaw45;
        for (const id of ['offset45A','offset45B']) {
          if (oldShawDefault(v.offset45Size, v.offset45Unit, v[id])) v[id] = '';
        }
      }
      if (draft?.card === 'trimElbowCard' && draft.values && !Object.hasOwn(draft.values, 'trimBasis')) {
        // The original trim calculator stored only measured arcs.
        draft.values.trimBasis = 'measured';
        draft.values.trimSize = '';
      }
      if (valid(draft) &&
          (draft.card !== 'weldSettingsCard' || $('fieldRemember').checked)) return draft;
    } catch { /* Older or inaccessible drafts leave Home usable. */ }
    return null;
  }

  function show(draft) {
    $('resumePanel').hidden = !draft;
    $('resumeLabel').textContent = draft ? $(draft.card).querySelector('h2').textContent : '';
  }

  function remember(card) {
    if (restoring || (card === 'weldSettingsCard' && !$('fieldRemember').checked)) return;
    const draft = capture(card);
    if (sourceFolders.has(card)) draft.sourceFolder = sourceFolders.get(card);
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      show(draft);
    } catch {
      $('fieldStatus').textContent = 'Unable to save the current task on this device.';
    }
  }

  for (const [card, ids] of Object.entries(tools)) {
    function onEdit(event) {
      if (ids.includes(event.target.id)) remember(card);
    }
    $(card).addEventListener('input', onEdit);
    $(card).addEventListener('change', onEdit);
    $(card).addEventListener('click', event => {
      if (event.target.closest('.calcAction, [data-resume-preset]')) remember(card);
    });
  }

  function restore(cardId, valueFor, jointOpen, folderId, takeoutBasis) {
    const card = $(cardId);
    if (['pipeFillCard','offsetCutCard','brayValveCard'].includes(cardId) && $('formulaSearch').value) {
      $('formulaSearch').value = '';
      filterFormulaCards();
    }
    showFieldScreen(card.closest('section').id);
    card.open = true;
    if (folderId) sourceFolders.set(cardId, folderId);
    else sourceFolders.delete(cardId);
    const unavailable = [];
    restoring = true;
    try {
      for (const id of [...tools[cardId],...(optional[cardId]||[])]) {
        const field = $(id);
        const value = valueFor(field) ?? defaults[id] ?? '';
        if (field.readOnly) continue; // Recalculate derived takeoffs from their inputs.
        field.value = value;
        if (value && (field.value !== value || field.selectedOptions?.[0]?.disabled)) {
          unavailable.push(value);
          field.value = '';
        }
        field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
      }
      fittingComparison.restore(cardId, takeoutBasis);
      if (cardId === 'weldSettingsCard') $('recJoint').closest('details').open = jointOpen ?? Boolean($('recJoint').value);
      card.querySelector('.calcReadout').replaceChildren();
      const heading = card.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
      card.scrollIntoView({block:'start'});
    } finally {
      restoring = false;
    }
    return unavailable;
  }

  $('resumeTask').onclick = () => {
    const draft = read();
    if (!draft) { show(null); return; }
    restore(draft.card, field => draft.values[field.id], draft.jointOpen, draft.sourceFolder, draft.takeoutBasis);
  };

  function clear() {
    try { localStorage.removeItem(key); } catch { /* Storage can be disabled. */ }
    show(null);
  }
  function honorWeldPreference() {
    if ($('fieldRemember').checked) return;
    try {
      if (JSON.parse(localStorage.getItem(key))?.card === 'weldSettingsCard') clear();
    } catch { show(null); }
  }
  $('forgetTask').onclick = clear;
  $('fieldRemember').addEventListener('change', honorWeldPreference);
  $('fieldClear').addEventListener('click', honorWeldPreference);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) show(read());
  });
  honorWeldPreference();
  show(read());
  return {cardIds:Object.keys(tools), capture, valid, restore, remember,
    sourceFolder:card => sourceFolders.get(card)};
})();

