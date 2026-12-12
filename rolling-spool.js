// End view looking downstream. The vertical axis in the sketch is twelve o'clock.
(() => {
  const card = $('rollingCard'), result = $('offsetResult'), sketch = $('rollSketch');
  const unit = $('rollUnit'), size = $('rollSize'), series = $('rollSeries');
  const rise = $('rise'), roll = $('roll'), angle = $('angle'), gap = $('rollGap');
  const first = $('rollA'), second = $('rollB');
  setupElbow45Picker(series,size,unit,first,second,$('rollNotice'));

  function clearResult() {
    result.replaceChildren();
    delete result.dataset.calculated;
    sketch.hidden = true;
  }
  card.addEventListener('input',clearResult);
  card.addEventListener('change',clearResult);
  angle.addEventListener('input', () => {
    series.disabled = angle.valueAsNumber !== 45;
    size.disabled = series.disabled || series.value === 'measured';
    size.value = first.value = second.value = '';
    $('rollNotice').textContent = '';
  });
  let previousUnit = unit.value;
  unit.addEventListener('change', () => {
    if (previousUnit === unit.value) return;
    const scale = unit.value === 'mm' ? 25.4 : 1/25.4;
    for (const field of [rise,roll,first,second,gap]) {
      const n = layoutLength(field, previousUnit);
      field.value = Number.isFinite(n) ? fitDisplay(n * scale) : '';
    }
    card.querySelectorAll('.rollUnit').forEach(label => label.textContent = unit.value);
    previousUnit = unit.value;
  });

  window.offset = () => {
    clearResult();
    try {
      if ([rise,roll,angle].some(field => !field.value)) throw Error('Enter rise, roll and angle.');
      const up = layoutLength(rise), across = layoutLength(roll);
      const [trueOffset,travel,advance] = rollingGeometry(up,across,angle.valueAsNumber);
      if (!Number.isSafeInteger(Math.round(travel * 16))) throw Error('Dimensions are outside the supported range.');
      const side = $('rollSide').value;
      const clock = Math.atan2(across,up) * 180 / Math.PI;
      const heading = across === 0 ? 'Straight up' : clock.toFixed(2) + '° ' + side + ' of vertical';
      const g = layoutLength(gap);
      if (gap.value && !(g >= 0)) throw Error('Root gap must be zero or positive.');
      if (size.value || first.value || second.value || g > 0) {
        const a = layoutLength(first), b = layoutLength(second);
        if (!(a > 0 && b > 0 && g >= 0)) throw Error('Enter both positive takeouts and the root gap at each spool end.');
        const cut = travel - a - b - 2*g;
        if (cut <= 4 * Number.EPSILON * travel) throw Error('No straight pipe fits with these takeouts and gaps.');
        const length = n => Number(n.toFixed(3)) + ' ' + unit.value + (unit.value === 'in' ? ' (≈ ' + ordinateFraction(n) + ' in)' : '');
        pipeTable('offsetResult',['Measurement','Value'],[
          ['Straight pipe cut length',length(cut)],['Centerline travel',length(travel)],
          ['True offset',length(trueOffset)],['Forward advance',length(advance)],['Roll from vertical',heading]
        ]).dataset.cutLength=cut;
      } else {
        const length = n => n.toFixed(3) + ' ' + unit.value;
        result.textContent = 'True offset: '+length(trueOffset)+'; centerline travel: '+length(travel)+'; advance: '+length(advance);
        if (unit.value === 'in') {
          const fractions = document.createElement('div');
          fractions.className = 'field-fraction';
          fractions.textContent = 'Nearest 1/16 in · Offset '+ordinateFraction(trueOffset)+
            ' in · Travel '+ordinateFraction(travel)+' in · Advance '+ordinateFraction(advance)+' in';
          result.append(fractions);
        }
      }
      const x = 120 + (side === 'left' ? -84 : 84) * (across/trueOffset);
      const y = 96 - 84 * (up/trueOffset);
      $('rollVector').setAttribute('d','M120 96 L'+x+' '+y);
      $('rollEnd').setAttribute('cx',x);
      $('rollEnd').setAttribute('cy',y);
      $('rollCaption').textContent = 'Looking from first elbow toward second · ' + heading + '. Dot = first center. Ring = second center.';
      sketch.hidden = false;
      result.dataset.calculated = 'true';
    } catch (error) { result.textContent = error.message; }
  };
})();
