import { DEF, MS, UP, DN, NOTE, GC, SETC, T, FONTS, OPEN, mk, ink } from './consts.js?v=16';

/* Shared by the editor and the phone viewer: data clean-up and read-only card rendering. */
export const cls = c => c.type === 'marker' ? 'marker' : 'card ' + c.type;
export const msz = c => c.sz || MS[c.size || 2];
export const col = c => /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : DEF[c.type];
export const fixLen = v => { v = String(v).trim(); const m = /^(\d{1,2}):([0-5]?\d)$/.exec(v); return m ? m[1] + ':' + m[2].padStart(2, '0') : /^\d{1,2}$/.test(v) ? v + ':00' : null; }; // minutes:seconds only
const arr = v => Array.isArray(v) ? v : [];

// Fills in anything an older story is missing (mark -> marker, scene notes -> segments, lengths, sizes...).
export function norm(S) {
  if (!T[S.bg]) { const o = S.bg; if (S.dots === undefined) S.dots = o === 'grid' || o === 'gridd'; S.bg = { gridd: 'black', chalk: 'black', kraft: 'wallpaper' }[o] || 'white'; } // old backgrounds map onto the new set
  if (S.dots === undefined) S.dots = false;
  if (!FONTS[S.font]) S.font = 'roboto';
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

/* **bold**, *italic*, __underline__ (typed with Ctrl/Cmd + B / I / U) */
const RX = /\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*([^*\n]+?)\*/;
export function rich(el, text) {
  text = String(text == null ? '' : text); let m;
  while ((m = RX.exec(text))) {
    if (m.index) el.appendChild(document.createTextNode(text.slice(0, m.index)));
    const n = document.createElement(m[1] != null ? 'b' : m[2] != null ? 'u' : 'i'); rich(n, m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]); el.appendChild(n);
    text = text.slice(m.index + m[0].length);
  }
  if (text) el.appendChild(document.createTextNode(text));
  return el;
}
const rt = (c, t) => rich(mk('div', c), t);
export function formatKeys() { // Ctrl/Cmd + B / I / U wraps the selected text (or drops a pair of markers) in any text field
  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase(), t = e.target;
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !'biu'.includes(k) || k.length !== 1 || !t.matches || !t.matches('textarea,input:not([type]),input[type=text]') || t.closest('#ly')) return;
    e.preventDefault(); const M = k === 'b' ? '**' : k === 'i' ? '*' : '__', v = t.value, a = t.selectionStart, b = t.selectionEnd, L = M.length;
    const wrapped = v.slice(a - L, a) === M && v.slice(b, b + L) === M && (M !== '*' || (v[a - 2] !== '*' && v[b + 1] !== '*'));
    if (wrapped) { t.setRangeText(v.slice(a, b), a - L, b + L, 'end'); t.setSelectionRange(a - L, b - L); }
    else { t.setRangeText(M + v.slice(a, b) + M, a, b, 'end'); t.setSelectionRange(a + L, b + L); }
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

