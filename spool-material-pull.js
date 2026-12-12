// A fitting belongs to the spool. Calculator takeouts describe joints and may share a fitting.
const spoolMaterialPull = (() => {
  const panel = $('materialPull'), dialog = $('materialDialog'), rows = $('materialRows');
  const fields = {size:$('materialSize'), type:$('materialType'), spec:$('materialSpec'), qty:$('materialQty')};
  const add = $('materialAdd'), save = $('materialSave'), remove = $('materialRemove'), cancel = $('materialCancel');
  const clean = value => value.trim().replace(/\s+/g,' ');
  const schedule = value => clean(value).replace(/^sch(?:edule)?\.?\s+/i,'Schedule ');
  const key = item => JSON.stringify([nominalSize(item.size),clean(item.type),schedule(item.spec)].map(value=>value.toLowerCase()));

  let activeId, editing, saving = false;

  function nominalSize(value) {
    const size = clean(value);
    const nps = /^(?:NPS\s*)?(\d+(?:\.\d+|[ -]\d+\/\d+|\/\d+)?)\s*(?:in\.?|["″])?$/i.exec(size);
    if (nps) return 'NPS '+nps[1].replace(' ','-');
    return size.replace(/^dn\s*(\d+)$/i,'DN $1');
  }

  function validItem(item) {
    return item && typeof item.size === 'string' && clean(item.size) &&
      typeof item.type === 'string' && clean(item.type) && typeof item.spec === 'string' &&
      Number.isSafeInteger(item.qty) && item.qty > 0;
  }

  function valid(items) {
    return items === undefined || (Array.isArray(items) && items.every(validItem) &&
      new Set(items.map(key)).size === items.length);
  }

  function pipeGroups(pieces,sizeOf) {
    const groups = new Map();
    for (const piece of pieces) {
      const nps = clean(sizeOf(piece));
      const thickness = schedule(piece.schedule || '').replace(/^Schedule /,'');
      const item = {size:nps ? 'NPS '+nps : 'Size unspecified',type:'Pipe pieces',
        spec:thickness ? 'Schedule '+thickness : 'Schedule unspecified'};
      const groupKey = key(item);
      if (!groups.has(groupKey)) groups.set(groupKey,{...item,qty:0n,marks:[]});
      const group = groups.get(groupKey);
      group.qty += BigInt(piece.qty);
      group.marks.push(piece.qty === 1 ? piece.mark : piece.mark+' × '+piece.qty);
    }
    return [...groups.values()];
  }

  function edit(item,persist) {
    if (saving) return;
    editing = {item,persist};
    for (const [name,input] of Object.entries(fields)) input.value = item?.[name] ?? (name === 'qty' ? 1 : '');
    $('materialDialogTitle').textContent = item ? 'Edit fitting' : 'Add fitting';
    $('materialError').textContent = '';
    remove.hidden = !item;
    dialog.showModal();
    fields.size.focus();
  }

  async function saveChange(item) {
    if (!editing || saving) return;
    const {item:original,persist} = editing;
    const spoolId = activeId;
    saving = save.disabled = remove.disabled = cancel.disabled = true;
    try {
      await persist(items => {
        const index = original ? items.findIndex(entry=>key(entry)===key(original)) : -1;
        if (original && items[index]?.qty !== original.qty) throw Error('This fitting changed. Reopen it to try again.');
        const remaining = items.filter((_,i)=>i!==index);
        if (!item) return remaining;
        const match = remaining.findIndex(entry=>key(entry)===key(item));
        if (match < 0) return [...remaining,item];
        if (original) throw Error('This size, type and specification already has a row. Edit that quantity instead.');
        const qty = remaining[match].qty + item.qty;
        if (!Number.isSafeInteger(qty)) throw Error('Enter a smaller quantity.');
        remaining[match] = {...remaining[match],qty};
        return remaining;
      });
      if (dialog.open) dialog.close();
      if (activeId === spoolId) {
        $('materialStatus').textContent = item ? 'Fitting saved.' : 'Fitting removed.';
        add.focus();
      }
    } catch (error) {
      $('materialError').textContent = error.message;
    } finally {
      saving = save.disabled = remove.disabled = cancel.disabled = false;
    }
  }

  $('materialForm').onsubmit = event => {
    event.preventDefault();
    const item = {size:nominalSize(fields.size.value),type:clean(fields.type.value),
      spec:schedule(fields.spec.value),qty:Number(fields.qty.value)};
    if (!validItem(item)) {
      $('materialError').textContent = 'Enter a size, fitting type and positive whole quantity.';
      return;
    }
    saveChange(item);
  };
  remove.onclick = () => saveChange(null);
  cancel.onclick = () => dialog.close();
  dialog.addEventListener('cancel',event => {
    if (saving) event.preventDefault();
  });

  function render(folder,spool,sizeOf,persist) {
    const selection = spool && JSON.stringify([folder.id,spool.id]);
    if (activeId !== selection) {
      activeId = selection;
      panel.open = false;
      if (dialog.open) dialog.close();
      $('materialStatus').textContent = '';
    }
    panel.hidden = !spool;
    rows.replaceChildren();
    if (!spool) return;
    $('materialHeading').textContent = spool.name + ' materials';
    add.onclick = () => edit(null,persist);
    const items = [...pipeGroups(spool.pieces,sizeOf),...(spool.materials || [])];
    items.sort((a,b)=>a.size.localeCompare(b.size,undefined,{numeric:true}) ||
      a.type.localeCompare(b.type) || a.spec.localeCompare(b.spec,undefined,{numeric:true}));
    for (const item of items) {
      const row = rows.insertRow();
      for (const value of [item.size,item.type,item.spec || 'Unspecified',String(item.qty)])
        row.insertCell().textContent = value;
      const actions = row.insertCell();
      if (item.marks) {
        const marks = document.createElement('small');
        marks.textContent = item.marks.join(', ');
        row.cells[1].append(document.createElement('br'),marks);
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Edit';
        button.setAttribute('aria-label','Edit '+[item.size,item.type,item.spec].filter(Boolean).join(' '));
        button.onclick = () => edit(item,persist);
        actions.append(button);
      }
    }
  }

  return {render,valid};
})();
