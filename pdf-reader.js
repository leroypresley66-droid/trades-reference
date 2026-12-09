// On-device PDF viewer for official public documents and files selected by the user.
// PDF.js 4.10.38 is distributed under the license in vendor/pdfjs/LICENSE.
// The browser stores a copy only after the user presses the save button.
let shelfDatabase;
function openPdfShelf() {
  if (!shelfDatabase) shelfDatabase = new Promise((resolve, reject) => {
    const request = indexedDB.open('trades-code-documents', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('pdfs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { shelfDatabase = null; throw error; });
  return shelfDatabase;
}

async function shelfOperation(mode, operation) {
  const db = await openPdfShelf();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('pdfs', mode);
    const request = operation(transaction.objectStore('pdfs'));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

class TradesPdfReader extends HTMLElement {
  connectedCallback() {
    if (this.firstChild) return;
    this.innerHTML = `<details class="pdf-reader"><summary></summary>
      <label>Open a PDF from this device <input type="file" multiple accept="application/pdf,.pdf"></label><label data-files hidden>Document <select></select></label>
      <p class="small">Selected files stay on this device. Check the edition on the title page.</p>
      <button type="button" data-save hidden>Save selected PDFs on this device</button>
      <div data-saved hidden><label>Saved on this device <select></select></label>
      <button type="button" data-open>Read saved PDF</button><button type="button" data-remove>Remove saved copy</button></div>
      <p class="small" data-storage role="status"></p><p data-page-status role="status"></p><div class="pdf-pages" hidden>
      <strong class="pdf-name"></strong>
      <form data-find><label>Find in this PDF <input type="search" required placeholder="Phrase or paragraph number"></label>
      <button>Find pages</button></form>
      <p class="small" data-find-status role="status"></p>
      <label data-matches hidden>Matching pages <select></select></label>
      <form class="page-controls"><button type="button" data-prev>Previous</button>
      <label>PDF page <input type="number" min="1" step="1" required></label>
      <span></span><button>Go</button><button type="button" data-next>Next</button>
      <button type="button" data-zoom aria-pressed="false">Zoom</button></form>
      <div class="scan-view"></div></div></details>`;
    const get = selector => this.querySelector(selector);
    const panel = get('details');
    get('summary').textContent = this.dataset.title || 'Read your copy in the app';
    const input = get('input[type=file]');
    if (this.dataset.access) {
      const access = document.createElement('p');
      access.textContent = this.dataset.access;
      input.closest('label').before(access);
    }
    const files = get('[data-files] select');
    input.onchange = () => {
      get('[data-save]').hidden = !input.files.length || !this.dataset.standard;
      files.replaceChildren(...Array.from(input.files, (file, i) => new Option(file.name, String(i))));
      files.parentElement.hidden = input.files.length < 2;
      if (input.files[0]) this.loadPdf(input.files[0]);
    };
    files.onchange = () => this.loadPdf(input.files[Number(files.value)]);
    const standard = this.dataset.standard;
    const saved = get('[data-saved] select');
    const notice = get('[data-storage]');
    let keys = [];
    async function listSaved() {
      if (!standard) return;
      try {
        keys = await shelfOperation('readonly', store => store.getAllKeys(IDBKeyRange.bound([standard], [standard, []])));
        saved.replaceChildren(...keys.map((key, i) => new Option(key[1], String(i))));
        saved.parentElement.parentElement.hidden = !keys.length;
      } catch {
        notice.textContent = 'Saved copies are unavailable in this browser. You can still choose a PDF.';
      }
    }
    get('[data-save]').onclick = async () => {
      const selection = Array.from(input.files);
      try {
        await shelfOperation('readwrite', store => {
          for (const file of selection) store.put(file, [standard, file.name, file.size, file.lastModified]);
        });
        await listSaved();
        notice.textContent = 'Saved on this device. Keep your original files for backup.';
      } catch { notice.textContent = 'Unable to save these files. Check the available browser storage.'; }
    };
    get('[data-open]').onclick = async () => {
      try {
        const file = await shelfOperation('readonly', store => store.get(keys[Number(saved.value)]));
        if (!file) { await listSaved(); return; }
        await this.loadPdf(file);
      } catch { notice.textContent = 'Unable to open the saved copy.'; }
    };
    get('[data-remove]').onclick = async () => {
      const key = keys[Number(saved.value)];
      if (!key || !confirm('Remove the saved copy of ' + key[1] + ' from this device?')) return;
      try {
        await shelfOperation('readwrite', store => store.delete(key));
        await listSaved();
        notice.textContent = 'Saved copy removed.';
      } catch { notice.textContent = 'Unable to remove this saved copy.'; }
    };
    panel.ontoggle = () => {
      if (panel.open) listSaved();
      if (panel.open && this.dataset.source && !this.task && !this.loading) this.loadPdf();
    };
    get('[data-prev]').onclick = () => this.displayPage(this.page - 1);
    get('[data-next]').onclick = () => this.displayPage(this.page + 1);
    const find = get('[data-find]');
    find.onsubmit = event => {
      event.preventDefault();
      this.findPages(find.querySelector('input').value);
    };
    find.oninput = () => this.clearMatches();
    get('[data-matches] select').onchange = event => this.displayPage(Number(event.target.value));
    get('.page-controls').onsubmit = event => {
      event.preventDefault();
      this.displayPage(get('input[type=number]').valueAsNumber);
    };
    get('[data-zoom]').onclick = () => {
      get('[data-zoom]').setAttribute('aria-pressed', String(get('.scan-view').classList.toggle('zoomed')));
      this.displayPage(this.page);
    };
    panel.open = this.hasAttribute('expanded');
  }

  disconnectedCallback() {
    this.serial = (this.serial || 0) + 1;
    this.task?.destroy().catch(() => {});
    this.task = null;
    this.documentPdf = null;
  }

  clearMatches() {
    this.searchId = (this.searchId || 0) + 1;
    this.querySelector('[data-matches] select').replaceChildren();
    this.querySelector('[data-matches]').hidden = true;
    this.querySelector('[data-find-status]').textContent = '';
  }

  async findPages(rawQuery) {
    this.clearMatches();
    const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    const query = normalize(rawQuery);
    const doc = this.documentPdf;
    if (!query || !doc) return;
    const searchId = this.searchId;
    const active = () => this.isConnected && this.documentPdf === doc && this.searchId === searchId;
    const status = this.querySelector('[data-find-status]');
    const label = this.querySelector('[data-matches]');
    const matches = label.querySelector('select');
    let unreadable = 0;
    let empty = 0;
    status.textContent = 'Searching ' + doc.numPages + ' pages…';
    for (let number = 1; number <= doc.numPages; number++) {
      let content;
      try {
        const page = await doc.getPage(number);
        if (!active()) return;
        content = await page.getTextContent();
      } catch {
        if (!active()) return;
        unreadable++;
        continue;
      }
      if (!active()) return;
      const text = normalize(content.items.map(item => item.str || '').join(' '));
      if (!text) empty++;
      if (!text.includes(query)) continue;
      matches.add(new Option('Page ' + number, String(number)));
      if (matches.length === 1) {
        label.hidden = false;
        this.displayPage(number);
      }
    }
    if (!active()) return;
    const count = matches.length;
    status.textContent = count ? count + (count === 1 ? ' matching page.' : ' matching pages.')
      : 'No matches in searchable text.';
    if (empty) status.textContent += ' Pages without searchable text: ' + empty + '.';
    if (unreadable) status.textContent += ' Pages that could not be searched: ' + unreadable + '.';
  }

  async loadPdf(file) {
    this.clearMatches();
    this.querySelector('[data-find] input').value = '';
    const serial = this.serial = (this.serial || 0) + 1;
    this.loading = true;
    this.task?.destroy().catch(() => {});
    this.task = null;
    this.documentPdf = null;
    const status = this.querySelector('[data-page-status]');
    this.querySelector('.pdf-pages').hidden = true;
    status.textContent = 'Opening PDF…';
    try {
      const pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      const source = file ? {data: await file.arrayBuffer()} : {url: this.dataset.source};
      if (serial !== this.serial) return;
      const task = this.task = pdfjs.getDocument({...source, isEvalSupported:false});
      const doc = await task.promise;
      if (serial !== this.serial) return;
      this.documentPdf = doc;
      this.querySelector('.pdf-name').textContent = file ? file.name : this.dataset.title;
      this.querySelector('input[type=number]').max = doc.numPages;
      this.querySelector('.page-controls span').textContent = 'of ' + doc.numPages;
      this.querySelector('.pdf-pages').hidden = false;
      await this.displayPage(1);
    } catch (error) {
      if (serial === this.serial) status.textContent = error.name === 'PasswordException'
        ? 'This PDF requires its authorized password-enabled reader.'
        : 'Unable to open the PDF. Check the file and choose it again.';
    } finally {
      if (serial === this.serial) this.loading = false;
    }
  }

  async displayPage(number) {
    const doc = this.documentPdf;
    if (!doc || !Number.isInteger(number) || number < 1 || number > doc.numPages) return;
    const ticket = this.ticket = (this.ticket || 0) + 1;
    const view = this.querySelector('.scan-view');
    const status = this.querySelector('[data-page-status]');
    this.page = number;
    this.querySelector('input[type=number]').value = number;
    this.querySelector('[data-prev]').disabled = number === 1;
    this.querySelector('[data-next]').disabled = number === doc.numPages;
    view.replaceChildren();
    status.textContent = 'Loading page ' + number + '…';
    try {
      const page = await doc.getPage(number);
      if (doc !== this.documentPdf || ticket !== this.ticket) return;
      const unit = page.getViewport({scale:1});
      const width = view.classList.contains('zoomed') ? 1400 : Math.max(350, view.clientWidth);
      const scale = Math.min(2400, width * (devicePixelRatio || 1)) / unit.width;
      const viewport = page.getViewport({scale});
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.setAttribute('aria-label', this.querySelector('.pdf-name').textContent + ', page ' + number);
      await page.render({canvasContext:canvas.getContext('2d'), viewport}).promise;
      if (doc !== this.documentPdf || ticket !== this.ticket) return;
      view.replaceChildren(canvas);
      view.scrollTo(0, 0);
      status.textContent = '';
    } catch {
      if (doc === this.documentPdf && ticket === this.ticket) status.textContent = 'Unable to render this page. Try another page or reopen the PDF.';
    }
  }
}
customElements.define('trades-pdf-reader', TradesPdfReader);
