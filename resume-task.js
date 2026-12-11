// A device-local working draft is independent of job snapshots and exported records.
(() => {
  const key = 'tradesLastTaskV1';
  // Parent selectors precede the fields whose options, labels or units they control.
  const tools = {
    rollingCard: ['rollUnit','angle','rollSeries','rollSize','rise','roll','rollSide','rollA','rollB','rollGap'],
    offset45Card: ['offset45Mode','offset45Unit','offset45Series','offset45Size','offset45Distance','offset45A','offset45B','offset45Gap'],
    offsetLayoutCard: ['layoutUnit','layoutRise','layoutRun','layoutSize','layoutBasis','layoutGap'],
    trimElbowCard: ['trimBasis','trimSize','trimUnit','trimInside','trimOutside','trimAngle'],
    miterCard: ['miterUnit','miterOD','miterTurn','miterPieces','miterRadius','miterDivisions'],
    fitCard: ['fitUnits','fitNps','fitA','fitB','fitAdjustmentA','fitDepthA','fitTA',
      'fitAdjustmentB','fitDepthB','fitTB','fitDistance','fitGap'],
    weldSettingsCard: ['industrialMachine','industrialProcess','industrialMaterial','industrialThickness',
      'industrialSource','indWire','indGas','indPol','indCTWD','indPos','recJoint','recLeg','recEff'],
    hydVelocityCard: ['hvUnits','hvMode','hvId','hvValue']
  };
  let restoring = false;

  function read() {
    try {
      const draft = JSON.parse(localStorage.getItem(key));
      if (draft?.card === 'offset45Card' && draft.values && !Object.hasOwn(draft.values, 'offset45Series')) {
        const v = draft.values;
        v.offset45Series = shaw45;
        if (v.offset45Size === '3/4') {
          for (const id of ['offset45A','offset45B']) {
            if (+v[id] === (v.offset45Unit === 'mm' ? 11.1125 : 0.4375)) v[id] = '';
          }
        }
      }
      if (draft?.card === 'trimElbowCard' && draft.values && !Object.hasOwn(draft.values, 'trimBasis')) {
        // The original trim calculator stored only measured arcs.
        draft.values.trimBasis = 'measured';
        draft.values.trimSize = '';
      }
      if (draft && Object.hasOwn(tools, draft.card) && draft.values &&
          tools[draft.card].every(id => typeof draft.values[id] === 'string') &&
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
    const values = Object.fromEntries(tools[card].map(id => [id, $(id).value]));
    const draft = {card, values};
    if (card === 'weldSettingsCard') draft.jointOpen = $('recJoint').closest('details').open;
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

  $('resumeTask').onclick = () => {
    const draft = read();
    if (!draft) { show(null); return; }
    const card = $(draft.card);
    showFieldScreen(card.closest('section').id);
    card.open = true;
    restoring = true;
    try {
      for (const id of tools[draft.card]) {
        const field = $(id);
        if (field.readOnly) continue; // Fitting takeoffs derived from makeup or clearance.
        field.value = draft.values[id];
        field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
      }
      if (draft.card === 'weldSettingsCard') $('recJoint').closest('details').open = draft.jointOpen === true;
      card.querySelector('.calcReadout').replaceChildren();
      const heading = card.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
      card.scrollIntoView({block:'start'});
    } finally {
      restoring = false;
    }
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
})();
