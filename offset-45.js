function setupElbow45Picker(series, size, unit, first, second, notice) {
  for (const [key,label] of Object.entries(elbow45Labels)) series.add(new Option(label,key));
  series.add(new Option('Measured takeouts · other fitting','measured'));
  for (const nps of pipeSizes) size.add(new Option(nps,nps));
  function fill() {
    const inches = fitLookup[series.value]?.[pipeSizes.indexOf(size.value)];
    first.value = second.value = inches == null ? '' : fitDisplay(inches * (unit.value === 'mm' ? 25.4 : 1));
    notice.textContent = elbow45Notice(series.value,size.value);
  }
  series.addEventListener('change', () => {
    const manual = series.value === 'measured';
    size.disabled = manual || series.disabled;
    if (manual) size.value = '';
    fill();
  });
  size.addEventListener('change',fill);
}
(() => {
  const form = $('offset45Form'), result = $('offset45Result');
  const mode = $('offset45Mode'), unit = $('offset45Unit'), size = $('offset45Size');
  const distance = $('offset45Distance'), first = $('offset45A'), second = $('offset45B'), gap = $('offset45Gap');
  setupElbow45Picker($('offset45Series'), size, unit, first, second, $('offset45Notice'));

  function showTape() {
    const face = mode.value === 'face';
    $('offset45FaceGuide').style.display = face ? '' : 'none';
    $('offset45CenterGuide').style.display = face ? 'none' : '';
    $('offset45MeasureLabel').textContent = face ? 'Face-to-face span along the run' : 'Centerline offset';
    $('offset45Caption').textContent = face
      ? 'Hook at one outer elbow face plane. Project the other face to the tape with a square and read along the straight run. Deduct any outer joint gaps if measuring from bare pipe ends.'
      : 'Measure square across the runs, from one centerline to the other. On equal-size pipes, top-to-top gives the same offset.';
  }
  showTape();
  mode.addEventListener('change', () => {
    distance.value = '';
    showTape();
  });
  let previousUnit = unit.value;
  unit.addEventListener('change', () => {
    if (previousUnit === unit.value) return;
    const scale = unit.value === 'mm' ? 25.4 : 1 / 25.4;
    for (const field of [distance, first, second, gap]) {
      const n = layoutLength(field, previousUnit);
      field.value = Number.isFinite(n) ? Number((n * scale).toPrecision(14)) : '';
    }
    form.querySelectorAll('.offset45Unit').forEach(label => label.textContent = unit.value);
    previousUnit = unit.value;
  });
  form.addEventListener('input', () => result.replaceChildren());
  form.addEventListener('change', () => result.replaceChildren());
  form.onsubmit = event => {
    event.preventDefault();
    const measured = layoutLength(distance), a = layoutLength(first), b = layoutLength(second), rootGap = layoutLength(gap);
    if (!(measured > 0 && a > 0 && b > 0 && rootGap >= 0)) {
      result.textContent = 'Enter a positive tape measurement and two positive takeouts. The gap may be zero.';
      return;
    }
    const takeouts = a + b;
    const offset = mode.value === 'face' ? measured - takeouts : measured;
    if (offset <= 0) {
      result.textContent = 'The face-to-face span must exceed the two outer elbow takeouts.';
      return;
    }
    const travel = offset * Math.SQRT2;
    if (!Number.isSafeInteger(Math.round(travel * 16))) {
      result.textContent = 'Dimensions are outside the supported range.';
      return;
    }
    const cut = travel - takeouts - 2 * rootGap;
    if (cut <= 4 * Number.EPSILON * travel) {
      result.textContent = 'No straight pipe fits between the elbows with these dimensions and root gaps.';
      return;
    }
    const length = n => unit.value === 'in'
      ? Number(n.toFixed(3)) + ' in (≈ ' + ordinateFraction(n) + ' in)'
      : Number(n.toFixed(2)) + ' mm';
    pipeTable('offset45Result', ['Layout measurement','Value'], [
      ['Straight pipe cut length', length(cut)],
      ['Centerline travel', length(travel)],
      ['Centerline offset', length(offset)]
    ]).dataset.cutLength=cut;
  };
})();
