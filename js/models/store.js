/* Model: Store. Owns the single data object and saves it through the Backend. */
(function (App) {
  'use strict';
  const { STORAGE_KEY, DEFAULT_CATEGORIES, ATT_STATUSES } = App.core.constants;

  const COPY_KEY = STORAGE_KEY + '.unreadable-backup';
  /** JSON.parse that drops "__proto__", a key that could alter every object in the app. */
  const parse = text => JSON.parse(text, (k, v) => (k === '__proto__' ? undefined : v));
  let lastSaved = ''; // the records as last stored, to undo a failed save
  let queue = Promise.resolve();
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
    /** Saves still being written. */
    pending: 0,
    /** Called with a message when saving fails (set by the app controller). */
    onSaveError: null,
    /** Called after each save (tells other tabs). */
    onSaved: null,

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

    /** Start with records read from the backend. */
    open(text) {
      lastSaved = text;
      this.replace(this.normalize(parse(text)));
      if (App.models.sampleData) App.models.sampleData.fillEmployment(this.db); // loaded only for the test account
    },
    /** Start a new set of records: the given data, else the samples or nothing at all. */
    begin(data, samples) {
      if (data) this.replace(data);
      else if (samples) this.resetToSample();
      else this.replace(this.normalize({ employees: [], courses: [] }));
      if (App.models.sampleData) App.models.sampleData.fillEmployment(this.db); // loaded only for the test account
      lastSaved = JSON.stringify(this.db);
      return lastSaved;
    },

    /** Unencrypted records saved by versions of the app without a password: { data }, { unreadable } or null. */
    readOld() {
      let raw = null;
      try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
      if (!raw) return null;
      try { return { data: this.normalize(parse(raw)) }; } catch (e) { return { unreadable: true }; }
    },
    /** Remove the unencrypted copies once the records are encrypted. */
    dropOld() { [STORAGE_KEY, COPY_KEY].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } }); },

    /** Replace all data (already normalised) and re-run attendance sync. Returns true if sample photos were updated. */
    replace(data) {
      const photos = App.models.samplePhotos ? App.models.samplePhotos.applyTo(data) : false;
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
     * Save everything; resolves to true once it is really stored. If the browser refuses (disk or storage
     * full), the unsaved change is undone, so the screen never shows data that would be gone after a reload, and
     * the result is false. `quiet` leaves the message to the caller.
     */
    async save(quiet = false) {
      const text = JSON.stringify(this.db);
      this.pending++;
      const job = queue.then(() => App.models.backend.save(text));
      queue = job.catch(() => {}); // one save at a time, in order
      try {
        await job;
        lastSaved = text;
        if (this.onSaved) this.onSaved();
        return true;
      } catch (e) {
        this.adopt(this.normalize(parse(lastSaved)));
        if (!quiet && this.onSaveError) this.onSaveError((e && e.userMessage) || 'Changes could not be saved: browser storage is full. Remove large profile pictures or resume files, then try again.');
        return false;
      } finally { this.pending--; }
    },
    /** Take over what another tab has saved, after this tab's own saves are done. */
    async reload() {
      await queue;
      const text = await App.models.backend.load();
      lastSaved = text;
      this.adopt(this.normalize(parse(text)));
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

    sizeBytes() { try { return new Blob([JSON.stringify(this.db)]).size; } catch (e) { return 0; } },
    toJSON() { return JSON.stringify(this.db, null, 2); },
    prefs() { return this.db.prefs; }
  };

  Store.parse = parse;
  App.models.store = Store;
})(window.App);