// content that grows/squashes with the card (grid-rows trick) instead of fading in and out
const wrap = n => { const w = mk('div', 'xw'), i = mk('div', 'xi'); i.appendChild(n); w.appendChild(i); return w; };
export function setOpen(el, c) {
  el.classList.toggle('open', !!c.open);
  const ex = el.querySelector('.ex'); if (ex) { ex.innerHTML = c.open ? UP : DN; ex.setAttribute('aria-label', c.open ? 'Collapse' : 'Expand'); }
  const L = el.querySelector('input.len'); if (L) L.tabIndex = c.open ? 0 : -1;
}
export function lyricBubble(c) { // the first, grey bubble: opens the lyric window
  const b = mk('button', 'pl gry ly'), i = mk('span', 'oi'); b.type = 'button'; b.dataset.ly = c.id; b.setAttribute('aria-label', 'Open lyric'); i.innerHTML = OPEN; b.append('Lyric', i); return b;
}
export function closeLyric() { const o = document.getElementById('ly'); if (o) { o._close(); } }
export function openLyric(c, o = {}) {
  closeLyric(); const edit = !!o.edit, y = c.ly = c.ly || { t: '', f: '', b: false, i: false, u: false };
  const ov = mk('div'), p = mk('div', 'lyp'), hd = mk('div', 'lyh'), fs = mk('select'), x = mk('button', 'lyx', '✕'), tx = edit ? mk('textarea') : mk('div', 'lyt');
  ov.id = 'ly'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Lyric'); fs.setAttribute('aria-label', 'Font');
  Object.entries(FONTS).forEach(([k, v]) => fs.appendChild(Object.assign(mk('option', 0, v[0]), { value: k })));
  fs.value = FONTS[y.f] ? y.f : (FONTS[o.dflt] ? o.dflt : 'roboto');
  const st = {}; [['b', 'B', 'Bold'], ['i', 'I', 'Italic'], ['u', 'U', 'Underline']].forEach(([k, l, t]) => { const bt = mk('button', 'lyb ' + k, l); bt.title = t + ' (Ctrl/Cmd+' + l + ')'; bt.setAttribute('aria-label', t); st[k] = bt; bt.onclick = () => flip(k); });
  const paint = () => { tx.style.fontFamily = FONTS[fs.value][1]; tx.style.fontWeight = y.b ? '700' : '400'; tx.style.fontStyle = y.i ? 'italic' : 'normal'; tx.style.textDecoration = y.u ? 'underline' : 'none'; Object.keys(st).forEach(k => st[k].classList.toggle('on', !!y[k])); };
  const flip = k => { if (!edit) return; y[k] = !y[k]; paint(); o.onChange && o.onChange(c); };
  hd.append(mk('b', 'lyn', 'Lyric'), fs, st.b, st.i, st.u, x);
  if (edit) { tx.value = y.t || ''; tx.placeholder = ''; tx.oninput = () => { y.t = tx.value; o.onChange && o.onChange(c); }; } else { const i = mk('div'); rich(i, y.t || ''); tx.appendChild(i); }
  fs.disabled = !edit; Object.values(st).forEach(b => { b.disabled = !edit; });
  fs.onchange = () => { y.f = fs.value; paint(); o.onChange && o.onChange(c); };
  p.append(hd, tx); ov.appendChild(p); document.body.appendChild(ov); paint();
  ov._close = () => { ov.remove(); document.removeEventListener('keydown', kd, true); o.onClose && o.onClose(c); };
  const kd = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ov._close(); return; }
    const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && !e.altKey && 'biu'.includes(k) && k.length === 1) { e.preventDefault(); e.stopPropagation(); flip(k); }
  };
  document.addEventListener('keydown', kd, true);
  x.onclick = () => ov._close(); ov.onpointerdown = e => { if (e.target === ov) ov._close(); };
  if (edit) tx.focus();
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
  let t = 0, act = null;
  const rows = cols.flatMap(l => l.items.sort((a, b) => a.y - b.y)).map(c => {
    if (c.type === 'marker') return (act = { c, act: true, dur: 0 });
    const l = secs(c.len); t += l; if (act) act.dur += l; return { c, l, e: t };
  });
  return { rows, total: t };
}
const f = n => hms(n, n >= 3600);
export function tocList(S) {
  const { rows, total } = timeline(S), w = mk('div', 'toc');
  rows.forEach(({ c, act, dur, l, e }) => {
    if (act) { const d = mk('div', 'ta'); d.style.setProperty('--c', col(c)); d.append(mk('span', 0, c.text || 'Act'), mk('i'), mk('em', 0, f(dur))); w.appendChild(d); return; }
    const r = mk('div', 'tr'); r.dataset.go = c.id; r.style.borderLeftColor = col(c);
    if (c.type === 'song') { const i = mk('span', 'ico'); i.innerHTML = NOTE; r.appendChild(i); }
    r.append(rich(mk('span', 'tn'), c.title || '\u00a0'), mk('span', 'ts', f(l) + ' / ' + f(e))); w.appendChild(r);
  });
  if (rows.some(r => !r.act)) { const t = mk('div', 'tot'); t.append(mk('span', 0, 'Total running time'), mk('b', 0, f(total))); w.appendChild(t); }
  return w;
}

