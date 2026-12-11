// Each save appends one field observation to the selected job's weld log.
const rotaryPassLog = (() => {
  const form = $('rotaryLogForm'), card = $('rotaryLogCard'), status = $('rotaryLogStatus');
  const fields = Array.from(form.elements).filter(field => field.name);
  const stageNames = Array.from(form.elements.stage.options, option => option.value).filter(Boolean);
  let active = null, dirty = false, writing = false, previousUnit = 'in';

  function seconds(raw) {
    if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
    const clock = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(raw);
    return clock ? Number(clock[1])*60 + Number(clock[2]) : NaN;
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
    return {rpm,travel,fromTravel};
  }
  function valid(log) {
    return log && typeof log.id === 'string' && !!log.id && typeof log.weld === 'string' && !!log.weld.trim() &&
      typeof log.wps === 'string' && Array.isArray(log.passes) && log.passes.length > 0 &&
      log.passes.every(pass => {
        if (!pass || typeof pass.date !== 'string' || !Number.isFinite(Date.parse(pass.date)) ||
            !fields.every(field => pass[field.name] === undefined || typeof pass[field.name] === 'string')) return false;
        try { measurements(pass); return true; } catch { return false; }
      });
  }
  const fmt = n => Number(n.toPrecision(5));
  function describe(pass,index) {
    const {rpm,travel,fromTravel} = measurements(pass);
    const lines = ['Pass ' + (index+1) + ' · ' + [pass.stage,pass.process].filter(Boolean).join(' · ') + ' · Logged ' + new Date(pass.date).toLocaleString()];
    if (pass.travelIpm) lines.push('Entered travel: ' + pass.travelIpm + ' in/min' + (fromTravel ? ' · Calculated rotation: '+fmt(fromTravel)+' RPM' : ''));
    if (pass.diameter) lines.push('Weld path: ' + pass.diameter + ' ' + pass.unit);
    if (rpm) lines.push('One revolution: ' + seconds(pass.revTime) + ' s · ' + fmt(rpm) + ' RPM' + (travel ? ' · ' + fmt(travel) + ' ' + pass.unit + '/min travel' : ''));
    if (pass.passTime) lines.push('Total pass time: ' + seconds(pass.passTime) + ' s');
    const settings = [pass.volts && pass.volts+' V',pass.wfs && pass.wfs+' in/min WFS',pass.amps && pass.amps+' A ('+pass.ampSource.toLowerCase()+')',pass.polarity];
    if (settings.some(Boolean)) lines.push(settings.filter(Boolean).join(' · '));
    const consumables = [pass.filler,pass.wire && pass.wire+' in wire/electrode',pass.gas,pass.gasFlow && pass.gasFlow+' CFH',pass.ctwd && pass.ctwd+' in CTWD'];
    if (consumables.some(Boolean)) lines.push(consumables.filter(Boolean).join(' · '));
    if (pass.notes) lines.push(pass.notes);
    return lines.join('\n');
  }
  function entry(log) {
    return {title:'Rotary weld pass log · '+log.weld, date:log.passes[0].date, passLog:log,
      inputs:log.wps ? 'WPS / revision: '+log.wps : '', result:log.passes.map(describe).join('\n\n')};
  }
  function display(log,folder) {
    form.reset();
    previousUnit = form.elements.unit.value;
    form.elements.unit.dispatchEvent(new Event('change',{bubbles:true}));
    $('logWeld').value = log?.weld || '';
    $('logWps').value = log?.wps || '';
    $('logWeld').readOnly = $('logWps').readOnly = !!log;
    active = log ? {folderId:folder.id,logId:log.id} : null;
    $('rotaryLogLocation').textContent = folder ? 'Job folder: ' + folder.name : 'Choose a job folder when you save the first pass.';
    const passes = log?.passes || [];
    $('rotaryNextPass').textContent = 'Pass ' + (passes.length+1);
    $('rotaryHistory').hidden = !passes.length;
    $('rotaryHistoryLabel').textContent = 'Recorded passes ('+passes.length+')';
    $('rotaryPassList').replaceChildren(...passes.map((pass,i) => {
      const line = document.createElement('p'); line.textContent = describe(pass,i); return line;
    }));
    $('logSave').textContent = folder ? 'Save next pass' : 'Save pass to job';
    dirty = false;
  }
  function reveal() {
    showFieldScreen('automation');
    card.open = true;
    card.querySelector('summary').focus();
    card.scrollIntoView({block:'start'});
  }
  function open(folderId,logId) {
    if (writing || (dirty && !confirm('Discard the unsaved pass and open this log?'))) return;
    const folder = readJobFolders().find(f => f.id === folderId);
    const log = folder?.entries.find(e => e.passLog?.id === logId)?.passLog;
    reveal();
    if (!log) { status.textContent = 'This log is no longer in the folder.'; return; }
    display(log,folder); $('rotaryHistory').open = true; status.textContent = '';
  }
  $('openRotaryLog').onclick = reveal;
  $('newRotaryLog').onclick = () => {
    if (writing || (dirty && !confirm('Discard the unsaved pass and start a new weld log?'))) return;
    display(null,null); status.textContent = ''; $('logWeld').focus();
  };
  for (const event of ['input','change']) form.addEventListener(event,() => { dirty = true; status.textContent = ''; });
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
        jobFolderPicker.open(entry(log),status,null,folder => {
          display(log,folder); status.textContent = 'Pass 1 saved to ' + folder.name + '.';
        });
        return;
      }
      writing = true; $('logSave').disabled = true;
      await withJobLock(() => {
        const folders = readJobFolders(), folder = folders.find(f => f.id === active.folderId);
        const record = folder?.entries.find(e => e.passLog?.id === active.logId);
        if (!record) throw Error('This log is no longer in the folder. Open a saved log or start a new one.');
        const log = {...record.passLog,passes:[...record.passLog.passes,pass]};
        Object.assign(record,entry(log));
        put('jobFolders',folders);
        display(log,folder); renderJobFolders();
        status.textContent = 'Pass ' + log.passes.length + ' saved to ' + folder.name + '.';
      });
    } catch (error) { status.textContent = error.message; }
    finally { writing = false; $('logSave').disabled = false; }
  };
  return {open,valid};
})();
