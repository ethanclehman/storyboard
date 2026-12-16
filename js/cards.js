import { DEF, MS, UP, DN, NOTE, GC, SETC, mk, ink } from './consts.js?v=14';

/* Shared by the editor and the phone viewer: data clean-up and read-only card rendering. */
export const cls = c => c.type === 'marker' ? 'marker' : 'card ' + c.type;
export const msz = c => c.sz || MS[c.size || 2];
export const col = c => /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : DEF[c.type];
export const fixLen = v => { v = String(v).trim(); const m = /^(\d{1,2}):([0-5]?\d)$/.exec(v); return m ? m[1] + ':' + m[2].padStart(2, '0') : /^\d{1,2}$/.test(v) ? v + ':00' : null; }; // minutes:seconds only
const arr = v => Array.isArray(v) ? v : [];

// Fills in anything an older story is missing (mark -> marker, scene notes -> segments, lengths, sizes...).
export function norm(S) {
  S.cards.forEach(c => {
    if (c.type === 'mark') c.type = 'marker';
    if (c.type === 'marker') { c.kind = c.kind === 'title' || c.kind === 'act' ? c.kind : 'marker'; c.sz = c.sz || MS[c.size || 2]; if (!c.drop || c.drop === 160) c.drop = 400; }
    if (c.type === 'scene' || c.type === 'song') { // songs share the scene layout; old song notes become a segment
      if (!Array.isArray(c.segs)) { c.segs = c.type === 'scene' ? (c.text ? [{ h: 'Notes', t: c.text }] : []) : (c.text || c.meta) ? [{ h: c.meta || 'Notes', t: c.text || '' }] : []; c.text = ''; c.meta = ''; }
      c.chars = arr(c.chars); c.set = c.set || ''; c.len = fixLen(c.len || '') || '3:00';
    }
    if (c.type === 'chars') c.list = arr(c.list);
    if (c.type === 'context') { c.w = c.w || 300; c.h = c.h || 170; if (!c.title) c.title = 'Context'; }
  });
  return S;
}

export function paintEl(el, c) {
  const k = col(c); el.style.setProperty('--c', k); el.style.setProperty('--ci', ink(k));
  if (c.type === 'marker') {
    el.style.setProperty('--m', msz(c) + 'px'); el.style.setProperty('--d', (c.drop || 160) + 'px');
    ['marker', 'title', 'act'].forEach(n => el.classList.toggle('k-' + n, c.kind === n));
  }
  if (c.type === 'context') { el.style.width = c.w + 'px'; el.style.height = c.h + 'px'; }
}

export const pill = (t, bg) => { const p = mk('span', 'pl', t || '\u00a0'); p.style.background = bg; return p; };

// Scenes, songs and act markers in reading order: columns left to right, cards stacked in a column top to bottom.
const secs = x => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(x || ''); return m ? +m[1] * 60 + +m[2] : 180; };
const cx = c => c.type === 'marker' ? c.x + ((c.text || '').length * msz(c) * 1.7 * .55 + msz(c) * 2.2) / 2 : c.x + 190;
const hms = (n, h) => { const p = v => String(v).padStart(2, '0'), H = Math.floor(n / 3600), M = Math.floor(n % 3600 / 60); return h ? `${H}:${p(M)}:${p(n % 60)}` : `${M}:${p(n % 60)}`; };
export function timeline(S) {
  const cols = [];
  S.cards.filter(c => c.type === 'scene' || c.type === 'song' || (c.type === 'marker' && c.kind === 'act')).sort((a, b) => cx(a) - cx(b)).forEach(c => {
    const l = cols[cols.length - 1], x = cx(c);
    if (l && x - l.x0 < 190) l.items.push(c); else cols.push({ x0: x, items: [c] });
  });
  let t = 0;
  const rows = cols.flatMap(l => l.items.sort((a, b) => a.y - b.y)).map(c => { if (c.type === 'marker') return { c, act: true }; const r = { c, t }; t += secs(c.len); return r; });
  return { rows, total: t };
}
export function tocList(S) {
  const { rows, total } = timeline(S), h = total >= 3600, w = mk('div', 'toc');
  rows.forEach(({ c, act, t }) => {
    if (act) { const d = mk('div', 'ta'); d.style.setProperty('--c', col(c)); d.appendChild(mk('span', 0, c.text || 'Act')); w.appendChild(d); return; }
    const r = mk('div', 'tr'); r.dataset.go = c.id; r.style.borderLeftColor = col(c); r.appendChild(mk('span', 'ts', hms(t, h)));
    if (c.type === 'song') { const i = mk('span', 'ico'); i.innerHTML = NOTE; r.appendChild(i); }
    r.appendChild(mk('span', 'tn', c.title || '\u00a0')); w.appendChild(r);
  });
  if (rows.some(r => !r.act)) { const f = mk('div', 'tot'); f.append(mk('span', 0, 'Total running time'), mk('b', 0, hms(total, h))); w.appendChild(f); }
  return w;
}

