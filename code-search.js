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

  function answer(entry) {
    const result = document.createElement('article');
    const label = document.createElement('small');
    label.textContent = entry.heading;
    result.append(label, entry.node.querySelector('p').cloneNode(true));
    return result;
  }

  function lookup() {
    const active = Boolean(query.value.trim());
    const found = active ? matches(query.value) : [];
    groups.forEach(group => { group.hidden = active; });
    byId('historicalCodeNote').hidden = active;
    byId('codeSearchResults').replaceChildren(...found.map(answer));
    byId('codeSearchStatus').textContent = !active ? '' : found.length
      ? found.length + (found.length === 1 ? ' matching reference' : ' matching references')
      : 'No matching answer in the saved references. Try a code number, clause, or a shorter topic.';
  }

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
    panel.append(answer(found[0]), more);
  });
})();
