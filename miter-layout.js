(() => {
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
    const decimal = n => Number(n.toPrecision(8)).toString();
    const length = n => unit === 'in' ? decimal(n) + ' in (≈ ' + ordinateFraction(n) + ' in)' : decimal(n) + ' mm';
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
    paragraph((pieces - 1) + (pieces === 2 ? ' joint' : ' joints') + ' · Turn per joint ' +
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
})();
