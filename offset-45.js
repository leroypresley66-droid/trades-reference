(() => {
  // Shaw Stainless, 45° LR butt-weld elbow chart, center-to-face B in inches.
  const takeoutByNps = {
    '1/2':0.625, '3/4':0.4375, '1':0.875, '1-1/4':1, '1-1/2':1.125,
    '2':1.375, '2-1/2':1.75, '3':2, '3-1/2':2.25, '4':2.5, '5':3.125,
    '6':3.75, '8':5, '10':6.25, '12':7.5, '14':8.75, '16':10,
    '18':11.25, '20':12.5, '24':15
  };
  const form = $('offset45Form'), result = $('offset45Result');
  const mode = $('offset45Mode'), unit = $('offset45Unit'), size = $('offset45Size');
  const distance = $('offset45Distance'), first = $('offset45A'), second = $('offset45B'), gap = $('offset45Gap');
  for (const nps of pipeSizes) size.add(new Option(nps, nps));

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
  size.addEventListener('change', () => {
    const inches = takeoutByNps[size.value];
    first.value = second.value = inches == null ? '' : Number((inches * (unit.value === 'mm' ? 25.4 : 1)).toFixed(6));
  });
  let previousUnit = unit.value;
  unit.addEventListener('change', () => {
    if (previousUnit === unit.value) return;
    const scale = unit.value === 'mm' ? 25.4 : 1 / 25.4;
    for (const field of [distance, first, second, gap]) {
      if (Number.isFinite(field.valueAsNumber)) field.value = Number((field.valueAsNumber * scale).toPrecision(14));
    }
    form.querySelectorAll('.offset45Unit').forEach(label => label.textContent = unit.value);
    previousUnit = unit.value;
  });
  form.addEventListener('input', () => result.replaceChildren());
  form.addEventListener('change', () => result.replaceChildren());
  form.onsubmit = event => {
    event.preventDefault();
    const measured = distance.valueAsNumber, a = first.valueAsNumber, b = second.valueAsNumber, rootGap = gap.valueAsNumber;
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
    ]);
  };
})();
