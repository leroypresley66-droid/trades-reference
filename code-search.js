(() => {
  const byId = id => document.getElementById(id);
  const query = byId('codeLibrarySearch');
  const browse = byId('codeLibraryBrowse');
  const groups = [...browse.querySelectorAll('.codeLibraryGroup')];
  // A notice can look like a year (21-1996). Keep reviewed identifiers intact.
  const notices = new Set([...browse.querySelectorAll('[data-notice]')].map(a => a.dataset.notice));
  const sections = 'i ii iii iv v vi vii viii ix x xi xii xiii'.split(' ');
  const filler = new Set('a an and are can cover covers do does find for give how i in information is look looking me of on please show tell the to up what where which about'.split(' '));

  function terms(value) {
    const normalized = value.toLowerCase()
      .replace(/\b\d{2}-\d{1,4}\b/g, id => notices.has(id) ? 'erratum' + id.replace('-', '') : id)
      .replace(/\b(asme|bpvc)\s+(?:section\s+)?nine\b/g, '$1 section ix')
      .replace(/\b(asme|bpvc)\s+(\d+)\b/g, '$1 section $2')
      .replace(/\bsection\s+(\d+)\b/g, (whole, number) =>
        sections[number - 1] ? 'section ' + sections[number - 1] : whole)
      .replace(/\b(?:section|bpvc)\s+i\b/g, 'sectionone')
      .replace(/\b(?:section|bpvc)\s+(?=[ivx]+\b)/g, '')
      .replace(/\b(qw|b31|d1)\s*[-.]?\s*(\d+)/g, '$1$2')
      .replace(/\b(nfpa|api)\s*(?=\d)/g, '$1 ')
      .replace(/\bdiv(?:ision)?\.?\s*(?=\d)/g, 'division ')
      .replace(/\bqualif(?:y|ied|ications?)\b/g, 'qualification')
      .replace(/\b(welder|procedure|pipeline|vessel)s\b/g, '$1');
    return (normalized.match(/[a-z0-9]+(?:\.[0-9]+)*/g) || []).filter(word => !filler.has(word));
  }

  const entries = groups.flatMap(group => {
    const category = group.closest('.codeCategory').querySelector(':scope > summary').textContent;
    const subgroup = group.querySelector(':scope > summary')?.textContent;
    const heading = subgroup ? category + ' · ' + subgroup : category;
    return [...group.querySelectorAll(':scope > .codeLibraryEntry')].map(node => {
      const title = node.querySelector('strong')?.textContent || node.querySelector('p').firstChild.textContent;
      const body = [...node.querySelector('p').childNodes].map(child => child.textContent).join(' ');
      const descriptor = node.dataset;
      const ids = [...node.querySelectorAll('[data-notice]')].map(a => a.dataset.notice);
      const edition = codeEditions[descriptor.archive];
      const identifier = descriptor.standard || '';
      return {
        node, heading, identifier,
        title: new Set(terms(title)),
        words: new Set(terms([heading, body, identifier, edition?.year, descriptor.edition, identifier && 'code pdf', node.dataset.keywords, ...ids].join(' ')))
      };
    });
  });

  function matches(value) {
    const words = [...new Set(terms(value))];
    if (!words.length) return [];
    function score(entry) {
      let value = words.filter(word => entry.title.has(word)).length * 3;
      const info = entry.node.dataset;
      if (info.archive || info.publicPdf || info.onlinePdf) value++;
      return value;
    }
    return entries.filter(entry => words.every(word => entry.words.has(word)))
      .sort((a, b) => score(b) - score(a));
  }

  function makeReader(doc, expanded, uncorrected) {
    const reader = document.createElement('details');
    reader.className = 'code-reader';
    const heading = document.createElement('summary');
    heading.textContent = 'Read ' + doc.title + (uncorrected ? ' · uncorrected historical scan' : ' · historical edition');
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
      const bookmarks = doc.bookmarks || [['Cover', 1]];
      bookmarks.forEach(([name, page]) => jumps.add(new Option(name, String(page))));
      const view = document.createElement('div');
      view.className = 'scan-view';
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry page';
      const pdf = document.createElement('a');
      pdf.href = doc.fullPdf || base + doc.file;
      pdf.target = '_blank';
      pdf.rel = 'noopener noreferrer';
      pdf.textContent = (uncorrected ? 'Uncorrected base PDF · ' : 'Original PDF · ') + doc.title;
      reader.append(jumps, controls, status, retry, view, pdf);
      let current = doc.start || 1;
      function show(page) {
        if (!Number.isInteger(page) || page < 1 || page > doc.pages) return;
        current = page;
        number.value = String(page);
        prev.disabled = page === 1;
        next.disabled = page === doc.pages;
        jumps.value = bookmarks.some(([, p]) => p === page) ? String(page) : '';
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
    // Reference-only designations do not promise a downloadable or device reader.
    if (!entry.identifier || entry.node.hasAttribute('data-reference-only')) return;
    const info = entry.node.dataset;
    const doc = codeEditions[info.archive];
    const errata = entry.node.querySelector(':scope > .code-errata');
    const words = terms(search);
    const years = words.filter(word => /^(?:19|20)\d{2}$/.test(word));
    const designator = terms(entry.identifier).filter(w => !['asme', 'bpvc', 'aws', 'api', 'nfpa', 'cfr'].includes(w));
    const exact = first && (designator.length > 0 && designator.every(w => words.includes(w)) ||
      (entry.identifier === 'NFPA 70' && words.includes('nec')));
    if (doc && (!years.length || years.includes(doc.year))) {
      if (doc.fullPdf) {
        const pdfLink = document.createElement('a');
        pdfLink.className = 'code-full-pdf';
        pdfLink.href = doc.fullPdf;
        pdfLink.target = '_blank';
        pdfLink.rel = 'noopener noreferrer';
        pdfLink.textContent = (errata ? 'Open uncorrected base PDF · ' : 'Open complete PDF · ') + doc.title + ' · ' + doc.sizeMb + ' MB';
        container.append(pdfLink);
      }
      container.append(makeReader(doc, exact, !!errata));
    }

    if (info.onlinePdf && (!years.length || years.includes(info.edition))) {
      const panel = document.createElement('details');
      panel.className = 'pdf-reader';
      const summary = document.createElement('summary');
      summary.textContent = 'Read ' + entry.identifier + ' · ' + info.edition + ' archived PDF';
      panel.append(summary);
      panel.open = exact;
      panel.ontoggle = () => {
        if (!panel.open || panel.querySelector('iframe')) return;
        if (!navigator.pdfViewerEnabled) {
          if (!panel.querySelector('p')) {
            const message = document.createElement('p');
            message.textContent = 'Save the original PDF above, then choose it in the on-device reader below.';
            panel.append(message);
          }
          return;
        }
        const frame = document.createElement('iframe');
        frame.title = summary.textContent;
        frame.className = 'public-pdf-frame';
        frame.referrerPolicy = 'no-referrer';
        frame.src = info.onlinePdf;
        panel.append(frame);
      };
      container.append(panel);
    }
    const pdf = document.createElement('trades-pdf-reader');
    pdf.dataset.standard = entry.identifier;
    if (info.publicPdf && (!years.length || years.includes(info.edition))) {
      pdf.dataset.source = info.publicPdf;
      pdf.dataset.title = 'Read ' + entry.identifier + ' · ' + info.edition + ' annual edition';
      if (exact) pdf.setAttribute('expanded', '');
    } else {
      pdf.dataset.title = 'Read your PDF · ' + entry.identifier;
      if (!doc && !info.onlinePdf) pdf.dataset.access = 'Public full text for this edition has yet to be verified.';
    }
    container.append(pdf);
  }

  function answer(entry, search, first) {
    const result = document.createElement('article');
    const label = document.createElement('small');
    label.textContent = entry.heading;
    result.append(label, entry.node.querySelector('p').cloneNode(true));
    // Keep search and browse independent. A field guide has no archive of its own.
    const guide = entry.node.querySelector(':scope > .code-field-guide, :scope > .code-errata');
    if (guide) {
      const copy = guide.cloneNode(true);
      copy.open = first;
      result.append(copy);
    }
    attachReader(result, entry, search, first);
    return result;
  }

  function lookup() {
    const active = Boolean(query.value.trim());
    const found = active ? matches(query.value) : [];
    browse.hidden = active;
    byId('historicalCodeNote').hidden = active;
    byId('codeSearchResults').replaceChildren(...found.map((entry, i) => answer(entry, query.value, i === 0)));
    if (active && !found.length) {
      const reader = document.createElement('trades-pdf-reader');
      reader.dataset.title = 'Read a PDF from this device';
      reader.dataset.standard = query.value.trim().toUpperCase();
      byId('codeSearchResults').append(reader);
    }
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
