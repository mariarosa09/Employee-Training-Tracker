/* Model: Store. Owns the single data object and its persistence in LocalStorage. */
(function (App) {
  'use strict';
  const { STORAGE_KEY, DEFAULT_CATEGORIES, ATT_STATUSES } = App.core.constants;

  const COPY_KEY = STORAGE_KEY + '.unreadable-backup';
  /** JSON.parse that drops "__proto__", a key that could alter every object in the app. */
  const parse = text => JSON.parse(text, (k, v) => (k === '__proto__' ? undefined : v));
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  /**
   * Give `old` the content of `next` while keeping the objects already in use (matched by id), so an open
   * page or form keeps working on live records instead of on copies that are no longer saved.
   */
  function mergeInto(old, next) {
    if (Array.isArray(old) && Array.isArray(next)) {
      const byId = new Map(old.filter(x => isObj(x) && x.id).map(x => [x.id, x]));
      const items = next.map(x => (isObj(x) && byId.has(x.id) ? mergeInto(byId.get(x.id), x) : x));
      old.length = 0;
      items.forEach(x => old.push(x));
      return old;
    }
    if (!isObj(old) || !isObj(next)) return next;
    Object.keys(old).forEach(k => { if (!(k in next)) delete old[k]; });
    Object.keys(next).forEach(k => { old[k] = mergeInto(old[k], next[k]); });
    return old;
  }

  const Store = {
    db: null,
    storageOK: true,
    startupNotice: '',
    /** Called with a message when saving fails (set by the app controller). */
    onSaveError: null,

    /** Validate and clean any data object (from storage or a backup file). Throws if unusable. */
    normalize(d) {
      if (!d || typeof d !== 'object' || !Array.isArray(d.employees) || !Array.isArray(d.courses)) throw new Error('Unrecognised data format');
      const Emp = App.models.employee, Course = App.models.course;
      const out = {
        version: 1,
        employees: d.employees.filter(e => e && typeof e === 'object').map(Emp.normalize),
        courses: d.courses.filter(c => c && typeof c === 'object').map(Course.normalize),
        attendance: {},
        categories: [],
        prefs: d.prefs && typeof d.prefs === 'object' ? d.prefs : {}
      };
      // Drop duplicate ids defensively
      const seenE = new Set(); out.employees = out.employees.filter(e => !seenE.has(e.id) && seenE.add(e.id));
      const seenC = new Set(); out.courses = out.courses.filter(c => !seenC.has(c.id) && seenC.add(c.id));
      const cats = Array.isArray(d.categories) ? d.categories.filter(x => typeof x === 'string' && x.trim()) : [];
      out.categories = cats.length ? [...new Set(cats)] : [...DEFAULT_CATEGORIES];
      const src = d.attendance && typeof d.attendance === 'object' ? d.attendance : {};
      out.courses.forEach(c => {
        c.registered = c.registered.filter(id => seenE.has(id));
        if (!out.categories.includes(c.category)) out.categories.push(c.category);
        const m = src[c.id] && typeof src[c.id] === 'object' ? src[c.id] : {};
        const clean = {};
        c.registered.forEach(id => { if (ATT_STATUSES.includes(m[id])) clean[id] = m[id]; });
        out.attendance[c.id] = clean;
      });
      return out;
    },

    load() {
      let raw = null;
      try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { this.storageOK = false; }
      if (raw) {
        try {
          const photos = this.replace(this.normalize(parse(raw)));
          const jobs = App.models.sampleData.fillEmployment(this.db);
          if (photos || jobs) this.save();
          return;
        } catch (e) {
          try { localStorage.setItem(COPY_KEY, raw); } catch (_) { /* ignore */ }
          this.startupNotice = 'Saved data could not be read, so sample data was loaded. A copy of the unreadable data was kept in browser storage.';
        }
      }
      this.resetToSample();
      this.save();
    },

    /** Replace all data (already normalised) and re-run attendance sync. Returns true if sample photos were updated. */
    replace(data) {
      const photos = App.models.samplePhotos.applyTo(data);
      this.db = data;
      App.models.attendance.syncAll();
      return photos;
    },
    resetToSample() { this.replace(App.models.sampleData.build()); },

    /** Take over data saved elsewhere (another tab, or the last saved state) without replacing the records in use. */
    adopt(data) {
      mergeInto(this.db, data);
      App.models.attendance.syncAll();
    },

    /**
     * Save everything. If the browser refuses (storage full), the unsaved change is undone, so the screen never
     * shows data that would be gone after a reload, and false is returned. `quiet` leaves the message to the caller.
     * Without any browser storage the data lives until the page closes (announced at startup), which counts as saved.
     */
    save(quiet = false) {
      if (!this.storageOK) return true;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db)); return true; } catch (e) {
        try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) this.adopt(this.normalize(parse(raw))); } catch (_) { /* keep what is in memory */ }
        if (!quiet && this.onSaveError) this.onSaveError('Changes could not be saved: browser storage is full. Remove large profile pictures or resume files, then try again.');
        return false;
      }
    },

    /** Delete sample employees and courses; returns the removed course ids. */
    removeSamples() {
      const d = this.db;
      const ids = new Set(d.employees.filter(e => e.isSample).map(e => e.id));
      const courseIds = d.courses.filter(c => c.isSample).map(c => c.id);
      d.employees = d.employees.filter(e => !e.isSample);
      courseIds.forEach(id => { delete d.attendance[id]; });
      d.courses = d.courses.filter(c => !c.isSample);
      d.courses.forEach(c => { c.registered = c.registered.filter(id => !ids.has(id)); ids.forEach(id => { if (d.attendance[c.id]) delete d.attendance[c.id][id]; }); });
      App.models.attendance.syncAll();
      return courseIds;
    },
    /** Add back any missing sample records; returns { employees, courses } counts added. */
    restoreSamples() {
      const d = this.db;
      const sample = App.models.sampleData.build();
      const haveE = new Set(d.employees.map(e => e.id)), haveC = new Set(d.courses.map(c => c.id));
      const addE = sample.employees.filter(e => !haveE.has(e.id)), addC = sample.courses.filter(c => !haveC.has(c.id));
      d.employees.push(...addE);
      const empIds = new Set(d.employees.map(e => e.id));
      addC.forEach(c => {
        c.registered = c.registered.filter(id => empIds.has(id));
        d.courses.push(c);
        d.attendance[c.id] = {};
        c.registered.forEach(id => { const v = (sample.attendance[c.id] || {})[id]; if (v) d.attendance[c.id][id] = v; });
      });
      sample.categories.forEach(n => App.models.course.ensureCategory(n));
      App.models.attendance.syncAll();
      return { employees: addE.length, courses: addC.length };
    },

    /** Delete the copy kept when saved data could not be read, so a reset leaves no personal data behind. */
    dropUnreadableCopy() { try { localStorage.removeItem(COPY_KEY); } catch (e) { /* storage blocked */ } },

    sizeBytes() { try { return new Blob([JSON.stringify(this.db)]).size; } catch (e) { return 0; } },
    toJSON() { return JSON.stringify(this.db, null, 2); },
    prefs() { return this.db.prefs; }
  };

  Store.parse = parse;
  App.models.store = Store;
})(window.App);
