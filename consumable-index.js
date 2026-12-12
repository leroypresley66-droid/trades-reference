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

  // Only reviewed product/market matches may combine nominal inch and metric rows.
  const comparisonId = 'lincoln-fleetweld-5p-plus-e6010-smaw-c110-202310';
  const comparisons = new Map();
  function currentComparison(record, size, polarity) {
    const sources = [];
    const publications = new Set();
    for (const table of record.sourceTables) {
      const row = table.currentRanges.find(r => r.polarities.includes(polarity) &&
        (r.diameterIn != null ? r.diameterIn === size.diameterIn :
          Number.isFinite(size.nominalDiameterMm) && r.diameterMm === size.nominalDiameterMm));
      if (!row || !Number.isFinite(row.minA) || !Number.isFinite(row.maxA) ||
          row.minA <= 0 || row.minA > row.maxA || !table.edition || !table.sourceUrl) continue;
      const document = table.sourceUrl.split(/[?#]/)[0];
      if (publications.has(document) || sources.some(s => s.table.edition === table.edition || s.table.key === table.key)) continue;
      publications.add(document);
      sources.push({table, row});
    }
    if (!sources.length) return null;
    const section = element('section', '');
    section.append(element('strong', polarity + ' · ' + sources.length + (sources.length === 1 ? ' publication' : ' publications')));
    if (sources.length > 1) {
      const reference = record.calculatedReference;
      const checked = reference.ranges.find(r => r.diameterIn === size.diameterIn);
      if (polarity !== reference.polarity || !checked || sources.length !== checked.count ||
          !sources.every(s => checked.sourceKeys.includes(s.table.key))) return null;
      const lows = sources.map(s => s.row.minA);
      const highs = sources.map(s => s.row.maxA);
      const mean = values => +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(2);
      const low = mean(lows), high = mean(highs);
      const start = Math.max(...lows), end = Math.min(...highs);
      if (low !== checked.meanMinA || high !== checked.meanMaxA) return null;
      const conflict = Math.min(...lows) !== start || Math.max(...highs) !== end;
      section.append(element('p', 'Calculated average ' + low + '–' + high + ' A'),
        element('p', (conflict ? 'Published ranges differ. ' : 'Published ranges agree. ') +
          (start > end ? 'No common range.' : 'Common overlap ' + start + '–' + end + ' A')));
    }
    for (const {table, row} of sources) {
      const line = element('div', row.minA + '–' + row.maxA + ' A · ');
      const link = sourceLink(table.sourceUrl);
      link.textContent = table.edition + (row.diameterMm ? ' · ' + row.diameterMm + ' mm' : '');
      line.append(link);
      section.append(line);
    }
    return section;
  }

  function addComparison(record) {
    const catalog = record.sourceTables.find(t => t.key === 'catalog');
    for (const size of catalog.currentRanges) {
      const title = record.product + ' · E6010 ' + electrodeSize(size);
      const panel = element('details', '');
      panel.append(element('summary', title), element('p', record.applicability));
      const options = new Map();
      for (const polarity of size.polarities) {
        const section = currentComparison(record, size, polarity);
        if (!section) continue;
        options.set(polarity, section);
        panel.append(section);
      }
      if (!options.size) continue;
      const note = element('p', 'Comparison only. Each publication counts once per endpoint. Follow the applicable WPS and manufacturer limits. No thickness adjustment or automatic setting.');
      panel.append(note);
      const label = 'E6010 ' + electrodeSize(size) + ' · Fleetweld 5P+';
      comparisons.set(label, {title, options, note});
      entries.push({panel, terms: normalize([title, 'SMAW stick all positions mild steel carbon steel', ...options.keys()].join(' '))});
      results.append(panel);
    }
  }

  function showStickRange() {
    if ($('industrialProcess').value !== 'SMAW' || $('indGas').value !== 'None') return false;
    const material = $('industrialMaterial').value;
    const wire = $('indWire').value;
    if (material === 'Carbon steel' && wire.endsWith(' · Fleetweld 5P+')) {
      const entry = comparisons.get(wire);
      const section = entry?.options.get($('indPol').value);
      const out = $('recResult');
      if (section) out.replaceChildren(element('strong', entry.title), section.cloneNode(true), entry.note.cloneNode(true));
      else out.textContent = 'No reviewed Fleetweld 5P+ range available for this size and polarity.';
      return true;
    }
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
      if (record.id === comparisonId && record.verificationStatus.startsWith('source-checked')) addComparison(record);
      if (reviewedRods.has(record.id) && /^(source-checked|independently validated)/.test(record.verificationStatus)) {
        addRod(record);
      }
    }
    filter();
  });
  return {showStickRange};
})();
