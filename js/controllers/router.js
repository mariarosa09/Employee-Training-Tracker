/* Controller: hash router and navigation. */
(function (App) {
  'use strict';
  const { $, $$ } = App.core.utils;
  let lastRouteKey = '';

  const Router = {
    view: () => $('#view'),

    route() {
      const C = App.controllers;
      const parts = location.hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
      const page = parts[0] || 'home';
      let nav = page;
      if (page === 'employee') { nav = 'home'; C.profile.show(parts[1], parts[2] || 'overview'); }
      else if (page === 'course') { nav = 'training'; C.course.show(parts[1]); }
      else if (page === 'training') C.training.show();
      else if (page === 'history') C.history.show();
      else if (page === 'reports') C.reports.show();
      else { nav = 'home'; C.home.show(); }
      $$('[data-nav]').forEach(a => {
        const on = a.dataset.nav === nav;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      const key = page + '/' + (parts[1] || '');
      if (key !== lastRouteKey) { window.scrollTo(0, 0); lastRouteKey = key; }
    },

    go(hash) { if (location.hash === hash) Router.route(); else location.hash = hash; },

    buildNav() {
      $('#sideNav').innerHTML = App.views.layout.nav(false);
      $('#bottomNav').innerHTML = App.views.layout.nav(true);
      $$('[data-action="data-menu"]').forEach(b => b.addEventListener('click', () => App.controllers.data.open()));
    }
  };

  App.controllers.router = Router;
})(window.App);
