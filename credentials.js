// The wallet uses a device-local IndexedDB store, separate from ordinary record backups.
const credentialWallet = (() => {
  const wallet = $('credentialWallet'), editor = $('credentialEditor'), viewer = $('credentialViewer');
  const sides = ['front','back'];
  let database, viewing, editing, pendingPhotos;
  let listVersion = 0, listUrls = [], previewUrls = {}, viewerUrl;
  const sideLabel = side => side === 'front' ? 'Front' : 'Back';

  async function transaction(mode, work) {
    if (!database) database = new Promise((resolve,reject) => {
      const request = indexedDB.open('tradesCredentials', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('cards', {keyPath:'id'});
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); database = null; };
        resolve(db);
      };
    }).catch(error => { database = null; throw error; });
    const db = await database;
    return new Promise((resolve,reject) => {
      const tx = db.transaction('cards',mode);
      const request = work(tx.objectStore('cards'));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error || Error('The wallet change could not be saved.'));
    });
  }
  const readAll = () => transaction('readonly', store => store.getAll());
  function changeCard(id, change) {
    let changeError;
    return transaction('readwrite', store => {
      const read = store.get(id);
      read.onsuccess = () => {
        try {
          if (!read.result) throw Error('This credential was removed. Reopen the wallet.');
          const updated = change(read.result);
          if (!updated.front && !updated.back) throw Error('Add a front or back photo.');
          store.put(updated);
        } catch (error) { changeError = error; store.transaction.abort(); }
      };
    }).catch(error => { throw changeError || error; });
  }
  function releaseList() {
    listUrls.forEach(url => URL.revokeObjectURL(url));
    listUrls = [];
    $('credentialList').replaceChildren();
  }
  function button(label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.onclick = action;
    return element;
  }
  async function refreshList() {
    const version = ++listVersion;
    try {
      const cards = await readAll();
      if (version !== listVersion || !wallet.open) return;
      releaseList();
      $('walletStatus').textContent = cards.length ? '' : 'No credentials saved on this device.';
      cards.sort((a,b) => Number(b.pinned)-Number(a.pinned) || a.name.localeCompare(b.name));
      for (const card of cards) {
        const row = document.createElement('div');
        row.className = 'credRow';
        const open = button('', () => openViewer(card));
        open.className = 'credOpen';
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.src = URL.createObjectURL(card.front || card.back);
        listUrls.push(img.src);
        const title = document.createElement('span');
        title.textContent = card.name;
        if (card.expiry) {
          const date = document.createElement('small');
          date.textContent = 'Expires ' + card.expiry;
          title.append(date);
        }
        open.append(img,title);
        const pin = button(card.pinned ? 'Unpin' : 'Pin', async () => {
          pin.disabled = true;
          try { await changeCard(card.id, current => ({...current,pinned:!current.pinned})); await refreshList(); }
          catch (error) { $('walletStatus').textContent = error.message; pin.disabled = false; }
        });
        pin.setAttribute('aria-label',(card.pinned ? 'Unpin ' : 'Pin ') + card.name);
        pin.setAttribute('aria-pressed',String(card.pinned));
        row.append(open,pin);
        $('credentialList').append(row);
      }
    } catch (error) { $('walletStatus').textContent = 'Could not open device storage. ' + error.message; }
  }
  for (const opener of document.querySelectorAll('[data-open-credentials]')) opener.onclick = () => {
    wallet.showModal();
    refreshList();
  };
  wallet.onclose = () => { listVersion++; releaseList(); };
  for (const dialog of [wallet,viewer,editor]) {
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
  }

  function showSide(side) {
    const image = $('credentialImage');
    if (viewerUrl) URL.revokeObjectURL(viewerUrl);
    viewerUrl = URL.createObjectURL(viewing[side]);
    image.src = viewerUrl;
    image.alt = viewing.name + ' — ' + side;
    $('credentialImageArea').classList.remove('zoomed');
    $('credZoom').textContent = 'Zoom in';
    for (const which of sides) {
      const control = $('cred' + sideLabel(which) + 'View');
      control.disabled = !viewing[which];
      control.setAttribute('aria-pressed',String(which === side));
    }
  }
  function openViewer(card) {
    viewing = card;
    $('credentialTitle').textContent = card.name;
    $('credViewExpiry').textContent = card.expiry ? 'Expires ' + card.expiry : '';
    $('credViewStatus').textContent = '';
    viewer.showModal();
    showSide(card.front ? 'front' : 'back');
  }
  viewer.onclose = () => {
    $('credentialImage').removeAttribute('src');
    URL.revokeObjectURL(viewerUrl); viewerUrl = null; viewing = null;
  };
  $('credFrontView').onclick = () => showSide('front');
  $('credBackView').onclick = () => showSide('back');
  $('credZoom').onclick = () => {
    const zoom = $('credentialImageArea').classList.toggle('zoomed');
    $('credZoom').textContent = zoom ? 'Fit to screen' : 'Zoom in';
  };
  $('credDelete').onclick = async () => {
    if (!confirm('Delete this credential and its photos from this device?')) return;
    try {
      await transaction('readwrite',store => store.delete(viewing.id));
      viewer.close(); await refreshList();
    } catch (error) { $('credViewStatus').textContent = error.message; }
  };

  function preview(side) {
    if (previewUrls[side]) URL.revokeObjectURL(previewUrls[side]);
    delete previewUrls[side];
    const img = $('credPreview' + side);
    const photo = Object.hasOwn(pendingPhotos,side) ? pendingPhotos[side] : editing?.[side];
    img.hidden = !photo;
    $('credRemove' + side).hidden = !photo;
    if (photo) { previewUrls[side] = URL.createObjectURL(photo); img.src = previewUrls[side]; }
    else img.removeAttribute('src');
  }
  function photoControls(side) {
    const box = document.createElement('fieldset'), legend = document.createElement('legend');
    legend.textContent = sideLabel(side) + ' photo';
    const img = document.createElement('img');
    img.id = 'credPreview' + side; img.className = 'credPreview'; img.alt = legend.textContent;
    const actions = document.createElement('div');
    actions.className = 'credActions';
    for (const capture of [true,false]) {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/*'; input.hidden = true;
      input.id = 'cred' + sideLabel(side) + (capture ? 'Camera' : 'File');
      if (capture) input.setAttribute('capture','environment');
      const pick = button(capture ? 'Take photo' : 'Choose photo', () => input.click());
      pick.setAttribute('aria-label',pick.textContent + ' for ' + side);
      input.onchange = () => {
        const file = input.files[0]; input.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/') || file.type.includes('svg')) {
          $('credError').textContent = 'Choose a photo such as JPEG, PNG or WebP.'; return;
        }
        pendingPhotos[side] = file;
        $('credError').textContent = ''; preview(side);
      };
      actions.append(pick,input);
    }
    const remove = button('Remove photo', () => { pendingPhotos[side] = null; preview(side); });
    remove.id = 'credRemove' + side; actions.append(remove);
    box.append(legend,img,actions); $('credPhotos').append(box);
  }
  sides.forEach(photoControls);
  function openEditor(card) {
    editing = card; pendingPhotos = {};
    $('credHeading').textContent = card ? 'Edit credential' : 'Add credential';
    $('credName').value = card?.name || ''; $('credExpiry').value = card?.expiry || '';
    $('credError').textContent = ''; sides.forEach(preview);
    editor.showModal(); $('credName').focus();
  }
  $('addCredential').onclick = () => openEditor(null);
  $('credEdit').onclick = () => openEditor(viewing);
  editor.onclose = () => {
    for (const url of Object.values(previewUrls)) URL.revokeObjectURL(url);
    previewUrls = {}; pendingPhotos = {}; editing = null;
    for (const side of sides) $('credPreview' + side).removeAttribute('src');
    $('credentialForm').reset();
  };
  editor.oncancel = event => { if ($('saveCredential').disabled) event.preventDefault(); };

  async function localPhoto(file) {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 3000 / Math.max(bitmap.width,bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(bitmap.width*scale));
      canvas.height = Math.max(1,Math.round(bitmap.height*scale));
      const ctx = canvas.getContext('2d',{alpha:false});
      ctx.fillStyle = 'white'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      return await new Promise((resolve,reject) => canvas.toBlob(blob =>
        blob ? resolve(blob) : reject(Error('Could not save this photo.')), 'image/jpeg', 0.92));
    } finally { bitmap.close(); }
  }
  $('credentialForm').onsubmit = async event => {
    event.preventDefault();
    const name = $('credName').value.trim(), expiry = $('credExpiry').value;
    if (!name) { $('credError').textContent = 'Enter a credential name.'; return; }
    const controls = Array.from(editor.querySelectorAll('button,input'));
    if ($('saveCredential').disabled) return;
    controls.forEach(control => { control.disabled = true; });
    try {
      const changes = {name,expiry};
      for (const [side,file] of Object.entries(pendingPhotos)) changes[side] = file ? await localPhoto(file) : null;
      const updated = {...editing,...changes};
      if (!updated.front && !updated.back) throw Error('Add a front or back photo.');
      if (editing) await changeCard(editing.id, current => ({...current,...changes}));
      else await transaction('readwrite', store => store.add({id:crypto.randomUUID(),pinned:false,front:null,back:null,...changes}));
      editor.close(); if (viewer.open) viewer.close(); await refreshList();
    } catch (error) { $('credError').textContent = 'Credential was not saved. ' + error.message; }
    finally { controls.forEach(control => { control.disabled = false; }); }
  };

  function dataURL(blob) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
  async function exportCards() {
    const cards = await readAll();
    for (const card of cards) for (const side of sides) if (card[side]) card[side] = await dataURL(card[side]);
    return cards;
  }
  async function importCards(items) {
    if (!Array.isArray(items)) throw Error('Invalid credential backup.');
    const ids = new Set(), cards = [];
    for (const item of items) {
      if (!item || typeof item.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(item.id) || ids.has(item.id) ||
          typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160 ||
          typeof item.expiry !== 'string' || (item.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(item.expiry)) ||
          typeof item.pinned !== 'boolean' || (!item.front && !item.back)) throw Error('Invalid credential backup.');
      ids.add(item.id);
      const {id,name,expiry,pinned} = item, card = {id,name,expiry,pinned,front:null,back:null};
      for (const side of sides) {
        if (item[side] === null) continue;
        const prefix = 'data:image/jpeg;base64,';
        if (typeof item[side] !== 'string' || !item[side].startsWith(prefix)) throw Error('Invalid credential photo.');
        const bytes = Uint8Array.from(atob(item[side].slice(prefix.length)), c => c.charCodeAt(0));
        if (bytes[0] !== 255 || bytes[1] !== 216) throw Error('Invalid credential photo.');
        const blob = new Blob([bytes],{type:'image/jpeg'});
        const bitmap = await createImageBitmap(blob); bitmap.close();
        card[side] = blob;
      }
      cards.push(card);
    }
    return cards;
  }
  async function restoreWithRecords(cards,entries) {
    let previous, applied = false, writeError;
    try {
      await transaction('readwrite', store => {
        for (const card of cards) store.put(card);
        // Apply the other records only after all photo writes have succeeded.
        store.count().onsuccess = () => {
          try {
            previous = entries.map(([key]) => [key,localStorage.getItem(key)]);
            replaceStoredRecords(localStorage,entries); applied = true;
          } catch (error) { writeError = error; store.transaction.abort(); }
        };
      });
    } catch (error) {
      if (applied) for (const [key,value] of previous) {
        if (value === null) localStorage.removeItem(key); else localStorage.setItem(key,value);
      }
      throw writeError || error;
    }
    if (wallet.open) await refreshList();
  }
  return {exportCards,importCards,restoreWithRecords};
})();
