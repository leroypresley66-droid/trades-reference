// Each spool belongs to one job. Pieces keep the calculator inputs that produced their cut.
const spoolCutList = (() => {
  const cards = {
    threadCard: {result:'threadResult'},
    offsetLayoutCard: {result:'offsetLayoutResult',unit:'layoutUnit'},
    rollingCard: {result:'offsetResult', unit:'rollUnit', ends:['rollA','rollB'], types:['rollSeries','rollSeries']},
    offset45Card: {result:'offset45Result', unit:'offset45Unit', ends:['offset45A','offset45B'], types:['offset45Series','offset45Series']},
    fitCard: {result:'fitResult', unit:'fitUnits', ends:['fitTA','fitTB'], types:['fitA','fitB']}
  };
  const states = ['Planned','Cut','Fit checked'];
  const dialog = $('spoolDialog'), list = $('spoolList'), picker = $('pieceSpool');
  const entries = folder => folder?.entries.filter(entry => entry.spool) || [];
  let displayedJob = '', pending = null, duplicate = null;
  const nonempty = value => typeof value === 'string' && !!value.trim();
  function valid(spool) {
    if (!nonempty(spool?.id) || !nonempty(spool.name) || !Array.isArray(spool.pieces) || !spool.pieces.length) return false;
    const ids = new Set(), marks = new Set();
    return spool.pieces.every(p => {
      if (!p || !nonempty(p.id) || ids.has(p.id) || !nonempty(p.mark) || marks.has(p.mark.toLowerCase()) ||
          !Number.isSafeInteger(p.qty) || p.qty < 1 || !Number.isFinite(p.length) || p.length <= 0 ||
          !['in','mm'].includes(p.unit) || !states.includes(p.state) || !Object.hasOwn(cards,p.task?.card) ||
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
    return p.mark + ' · Qty ' + p.qty + ' · ' + cut(p) + ' · ' + p.state;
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
  function render(folders) {
    const folder = folders.find(f => f.id === activeJob.currentId());
    const sameJob = displayedJob === folder?.id;
    const saved = entries(folder);
    const recent = saved.reduce((last,e) => !last || e.date >= last.date ? e : last,null);
    const remembered = folder && localStorage.getItem('tradesLastSpool:' + folder.id);
    const selected = saved.some(e => e.spool.id === remembered) ? remembered : recent?.spool.id;
    if (!sameJob) { duplicate = null; $('spoolStatus').textContent = ''; }
    displayedJob = folder?.id || '';
    $('spoolJob').textContent = folder ? 'Job · ' + folder.name : 'Choose an active job on Home.';
    list.replaceChildren(...saved.map(e => new Option(e.spool.name,e.spool.id)));
    if (selected) list.value = selected;
    $('spoolListLabel').hidden = !saved.length;
    const pieces = $('spoolPieces');
    pieces.replaceChildren();
    $('homeSpool').hidden = !saved.length;
    if (!saved.length) {
      if (folder) pieces.textContent = 'Calculate a cut length, then choose Add to spool cut list.';
      return;
    }
    const spool = getEntry(folder,list.value).spool;
    const next = spool.pieces.find(p => p.state === 'Planned');
    $('homeSpoolNext').textContent = spool.name + (next ? ' · Next cut · ' + next.mark + ' · ' + cut(next) : ' · No planned cuts left');
    $('homeResumeSpool').onclick = () => {
      open(folder.id,spool.id);
      if (next) {
        const row = Array.from(pieces.children).find(el => el.dataset.piece === next.id);
        row?.focus();
      }
    };
    for (const piece of spool.pieces) {
      const row = document.createElement('div');
      row.className = 'card';
      row.dataset.piece = piece.id;
      row.tabIndex = -1;
      row.append(textElement('strong',piece.mark + ' · Qty ' + piece.qty + ' · ' + cut(piece)),
        textElement('p',[piece.ends,piece.orientation,piece.note].filter(Boolean).join(' · ')));
      const detail = document.createElement('details');
      detail.append(textElement('summary','Measurements and takeouts'),textElement('pre',piece.inputs));
      const label = textElement('label','Status for ' + piece.mark), state = document.createElement('select');
      state.replaceChildren(...states.map(s => new Option(s,s)));
      state.value = piece.state;
      label.append(state);
      state.onchange = async () => {
        const value = state.value;
        state.disabled = true;
        try {
          await update(folder.id,f => {
            const entry = getEntry(f,spool.id), p = entry.spool.pieces.find(p => p.id === piece.id);
            if (!p) throw Error('Piece unavailable. Reopen the list.');
            p.state = value;
            return entry;
          });
        } catch (error) { state.value = piece.state; $('spoolStatus').textContent = error.message; }
        finally { state.disabled = false; }
      };
      const copy = textElement('button','Duplicate piece');
      copy.type = 'button';
      copy.onclick = () => {
        useJobEntry({task:piece.task,inputs:piece.inputs},piece.task.card,folder);
        duplicate = {folderId:folder.id,spoolId:spool.id,piece};
        $(piece.task.card).querySelector('.jobCopyNote').textContent =
          'Copying ' + piece.mark + ' from ' + spool.name + '. Adjust dimensions, calculate, then add the new piece.';
      };
      row.append(detail,label,copy);
      if (piece.state === 'Fit checked') {
        const ends = ['A','B'].filter(end => weldable(piece,end));
        if (ends.length) {
          const unit = document.createElement('input');
          unit.type = 'number'; unit.min = '1'; unit.max = piece.qty; unit.step = '1'; unit.value = '1';
          if (piece.qty > 1) {
            const label = textElement('label','Piece number (1–' + piece.qty + ')');
            label.append(unit); row.append(label);
          }
          for (const end of ends) {
            const log = textElement('button','Weld log · End ' + end);
            log.type = 'button';
            log.onclick = () => {
              const number = unit.valueAsNumber;
              if (!Number.isSafeInteger(number) || number < 1 || number > piece.qty) {
                $('spoolStatus').textContent = 'Choose a piece number from 1 to ' + piece.qty + '.';
                unit.focus(); return;
              }
              rotaryPassLog.openJoint(folder.id,{spoolId:spool.id,pieceId:piece.id,number,end});
            };
            row.append(log);
          }
        }
      }
      pieces.append(row);
    }
  }
  function weldable(piece,end) {
    return piece.task.card !== 'threadCard' && !(piece.task.card === 'fitCard' && isThreadedFit(piece.task.values['fit'+end]));
  }
  function jointInfo(folder,link) {
    const spool = getEntry(folder,link.spoolId).spool;
    const p = spool.pieces.find(p => p.id === link.pieceId);
    if (!p || p.state !== 'Fit checked' || !weldable(p,link.end) || link.number > p.qty)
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
        entry.spool.pieces.push({...piece,id:crypto.randomUUID(),mark,qty,note,state:'Planned'});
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
  return {render,open,valid,jointInfo};
})();
