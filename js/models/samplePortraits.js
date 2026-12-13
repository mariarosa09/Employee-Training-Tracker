/* Model: illustrated portraits for the fictional sample employees.
 * Generated as small SVG images (no external files, no photos of real people). */
(function (App) {
  'use strict';

  // [skin, hair colour, hair style, background from, background to, shirt, extras]
  const SPECS = {
    1: ['#e8b48a', '#2b1a12', 'long', '#bfdbfe', '#3b82f6', '#1e3a8a', ['earrings']],
    2: ['#d39b6a', '#1c1917', 'short', '#c7d2fe', '#6366f1', '#334155', ['glasses']],
    3: ['#f2c9a0', '#5b3a29', 'bob', '#bbf7d0', '#22c55e', '#166534', []],
    4: ['#f0c8a0', '#111827', 'side', '#fde68a', '#f59e0b', '#7c2d12', ['glasses']],
    5: ['#c98d5f', '#3b2416', 'bun', '#fbcfe8', '#ec4899', '#9d174d', ['earrings']],
    6: ['#a86b42', '#1f2937', 'buzz', '#a5f3fc', '#06b6d4', '#0f766e', ['beard']],
    7: ['#f5d0b0', '#7c4a2d', 'long', '#ddd6fe', '#8b5cf6', '#5b21b6', []],
    8: ['#8d5a3b', '#0b0b0b', 'curly', '#fed7aa', '#f97316', '#1e40af', []],
    9: ['#e2a878', '#1c1917', 'bob', '#99f6e4', '#14b8a6', '#115e59', ['glasses']],
    10: ['#c58a5c', '#6b7280', 'short', '#e2e8f0', '#64748b', '#14532d', ['mustache']],
    11: ['#f1c6a2', '#a0522d', 'long', '#fecaca', '#ef4444', '#1f2937', ['earrings']],
    12: ['#e9bc94', '#3f3f46', 'side', '#bae6fd', '#0ea5e9', '#0c4a6e', ['glasses']]
  };

  const BACK_HAIR = {
    long: 'M112 230C100 140 160 110 200 110C250 110 300 140 288 230C292 300 300 360 308 410C260 430 140 430 92 410C100 360 108 300 112 230Z',
    bob: 'M110 230C100 140 160 112 200 112C246 112 300 140 290 230C292 270 294 300 292 322C272 332 252 324 248 304L152 304C148 324 128 332 108 322C106 300 108 270 110 230Z'
  };
  const FRONT_HAIR = {
    long: 'M120 236C114 158 160 122 202 122C248 122 290 158 280 236C268 196 246 170 214 160C204 188 166 204 120 236Z',
    bob: 'M120 236C114 158 160 122 202 122C248 122 290 158 280 236C270 200 250 176 222 166C196 190 160 196 120 236Z',
    short: 'M120 228C112 150 160 120 205 122C255 124 292 160 280 230C276 196 262 178 240 170C210 182 170 178 150 170C134 182 124 200 120 228Z',
    side: 'M118 232C108 150 160 118 208 120C258 122 294 158 282 232C278 190 262 172 236 164C206 176 160 176 136 168C126 186 120 208 118 232Z',
    buzz: 'M124 214C124 160 160 132 200 132C240 132 276 160 276 214C262 176 238 162 200 162C162 162 138 176 124 214Z',
    bun: 'M122 228C116 158 160 126 202 126C246 126 288 158 278 228C270 190 240 168 200 168C160 168 130 190 122 228Z',
    curly: 'M122 222C116 160 160 128 200 128C240 128 284 160 278 222C268 190 240 172 200 172C160 172 132 190 122 222Z'
  };

  function svg(n) {
    const [skin, hair, style, bg1, bg2, shirt, extras] = SPECS[n];
    const has = x => extras.includes(x);
    const curls = style === 'curly'
      ? Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.05 + i * 0.09); return `<circle cx="${(200 + 84 * Math.cos(a)).toFixed(1)}" cy="${(212 + 84 * Math.sin(a)).toFixed(1)}" r="24" fill="${hair}"/>`; }).join('')
      : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 540">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>
