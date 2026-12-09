(() => {
  const byId = id => document.getElementById(id);
  const query = byId('codeLibrarySearch');
  const groups = [...document.querySelectorAll('#codes .codeLibraryGroup')];
  const sections = 'i ii iii iv v vi vii viii ix x xi xii xiii'.split(' ');
  const filler = new Set('a an and are can cover covers do does find for give how i in information is look looking me of on please show tell the to up what where which about'.split(' '));

  function terms(value) {
    const normalized = value.toLowerCase()
      .replace(/\b(asme|bpvc)\s+(?:section\s+)?nine\b/g, '$1 section ix')
      .replace(/\b(asme|bpvc)\s+(\d+)\b/g, '$1 section $2')
      .replace(/\bsection\s+(\d+)\b/g, (whole, number) =>
        sections[number - 1] ? 'section ' + sections[number - 1] : whole)
      .replace(/\b(?:section|bpvc)\s+(?=[ivx]+\b)/g, '')
      .replace(/\b(qw|b31|d1)\s*[-.]?\s*(\d+)/g, '$1$2')
      .replace(/\b(nfpa|api)\s*(?=\d)/g, '$1 ')
      .replace(/\bdiv(?:ision)?\.?\s*(?=\d)/g, 'division ')
      .replace(/\bqualif(?:y|ied|ications?)\b/g, 'qualification')
      .replace(/\b(welder|procedure|pipeline|vessel)s\b/g, '$1');
    return (normalized.match(/[a-z0-9]+(?:\.[0-9]+)*/g) || []).filter(word => !filler.has(word));
  }

  const entries = groups.flatMap(group => {
    const heading = group.querySelector('h3').textContent;
    let family = '';
    if (heading.startsWith('BPVC')) family = 'asme bpvc';
    if (heading.startsWith('B31')) family = 'asme b31';
    return [...group.querySelectorAll('.codeLibraryEntry')].map(node => {
      const title = node.querySelector('strong')?.textContent || node.querySelector('p').firstChild.textContent;
      const body = [...node.querySelector('p').childNodes].map(child => child.textContent).join(' ');
      return {
        node, heading,
        title: new Set(terms(title)),
        words: new Set(terms([family, heading, body, node.dataset.keywords].join(' ')))
      };
    });
  });

  function matches(value) {
    const words = [...new Set(terms(value))];
    if (!words.length) return [];
    return entries.filter(entry => words.every(word => entry.words.has(word)))
      .sort((a, b) => words.filter(word => b.title.has(word)).length -
                      words.filter(word => a.title.has(word)).length);
  }

  const documents = {
    b319: {
      title: 'ASME B31.9-2014', year: '2014', item: 'pub.cfr.asme.b31.09.2014',
      file: 'asme.b31.09.2014.pdf', pages: 88, start: 13,
      bookmarks: [['Cover', 1], ['Contents', 5], ['Scope · §900', 13], ['Design · §901', 21]]
    },
    ix: {
      title: 'ASME BPVC Section IX-2010', year: '2010', item: 'gov.law.asme.bpvc.ix.2010',
      file: 'asme.bpvc.ix.2010.pdf', pages: 357, start: 7,
      bookmarks: [['Title page', 3], ['Contents', 7]]
    }
  };

  function makeReader(doc, expanded) {
    const reader = document.createElement('details');
    reader.className = 'code-reader';
    const heading = document.createElement('summary');
    heading.textContent = 'Read ' + doc.title + ' · historical edition';
    reader.append(heading);
    reader.open = expanded;
    reader.addEventListener('toggle', () => {
      if (!reader.open || reader.querySelector('form')) return;
      const base = 'https://archive.org/download/' + doc.item + '/';
      const controls = document.createElement('form');
      controls.className = 'page-controls';
      // Only fixed interface markup goes here. The remote scan is loaded as an image.
      controls.innerHTML = '<button type="button" data-prev>Previous</button><label>Scan page <input type="number" min="1" step="1" required></label><span></span><button>Go</button><button type="button" data-next>Next</button><button type="button" data-zoom aria-pressed="false">Zoom</button>';
      const number = controls.querySelector('input');
      number.max = String(doc.pages);
      controls.querySelector('span').textContent = 'of ' + doc.pages;
      const prev = controls.querySelector('[data-prev]');
      const next = controls.querySelector('[data-next]');
      const zoom = controls.querySelector('[data-zoom]');
      const jumps = document.createElement('select');
      jumps.setAttribute('aria-label', 'Jump to a section of ' + doc.title);
      jumps.add(new Option('Jump to…', ''));
      doc.bookmarks.forEach(([name, page]) => jumps.add(new Option(name, String(page))));
      const view = document.createElement('div');
      view.className = 'scan-view';
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry page';
      const pdf = document.createElement('a');
      pdf.href = base + doc.file;
      pdf.target = '_blank';
      pdf.rel = 'noopener noreferrer';
      pdf.textContent = 'Original PDF · ' + doc.title;
      reader.append(jumps, controls, status, retry, view, pdf);
      let current = doc.start;
      function show(page) {
        if (!Number.isInteger(page) || page < 1 || page > doc.pages) return;
        current = page;
        number.value = String(page);
        prev.disabled = page === 1;
        next.disabled = page === doc.pages;
        jumps.value = doc.bookmarks.some(([, p]) => p === page) ? String(page) : '';
        retry.hidden = true;
        status.textContent = 'Loading scan page ' + page + '…';
        const image = document.createElement('img');
        image.alt = doc.title + ', scan page ' + page;
        image.onload = () => {
          if (view.firstChild === image) status.textContent = '';
        };
        image.onerror = () => {
          if (view.firstChild !== image) return;
          image.hidden = true;
          status.textContent = 'Scan page unavailable. Check your connection and retry, or open the original PDF.';
          retry.hidden = false;
        };
        view.replaceChildren(image);
        view.scrollTo(0, 0);
        image.src = base + 'page/n' + (page - 1) + '_w1200.jpg';
      }
      prev.onclick = () => show(current - 1);
      next.onclick = () => show(current + 1);
      controls.onsubmit = event => { event.preventDefault(); show(number.valueAsNumber); };
      jumps.onchange = () => { if (jumps.value) show(Number(jumps.value)); };
      retry.onclick = () => show(current);
      zoom.onclick = () => zoom.setAttribute('aria-pressed', String(view.classList.toggle('zoomed')));
      show(current);
    });
    return reader;
  }

  function attachReader(container, entry, search, first) {
    const doc = documents[entry.node.dataset.reader];
    if (!doc) return;
    const years = search.match(/\b(?:19|20)\d{2}\b/g) || [];
    if (years.length && !years.includes(doc.year)) return;
    const words = terms(search);
    const specific = words.includes('b319') || words.includes('ix');
    container.append(makeReader(doc, first && specific));
  }

  function answer(entry, search, first) {
    const result = document.createElement('article');
    const label = document.createElement('small');
    label.textContent = entry.heading;
    result.append(label, entry.node.querySelector('p').cloneNode(true));
    attachReader(result, entry, search, first);
    return result;
  }

  function lookup() {
    const active = Boolean(query.value.trim());
    const found = active ? matches(query.value) : [];
    groups.forEach(group => { group.hidden = active; });
    byId('historicalCodeNote').hidden = active;
    byId('codeSearchResults').replaceChildren(...found.map((entry, i) => answer(entry, query.value, i === 0)));
    byId('codeSearchStatus').textContent = !active ? '' : found.length
      ? found.length + (found.length === 1 ? ' matching reference' : ' matching references')
      : 'No matching answer in the saved references. Try a code number, clause, or a shorter topic.';
  }

  entries.forEach(entry => attachReader(entry.node, entry, '', false));
  query.addEventListener('input', lookup);
  const field = byId('fieldSearch');
  field.addEventListener('input', () => {
    const panel = byId('fieldCodeMatch');
    const found = matches(field.value);
    panel.hidden = !found.length;
    panel.replaceChildren();
    if (!found.length) return;
    const more = document.createElement('button');
    more.type = 'button';
    more.textContent = 'Open code lookup';
    more.onclick = () => {
      document.querySelector('#tabs [data-tab="codes"]').click();
      query.value = field.value;
      lookup();
      query.focus();
    };
    panel.append(answer(found[0], field.value, true), more);
  });
})();
