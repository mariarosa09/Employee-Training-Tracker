/* The PDF and Excel writers (about 60 KB) are not part of the first download: the log-in page does not need them.
 * They are fetched in the background right after login (see js/app.js), or at once if someone exports sooner.
 * Until then App.views.pdfDocs and App.views.pdfGraphs are stand-ins with the same functions: each waits for the
 * real file, then hands over. Their results are Promises, and they accept Promises as arguments, so a call such as
 * save(table(...)) works either way. */
let loading: Promise<void> | null = null;

window.App.loadExports = (): Promise<void> => {
  loading ||= (async () => {
    // @ts-ignore: plain scripts that add themselves to window.App, not modules with exports
    await Promise.all([import('../js/views/pdf.js'), import('../js/views/xlsx.js')]);
    // @ts-ignore: as above (these two use App.views.pdf, so they come after it)
    await Promise.all([import('../js/views/pdfDocs.js'), import('../js/views/pdfGraphs.js')]);
  })().catch(e => { loading = null; throw e; }); // a failed download is tried again next time
  return loading;
};

/** A stand-in whose functions wait for the real module, then call the same function on it. */
function standIn(name: string, fns: string[], path: string[] = []) {
  const real = () => path.reduce((o, k) => o[k], window.App.views[name]);
  return Object.fromEntries(fns.map(fn => [fn, async (...args: unknown[]) => {
    await window.App.loadExports();
    return real()[fn](...(await Promise.all(args)));
  }]));
}

window.App.views.pdfDocs = {
  ...standIn('pdfDocs', ['table', 'sectioned', 'employee', 'save', 'view']),
  entries: standIn('pdfDocs', ['experience', 'projects'], ['entries'])
};
window.App.views.pdfGraphs = standIn('pdfGraphs', ['build']);
