// Both the comparison and the cut calculators read the same center-to-face dimensions.
const fittingComparison = (() => {
  const catalogs = {
    [weldbend45]: {name:'Weldbend', series:'STD long radius', material:'A234 WPB carbon steel',
      source:'Weldbend Catalog 63, p. 38, dimension A', url:'https://www.weldbend.com/Catalog_63_English_Imperial.pdf#page=38'},
    [shaw45]: {name:'Shaw', series:'A403 welded long radius', material:'Stainless steel',
      source:'Shaw catalog, p. 24 (PDF p. 29), dimension B', url:'https://stainlessandalloy.com/pdf/stainless-and-alloy-catalog.pdf#page=29'}
  };
  const forms = {
    fitCard:{size:'fitNps', unit:'fitUnits', ends:['fitTA','fitTB'], series:['fitA','fitB']},
    offset45Card:{size:'offset45Size', unit:'offset45Unit', ends:['offset45A','offset45B'], series:['offset45Series','offset45Series']},
    rollingCard:{size:'rollSize', unit:'rollUnit', ends:['rollA','rollB'], series:['rollSeries','rollSeries']}
  };
  const columns = $('compareCatalogs');
  function catalogInches(key, size) {
    return fitLookup[key]?.[pipeSizes.indexOf(size)];
  }
  function published(key, size) {
    if (key === shaw45 && size === '3/4') return '7/16 in';
    const value = catalogInches(key,size);
    if (value == null) return '';
    return (key === shaw45 ? ordinateFraction(value) : String(value)) + ' in';
  }
  function render() {
    const size = $('fitNps').value;
    $('compareStatus').textContent = '';
    columns.replaceChildren();
    for (const [key, catalog] of Object.entries(catalogs)) {
      const dimension = published(key,size);
      const cell = document.createElement('section');
      const name = document.createElement('h3');
      name.textContent = catalog.name;
      const description = document.createElement('p');
      description.textContent = catalog.series + ' · ' + catalog.material + ' · butt-weld';
      const value = document.createElement('strong');
      value.textContent = dimension || 'Size not listed';
      const source = document.createElement('a');
      source.href = catalog.url;
      source.textContent = catalog.source;
      cell.append(name, description, value, source);
      if (dimension) {
        const selectable = catalogInches(key,size) != null;
        if (selectable) {
          const apply = document.createElement('button');
          apply.type = 'button';
          apply.textContent = 'Use this takeout';
          apply.onclick = () => choose(key,false);
          cell.append(apply);
        }
        const measure = document.createElement('button');
        measure.type = 'button';
        measure.textContent = selectable ? 'Enter measured takeout' : 'Measure this fitting';
        measure.onclick = () => choose(key,true);
        cell.append(measure);
      }
      columns.append(cell);
    }
    $('compareSize').textContent = 'NPS ' + size + ' · 45° long-radius elbows · center to face';
    $('compareConflict').hidden = size !== '3/4';
  }
  function choose(key, measure) {
    const side = $('compareEnd').value;
    const select = $('fit'+side), field = $('fitT'+side);
    select.value = key;
    select.dispatchEvent(new Event('change',{bubbles:true}));
    if (measure) {
      field.value = '';
      field.dispatchEvent(new Event('input',{bubbles:true}));
      field.focus();
    }
    $('compareStatus').textContent = (side === 'A' ? 'First' : 'Second') + ' end · ' + catalogs[key].name +
      (measure ? ' · Enter the measured center-to-face dimension.' : ' · Applied ' + field.value + ' ' + $('fitUnits').value + '.');
  }

  for (const form of Object.values(forms)) {
    const clear = () => form.ends.forEach(id => delete $(id).dataset.takeoutBasis);
    $(form.size).addEventListener('change',clear);
    form.ends.forEach((id,i) => {
      $(id).addEventListener('input',() => { $(id).dataset.takeoutBasis = 'measured'; });
      $(form.series[i]).addEventListener('change',() => { delete $(id).dataset.takeoutBasis; });
    });
  }
  $('angle').addEventListener('input',() => forms.rollingCard.ends.forEach(id => delete $(id).dataset.takeoutBasis));
  for (const id of ['fitA','fitB','fitTA','fitTB','fitUnits']) {
    $(id).addEventListener('input',() => { $('compareStatus').textContent = ''; });
  }
  $('fitNps').addEventListener('change',render);
  $('compareEnd').addEventListener('change',() => { $('compareStatus').textContent = ''; });
  render();

  function capture(card) {
    const form = forms[card];
    if (!form) return;
    return form.ends.map(id => $(id).dataset.takeoutBasis || 'catalog');
  }
  function restore(card, bases) {
    const form = forms[card];
    if (!form) return;
    form.ends.forEach((id,i) => {
      // Legacy snapshots stored dimensions without identifying how they were obtained.
      $(id).dataset.takeoutBasis = ['measured','catalog'].includes(bases?.[i]) ? bases[i] : 'saved';
    });
  }
  function sources(card) {
    const form = forms[card];
    if (!form) return [];
    const size = $(form.size).value, unit = $(form.unit).value;
    return form.ends.flatMap((id,i) => {
      const field = $(id), key = $(form.series[i]).value, catalog = catalogs[key];
      if (!catalog || !field.value || !published(key,size)) return [];
      const basis = field.dataset.takeoutBasis;
      const label = basis === 'measured' ? 'Measured' : basis === 'saved' ? 'Saved takeout' : 'Catalog';
      return [(i === 0 ? 'First' : 'Second') + ' end · ' + label + ' ' + field.value + ' ' + unit +
        ' · NPS ' + size + ' · ' + elbow45Labels[key] + ' · Published ' + published(key,size) + ' · ' + catalog.source];
    });
  }
  return {capture,restore,sources};
})();
