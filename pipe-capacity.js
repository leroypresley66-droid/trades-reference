// Solve in inches, cubic inches and pounds. Convert only at the form boundary.
const pipeFill = (() => {
  const form = $('fillForm'), result = $('fillResult'), source = $('fillSpoolCuts');
  const metric = () => $('fillUnits').value === 'metric';
  const inverse = () => $('fillMode').value === 'length';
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
    $('fillOdOptional').hidden = fromWall();
    $('fillLengthLabel').hidden = inverse();
    $('fillCapacityLabel').hidden = !inverse();
    $('fillUseSpool').hidden = inverse();
    $('fillDensityLabel').hidden = material.value !== 'custom';
    for (const label of document.querySelectorAll('.fillDiameterUnit')) label.textContent = metric() ? 'mm' : 'in';
    $('fillLengthUnit').textContent = metric() ? 'm' : 'ft';
    $('fillCapacityUnit').textContent = metric() ? 'L' : 'US gal';
    $('fillDensityUnit').textContent = metric() ? 'kg/m³' : 'lb/in³';
    $('fillLengthSource').textContent = inverse() ? '' : spoolNote();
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
      const od = fromWall() || $('fillOd').value.trim() ? diameter('fillOd') : null;
      const wall = fromWall() ? diameter('fillWall') : null;
      const id = fromWall() ? od - 2*wall : diameter('fillId');
      if (!(id > 0) || (od !== null && id >= od)) throw Error('Actual ID must be positive and smaller than actual OD.');
      const area = boreArea(id);
      const lengthFactor = isMetric ? .0254 : 1/12;
      const volumeFactor = isMetric ? litersPerGallon/231 : 1/231;
      const weightFactor = isMetric ? .45359237 : 1;
      const volume = inverse() ? entered('fillCapacity') / volumeFactor : area * entered('fillLength') / lengthFactor;
      const length = volume / area;
      const water = volume * freshWaterLbPerCubicInch;
      const lengthUnit = isMetric ? 'm' : 'ft', weightUnit = isMetric ? 'kg' : 'lb';
      const rows = [
        ['Actual bore',display(id*(isMetric?25.4:1))+' '+(isMetric?'mm':'in')],
        ['Total straight length',display(length*lengthFactor)+' '+lengthUnit],
        ['Pipe capacity',display(volume*volumeFactor)+' '+(isMetric?'L':'US gal')],
        ['Fresh water weight',display(water*weightFactor)+' '+weightUnit]
      ];
      if (od !== null) {
        const rho = entered('fillDensity') / (isMetric ? densityFactor : 1);
        const empty = pipeMetalArea(od,wall ?? (od-id)/2) * length * rho;
        rows.push(['Empty pipe weight',display(empty*weightFactor)+' '+weightUnit],
          ['Filled pipe weight',display((empty+water)*weightFactor)+' '+weightUnit],
          ['Pipe density',display(Number(density.value))+' '+(isMetric?'kg/m³':'lb/in³')]);
      } else rows.push(['Empty and filled pipe weights','Enter actual OD to include the pipe.']);
      if (!inverse() && spoolNote()) rows.push(['Length basis',spoolNote()]);
      pipeTable('fillResult',['Measurement','Result'],rows);
    } catch (error) {
      result.textContent = error.message;
    }
  }

  form.onsubmit = event => { event.preventDefault(); calculate(); };
  densityPreset();
  refresh();
  return {calculate};
})();
