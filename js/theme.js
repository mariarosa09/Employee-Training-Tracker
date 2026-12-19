/* Apply the saved theme before first paint (light by default). Loaded in <head>, before the styles. */
(function () {
  var t = 'light';
  try { t = localStorage.getItem('etrt.theme') || 'light'; } catch (e) { /* storage blocked */ }
  document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
})();
