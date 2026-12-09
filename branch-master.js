// First-piece records use the existing local notes and JSON backup path.
let branchMaster;

function branchInches(raw) {
  const value = raw.trim();
  if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return Number(value);
  const fraction = /^(?:(\d+)[ -])?(\d+)\/(\d+)$/.exec(value);
  if (!fraction || Number(fraction[3]) === 0) return NaN;
  return Number(fraction[1] || 0) + Number(fraction[2]) / Number(fraction[3]);
}

function showBranchMaster(geometry, rows) {
  const key = JSON.stringify(geometry);
  if (branchMaster?.key === key) {
    $('ordMaster').hidden = false;
    return true;
  }
  if (branchMaster?.dirty && !confirm('Replace the unsaved first-piece list with this layout?')) {
    $('ordResult').textContent = 'Previous layout retained below. Its dimensions are shown with the list.';
    $('ordMaster').hidden = false;
    return false;
  }

  const {header, branch, angle, offset, n, den} = geometry;
  const summary = 'Header OD ' + header + ' in · Branch OD ' + branch + ' in · ' + angle +
    '° · Offset ' + offset + ' in · ' + n + ' stations · nearest 1/' + den + ' in';
  branchMaster = {key, summary, rows, dirty:false};
  $('ordSave').disabled = false;
  const geometryLabel = document.createElement('p');
  geometryLabel.textContent = summary;
  $('ordGuide').replaceChildren(geometryLabel);
  // All interpolated station numbers come from the calculator's division selector.
  const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawing.setAttribute('viewBox','0 0 300 130');
  drawing.style.maxWidth = '320px';
  drawing.setAttribute('role','img');
  drawing.setAttribute('aria-label','From the free end, station 0 at top. Count clockwise toward positive offset at station ' + n/4);
  drawing.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="77" cy="65" r="37"/><path d="M77 28v8 M114 65h-8 M77 102v-8 M40 65h8 M89 17q24 5 34 29l-8-4m8 4 1-9"/></g>' +
    '<g fill="currentColor" font-size="14" text-anchor="middle"><text x="77" y="19">0</text><text x="128" y="70">'+n/4+'</text><text x="77" y="121">'+n/2+'</text><text x="24" y="70">'+3*n/4+'</text></g>' +
    '<g fill="currentColor" font-size="13"><text x="150" y="55">From branch free end</text><text x="150" y="77">Count clockwise</text></g>';
  $('ordGuide').append(drawing);
  const wrap = document.createElementNS(drawing.namespaceURI, 'svg');
  wrap.setAttribute('viewBox','0 0 360 116');
  wrap.setAttribute('role','img');
  wrap.setAttribute('aria-label','Unrolled calculated cutbacks from the square line, clockwise from station 0. Schematic.');
  wrap.style.maxWidth = '440px';
  const depths = rows.map(row => branchInches(row[1]));
  const max = Math.max(...depths) || 1;
  const points = depths.map((depth,i) => [15+330*i/n, 30+60*depth/max]);
  const guides = points.map(([x,y]) => 'M'+x+' 30V'+y).join(' ');
  wrap.innerHTML = '<g fill="currentColor" font-size="13"><text x="15" y="17">Square line · calculated cutbacks</text><text x="12" y="110">0</text><text x="310" y="110">'+n+' / 0</text></g>' +
    '<g fill="none" stroke="currentColor"><path d="M15 30H345" stroke-dasharray="4 3"/><path d="'+guides+'" opacity=".55"/><polyline stroke-width="2" points="'+points.map(p=>p.join(',')).join(' ')+'"/></g>';
  $('ordGuide').append(wrap);
  $('ordAdjust').open = false;
  pipeTable('ordFitRows',['Station','Calculated (in)','As-fit (in)'],rows.slice(0,-1));
  for (const tr of $('ordFitRows').querySelectorAll('tbody tr')) {
    const field = document.createElement('input');
    field.setAttribute('aria-label','As-fit station ' + tr.cells[0].textContent);
    field.maxLength = 24;
    tr.insertCell().append(field);
  }
  $('ordName').value = '';
  $('ordFinished').value = '';
  $('ordStatus').textContent = '';
  $('ordMaster').hidden = false;
  return true;
}

$('ordMaster').addEventListener('input', () => {
  branchMaster.dirty = true;
  $('ordStatus').textContent = '';
  $('ordSave').disabled = false;
});
$('ordSave').onclick = () => {
  const name = $('ordName').value.trim();
  if (!name) {
    $('ordStatus').textContent = 'Enter a piece or template name.';
    $('ordName').focus();
    return;
  }
  const {summary, rows} = branchMaster;
  const lines = [name, summary, 'Set-on branch OD against header OD.',
    'Sight from the free end. Station 0 faces back along the header arrow. Count clockwise.',
    'Measure from the common square line toward the header. Station ' + (rows.length-1) + ' closes at 0.',
    'Station | Calculated in | As-fit in | Use in'];
  for (const [i, field] of Array.from($('ordFitRows').querySelectorAll('input')).entries()) {
    const measured = field.value.trim();
    if (measured && !Number.isFinite(branchInches(measured))) {
      $('ordStatus').textContent = 'Enter a nonnegative inch measurement at station ' + i + '.';
      field.focus();
      return;
    }
    const calculated = rows[i][1];
    lines.push([i, calculated, measured || '—', measured || calculated].join(' | '));
  }
  const finished = $('ordFinished').value.trim();
  if (finished) lines.push('Finished measurement: ' + finished);
  try {
    const notes = get('notes');
    notes.push({date:new Date().toLocaleString(), type:'Branch template', text:lines.join('\n')});
    put('notes',notes);
  } catch {
    $('ordStatus').textContent = 'Could not save on this device. Your entries are still here.';
    return;
  }
  branchMaster.dirty = false;
  $('ordSave').disabled = true;
  $('ordStatus').textContent = 'Saved to My Notes.';
  render();
};