export function still(c) {
  const w = mk('div', 'dr');
  if (c.img && /^data:image\//.test(c.img)) { const i = mk('img', 'still'); i.src = c.img; i.alt = ''; w.appendChild(i); } else w.appendChild(mk('div', 'still'));
  return w;
}

export function marker(el, c, o = {}) {
  el.innerHTML = '';
  const mid = o.mid || rich(mk('span', 'mt'), c.text || '\u00a0'), dt = () => { const d = mk('span', 'dot'); if (o.dot) d.onpointerdown = e => o.dot(e, c); return d; };
  if (c.kind === 'marker') el.append(dt(), mid, dt()); else el.appendChild(mid); // titles and acts have no connection dots
  if (c.kind === 'act') el.appendChild(mk('i', 'stem'));
}

function bubbles(c) {
  const w = mk('div', 'bub'); if (c.ly && c.ly.t) w.appendChild(lyricBubble(c));
  if (c.set) w.appendChild(pill(c.set, SETC));
  arr(c.chars).forEach(h => w.appendChild(pill(h.n, GC[h.g] || GC.m)));
  return w.childNodes.length ? w : null;
}
function segs(c) {
  const w = mk('div', 'segs');
  arr(c.segs).forEach(s => {
    if (!s.h && !s.t) return;
    const g = mk('div', 'sg' + (s.h ? '' : ' nh')); g.appendChild(s.h ? rt('sh', s.h) : mk('div', 'sh', '\u00a0'));
    if (s.t) g.appendChild(wrap(rt('sn', s.t)));
    w.appendChild(g);
  });
  return w.childNodes.length ? w : null;
}
function chart(c) {
  const w = mk('div', 'chl');
  arr(c.list).forEach(h => {
    const r = mk('div', 'cr'), t = mk('div', 'crt'); r.style.background = GC[h.g] || GC.m;
    t.appendChild(rich(mk('b'), h.n || '\u00a0')); if (h.h) t.appendChild(rich(mk('span'), h.h));
    r.appendChild(t); if (h.t) r.appendChild(wrap(rt('crn', h.t)));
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
    if (o.len) { L = mk('input', 'len'); L.value = c.len; L.maxLength = 5; L.setAttribute('aria-label', 'Length (minutes:seconds)'); L.tabIndex = c.open ? 0 : -1; L.onfocus = () => { if (!c.open) L.blur(); }; L.oninput = () => { L.value = L.value.replace(/[^0-9:]/g, ''); }; L.onchange = () => o.len(c, L); L.onkeydown = e => { if (e.key === 'Enter') L.blur(); }; }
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
  hd.appendChild(o.title || (c.title ? rt('tt', c.title) : mk('div', 'tt', '\u00a0')));
  if (o.body) bd.appendChild(o.body);
  else if (sk) bd.appendChild(o.pic || still(c));
  else {
    if (t === 'scene' || t === 'song') {
      const b = bubbles(c), s = segs(c); if (b) bd.appendChild(wrap(b)); if (s) bd.appendChild(s);
      if (!arr(c.segs).some(g => g.h) && !(c.sketch && c.img)) bd.classList.add('hm'); // nothing to show while collapsed
    }
    else if (t === 'context') bd.appendChild(rt('ctx', c.text || ''));
    else if (t === 'chars') bd.appendChild(chart(c));
    else if (t === 'toc') bd.appendChild(tocList(S));
    if (c.sketch && (t === 'scene' || t === 'song')) { const i = img('th'); if (i) bd.appendChild(i); bd.appendChild(o.pic || still(c)); }
  }
  el.append(hd, bd); foot(el, c, o);
}
