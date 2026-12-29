/* The fictional sample records and their photos (about 380 KB) are only for the shared test account, so they
 * are loaded the first time that account needs them instead of with the app. */
window.App.loadSamples = async (): Promise<void> => {
  if (window.App.models.sampleData) return;
  // @ts-ignore: a plain script that adds itself to window.App, not a module with exports
  await import('../js/models/samplePhotos.js');
  // @ts-ignore: as above
  await import('../js/models/sampleData.js');
};
