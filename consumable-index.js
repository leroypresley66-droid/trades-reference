// The chart family is a search aid. Exact product conditions stay with each row.
const consumableIndex = (() => {
  const search = $('consumableQuery');
  const results = $('consumableResults');
  const families = {GMAW: 'ER70S-6', 'FCAW-G': 'E71T-1', MCAW: 'E70C-6M'};
  const reviewedRods = new Set([
    'lincoln-techrod-308-308l-16-smaw-202508',
    'lincoln-techrod-316-316l-16-smaw-202508'
  ]);
  const rods = [];
  const entries = [];
  const normalize = text => text.toLowerCase().replaceAll('₂', '2').replace(/[^a-z0-9]/g, '');

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function sourceLink(url) {
    const link = element('a', 'View product source');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function addEntry(title, context, keywords, headers, rows, url) {
    const panel = document.createElement('details');
    panel.append(element('summary', title), element('p', context));
    const table = document.createElement('table');
    table.className = 'quick-settings';
    const heading = table.createTHead().insertRow();
    for (const label of headers) heading.append(element('th', label));
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    panel.append(table, sourceLink(url));
    entries.push({panel, terms: normalize(title + ' ' + keywords)});
    results.append(panel);
    return panel;
  }

  for (const chart of Object.values(wireCharts)) {
    const family = families[chart.process];
    const hasRate = chart.rows.some(row => row.length > 4);
    const headers = ['Feed IPM', 'Amps', 'Volts'];
    if (hasRate) headers.push(chart.melt ? 'Melt lb/h' : 'Deposit lb/h');
    const rows = chart.rows.map(([feed, amps, low, high, rate]) => {
      const cells = [feed, amps, low === high ? low : low + '–' + high];
      if (hasRate) cells.push(rate ?? '—');
      return cells;
    });
    const context = chart.process + ' · ' + family + ' family comparison. Confirm the exact classification and setup on the product sheet.';
    const keywords = [chart.process, family, chart.gas, chart.process === 'GMAW' ? 'MIG' : ''].join(' ');
    const panel = addEntry(wireChartLabel(chart), context, keywords, headers, rows, chart.source);
    if (rows.length < 2) continue;

    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'decimal';
    input.step = 'any';
    input.placeholder = rows[0][0] + '–' + rows.at(-1)[0];
    const label = element('label', 'Check wire feed (IPM)');
    label.append(input);
    const output = document.createElement('p');
    output.setAttribute('role', 'status');
    input.addEventListener('input', () => {
      output.textContent = '';
      if (!input.value) return;
      const point = lookupWireRows(chart.rows, input.valueAsNumber);
      if (point.range) {
        output.textContent = 'Enter ' + point.range.join('–') + ' IPM for this chart.';
        return;
      }
      const volts = [...new Set([point.minV, point.maxV].map(v => +v.toFixed(2)))].join('–');
      const basis = point.interpolated ? 'Interpolated estimate' : 'Chart point';
      output.textContent = basis + ' · ' + point.amps + ' A · ' + volts + ' V';
    });
    panel.querySelector('table').before(label, output);
  }

  function filter() {
    const tokens = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    // A dual gas classification search returns the family for comparison.
    const queryTerms = tokens.map(token => /^(e)?71t1cm$/.test(token) ? '71t1' : token);
    let count = 0;
    for (const {panel, terms} of entries) {
      panel.hidden = !queryTerms.every(token => terms.includes(token));
      if (!panel.hidden) count++;
    }
    $('consumableCount').textContent = count ? count + (count === 1 ? ' matching chart' : ' matching charts') : 'No matching charts. Try a shorter name or another size.';
  }

  function addRod(record) {
    rods.push(record);
    const sizes = record.currentRanges.map(electrodeSize);
    const title = record.product + ' · ' + record.classification.join(' / ');
    const context = 'SMAW · ' + record.polarities.join(' or ') + '. ' + record.applicability + ' ' + record.limitations;
    addEntry(title, context, ['SMAW stick', ...sizes, ...record.materialGrades, ...record.polarities].join(' '),
      ['Size', 'Current range'], record.currentRanges.map(row => [electrodeSize(row), row.minA + '–' + row.maxA + ' A']), record.sourceUrl);
  }

  function showStickRange() {
    if ($('industrialProcess').value !== 'SMAW' || $('indGas').value !== 'None') return false;
    const material = $('industrialMaterial').value;
    if (!material.startsWith('Stainless steel ')) return false;
    const grades = material.slice('Stainless steel '.length).split('/');
    const [classification, size] = $('indWire').value.split(' ');
    for (const record of rods) {
      if (!record.classification.includes(classification) || !grades.every(g => record.materialGrades.includes(g))) continue;
      const row = record.currentRanges.find(r => electrodeSize(r) === size + ' in');
      if (!row || !record.polarities.includes($('indPol').value)) continue;
      const out = $('recResult');
      if (!['Flat', 'Horizontal', 'Overhead'].includes($('indPos').value)) {
        out.textContent = 'Confirm progression and position. Tech-Rod excludes vertical down.';
        return true;
      }
      out.replaceChildren(element('strong', record.product + ' · ' + electrodeSize(row)),
        element('p', row.minA + '–' + row.maxA + ' A · ' + $('indPol').value + ' · Published range for this product only.'),
        element('p', record.applicability + ' ' + record.limitations), sourceLink(record.sourceUrl));
      return true;
    }
    return false;
  }

  $('browseConsumables').addEventListener('click', () => {
    $('consumableIndex').open = true;
    search.focus();
    $('consumableIndex').scrollIntoView({block: 'start'});
  });
  search.addEventListener('input', filter);
  filter();
  settingsRecords.then(records => {
    if (!records) {
      results.before(element('p', 'Electrode data unavailable. Reconnect and reload to refresh the register.'));
      return;
    }
    for (const record of records) {
      if (reviewedRods.has(record.id) && /^(source-checked|independently validated)/.test(record.verificationStatus)) {
        addRod(record);
      }
    }
    filter();
  });
  return {showStickRange};
})();