<rect width="400" height="540" fill="url(#g)"/>
<circle cx="330" cy="70" r="130" fill="#fff" opacity=".2"/><circle cx="40" cy="480" r="150" fill="#fff" opacity=".12"/>
<g transform="translate(0 -52)">
${BACK_HAIR[style] ? `<path d="${BACK_HAIR[style]}" fill="${hair}"/>` : ''}
<path d="M48 600C54 432 120 392 200 392C280 392 346 432 352 600Z" fill="${shirt}"/>
<path d="M168 296h64v76c0 24-64 24-64 0Z" fill="${skin}"/><path d="M168 296h64v34c-20 14-44 14-64 0Z" fill="#000" opacity=".1"/>
<path d="M164 393L200 444L236 393C224 386 176 386 164 393Z" fill="${skin}"/>
<path d="M150 398L200 452L250 398" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" opacity=".85"/>
<circle cx="123" cy="234" r="17" fill="${skin}"/><circle cx="277" cy="234" r="17" fill="${skin}"/>
${has('earrings') ? `<circle cx="123" cy="257" r="6" fill="#fbbf24"/><circle cx="277" cy="257" r="6" fill="#fbbf24"/>` : ''}
<ellipse cx="200" cy="226" rx="78" ry="92" fill="${skin}"/>
${style === 'bun' ? `<circle cx="200" cy="118" r="36" fill="${hair}"/>` : ''}
${curls}
<path d="${FRONT_HAIR[style]}" fill="${hair}"${style === 'buzz' ? ' opacity=".85"' : ''}/>
${has('beard') ? `<path d="M128 250C132 314 168 332 200 332C232 332 268 314 272 250C262 292 236 304 200 304C164 304 138 292 128 250Z" fill="${hair}"/>` : ''}
<path d="M154 213q16-9 32 0M214 213q16-9 32 0" fill="none" stroke="${hair}" stroke-width="6" stroke-linecap="round"/>
<ellipse cx="170" cy="238" rx="7" ry="8.5" fill="#1f2937"/><ellipse cx="230" cy="238" rx="7" ry="8.5" fill="#1f2937"/>
<circle cx="172.5" cy="235" r="2.2" fill="#fff"/><circle cx="232.5" cy="235" r="2.2" fill="#fff"/>
${has('glasses') ? `<g fill="#fff" fill-opacity=".12" stroke="#111827" stroke-width="4.5"><rect x="146" y="219" width="48" height="36" rx="12"/><rect x="206" y="219" width="48" height="36" rx="12"/></g><path d="M194 236h12M146 234l-20-6M254 234l20-6" stroke="#111827" stroke-width="4.5" stroke-linecap="round"/>` : ''}
<path d="M200 246q-7 22 5 27" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="4" stroke-linecap="round"/>
<circle cx="156" cy="272" r="13" fill="#f43f5e" opacity=".13"/><circle cx="244" cy="272" r="13" fill="#f43f5e" opacity=".13"/>
${has('mustache') ? `<path d="M176 281q24-14 48 0q-24 8-48 0Z" fill="${hair}"/>` : ''}
<path d="M181 289q19 15 38 0" fill="none" stroke="#9a3412" stroke-width="5" stroke-linecap="round"/>
</g>
</svg>`;
  }

  const cache = {};
  const SamplePortraits = {
    /** Data URL for sample employee number n (1–12), or '' if none. */
    forNumber(n) {
      if (!SPECS[n]) return '';
      return cache[n] || (cache[n] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(n).replace(/\n/g, '')));
    },
    /** Sample employees use ids like "sample-emp-03". */
    forEmployeeId(id) {
      const m = /^sample-emp-(\d+)$/.exec(id || '');
      return m ? SamplePortraits.forNumber(+m[1]) : '';
    },
    /** One-time upgrade for data saved before portraits existed. Returns true if anything changed. */
    applyTo(data) {
      if (data.prefs.samplePortraits) return false;
      data.employees.forEach(e => { if (e.isSample && !e.photo) e.photo = SamplePortraits.forEmployeeId(e.id); });
      data.prefs.samplePortraits = true;
      return true;
    }
  };

  App.models.samplePortraits = SamplePortraits;
})(window.App);
