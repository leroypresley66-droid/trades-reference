// Snapshot only the cut data this worksheet needs. Unmeasured units share one row per mark.
const spoolWorksheet = (() => {
  const validLength = value => Number.isFinite(value) && value > 0;
  const text = value => typeof value === 'string' && value.trim();
  function read(raw) {
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (data?.kind !== 'spool-length-worksheet' ||
          ![data.name,data.jobId,data.spoolId].every(text) ||
          !Array.isArray(data.groups) || !data.groups.length) return null;
      for (const g of data.groups) {
        if (!g || !text(g.mark) || !Number.isSafeInteger(g.qty) || g.qty < 1 ||
            !validLength(g.planned) || !['in','mm'].includes(g.unit) || !Array.isArray(g.cuts) ||
            g.cuts.some(c=>!c || !Number.isSafeInteger(c.number) || c.number < 1 || c.number > g.qty ||
              !validLength(c.actual) || typeof c.rework !== 'boolean') ||
            new Set(g.cuts.map(c=>c.number)).size !== g.cuts.length) return null;
      }
      return data;
    } catch { return null; }
  }

  function summarize(snapshot,display) {
    const summary = {pieces:0, measured:0, missing:0, rework:0, planned:0, paired:0, actual:0, rows:[]};
    for (const {mark,qty,planned,unit,cuts} of snapshot.groups) {
      const asInches = unit==='mm' ? 1/25.4 : 1;
      const length = value=>display(value)+' '+unit;
      summary.pieces += qty;
      summary.planned += planned*qty*asInches;
      for (const {number,actual,rework} of cuts) {
        const difference = actual-planned;
        const name = qty === 1 ? mark : mark+' #'+number;
        if (rework) summary.rework++;
        else {
          summary.measured++;
          summary.paired += planned*asInches;
          summary.actual += actual*asInches;
        }
        summary.rows.push([name,length(planned),length(actual),
          (difference>0?'+':'')+length(difference),rework?'Rework · excluded':'Measured']);
      }
      const missing = qty-cuts.length;
      if (missing) {
        summary.missing += missing;
        summary.rows.push([qty === 1 ? mark : mark+' × '+missing,length(planned),'—','—','Missing actual length']);
      }
    }
    return summary;
  }

  function prepareRevision(folder,entry,snapshot) {
    if (!folder.entries.some(record=>record.spool?.id===snapshot.spoolId))
      throw Error('The source spool is unavailable. Load an active spool to save a revision.');
    let last = 0;
    for (const record of folder.entries) {
      if (record.worksheetSpoolId === snapshot.spoolId && Number.isSafeInteger(record.worksheetRevision))
        last = Math.max(last,record.worksheetRevision);
    }
    const revision = last+1;
    if (!Number.isSafeInteger(revision)) throw Error('The worksheet revision limit was reached.');
    entry.title = 'Spool worksheet · '+snapshot.name+' · Rev '+revision;
    entry.worksheetSpoolId = snapshot.spoolId;
    entry.worksheetRevision = revision;
  }

  return {read,summarize,prepareRevision};
})();
