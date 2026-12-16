import { DEF, MS, UP, DN, NOTE, GC, SETC, mk, ink } from './consts.js?v=13';

/* Shared by the editor and the phone viewer: data clean-up and read-only card rendering. */
export const cls = c => c.type === 'marker' ? 'marker' : 'card ' + c.type;
export const msz = c => c.sz || MS[c.size || 2];
export const col = c => /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : DEF[c.type];
export const fixLen = v => { v = String(v).trim(); const m = /^(\d{1,3}):([0-5]?\d)$/.exec(v); return m ? m[1] + ':' + m[2].padStart(2, '0') : /^\d{1,3}$/.test(v) ? v + ':00' : null; };
const arr = v => Array.isArray(v) ? v : [];

// Fills in anything an older story is missing (mark -> marker, scene notes -> segments, lengths, sizes...).
export function norm(S) {
  S.cards.forEach(c => {
    if (c.type === 'mark') c.type = 'marker';
    if (c.type === 'marker') { c.kind = c.kind === 'title' || c.kind === 'act' ? c.kind : 'marker'; c.sz = c.sz || MS[c.size || 2]; c.drop = c.drop || 160; }
    if (c.type === 'scene') { if (!Array.isArray(c.segs)) { c.segs = c.text ? [{ h: 'Notes', t: c.text }] : []; c.text = ''; } c.chars = arr(c.chars); c.set = c.set || ''; }
    if (c.type === 'scene' || c.type === 'song') c.len = fixLen(c.len || '') || '3:00';
    if (c.type === 'chars') c.list = arr(c.list);
    if (c.type === 'context') { c.w = c.w || 300; c.h = c.h || 140; }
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

// Scenes and songs in reading order: columns left to right, and cards stacked in a column top to bottom.
export function order(S) {
  const cols = [];
  S.cards.filter(c => c.type === 'scene' || c.type === 'song').sort((a, b) => a.x - b.x).forEach(c => {
    const l = cols[cols.length - 1];
    if (l && c.x - l.x0 < 190) l.items.push(c); else cols.push({ x0: c.x, items: [c] });
  });
  return cols.flatMap(l => l.items.sort((a, b) => a.y - b.y));
}
export function tocList(S) {
  const w = mk('div', 'toc');
  order(S).forEach(c => { const r = mk('div', 'tr', c.title || '\u00a0'); r.style.borderLeftColor = col(c); w.appendChild(r); });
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
    if (o.len) { L = mk('input', 'len'); L.value = c.len; L.maxLength = 6; L.setAttribute('aria-label', 'Length'); L.onchange = () => o.len(c, L); L.onkeydown = e => { if (e.key === 'Enter') L.blur(); }; }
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
  if (t === 'context') { el.appendChild(o.body || mk('div', 'ctx', c.text || '')); return; }
  const hd = mk('div', 'hd'), bd = mk('div', 'bd'), img = cl => { if (!c.img || !/^data:image\//.test(c.img)) return null; const i = mk('img', cl); i.src = c.img; i.alt = ''; return i; };
  if (t === 'song') { const i = mk('span', 'ico'); i.innerHTML = NOTE; hd.appendChild(i); }
  hd.appendChild(o.title || mk('div', 'tt', c.title || '\u00a0'));
  if (o.body) bd.appendChild(o.body);
  else if (sk) bd.appendChild(o.pic || still(c));
  else {
    if (t === 'scene') { const b = open && bubbles(c), s = segs(c, open); if (b) bd.appendChild(b); if (s) bd.appendChild(s); }
    else if (t === 'song') {
      if (!open) { if (c.text || c.meta) bd.appendChild(mk('div', 'pv', (c.text || c.meta).split('\n')[0])); }
      else { if (c.meta) bd.appendChild(mk('div', 'nt meta', c.meta)); if (c.text) bd.appendChild(mk('div', 'nt', c.text)); }
    }
    else if (t === 'chars') bd.appendChild(chart(c, open));
    else if (t === 'toc') bd.appendChild(tocList(S));
    if (c.sketch && (t === 'scene' || t === 'song')) { if (!open) { const i = img('th'); if (i) bd.appendChild(i); } else bd.appendChild(o.pic || still(c)); }
  }
  el.append(hd, bd); foot(el, c, o);
}
