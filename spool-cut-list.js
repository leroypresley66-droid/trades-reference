// Each spool belongs to one job. Pieces keep the calculator inputs that produced their cut.
const spoolCutList = (() => {
  const cards = {
    threadCard: {size:'threadNps',result:'threadResult'},
    offsetLayoutCard: {size:'layoutSize',result:'offsetLayoutResult',unit:'layoutUnit'},
    rollingCard: {size:'rollSize',result:'offsetResult', unit:'rollUnit', ends:['rollA','rollB'], types:['rollSeries','rollSeries']},
    offset45Card: {size:'offset45Size',result:'offset45Result', unit:'offset45Unit', ends:['offset45A','offset45B'], types:['offset45Series','offset45Series']},
    fitCard: {size:'fitNps',result:'fitResult', unit:'fitUnits', ends:['fitTA','fitTB'], types:['fitA','fitB']}
  };
  const states = ['Planned','Cut','Fit checked'];
  const dialog = $('spoolDialog'), list = $('spoolList'), picker = $('pieceSpool');
  const entries = folder => folder?.entries.filter(entry => entry.spool) || [];
  let displayedJob = '', pending = null, duplicate = null;
  const selectedNumbers = new Map();
  const nonempty = value => typeof value === 'string' && !!value.trim();
  // Older lists used one status for the whole mark. Store only exceptions to that baseline.
  function stateOf(piece,number) {
    return piece.unitStates?.[number] ?? piece.state;
  }
  function validUnitStates(piece) {
    const map = piece.unitStates;
    return map === undefined || (map !== null && typeof map === 'object' && !Array.isArray(map) &&
      Object.entries(map).every(([key,state]) => {
        const n = Number(key);
        return Number.isSafeInteger(n) && String(n) === key && n >= 1 && n <= piece.qty && states.includes(state);
      }));
  }
  function firstNumber(piece,state,skip = new Set()) {
    if (piece.state === state) {
      for (let n=1; n<=piece.qty; n++) {
        if (stateOf(piece,n) === state && !skip.has(n)) return n;
      }
    } else {
      let first;
      for (const key of Object.keys(piece.unitStates || {})) {
        const n = Number(key);
        if (stateOf(piece,n) === state && !skip.has(n) && (!first || n < first)) first = n;
      }
      return first;
    }
  }
  function progress(piece) {
    if (piece.qty === 1) return stateOf(piece,1);
    const counts = {'Planned':0,'Cut':0,'Fit checked':0};
    counts[piece.state] = piece.qty;
    for (const state of Object.values(piece.unitStates || {})) {
      counts[piece.state]--;
      counts[state]++;
    }
    return (piece.qty-counts.Planned)+' of '+piece.qty+' cut · '+counts['Fit checked']+' of '+piece.qty+' fit checked';
  }
  function unitName(piece,number) {
    return piece.mark + (piece.qty > 1 ? ' #'+number : '');
  }
  function valid(spool) {
    if (!nonempty(spool?.id) || !nonempty(spool.name) || !Array.isArray(spool.pieces) || !spool.pieces.length) return false;
    const ids = new Set(), marks = new Set();
    return spool.pieces.every(p => {
      if (!p || !nonempty(p.id) || ids.has(p.id) || !nonempty(p.mark) || marks.has(p.mark.toLowerCase()) ||
          !Number.isSafeInteger(p.qty) || p.qty < 1 || !Number.isFinite(p.length) || p.length <= 0 ||
          !['in','mm'].includes(p.unit) || !states.includes(p.state) || !validUnitStates(p) || (p.schedule !== undefined && typeof p.schedule !== 'string') || !Object.hasOwn(cards,p.task?.card) ||
          !calculatorTasks.valid(p.task) || ![p.ends,p.orientation,p.note,p.inputs].every(v => typeof v === 'string')) return false;
      ids.add(p.id); marks.add(p.mark.toLowerCase());
      return true;
    });
  }
  function cut(p) {
    return p.unit === 'in' ? ordinateFraction(p.length) + ' in (' + p.length.toFixed(3) + ' in)' : fitDisplay(p.length) + ' mm';
  }
  function textElement(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function pieceLine(p) {
    return p.mark + ' · Qty ' + p.qty + ' · ' + cut(p) + ' · ' + progress(p);
  }
  function nextMark(spool) {
    const used = new Set(spool?.pieces.map(p => p.mark.toLowerCase()));
    let n = 1;
    while (used.has('piece ' + n)) n++;
    return 'Piece ' + n;
  }
  async function update(folderId, change) {
    await withJobLock(() => {
      const folders = readJobFolders(), folder = folders.find(f => f.id === folderId);
      if (!folder) throw Error('Job folder unavailable. Reopen the list.');
      const entry = change(folder);
      entry.result = entry.spool.pieces.map(pieceLine).join('\n');
      entry.date = new Date().toISOString();
      validateJobFolders(folders);
      put('jobFolders',folders);
    });
    renderJobFolders();
  }
  function getEntry(folder,id) {
    const entry = entries(folder).find(e => e.spool.id === id);
    if (!entry) throw Error('Spool unavailable. Reopen the list.');
    return entry;
  }
  function setStatus(folderId,spoolId,pieceId,number,value,expected) {
    return update(folderId,folder=>{
      const entry = getEntry(folder,spoolId);
      const piece = entry.spool.pieces.find(p=>p.id === pieceId);
      if (!piece || number > piece.qty) throw Error('Piece unavailable. Reopen the list.');
      if (expected && stateOf(piece,number) !== expected) throw Error('Piece status changed. Check the updated cut sheet.');
      if (piece.qty === 1) {
        piece.state = value;
        delete piece.unitStates;
      } else {
        piece.unitStates ??= {};
        if (value === piece.state) delete piece.unitStates[number];
        else piece.unitStates[number] = value;
      }
      return entry;
    });
  }
  // Render long quantity lists in batches, including legacy marks with a shared status.
  function* sawPieces(spool,remaining) {
    for (const piece of spool.pieces) {
      if (remaining && piece.state !== 'Planned') {
        const planned = Object.entries(piece.unitStates || {}).filter(([,s])=>s === 'Planned');
        for (const number of planned.map(([n])=>Number(n)).sort((a,b)=>a-b)) yield {piece,number};
      } else {
        for (let number=1; number<=piece.qty; number++) {
          if (!remaining || stateOf(piece,number) === 'Planned') yield {piece,number};
        }
      }
    }
  }
  const sheet = $('sawSheet'), filter = $('sawFilter'), sawRows = $('sawRows');
  let sheetJob, sheetSpool, visibleRows = 40;
  function configureSheet(folder,spool) {
    if (sheetJob !== folder?.id || sheetSpool !== spool?.id) {
      visibleRows = 40;
      filter.value = 'remaining';
      $('sawStatus').textContent = '';
    }
    sheetJob = folder?.id; sheetSpool = spool?.id;
    sheet.hidden = !spool;
    sawRows.replaceChildren();
    if (!spool) { sheet.open = false; return; }
    function draw() {
      sawRows.replaceChildren();
      if (!sheet.open) return;
      $('sawHeading').textContent = folder.name+' · '+spool.name;
      const units = sawPieces(spool,filter.value === 'remaining');
      for (let i=0; i<visibleRows; i++) {
        const next = units.next();
        if (next.done) break;
        const {piece,number} = next.value, name = unitName(piece,number);
        const state = stateOf(piece,number);
        const row = textElement('div','');
        row.className = 'sawRow';
        const length = textElement('p',cut(piece)); length.className = 'sawLength';
        const size = piece.task.values[cards[piece.task.card].size];
        row.append(textElement('strong',name),length);
        const stock = [size && 'NPS '+size, piece.schedule && 'Schedule '+piece.schedule].filter(Boolean).join(' · ');
        for (const line of [stock,piece.ends,piece.orientation,piece.note,state]) {
          if (line) row.append(textElement('p',line));
        }
        if (state === 'Planned') {
          const mark = textElement('button','Mark cut');
          mark.type = 'button'; mark.setAttribute('aria-label','Mark '+name+' cut');
          mark.onclick = async () => {
            mark.disabled = true;
            try {
              await setStatus(folder.id,spool.id,piece.id,number,'Cut','Planned');
              if (sheetJob === folder.id && sheetSpool === spool.id) {
                $('sawStatus').textContent = name+' marked cut.';
                (sawRows.querySelector('button') || filter).focus({preventScroll:true});
              }
            } catch (error) { renderJobFolders(); $('sawStatus').textContent = error.message; }
          };
          row.append(mark);
        }
        sawRows.append(row);
      }
      $('sawMore').hidden = units.next().done;
      if (!sawRows.childElementCount) sawRows.textContent = 'No remaining cuts on this spool.';
    }
    sheet.ontoggle = draw;
    filter.onchange = () => { visibleRows = 40; $('sawStatus').textContent = ''; draw(); };
    $('sawMore').onclick = () => { visibleRows += 40; draw(); };
    draw();
  }
  function nextWork(folder,spool) {
    const work = {};
    const logsByPiece = new Map();
    for (const {passLog} of folder.entries) {
      if (passLog?.joint?.spoolId !== spool.id) continue;
      const id = passLog.joint.pieceId;
      if (!logsByPiece.has(id)) logsByPiece.set(id,[]);
      logsByPiece.get(id).push(passLog);
    }
    for (const piece of spool.pieces) {
      for (const [key,state] of [['cut','Planned'],['fit','Cut']]) {
        if (work[key]) continue;
        const number = firstNumber(piece,state);
        if (number) work[key] = {piece,number};
      }
      if (work.started) continue;
      const ends = ['A','B'].filter(end=>weldable(piece,end));
      if (!ends.length) continue;
      const done = new Map();
      for (const log of logsByPiece.get(piece.id) || []) {
        const {number,end} = log.joint;
        if (number > piece.qty || stateOf(piece,number) !== 'Fit checked' || !ends.includes(end)) continue;
        if (!log.complete) {
          work.started = {piece,number,end};
          break;
        }
        if (!done.has(number)) done.set(number,new Set());
        done.get(number).add(end);
      }
      if (work.started || work.joint) continue;
      const finished = new Set([...done].filter(([,set])=>set.size === ends.length).map(([n])=>n));
      const number = firstNumber(piece,'Fit checked',finished);
      if (number) work.joint = {piece,number,end:ends.find(end=>!done.get(number)?.has(end))};
    }
    work.joint = work.started || work.joint;
    return work;
  }
  function render(folders) {
    const folder = folders.find(f => f.id === activeJob.currentId());
    const sameJob = displayedJob === folder?.id;
    const saved = entries(folder);
    const recent = saved.reduce((last,e) => !last || e.date >= last.date ? e : last,null);
    const remembered = folder && localStorage.getItem('tradesLastSpool:' + folder.id);
    const selected = saved.some(e => e.spool.id === remembered) ? remembered : recent?.spool.id;
    if (!sameJob) { selectedNumbers.clear(); duplicate = null; $('spoolStatus').textContent = ''; }
    displayedJob = folder?.id || '';
    $('spoolJob').textContent = folder ? 'Job · ' + folder.name : 'Choose an active job on Home.';
    list.replaceChildren(...saved.map(e => new Option(e.spool.name,e.spool.id)));
    if (selected) list.value = selected;
    $('spoolListLabel').hidden = !saved.length;
    const pieces = $('spoolPieces');
    pieces.replaceChildren();
    $('homeSpool').hidden = !saved.length;
    const spool = saved.length ? getEntry(folder,list.value).spool : null;
    configureSheet(folder,spool);
    if (!saved.length) {
      if (folder) pieces.textContent = 'Calculate a cut length, then choose Add to spool cut list.';
      return;
    }
    $('homeCutSheet').onclick = () => {
      open(folder.id,spool.id);
      filter.value = 'remaining';
      filter.onchange();
      sheet.open = true;
      sheet.querySelector('summary').focus();
      sheet.scrollIntoView({block:'start'});
    };
    const work = nextWork(folder,spool);
    const next = work.cut || work.fit || work.joint;
    function focusPiece(target) {
      if (target) selectedNumbers.set(target.piece.id,target.number);
      open(folder.id,spool.id);
      if (target) Array.from(pieces.children).find(el=>el.dataset.piece === target.piece.id)?.focus();
    }
    $('homeSpoolNext').textContent = spool.name + (work.cut ? ' · Next cut · '+unitName(work.cut.piece,work.cut.number)+' · '+cut(work.cut.piece) :
      next ? '' : ' · No open cuts, fit-ups or joints');
    $('homeResumeSpool').onclick = () => focusPiece(next);
    const fit = $('homeSpoolFit'), joint = $('homeSpoolJoint');
    fit.hidden = !work.fit;
    if (work.fit) {
      fit.textContent = 'Next fit-up · '+unitName(work.fit.piece,work.fit.number);
      fit.onclick = () => focusPiece(work.fit);
    }
    joint.hidden = !work.joint;
    if (work.joint) {
      const {piece,number,end} = work.joint;
      joint.textContent = (work.started ? 'Continue joint · ' : 'Start joint · ')+unitName(piece,number)+' · End '+end;
      joint.onclick = () => rotaryPassLog.openJoint(folder.id,{spoolId:spool.id,pieceId:piece.id,number,end});
    }
    for (const piece of spool.pieces) {
      const row = document.createElement('div');
      row.className = 'card';
      row.dataset.piece = piece.id;
      row.tabIndex = -1;
      row.append(textElement('strong',piece.mark + ' · Qty ' + piece.qty + ' · ' + cut(piece)),
        textElement('p',[piece.ends,piece.orientation,piece.note].filter(Boolean).join(' · ')));
      const detail = document.createElement('details');
      detail.append(textElement('summary','Measurements and takeouts'),textElement('pre',piece.inputs));
      row.append(detail);
      const unit = document.createElement('input');
      unit.type = 'number'; unit.min = '1'; unit.max = piece.qty; unit.step = '1';
      unit.value = selectedNumbers.get(piece.id) || '1';
      if (piece.qty > 1) {
        row.append(textElement('p',progress(piece)));
        const numberLabel = textElement('label','Piece number (1–'+piece.qty+')');
        numberLabel.append(unit); row.append(numberLabel);
      }
      const controls = document.createElement('div');
      function showUnit() {
        controls.replaceChildren();
        const number = unit.valueAsNumber;
        if (!Number.isSafeInteger(number) || number < 1 || number > piece.qty) {
          controls.textContent = 'Choose a piece number from 1 to '+piece.qty+'.';
          return;
        }
        selectedNumbers.set(piece.id,number);
        const label = textElement('label','Status for '+unitName(piece,number));
        const state = document.createElement('select');
        state.replaceChildren(...states.map(s=>new Option(s,s)));
        state.value = stateOf(piece,number);
        label.append(state); controls.append(label);
        state.onchange = async () => {
          const value = state.value;
          state.disabled = true;
          try {
            await setStatus(folder.id,spool.id,piece.id,number,value);
          } catch (error) { state.value = stateOf(piece,number); $('spoolStatus').textContent = error.message; }
          finally { state.disabled = false; }
        };
        if (state.value !== 'Fit checked') return;
        for (const end of ['A','B'].filter(end=>weldable(piece,end))) {
          const log = textElement('button','Weld log · End '+end);
          log.type = 'button';
          log.onclick = () => rotaryPassLog.openJoint(folder.id,{spoolId:spool.id,pieceId:piece.id,number,end});
          controls.append(log);
        }
      }
      unit.oninput = showUnit;
      showUnit();
      const copy = textElement('button','Duplicate piece');
      copy.type = 'button';
      copy.onclick = () => {
        useJobEntry({task:piece.task,inputs:piece.inputs},piece.task.card,folder);
        duplicate = {folderId:folder.id,spoolId:spool.id,piece};
        $(piece.task.card).querySelector('.jobCopyNote').textContent =
          'Copying ' + piece.mark + ' from ' + spool.name + '. Adjust dimensions, calculate, then add the new piece.';
      };
      row.append(controls,copy);
      pieces.append(row);
    }
  }
  function weldable(piece,end) {
    return piece.task.card !== 'threadCard' && !(piece.task.card === 'fitCard' && isThreadedFit(piece.task.values['fit'+end]));
  }
  function jointInfo(folder,link) {
    const spool = getEntry(folder,link.spoolId).spool;
    const p = spool.pieces.find(p => p.id === link.pieceId);
    if (!p || stateOf(p,link.number) !== 'Fit checked' || !['A','B'].includes(link.end) || !weldable(p,link.end) || !Number.isSafeInteger(link.number) || link.number < 1 || link.number > p.qty)
      throw Error('Check the fit and piece number on the spool before starting this joint.');
    return spool.name + ' · ' + p.mark + (p.qty > 1 ? ' #' + link.number : '') + ' · End ' + link.end;
  }
  function open(folderId,spoolId) {
    localStorage.setItem('tradesLastSpool:' + folderId,spoolId);
    activeJob.choose(folderId);
    showFieldScreen('pipe');
    $('spoolPanel').open = true;
    $('spoolPanel').scrollIntoView({block:'start'});
  }
  list.onchange = () => {
    localStorage.setItem('tradesLastSpool:' + displayedJob,list.value);
    render(readJobFolders());
  };
  window.addEventListener('storage',event => {
    if (event.key === 'tradesLastSpool:' + displayedJob) render(readJobFolders());
  });
  function selection() {
    const folder = readJobFolders().find(f => f.id === pending.folderId);
    const entry = entries(folder).find(e => e.spool.id === picker.value);
    $('newSpoolLabel').hidden = !!picker.value;
    $('newSpoolName').required = !picker.value;
    $('pieceMark').value = nextMark(entry?.spool);
    $('pieceError').textContent = '';
  }
  picker.onchange = selection;
  for (const [cardId, spec] of Object.entries(cards)) {
    const out = $(spec.result), add = textElement('button','Add to spool cut list');
    const feedback = textElement('span','');
    feedback.setAttribute('aria-live','polite');
    add.type = 'button'; add.hidden = true;
    out.after(add,feedback);
    const result = () => out.querySelector('table[data-cut-length]');
    new MutationObserver(() => {
      add.hidden = !result();
      feedback.textContent = '';
    }).observe(out,{childList:true});
    add.onclick = () => {
      const table = result();
      if (!table) return;
      const folder = readJobFolders().find(f => f.id === activeJob.currentId());
      if (!folder) { feedback.textContent = ' Choose a job folder on Home, then return to this cut.'; return; }
      const task = calculatorTasks.capture(cardId), unit = spec.unit ? $(spec.unit).value : 'in';
      const source = duplicate?.folderId === folder.id && duplicate.piece.task.card === cardId ? duplicate : null;
      const ends = table.dataset.ends || spec.ends.map((id,i) => {
        const type = $(spec.types[i]);
        const description = cardId === 'rollingCard' && type.disabled ? $('angle').value + '° elbow' : type.selectedOptions[0]?.textContent;
        return 'End ' + (i ? 'B' : 'A') + ' · ' + description + ' · ' + $(id).value + ' ' + unit;
      }).join(' / ');
      const orientation = cardId === 'rollingCard' ? table.rows[table.rows.length-1].cells[1].textContent + ' looking downstream' : table.dataset.orientation || '';
      const inputs = Object.keys(task.values).map(id => $(id)).filter(el => el.value && !el.closest('[hidden]'))
        .map(el => jobInputLabel(el) + ': ' + (el.selectedOptions?.[0]?.textContent || el.value));
      inputs.push(...fittingComparison.sources(cardId));
      pending = {folderId:folder.id, piece:{task,unit,length:Number(table.dataset.cutLength),ends,orientation,inputs:inputs.join('\n')}};
      $('spoolDestination').textContent = 'Job · ' + folder.name;
      const saved = entries(folder);
      picker.replaceChildren(...saved.map(e => new Option(e.spool.name,e.spool.id)),new Option('New spool…',''));
      picker.value = source?.spoolId || list.value;
      $('newSpoolName').value = '';
      $('pieceSchedule').value = source?.piece.schedule || '';
      $('pieceNote').value = source?.piece.note || '';
      $('pieceQty').value = source?.piece.qty || 1;
      $('piecePreview').textContent = 'Cut · ' + cut(pending.piece);
      selection();
      dialog.showModal();
    };
  }
  $('pieceCancel').onclick = () => dialog.close();
  dialog.onclose = () => { pending = null; };
  $('spoolForm').onsubmit = async event => {
    event.preventDefault();
    if (!pending || $('pieceSave').disabled) return;
    const {folderId,piece} = pending, spoolId = picker.value, name = $('newSpoolName').value.trim();
    const mark = $('pieceMark').value.trim(), qty = Number($('pieceQty').value), note = $('pieceNote').value.trim();
    const schedule = $('pieceSchedule').value.trim();
    let savedId;
    $('pieceSave').disabled = true;
    try {
      await update(folderId,folder => {
        if (!mark || !Number.isSafeInteger(qty) || qty < 1) throw Error('Enter a piece mark and a positive whole quantity.');
        let entry;
        if (spoolId) entry = getEntry(folder,spoolId);
        else {
          if (!name) throw Error('Enter a spool name.');
          if (entries(folder).some(e => e.spool.name.toLowerCase() === name.toLowerCase())) throw Error('Choose the existing spool with this name.');
          entry = {title:'Spool cut list · ' + name, inputs:'', spool:{id:crypto.randomUUID(),name,pieces:[]}};
          folder.entries.push(entry);
        }
        if (entry.spool.pieces.some(p => p.mark.toLowerCase() === mark.toLowerCase())) throw Error('This piece mark already exists on the spool.');
        entry.spool.pieces.push({...piece,id:crypto.randomUUID(),mark,qty,note,schedule,state:'Planned'});
        savedId = entry.spool.id;
        return entry;
      });
      duplicate = null;
      $(piece.task.card).querySelector('.jobCopyNote').hidden = true;
      dialog.close();
      open(folderId,savedId);
      $('spoolStatus').textContent = mark + ' saved.';
    } catch (error) { $('pieceError').textContent = error.message; }
    finally { $('pieceSave').disabled = false; }
  };
  function procedureContext(folder,link) {
    const label = jointInfo(folder,link);
    const piece = getEntry(folder,link.spoolId).spool.pieces.find(item => item.id === link.pieceId);
    const {card,values} = piece.task;
    const gap = values[{fitCard:'fitGap',rollingCard:'rollGap',offset45Card:'offset45Gap'}[card]];
    return {label,nps:values[cards[card].size],schedule:piece.schedule,
      plannedGap:gap ? gap + ' ' + piece.unit : ''};
  }
  return {render,open,valid,jointInfo,procedureContext};
})();