export function still(c) {
  const w = mk('div', 'dr');
  if (c.img && /^data:image\//.test(c.img)) { const i = mk('img', 'still'); i.src = c.img; i.alt = ''; w.appendChild(i); } else w.appendChild(mk('div', 'still'));
  return w;
}

export function marker(el, c, o = {}) {
  el.innerHTML = '';
  const mid = o.mid || mk('span', 'mt', c.text || '\u00a0'), dt = () => { const d = mk('span', 'dot'); if (o.dot) d.onpointerdown = e => o.dot(e, c); return d; };
  if (c.kind === 'marker') el.append(dt(), mid, dt()); else el.appendChild(mid); // titles and acts have no connection dots
  if (c.kind === 'act') el.appendChild(mk('i', 'stem'));
}

function bubbles(c) {
  const w = mk('div', 'bub');
  if (c.set) w.appendChild(pill(c.set, SETC));
  arr(c.chars).forEach(h => w.appendChild(pill(h.n, GC[h.g] || GC.m)));
  return w.childNodes.length ? w : null;
}
function segs(c, open) {
  const w = mk('div', 'segs');
  arr(c.segs).forEach(s => {
    if (!s.h && (!open || !s.t)) return;
    const g = mk('div', 'sg'); g.appendChild(mk('div', 'sh', s.h || '\u00a0'));
    if (open && s.t) g.appendChild(mk('div', 'sn', s.t));
    w.appendChild(g);
  });
  return w.childNodes.length ? w : null;
}
function chart(c, open) {
  const w = mk('div', 'chl');
  arr(c.list).forEach(h => {
    const r = mk('div', 'cr'), t = mk('div', 'crt'); r.style.background = GC[h.g] || GC.m;
    t.appendChild(mk('b', 0, h.n || '\u00a0')); if (h.h) t.appendChild(mk('span', 0, h.h));
    r.appendChild(t); if (open && h.t) r.appendChild(mk('div', 'crn', h.t));
    w.appendChild(r);
  });
  return w;
}

function foot(el, c, o) {
  const t = c.type, f = mk('div', 'ft');
  if (o.ex && (t === 'scene' || t === 'song' || t === 'chars')) {
    const ex = mk('button', 'ex'); ex.innerHTML = c.open ? UP : DN; ex.setAttribute('aria-label', c.open ? 'Collapse' : 'Expand'); ex.onclick = () => o.ex(c); f.appendChild(ex);
  }
  if (t === 'scene' || t === 'song') {
    let L;
    if (o.len) { L = mk('input', 'len'); L.value = c.len; L.maxLength = 5; L.setAttribute('aria-label', 'Length (minutes:seconds)'); L.oninput = () => { L.value = L.value.replace(/[^0-9:]/g, ''); }; L.onchange = () => o.len(c, L); L.onkeydown = e => { if (e.key === 'Enter') L.blur(); }; }
    else L = mk('div', 'len', c.len);
    f.appendChild(L);
  }
  if (f.childNodes.length) el.appendChild(f);
}

/* o: { ex(c), len(c, input), title, body, pic, mid, dot } — the editor passes inputs in place of the read-only bits */
export function ro(el, c, S, o = {}) {
  if (c.type === 'marker') return marker(el, c, o);
  el.innerHTML = '';
  const t = c.type, open = !!c.open, sk = t === 'sketch';
  el.classList.toggle('open', open && !sk);
  const hd = mk('div', 'hd'), bd = mk('div', 'bd'), img = cl => { if (!c.img || !/^data:image\//.test(c.img)) return null; const i = mk('img', cl); i.src = c.img; i.alt = ''; return i; };
  if (t === 'song') { const i = mk('span', 'ico'); i.innerHTML = NOTE; hd.appendChild(i); }
  hd.appendChild(o.title || mk('div', 'tt', c.title || '\u00a0'));
  if (o.body) bd.appendChild(o.body);
  else if (sk) bd.appendChild(o.pic || still(c));
  else {
    if (t === 'scene' || t === 'song') { const b = open && bubbles(c), s = segs(c, open); if (b) bd.appendChild(b); if (s) bd.appendChild(s); }
    else if (t === 'context') bd.appendChild(mk('div', 'ctx', c.text || ''));
    else if (t === 'chars') bd.appendChild(chart(c, open));
    else if (t === 'toc') bd.appendChild(tocList(S));
    if (c.sketch && (t === 'scene' || t === 'song')) { if (!open) { const i = img('th'); if (i) bd.appendChild(i); } else bd.appendChild(o.pic || still(c)); }
  }
  el.append(hd, bd); foot(el, c, o);
}
