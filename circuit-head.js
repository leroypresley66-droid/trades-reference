// Each row describes a series loss at the flow through one closed-loop path.
const circuitHead = (() => {
  const form = $('headForm'), rows = $('headRows'), result = $('headResult');
  const template = $('headRowTemplate').content.querySelector('fieldset');
  const keys = Array.from(template.elements, field => field.name).filter(Boolean);
  const kinds = Array.from(template.elements.namedItem('kind').options, option => option.value);
  const pressure = kind => kind === 'psi' || kind === 'kPa';
  const pipe = kind => kind === 'pipe' || kind === 'pipeMetric';
  const fmt = n => Number(n.toPrecision(7)).toString();

  function offerFlow(id, gpm, density) {
    const button = $(id);
    button.hidden = !(Number.isFinite(gpm) && gpm > 0);
    button.onclick = () => {
      $('headCard').open = true;
      $('headFlow').value = fmt(gpm);
      if (density !== undefined) $('headDensity').value = density;
      $('headFlow').dispatchEvent(new Event('input', {bubbles:true}));
      $('headFlow').focus();
      $('headCard').scrollIntoView({block:'start'});
    };
  }
  for (const event of ['input', 'change']) {
    $('hydronicCard').addEventListener(event, () => {
      $('useHydFlow').hidden = true;
      $('hydResult').textContent = '';
    });
  }

  function updateRow(row) {
    const kind = row.elements.namedItem('kind').value, metric = kind === 'pipeMetric';
    for (const key of ['length','bore','factor']) row.elements.namedItem(key).closest('label').hidden = !pipe(kind);
    for (const key of ['drop','rating']) row.elements.namedItem(key).closest('label').hidden = pipe(kind);
    row.querySelector('[data-caption="length"]').textContent = 'Total straight or equivalent length (' + (metric ? 'm)' : 'ft)');
    row.querySelector('[data-caption="bore"]').textContent = 'Actual inside diameter (' + (metric ? 'mm)' : 'in)');
    row.querySelector('[data-caption="drop"]').textContent = (pressure(kind) ? 'Pressure drop' : 'Component head') + ' (' + kind + ')';
  }
  function refresh() {
    Array.from(rows.children).forEach((row, i) => { row.querySelector('legend').textContent = 'Item ' + (i+1); });
    $('headDensityLabel').hidden = !Array.from(rows.children).some(row => pressure(row.elements.namedItem('kind').value));
    result.replaceChildren();
  }
  function add(saved) {
    const row = template.cloneNode(true);
    if (saved) for (const key of keys) row.elements.namedItem(key).value = saved[key];
    updateRow(row);
    rows.append(row);
    return row;
  }
  function capture() {
    return Array.from(rows.children, row => Object.fromEntries(keys.map(key => [key, row.elements.namedItem(key).value])));
  }
  function validRows(saved) {
    return Array.isArray(saved) && saved.every(row => row && kinds.includes(row.kind) &&
      keys.every(key => typeof row[key] === 'string'));
  }
  function restore(saved) {
    rows.replaceChildren();
    if (validRows(saved)) saved.forEach(add);
    else add();
    refresh();
  }
  add(); refresh();
  function edited() {
    refresh();
    rows.dispatchEvent(new Event('input', {bubbles:true}));
  }
  $('headBlank').onclick = () => {
    const job=calculatorTasks.homeCircuitJob();
    if(job){activeJob.blankInJob(job);return;}
    calculatorTasks.restore('headCard', () => '');
    const note = $('headCard').querySelector('.jobCopyNote');
    note.hidden = true;
    note.textContent = '';
    calculatorTasks.remember('headCard');
    $('headFlow').focus();
  };
  $('headAdd').onclick = () => { const row = add(); edited(); row.elements.namedItem('item').focus(); };
  rows.addEventListener('click', event => {
    if (event.target.closest('[data-remove]')) {
      event.target.closest('fieldset').remove();
      edited();
      $('headAdd').focus();
    }
  });
  rows.addEventListener('change', event => {
    if (event.target.name === 'kind') {
      const row = event.target.closest('fieldset');
      for (const key of ['length','bore','factor','drop','rating']) row.elements.namedItem(key).value = '';
      updateRow(row);
      refresh();
    }
  });
  form.addEventListener('input', () => result.replaceChildren());
  form.addEventListener('change', () => result.replaceChildren());

  function positive(field) {
    const n = field.valueAsNumber;
    if (!Number.isFinite(n) || n <= 0) throw Error('Enter a positive value for ' + field.labels[0].textContent.trim() + '.');
    return n;
  }
  function feetOfHead(row, gpm) {
    const fields = row.elements, kind = fields.namedItem('kind').value;
    if (pipe(kind)) {
      const metric = kind === 'pipeMetric';
      const length = positive(fields.namedItem('length')) / (metric ? 0.3048 : 1);
      const diameter = positive(fields.namedItem('bore')) / (metric ? 304.8 : 12);
      const speed = (gpm * 231 / 1728 / 60) / (Math.PI * (diameter / 2) ** 2);
      return darcyHead(length, diameter, speed, positive(fields.namedItem('factor')), 32.174);
    }
    const rating = positive(fields.namedItem('rating'));
    if (Math.abs(rating - gpm) > gpm * 1e-6) throw Error('Use a component loss rated at ' + fmt(gpm) + ' US GPM.');
    const loss = fields.namedItem('drop').valueAsNumber;
    if (!Number.isFinite(loss) || loss < 0) throw Error('Enter a nonnegative component loss.');
    if (pressure(kind)) {
      const psi = kind === 'psi' ? loss : loss / 6.894757293168;
      return psi * 144 / positive($('headDensity'));
    }
    return kind === 'm' ? loss / 0.3048 : loss;
  }
  form.onsubmit = event => {
    event.preventDefault();
    result.replaceChildren();
    let itemNumber = 0;
    try {
      const flow = positive($('headFlow'));
      if (!rows.children.length) throw Error('Add at least one circuit item.');
      const table = document.createElement('table');
      const header = table.createTHead().insertRow();
      for (const label of ['Item','Head (ft)','Source']) {
        const cell = document.createElement('th'); cell.textContent = label; header.append(cell);
      }
      const body = table.createTBody();
      let total = 0;
      for (const row of rows.children) {
        itemNumber++;
        const name = row.elements.namedItem('item').value.trim(), source = row.elements.namedItem('source').value.trim();
        if (!name) throw Error('Enter an item name.');
        const head = feetOfHead(row, flow);
        if (!source) throw Error('Enter the source of the loss data.');
        total += head;
        if (!Number.isFinite(total) || (head === 0 && (pipe(row.elements.namedItem('kind').value) || row.elements.namedItem('drop').valueAsNumber > 0))) {
          throw Error('Inputs are outside the supported range.');
        }
        const line = body.insertRow();
        for (const value of [name, fmt(head), source]) line.insertCell().textContent = value;
      }
      const summary = document.createElement('strong');
      summary.textContent = fmt(total) + ' ft of head at ' + fmt(flow) + ' US GPM';
      result.append(summary, table);
    } catch (error) {
      result.textContent = (itemNumber ? 'Item ' + itemNumber + ': ' : '') + error.message;
    }
  };
  return {capture, validRows, restore, offerFlow};
})();
