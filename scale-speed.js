'use strict';
// A plate scale and weld path share angular speed: v_w / v_p = D_w / D_p.
const scaleSpeed = (() => {
  function solve({plate, path, mode, speed, distance, seconds}) {
    const positive = n => Number.isFinite(n) && n > 0;
    if (!positive(plate) || !positive(path)) throw Error('Enter positive actual plate and weld-path diameters.');
    if (!['weld','plate','timed'].includes(mode)) throw Error('Choose a calculation direction.');
    if (mode === 'timed') {
      if (!positive(distance) || !positive(seconds)) throw Error('Enter a positive plate-scale distance and elapsed seconds.');
      speed = distance * 60 / seconds;
    }
    if (!Number.isFinite(speed) || speed < 0) throw Error('Enter a nonnegative speed; enter 0 only for stopped rotation.');
    const toWeld = path / plate, toPlate = plate / path;
    const plateSpeed = mode === 'weld' ? speed * toPlate : speed;
    const weldSpeed = mode === 'weld' ? speed : speed * toWeld;
    const rpm = plateSpeed / (Math.PI * plate);
    const revolutionSeconds = rpm > 0 ? 60 / rpm : null;
    if (![toWeld,toPlate,plateSpeed,weldSpeed,rpm].every(Number.isFinite) || toWeld <= 0 || toPlate <= 0 ||
        (speed > 0 && (plateSpeed <= 0 || weldSpeed <= 0 || rpm <= 0)) ||
        (revolutionSeconds !== null && !Number.isFinite(revolutionSeconds))) throw Error('Inputs exceed the supported numerical range.');
    return {toWeld,toPlate,plateSpeed,weldSpeed,rpm,revolutionSeconds};
  }
  const form = $('scaleSpeedForm'), output = $('scaleSpeedResult');
  let oldUnit = $('scaleUnit').value;
  const ids = ['scalePlate','scalePath','scaleSpeed','scaleDistance','scaleSeconds'];
  function labels() {
    const unit = $('scaleUnit').value, timed = $('scaleMode').value === 'timed';
    document.querySelectorAll('.scaleLengthUnit').forEach(el => el.textContent = unit);
    $('scaleSpeedLabel').hidden = timed;
    $('scaleDistanceLabel').hidden = $('scaleSecondsLabel').hidden = !timed;
    $('scaleSpeedText').textContent = ($('scaleMode').value === 'weld' ? 'Desired weld travel' : 'Measured plate-scale speed') + ' (' + unit + '/min)';
  }
  $('scaleUnit').addEventListener('change', () => {
    const next = $('scaleUnit').value;
    if (next !== oldUnit) {
      const factor = next === 'mm' ? 25.4 : 1 / 25.4;
      for (const id of ids.filter(id => id !== 'scaleSeconds')) {
        const field = $(id), number = parseLayoutLength(field.value, oldUnit);
        if (field.value.trim() && Number.isFinite(number)) field.value = String(+(number * factor).toPrecision(15));
      }
      oldUnit = next;
    }
    labels(); output.replaceChildren(); output.dataset.calculated = 'false';
  });
  $('scaleMode').addEventListener('change', labels);
  function clear() { output.replaceChildren(); output.dataset.calculated = 'false'; }
  form.addEventListener('input', clear);
  form.addEventListener('change', clear);
  form.addEventListener('submit', event => {
    event.preventDefault(); output.replaceChildren(); output.dataset.calculated = 'false';
    try {
      const unit = $('scaleUnit').value, mode = $('scaleMode').value;
      const number = id => parseLayoutLength($(id).value, unit);
      const result = solve({plate:number('scalePlate'),path:number('scalePath'),mode,
        speed:number('scaleSpeed'),distance:number('scaleDistance'),seconds:parseLayoutLength($('scaleSeconds').value)});
      const fmt = (n, places=4) => Number(n.toFixed(places)).toString();
      const line = (label, value) => { const p=document.createElement('p');p.textContent=label+value;output.append(p); };
      line('Plate scale speed: ',fmt(result.plateSpeed)+' '+unit+'/min');
      line('Weld-path travel speed: ',fmt(result.weldSpeed)+' '+unit+'/min');
      line('Plate → weld factor: ',fmt(result.toWeld,6));
      line('Weld → plate factor: ',fmt(result.toPlate,6));
      line('Shared rotation: ',fmt(result.rpm,6)+' RPM');
      line('One revolution: ',result.revolutionSeconds === null ? 'Stopped' : fmt(result.revolutionSeconds,2)+' seconds');
      line('Input basis: ',fmt(number('scalePlate'))+' '+unit+' plate diameter; '+fmt(number('scalePath'))+' '+unit+' actual weld-path diameter. '+
        (mode==='timed' ? fmt(number('scaleDistance'))+' '+unit+' along plate scale in '+fmt(parseLayoutLength($('scaleSeconds').value))+' seconds.' :
        fmt(number('scaleSpeed'))+' '+unit+'/min '+(mode==='weld'?'desired at weld.':'measured at plate scale.')));
      output.dataset.calculated = 'true';
      calculatorTasks.remember('scaleSpeedCard');
    } catch (error) { output.textContent=error.message; }
  });
  labels();
  return {solve};
})();
