/* Controller: hash router and navigation. */
(function (App) {
  'use strict';
  const { $, $$ } = App.core.utils;
  const APP_NAME = document.title;
  const PAGE_TITLES = { home: 'Employee Directory', training: 'Training Records', history: 'Attendance History', reports: 'Reports' };
  let lastRouteKey = '';

  /** Browser tab title for a route, e.g. "Certifications, Bea Ramos | ...". */
  function pageTitle(page, id, tab) {
    if (page === 'employee') {
      const emp = App.models.employee.byId(id);
      if (!emp) return 'Employee not found';
      const t = App.views.profile.TABS.find(x => x[0] === tab);
      return t && tab !== 'overview' ? `${t[1]}, ${emp.name}` : emp.name;
    }
    if (page === 'course') {
      const c = App.models.course.byId(id);
      return c ? c.title : 'Training course not found';
    }
    return PAGE_TITLES[page] || PAGE_TITLES.home;
  }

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
      document.title = `${pageTitle(page, parts[1], parts[2])} | ${APP_NAME}`;
      $$('[data-nav]').forEach(a => {
        const on = a.dataset.nav === nav;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      const key = page + '/' + (parts[1] || '');
      if (key !== lastRouteKey) {
        window.scrollTo(0, 0);
        lastRouteKey = key;
        // Page-enter animation (only when moving to a different page, not on re-renders)
        const v = Router.view();
        v.classList.remove('view-enter');
        void v.offsetWidth;
        v.classList.add('view-enter');
        clearTimeout(Router._enterTimer);
        Router._enterTimer = setTimeout(() => v.classList.remove('view-enter'), 900);
      }
    },

    /** Collapse/expand the desktop sidebar; remembered in preferences. */
    setSidebar(collapsed, persist) {
      const Store = App.models.store;
      $('.app').classList.toggle('nav-collapsed', collapsed);
      const t = $('[data-action="toggle-sidebar"]');
      const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      t.setAttribute('aria-expanded', String(!collapsed));
      t.setAttribute('aria-label', label);
      t.dataset.label = label;
      if (persist) { Store.prefs().sidebarCollapsed = collapsed; Store.save(); }
    },

    go(hash) { if (location.hash === hash) Router.route(); else location.hash = hash; },

    /** Reflect the current theme on the toggle buttons (the label says what a click switches to). */
    syncTheme() {
      const light = document.documentElement.getAttribute('data-theme') !== 'dark';
      $$('[data-action="theme"]').forEach(b => {
        b.setAttribute('aria-pressed', String(!light));
        b.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
        if (b.dataset.label) b.dataset.label = light ? 'Dark theme' : 'Light theme';
      });
      $$('[data-theme-label]').forEach(l => { l.textContent = light ? 'Dark theme' : 'Light theme'; });
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = light ? '#0e2143' : '#08142a';
    },
    toggleTheme() {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('etrt.theme', next); } catch (e) { /* storage blocked */ }
      Router.syncTheme();
    },
    buildNav() {
      $('#sideNav').innerHTML = App.views.layout.nav(false);
      $('#bottomNav').innerHTML = App.views.layout.nav(true);
      $$('[data-action="data-menu"]').forEach(b => b.addEventListener('click', () => App.controllers.data.open()));
      Router.setSidebar(!!App.models.store.prefs().sidebarCollapsed, false);
      Router.syncTheme();
      $$('.app [data-action="theme"]').forEach(b => b.addEventListener('click', Router.toggleTheme));
      $$('.app [data-action="sign-out"]').forEach(b => b.addEventListener('click', () => App.controllers.gate.signOut()));
      $$('.app [data-action="account"]').forEach(b => b.addEventListener('click', App.controllers.account.open));
      App.controllers.account.refresh();
      $('[data-action="toggle-sidebar"]').addEventListener('click', () =>
        Router.setSidebar(!$('.app').classList.contains('nav-collapsed'), true));
    }
  };

  App.controllers.router = Router;
})(window.App);
