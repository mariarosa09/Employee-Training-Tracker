/* View: shimmering placeholders, shown in the shape of the content while it loads. */
(function (App) {
  'use strict';
  const bone = (cls = '', style = '') => `<span class="sk ${cls}"${style ? ` style="${style}"` : ''}></span>`;
  const times = (n, html) => Array.from({ length: n }, (_, i) => (typeof html === 'function' ? html(i) : html)).join('');
  const wrap = (cls, html) => `<div class="sk-wrap ${cls}" role="status"><span class="sr-only">Loading</span><div aria-hidden="true">${html}</div></div>`;

  /** A whole page: 'cards' for the employee directory, otherwise rows with a side column. */
  function page(kind) {
    const head = `<div class="sk-head">${bone('sk-title')}${bone('sk-line', 'width:min(340px, 70%)')}</div>${bone('sk-bar')}`;
    return wrap('sk-page', head + (kind === 'cards'
      ? `<div class="sk-cards">${times(8, bone('sk-photo'))}</div>`
      : `<div class="sk-split"><div class="sk-panel">${times(7, i => `<div class="sk-row">${bone('sk-dot')}<div>${bone('sk-line', `width:${[62, 48, 70, 55, 66, 44, 58][i]}%`)}${bone('sk-line sk-thin', 'width:36%')}</div></div>`)}</div>
          <div class="sk-panel">${bone('sk-line', 'width:60%')}${bone('sk-block')}${times(3, bone('sk-line'))}</div></div>`));
  }
  const nav = n => times(n, bone('sk-nav'));
  /** A sheet of paper, for resumes and PDF files. */
  const sheet = () => wrap('sk-sheet', `<div class="sk-paper">${bone('sk-title')}${bone('sk-line', 'width:40%')}${times(3, `<div class="sk-para">${bone('sk-line', 'width:30%')}${bone('sk-line')}${bone('sk-line', 'width:94%')}${bone('sk-line', 'width:76%')}</div>`)}</div>`);

  /** A short list of people, in a dialog. */
  const people = n => wrap('sk-people', times(n, `<div class="sk-row">${bone('sk-dot')}<div>${bone('sk-line', 'width:46%')}${bone('sk-line sk-thin', 'width:62%')}</div></div>`));

  App.views.skeleton = { page, nav, sheet, people };
})(window.App);
