(() => {
  const decimal = n => Number(n.toPrecision(8)).toString();
  const formatLength = (n, unit) => unit === 'in' ? decimal(n) + ' in (≈ ' + ordinateFraction(n) + ' in)' : decimal(n) + ' mm';
  const form = $('miterForm'), result = $('miterResult'), units = $('miterUnit');
  form.addEventListener('input', () => result.replaceChildren());
  form.addEventListener('change', () => result.replaceChildren());
  units.addEventListener('change', () => {
    // Clear lengths to avoid reinterpreting inch measurements as millimetres.
    $('miterOD').value = $('miterRadius').value = '';
    form.querySelectorAll('.miterUnit').forEach(label => label.textContent = units.value);
  });

  form.onsubmit = event => {
    event.preventDefault();
    result.replaceChildren();
    const od = $('miterOD').valueAsNumber, turn = $('miterTurn').valueAsNumber;
    const pieces = $('miterPieces').valueAsNumber, divisions = Number($('miterDivisions').value);
    const hasRadius = $('miterRadius').value !== '', radius = $('miterRadius').valueAsNumber;
    if (!Number.isFinite(od) || od <= 0 || !(turn >= 1 && turn <= 180) ||
        !Number.isSafeInteger(pieces) || pieces < 2 || ![8,16,24,32].includes(divisions)) {
      result.textContent = 'Enter a positive actual OD, a 1–180° turn and at least two whole pieces.';
      return;
    }
    const jointAngle = turn / (pieces - 1), cutAngle = jointAngle / 2;
    if (jointAngle > 90) {
      result.textContent = 'Add another piece to keep each joint turn at 90° or less.';
      return;
    }
    if (hasRadius && !(radius > od / 2)) {
      result.textContent = 'Centerline radius must exceed half the pipe OD for a positive throat length.';
      return;
    }
    const slope = Math.tan(cutAngle * Math.PI / 180);
    const rise = od * slope, wrap = Math.PI * od;
    const unit = units.value;
    const maxLength = Math.max(wrap, rise, hasRadius ? 2 * (radius + od / 2) * slope : 0);
    if (!Number.isFinite(maxLength) || !Number.isSafeInteger(Math.round(maxLength * 16)) || rise <= 0) {
      result.textContent = 'Dimensions are outside the supported range.';
      return;
    }
    const length = n => formatLength(n, unit);
    function paragraph(text) {
      const p = document.createElement('p');
      p.textContent = text;
      result.append(p);
    }
    function table(id, headers, rows) {
      const holder = document.createElement('div');
      holder.id = id;
      result.append(holder);
      pipeTable(id, headers, rows);
    }
    paragraph(pieces + ' pieces · ' + (pieces - 1) + (pieces === 2 ? ' weld joint' : ' weld joints') + ' · Turn per joint ' +
      decimal(jointAngle) + '° · Cut each mating end ' + decimal(cutAngle) + '° from square.');
    paragraph('Short-to-long rise ' + length(rise) + ' · Full wrap ' + length(wrap) +
      ' · Station spacing ' + length(wrap / divisions) + '.');
    if (hasRadius) {
      const rows = [['Throat', radius - od / 2], ['Centerline', radius], ['Heel', radius + od / 2]];
      const headers = ['Measured along','Each end piece'];
      if (pieces > 2) headers.push('Each middle piece');
      paragraph('Finished axial lengths between cut faces. The two end pieces have square outer ends. Align the throat marks on the inside of the bend.');
      table('miterLengths', headers, rows.map(([label, r]) => {
        const end = r * slope, row = [label, length(end)];
        if (pieces > 2) row.push(length(2 * end));
        return row;
      }));
    }
    paragraph('For one cut face, draw a square baseline through the short point (station 0). Measure around the OD from that point. At each station, measure axially from the baseline toward the long point. Join the marks with a smooth curve.');
    const rows = [];
    for (let i = 0; i <= divisions; i++) {
      const profile = i === divisions ? 0 : rise * Math.sin(Math.PI * i / divisions) ** 2;
      rows.push([i, decimal(wrap * (i / divisions)), length(profile)]);
    }
    table('miterStations', ['Station','Around OD (' + unit + ')','Axial mark'], rows);
  };

  const trimForm = $('trimElbowForm'), trimResult = $('trimElbowResult');
  const basis = $('trimBasis'), size = $('trimSize');
  for (const nps of pipeSizes) size.add(new Option(nps, nps));
  function showTrimInputs() {
    const measured = basis.value === 'measured';
    for (const field of [size, $('trimInside'), $('trimOutside')]) {
      field.disabled = field === size ? measured : !measured;
      field.closest('label').hidden = field.disabled;
    }
  }
  basis.addEventListener('change', showTrimInputs);
  showTrimInputs();
  trimForm.addEventListener('input', () => trimResult.replaceChildren());
  trimForm.addEventListener('change', () => trimResult.replaceChildren());
  $('trimUnit').addEventListener('change', () => {
    $('trimInside').value = $('trimOutside').value = '';
    trimForm.querySelectorAll('.trimUnit').forEach(label => label.textContent = $('trimUnit').value);
  });
  trimForm.onsubmit = event => {
    event.preventDefault();
    const angle = $('trimAngle').valueAsNumber, unit = $('trimUnit').value;
    if (!(angle > 0 && angle <= 90)) {
      trimResult.textContent = 'Enter an angle to keep greater than 0° and up to 90°.';
      return;
    }
    let inside, outside, geometry = '';
    if (basis.value === 'measured') {
      inside = $('trimInside').valueAsNumber;
      outside = $('trimOutside').valueAsNumber;
      if (!(inside > 0 && outside > inside) || !Number.isSafeInteger(Math.round(outside * 16))) {
        trimResult.textContent = 'Enter positive measured arcs. The outside arc must be longer than the inside arc.';
        return;
      }
    } else {
      const index = pipeSizes.indexOf(size.value);
      const fitting = basis.value === 'sr' ? '90° SR elbow' : '90° LR elbow';
      const radius = fitLookup[fitting][index], od = pipeOD[index];
      if (!(radius > od / 2)) {
        trimResult.textContent = 'No catalog dimension listed for this size and elbow type. Use measured 90° arcs.';
        return;
      }
      const quarterCircle = Math.PI / 2 * (unit === 'mm' ? 25.4 : 1);
      inside = quarterCircle * (radius - od / 2);
      outside = quarterCircle * (radius + od / 2);
      geometry = 'NPS ' + size.value + ' · ' + fitting + ' · OD ' + od + ' in · Assumed centerline radius ' + radius + ' in. Verify the fitting before cutting. ';
    }
    const rows = [['Inside (throat)',inside], ['Outside (heel)',outside]].map(([label,arc]) =>
      [label, decimal(arc / 90), formatLength(arc * (angle / 90), unit)]);
    pipeTable('trimElbowResult', ['Curve',unit + ' per degree','Mark from kept end'], rows);
    const note = document.createElement('p');
    note.textContent = geometry + (angle === 90 ? 'Keep the full 90° bend. No trim is required.' :
      'Keep ' + decimal(angle) + '°. From the start of the curve at the end you are keeping, measure each mark along its own arc. Lay out the cut plane through both marks, square to the local pipe centerline.');
    trimResult.prepend(note);
  };
})();
