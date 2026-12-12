// Solve in inches, cubic inches and pounds. Convert only at the form boundary.
const pipeFill = (() => {
  const form = $('fillForm'), result = $('fillResult'), source = $('fillSpoolCuts');
  const metric = () => $('fillUnits').value === 'metric';
  const inverse = () => $('fillMode').value === 'length';
  const worksheetMode = () => $('fillMode').value === 'worksheet';
  const worksheet = () => worksheetMode() ? spoolWorksheet.read(source.value) : null;
  const fromWall = () => $('fillBasis').value === 'wall';
  const densityFactor = .45359237 / .0254**3;
  const litersPerGallon = 3.785411784;
  const material = $('fillMaterial'), density = $('fillDensity');
  const dimensions = ['fillId','fillOd','fillWall'];
  let previousMetric = metric();

  for (const [index,[name]] of weightMaterials.entries()) material.add(new Option(name,String(index)));
  material.add(new Option('Custom density','custom'));

  function densityPreset() {
    const preset = weightMaterials[material.value];
    if (preset) density.value = fitDisplay(preset[1] * (metric() ? densityFactor : 1));
  }

  function display(value) {
    if (!Number.isFinite(value)) throw Error('Value is outside the supported range.');
    return Number(value.toPrecision(9)).toString();
  }

  function spoolNote() {
    if (!source.value) return '';
    try {
      const {name,marks} = JSON.parse(source.value);
      if (typeof name === 'string' && Array.isArray(marks) && marks.length &&
          marks.every(mark=>typeof mark === 'string'))
        return name+' · planned cut lengths: '+marks.join(', ');
    } catch { /* A malformed attachment leaves the entered length available. */ }
    return '';
  }

  function refresh() {
    $('fillIdLabel').hidden = fromWall();
    $('fillWallLabel').hidden = !fromWall();
    $('fillOdOptional').hidden = fromWall() || worksheetMode();
    $('fillLengthLabel').hidden = inverse() || worksheetMode();
    $('fillCapacityLabel').hidden = !inverse();
    $('fillUseSpool').hidden = inverse();
    $('fillDensityLabel').hidden = material.value !== 'custom';
    for (const label of document.querySelectorAll('.fillDiameterUnit')) label.textContent = metric() ? 'mm' : 'in';
    $('fillLengthUnit').textContent = metric() ? 'm' : 'ft';
    $('fillCapacityUnit').textContent = metric() ? 'L' : 'US gal';
    $('fillDensityUnit').textContent = metric() ? 'kg/m³' : 'lb/in³';
    $('fillUseSpool').textContent = worksheetMode() ? 'Load current spool measurements' : 'Use active spool cut lengths';
    const snapshot = worksheet();
    $('fillLengthSource').textContent = worksheetMode()
      ? (snapshot ? snapshot.name+' · worksheet measurements loaded' : 'Load an active spool to compare its cut lengths.')
      : inverse() ? '' : spoolNote();
  }

  $('fillUnits').addEventListener('change', () => {
    const isMetric = metric();
    if (isMetric !== previousMetric) {
      const factors = [...dimensions.map(id=>[id,25.4]), ['fillLength',.3048],
        ['fillCapacity',litersPerGallon], ['fillDensity',densityFactor]];
      for (const [id,factor] of factors) {
        const field = $(id);
        if (!field.value.trim()) continue;
        const value = layoutLength(field,previousMetric ? 'mm' : 'in');
        field.value = Number.isFinite(value) ? fitDisplay(value * (isMetric ? factor : 1/factor)) : '';
      }
      previousMetric = isMetric;
    }
  });
  material.addEventListener('change',densityPreset);

  form.addEventListener('input', event => {
    if (event.target.id === 'fillLength') source.value = '';
    result.replaceChildren();
    refresh();
  });
  form.addEventListener('change', () => {
    result.replaceChildren();
    refresh();
  });

  $('fillUseSpool').onclick = () => {
    try {
      if (worksheetMode()) {
        source.value = JSON.stringify(spoolCutList.activeLengthWorksheet());
        source.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
      const spool = spoolCutList.activePlannedLengths();
      const length = spool.pieces.reduce((sum,piece)=>sum + piece.length * piece.qty / (piece.unit === 'mm' ? 25.4 : 1),0);
      $('fillLength').value = fitDisplay(length * (metric() ? .0254 : 1/12));
      $('fillLength').dispatchEvent(new Event('input',{bubbles:true}));
      source.value = JSON.stringify({name:spool.name,marks:spool.pieces.map(piece=>
        piece.mark+' × '+piece.qty+' ('+piece.length+' '+piece.unit+')')});
      source.dispatchEvent(new Event('input',{bubbles:true}));
    } catch (error) {
      $('fillLengthSource').textContent = error.message;
    }
  };

  function calculate() {
    try {
      const isMetric = metric();
      const entered = id => {
        const value = layoutLength($(id),isMetric ? 'mm' : 'in');
        if (!(value > 0) || !Number.isFinite(value))
          throw Error('Enter a positive '+jobInputLabel($(id)).split(' (')[0].toLowerCase()+'.');
        return value;
      };
      const diameter = id => entered(id) / (isMetric ? 25.4 : 1);
      const od = fromWall() || worksheetMode() || $('fillOd').value.trim() ? diameter('fillOd') : null;
      const wall = fromWall() ? diameter('fillWall') : null;
      const id = fromWall() ? od - 2*wall : diameter('fillId');
      if (!(id > 0) || (od !== null && id >= od)) throw Error('Actual ID must be positive and smaller than actual OD.');
      const area = boreArea(id);
      const lengthFactor = isMetric ? .0254 : 1/12;
      const volumeFactor = isMetric ? litersPerGallon/231 : 1/231;
      const weightFactor = isMetric ? .45359237 : 1;
      const rho = od === null ? null : entered('fillDensity') / (isMetric ? densityFactor : 1);
      const metal = od === null ? null : pipeMetalArea(od,wall ?? (od-id)/2);
      const lengthUnit = isMetric ? 'm' : 'ft', weightUnit = isMetric ? 'kg' : 'lb';
      const volumeUnit = isMetric ? 'L' : 'US gal';
      const materialDensity = display(Number(density.value))+' '+(isMetric?'kg/m³':'lb/in³');
      const bore = display(id*(isMetric?25.4:1))+' '+(isMetric?'mm':'in');
      const format = (value,unit) => display(value)+' '+unit;

      function totals(length) {
        const volume = area*length;
        const water = volume*freshWaterLbPerCubicInch;
        const empty = rho === null ? null : metal*length*rho;
        return [format(length*lengthFactor,lengthUnit),format(volume*volumeFactor,volumeUnit),
          format(water*weightFactor,weightUnit),empty === null ? null : format(empty*weightFactor,weightUnit),
          empty === null ? null : format((empty+water)*weightFactor,weightUnit)];
      }

      if (worksheetMode()) {
        const snapshot = worksheet();
        if (!snapshot) throw Error('Load an active spool to compare its cut lengths.');
        const summary = spoolWorksheet.summarize(snapshot,display);
        const full = totals(summary.planned);
        const paired = summary.measured ? totals(summary.paired) : [];
        const actual = summary.measured ? totals(summary.actual) : [];
        const labels = ['Total straight length','Pipe capacity','Fresh water weight','Empty pipe weight','Filled pipe weight'];
        const totalsTable = pipeTable('fillResult',['Measurement','Planned · all pieces','Planned · measured pieces','Actual · measured pieces'],
          labels.map((label,i)=>[label,full[i],paired[i] ?? '—',actual[i] ?? '—']));
        totalsTable.id = 'fillWorksheetTotals';
        const context = document.createElement('p');
        context.textContent = snapshot.name+' · '+summary.measured+' of '+summary.pieces+
          ' measured pieces included · '+summary.missing+' missing actual length · '+summary.rework+' in rework';
        const dimensions = document.createElement('p');
        dimensions.textContent = 'Actual bore '+bore+' · Wall '+format((wall ?? (od-id)/2)*(isMetric?25.4:1),isMetric?'mm':'in')+
          ' · Pipe density '+materialDensity;
        const detail = document.createElement('details'), heading = document.createElement('summary'), list = document.createElement('div');
        detail.open = true;
        heading.textContent = 'Pipe mark measurements';
        list.id = 'fillWorksheetPieces';
        detail.append(heading,list);
        result.prepend(context,dimensions);
        result.append(detail);
        pipeTable('fillWorksheetPieces',['Pipe mark','Planned','Recorded actual','Difference','Status'],summary.rows);
        return;
      }

      const length = inverse() ? entered('fillCapacity') / (volumeFactor*area) : entered('fillLength') / lengthFactor;
      const [totalLength,capacity,water,empty,filled] = totals(length);
      const rows = [['Actual bore',bore],['Total straight length',totalLength],['Pipe capacity',capacity],['Fresh water weight',water]];
      if (empty !== null) rows.push(['Empty pipe weight',empty],['Filled pipe weight',filled],['Pipe density',materialDensity]);
      else rows.push(['Empty and filled pipe weights','Enter actual OD to include the pipe.']);
      if (!inverse() && spoolNote()) rows.push(['Length basis',spoolNote()]);
      pipeTable('fillResult',['Measurement','Result'],rows);
    } catch (error) {
      result.textContent = error.message;
    }
  }

  form.onsubmit = event => { event.preventDefault(); calculate(); };
  densityPreset();
  refresh();
  return {calculate,worksheet};
})();
