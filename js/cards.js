import { DEF, MS, UP, DN, NOTE, DOT, GC, SETC, T, FONTS, OPEN, mk, ink } from './consts.js?v=25';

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
    if (c.type === 'lyric') { c.w = c.w || 380; c.h = c.h || 280; }
    if (c.type === 'rel') { c.w = c.h = Math.max(c.w || 0, c.h || 0) || 420; c.rels = arr(c.rels); c.hide = arr(c.hide); if (!c.title) c.title = 'Relationships'; }
  });
  return S;
}

// a lyric card belongs to a scene or song (c.of); without its owner it goes away
export const dropOrphans = S => { S.cards = S.cards.filter(c => c.type !== 'lyric' || S.cards.some(o => o.id === c.of)); return S; };
export function paintEl(el, c) {
  const k = col(c); el.style.setProperty('--c', k); el.style.setProperty('--ci', ink(k));
  if (c.type === 'marker') {
    el.style.setProperty('--m', msz(c) + 'px'); el.style.setProperty('--d', (c.drop || 160) + 'px');
    ['marker', 'title', 'act'].forEach(n => el.classList.toggle('k-' + n, c.kind === n));
  }
  if (c.type === 'context' || c.type === 'lyric') { el.style.width = c.w + 'px'; el.style.height = c.h + 'px'; }
  if (c.type === 'rel') { el.style.width = c.w + 'px'; el.style.height = ''; } // a relationship grid is as wide as you set; its height follows (square diagram, then the connection strip)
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
/* paragraphs: lines starting "• " (or "1. ") become bullet / numbered lists, indented two spaces per level */
const LI = /^( *)(•|\d+\.) (.*)$/;
export function block(el, text) {
  const lines = String(text == null ? '' : text).split('\n');
  if (!lines.some(l => LI.test(l))) return rich(el, text); // an ordinary paragraph is left alone
  const cnt = [];
  lines.forEach(l => {
    const m = LI.exec(l);
    if (!m) { cnt.length = 0; const d = mk('div', 'ln'); rich(d, l); if (!l) d.appendChild(document.createElement('br')); el.appendChild(d); return; }
    const lv = Math.floor(m[1].length / 2); cnt.length = lv + 1; let b = '•';
    if (m[2] !== '•') { cnt[lv] = (cnt[lv] || 0) + 1; b = cnt[lv] + '.'; } else cnt[lv] = 0;
    const d = mk('div', 'li'), t = mk('span', 'lt'); d.style.marginLeft = lv * 18 + 'px'; rich(t, m[3]); d.append(mk('span', 'bu', b), t); el.appendChild(d);
  });
  return el;
}
const bl = (c, t) => block(mk('div', c), t);
/* ---- Get 'er Done mode: section dots and • lines become checkboxes. A ticked line carries an invisible mark after its bullet,
   so the tick stays with the line when its words are edited; a ticked section has s.d. ---- */
const TICK = '\u2063', BUL = /^( *• )(\u2063?)/;
export function doneCount(cards) {
  let d = 0, n = 0;
  cards.forEach(c => { if (c.type === 'scene' || c.type === 'song') arr(c.segs).forEach(s => {
    if (!s.h && !s.t) return; n++; if (s.d) d++;
    String(s.t || '').split('\n').forEach(l => { const m = BUL.exec(l); if (m) { n++; if (m[2]) d++; } });
  }); });
  return { d, n, pct: n ? Math.floor(d * 100 / n) : 0 };
}
export function doneBadge({ d, n, pct }) { // a coloured percentage, or a glowing green box with a white tick
  if (!n) return null; const full = d === n, b = mk('span', 'dn' + (full ? ' full' : ''), full ? '' : pct + '%');
  b.setAttribute('role', 'img'); b.setAttribute('aria-label', full ? 'Finished' : pct + '% done'); b.title = d + ' of ' + n + ' done';
  if (full) b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5"/></svg>'; else b.style.background = `hsl(${Math.round(pct * 1.1)} 75% 40%)`;
  return b;
}
function checkbox(on, flip) {
  const b = mk('button', 'cbx' + (on ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', !!on); b.setAttribute('aria-label', 'Done');
  if (flip) b.onclick = e => { e.stopPropagation(); flip(); }; else b.disabled = true;
  return b;
}
function tickLines(box, s, flip) { // swap each drawn bullet for a checkbox
  const lines = String(s.t).split('\n'), at = lines.map((l, i) => BUL.test(l) ? i : -1).filter(i => i >= 0);
  [...box.querySelectorAll('.li>.bu')].filter(u => u.textContent === '•').forEach((u, k) => {
    const i = at[k]; if (i == null) return; const on = !!BUL.exec(lines[i])[2];
    u.textContent = ''; u.appendChild(checkbox(on, flip && (() => { lines[i] = lines[i].replace(BUL, (m, a, t) => a + (t ? '' : TICK)); s.t = lines.join('\n'); flip(); })));
  });
}
/* Editable text with live bold / italic / underline (Ctrl/Cmd + B / I / U). It is stored as the same bold/italic/underline markup the viewer renders,
   but while editing you only ever see the styled text. */
const ser = n => {
  let o = '';
  n.childNodes.forEach(c => {
    if (c.nodeType === 3) o += c.nodeValue;
    else if (c.nodeName === 'BR') o += '\n';
    else { const t = c.nodeName, i = ser(c); o += t === 'B' || t === 'STRONG' ? '**' + i + '**' : t === 'I' || t === 'EM' ? '*' + i + '*' : t === 'U' ? '__' + i + '__' : t === 'DIV' || t === 'P' ? '\n' + i : i; }
  });
  return o;
};
const flat = n => { let o = ''; n.childNodes.forEach(c => { o += c.nodeType === 3 ? c.nodeValue : c.nodeName === 'BR' ? '\n' : flat(c); }); return o; };
const nl2br = n => [...n.childNodes].forEach(c => {
  if (c.nodeType === 3 && c.nodeValue.includes('\n')) { const f = document.createDocumentFragment(); c.nodeValue.split('\n').forEach((p, i) => { if (i) f.appendChild(document.createElement('br')); if (p) f.appendChild(document.createTextNode(p)); }); c.replaceWith(f); } else if (c.nodeType === 1) nl2br(c);
});
const LM = /^( *)(• |(\d+)\. )/;
function caretLine(e) { // text before / after the caret on its line
  const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return null; const r = s.getRangeAt(0); if (!e.contains(r.startContainer)) return null;
  const a = document.createRange(), b = document.createRange(); a.setStart(e, 0); a.setEnd(r.startContainer, r.startOffset); b.setStart(r.startContainer, r.startOffset); b.setEnd(e, e.childNodes.length);
  const t = x => flat(x.cloneContents()).replace(/\u00a0/g, ' ');
  return { pre: t(a).split('\n').pop(), post: t(b).split('\n')[0], r };
}
function shift(e, out) { // Tab / Shift+Tab on a list line: two spaces per level (lines are split by "\n" text or <br>)
  const s = getSelection(), r = s.getRangeAt(0), node = r.startContainer, off = r.startOffset; let lp = { node: e, off: 0 }, n;
  const w = document.createTreeWalker(e, NodeFilter.SHOW_ALL), stop = node.nodeType === 1 ? node.childNodes[off] : null;
  while ((n = w.nextNode())) {
    if (n === stop) break;
    if (node.nodeType === 1 && node !== e && (node.compareDocumentPosition(n) & 4) && !node.contains(n)) break;
    if (n.nodeName === 'BR') lp = { node: n.parentNode, off: [...n.parentNode.childNodes].indexOf(n) + 1 };
    else if (n.nodeType === 3) { const lim = n === node ? off : n.nodeValue.length, i = n.nodeValue.lastIndexOf('\n', lim - 1); if (i >= 0) lp = { node: n, off: i + 1 }; }
    if (n === node && node.nodeType === 3) break;
  }
  let d = 0, t = lp.node;
  if (t.nodeType === 3) { // line starts inside a text node
    const v = t.nodeValue, k = out ? /^ {1,2}/.exec(v.slice(lp.off)) : null;
    if (out) { if (k) { t.nodeValue = v.slice(0, lp.off) + v.slice(lp.off + k[0].length); d = -k[0].length; } } else { t.nodeValue = v.slice(0, lp.off) + '  ' + v.slice(lp.off); d = 2; }
  } else { // line starts between elements
    const f = t.childNodes[lp.off];
    if (out) { const k = f && f.nodeType === 3 && /^ {1,2}/.exec(f.nodeValue); if (k) { t = f; t.nodeValue = f.nodeValue.slice(k[0].length); d = -k[0].length; lp.off = 0; } }
    else { const g = document.createRange(); g.setStart(t, lp.off); const tn = document.createTextNode('  '); g.insertNode(tn); t = tn; lp.off = 0; d = 2; }
  }
  if (d && node === t && off >= lp.off) { const nr = document.createRange(); nr.setStart(node, Math.max(lp.off, off + d)); nr.collapse(true); s.removeAllRanges(); s.addRange(nr); }
  e.dispatchEvent(new Event('input', { bubbles: true }));
}
export function rte(k, ph, val, multi, on) {
  const e = mk('div', 'rte ' + k + (multi ? ' ml' : '')); e.contentEditable = 'true'; e.spellcheck = true; e.setAttribute('role', 'textbox'); if (ph) { e.dataset.ph = ph; e.setAttribute('aria-label', ph); }
  const sync = () => e.classList.toggle('e', !e.textContent); // (a stray trailing <br> after typed text must not look 'empty')
  rich(e, val || ''); if (multi) nl2br(e); sync();
  const get = () => { let t = ser(e).replace(/\u00a0/g, ' '); if (e.lastChild && e.lastChild.nodeName === 'BR') t = t.replace(/\n$/, ''); return multi ? t : t.replace(/\n/g, ' '); };
  e.addEventListener('input', ev => {
    if (multi && ev.inputType === 'insertText' && ev.data === ' ') { // "* " at the start of a line turns into a bullet
      const L = caretLine(e), n = L && L.r.startContainer, o = L && L.r.startOffset;
      if (L && /^ *\* $/.test(L.pre) && n.nodeType === 3 && o >= 2 && n.nodeValue.slice(o - 2, o) === '* ') {
        n.nodeValue = n.nodeValue.slice(0, o - 2) + '• ' + n.nodeValue.slice(o); const nr = document.createRange(), s = getSelection(); nr.setStart(n, o); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
      }
    }
    on(get()); sync();
  });
  e.addEventListener('keydown', ev => {
    const key = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && key.length === 1 && 'biu'.includes(key)) { ev.preventDefault(); document.execCommand(key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'underline'); return; }
    if (multi) {
      const L = caretLine(e), m = L && LM.exec(L.pre), del = n => { for (let i = 0; i < n; i++) document.execCommand('delete'); };
      if (m && ev.key === 'Enter' && L.pre.length >= m[0].length) { // keep the list going; an empty item ends it
        ev.preventDefault();
        if (!L.pre.slice(m[0].length).trim() && !L.post.trim()) del(L.pre.length);
        else { document.execCommand('insertLineBreak'); document.execCommand('insertText', false, m[1] + (m[3] ? (+m[3] + 1) + '. ' : '• ')); }
        return;
      }
      if (m && ev.key === 'Backspace' && L.pre.length === m[0].length) { ev.preventDefault(); del(L.pre.length); return; }
      if (m && ev.key === 'Tab') { ev.preventDefault(); shift(e, ev.shiftKey); return; }
    }
    if (ev.key === 'Enter') { ev.preventDefault(); if (multi) document.execCommand('insertLineBreak'); else e.blur(); }
  });
  e.addEventListener('paste', ev => { ev.preventDefault(); let t = (ev.clipboardData || window.clipboardData).getData('text/plain'); if (!multi) t = t.replace(/\s*\n\s*/g, ' '); document.execCommand('insertText', false, t); });
  return e;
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
export const pill = (t, bg) => { const p = mk('span', 'pl', t || '\u00a0'); p.style.background = bg; return p; };

// Scenes, songs and act markers in reading order: columns left to right, cards stacked in a column top to bottom.
const secs = x => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(x || ''); return m ? +m[1] * 60 + +m[2] : 180; };
const cx = c => c.type === 'marker' ? c.x + ((c.text || '').length * msz(c) * 1.7 * .55 + msz(c) * 2.2) / 2 : c.x + ((c.type === 'context' || c.type === 'lyric' || c.type === 'rel') ? (c.w || 300) : 380) / 2;
const hms = (n, h) => { const p = v => String(v).padStart(2, '0'), H = Math.floor(n / 3600), M = Math.floor(n % 3600 / 60); return h ? `${H}:${p(M)}:${p(n % 60)}` : `${M}:${p(n % 60)}`; };
/* does expanding a scene/song/chart reveal anything beyond the collapsed view? (if not, no arrow) */
export const hasMore = c => c.type === 'rel' ? arr(c.rels).length > 0 : c.type === 'chars' ? arr(c.list).some(h => h.t)
  : (c.type === 'scene' || c.type === 'song') ? !!(c.set || arr(c.chars).length || (c.ly && c.ly.t) || c.sketch || arr(c.segs).some(g => g.t || (!g.h && g.t))) : true;

/* ---- plain-text export (right-click > Copy text) ---- */
const RXG = /\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*([^*\n]+?)\*/;
const plain = t => { t = String(t == null ? '' : t); let m; while ((m = RXG.exec(t))) t = t.slice(0, m.index) + (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]) + t.slice(m.index + m[0].length); return t; };
const ind = t => plain(t).split('\n').map(l => '    ' + l).join('\n');
export function readOrder(cards) { // columns left to right, stacked cards top to bottom
  const cols = [];
  cards.slice().sort((a, b) => cx(a) - cx(b)).forEach(c => { const l = cols[cols.length - 1], x = cx(c); if (l && x - l.x0 < 190) l.items.push(c); else cols.push({ x0: x, items: [c] }); });
  return cols.flatMap(l => l.items.sort((a, b) => a.y - b.y));
}
export function textOf(c, S) {
  const o = [];
  if (c.type === 'scene' || c.type === 'song') {
    o.push(plain(c.title) + (c.len ? ' (' + c.len + ')' : '')); if (c.set) o.push('Set: ' + plain(c.set));
    if (arr(c.chars).length) o.push('Characters: ' + c.chars.map(h => h.n).join(', '));
    arr(c.segs).forEach(g => { if (g.h) o.push('• ' + plain(g.h)); if (g.t) o.push(ind(g.t)); });
    if (c.ly && c.ly.t) o.push('', 'Lyric:', plain(c.ly.t));
  } else if (c.type === 'chars') {
    o.push(plain(c.title)); arr(c.list).forEach(h => { o.push('• ' + plain(h.n) + ' (' + (h.g === 'f' ? 'female' : 'male') + ')' + (h.h ? ' – ' + plain(h.h) : '')); if (h.t) o.push(ind(h.t)); });
  } else if (c.type === 'toc') { return timeline(S).rows.filter(r => !r.act).map(r => plain(r.c.title)).join('\n'); // just the titles
  } else if (c.type === 'context') { o.push(plain(c.title)); if (c.text) o.push(plain(c.text)); }
  else if (c.type === 'rel') { o.push(plain(c.title)); arr(c.rels).forEach(r => { o.push('• ' + r.a + ' – ' + r.b + (r.t ? ': ' + plain(r.t) : '')); if (r.n) o.push(ind(r.n)); }); }
  else if (c.type === 'lyric') { const w = S.cards.find(x => x.id === c.of); if (w) { o.push(plain(w.title) + ' – Lyric'); if (w.ly && w.ly.t) o.push(plain(w.ly.t)); } }
  else if (c.type === 'marker') o.push(plain(c.text)); else o.push(plain(c.title));
  return o.join('\n');
}
export const allText = (S, cards) => readOrder(cards).map(c => textOf(c, S)).filter(Boolean).join('\n\n');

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
  const acts = new Map(); let now = null; // which scenes belong to which act
  rows.forEach(r => { if (r.act) acts.set(now = r.c, []); else if (now) acts.get(now).push(r.c); });
  rows.forEach(({ c, act, dur, l, e }) => {
    if (act) { const d = mk('div', 'ta'); d.style.setProperty('--c', col(c)); d.append(mk('span', 0, c.text || 'Act'), mk('i'), mk('em', 0, f(dur))); const k = S.done && doneBadge(doneCount(acts.get(c))); if (k) d.appendChild(k); w.appendChild(d); return; }
    const r = mk('div', 'tr'); r.dataset.go = c.id; r.style.borderLeftColor = col(c);
    { const i = mk('span', 'ico'); i.innerHTML = c.type === 'song' ? NOTE : DOT; r.appendChild(i); } // music note for songs, a dot for scenes
    r.append(rich(mk('span', 'tn'), c.title || '\u00a0'), mk('span', 'ts', f(l)));
    if (S.done) { const k = doneCount([c]); if (k.n && k.d === k.n) r.appendChild(doneBadge(k)); }
    w.appendChild(r);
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
function segs(c, S, o) {
  const w = mk('div', 'segs'), flip = o.check && (() => o.check(c));
  arr(c.segs).forEach(s => {
    if (!s.h && !s.t) return;
    const g = mk('div', 'sg' + (s.h ? '' : ' nh')); g.appendChild(s.h ? rt('sh', s.h) : mk('div', 'sh', '\u00a0'));
    if (s.t) { const t = bl('sn', s.t); if (S.done) tickLines(t, s, flip); g.appendChild(wrap(t)); }
    if (S.done) { g.classList.add('ck'); g.prepend(checkbox(s.d, flip && (() => { s.d = !s.d; flip(); }))); }
    w.appendChild(g);
  });
  return w.childNodes.length ? w : null;
}
function chart(c) {
  const w = mk('div', 'chl');
  arr(c.list).forEach(h => {
    const r = mk('div', 'cr'), t = mk('div', 'crt'); r.style.background = GC[h.g] || GC.m;
    t.appendChild(rich(mk('b'), h.n || '\u00a0')); if (h.h) t.appendChild(rich(mk('span'), h.h));
    r.appendChild(t); if (h.t) r.appendChild(wrap(bl('crn', h.t)));
    w.appendChild(r);
  });
  return w;
}

function foot(el, c, o) {
  const t = c.type, f = mk('div', 'ft');
  if (o.ex && (t === 'scene' || t === 'song' || t === 'chars' || t === 'rel')) {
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

function lyricCard(el, c, S, o) { // the lyric, popped out onto the board as a card of its own
  const own = S.cards.find(x => x.id === c.of); el.classList.remove('open'); if (!own) return;
  const y = own.ly = own.ly || { t: '', f: '', b: false, i: false, u: false }, edit = !!o.edit, say = () => o.change && o.change(own);
  const hd = mk('div', 'hd'), bd = mk('div', 'bd'), fs = mk('select'), x = mk('button', 'lyx', '✕'), tx = edit ? mk('textarea') : mk('div', 'lyt'), st = {};
  fs.setAttribute('aria-label', 'Font'); Object.entries(FONTS).forEach(([k, v]) => fs.appendChild(Object.assign(mk('option', 0, v[0]), { value: k }))); fs.value = FONTS[y.f] ? y.f : (FONTS[S.font] ? S.font : 'roboto');
  const paint = () => { tx.style.fontFamily = FONTS[fs.value][1]; tx.style.fontWeight = y.b ? '700' : '400'; tx.style.fontStyle = y.i ? 'italic' : 'normal'; tx.style.textDecoration = y.u ? 'underline' : 'none'; Object.keys(st).forEach(k => st[k].classList.toggle('on', !!y[k])); };
  const flip = k => { y[k] = !y[k]; paint(); say(); };
  [['b', 'B', 'Bold'], ['i', 'I', 'Italic'], ['u', 'U', 'Underline']].forEach(([k, l, t]) => { const b = mk('button', 'lyb ' + k, l); b.title = t + ' (Ctrl/Cmd+' + l + ')'; b.setAttribute('aria-label', t); b.onclick = () => flip(k); st[k] = b; });
  x.setAttribute('aria-label', 'Close lyric'); x.onclick = () => o.close && o.close(c); fs.onchange = () => { y.f = fs.value; paint(); say(); };
  hd.appendChild(mk('div', 'tt', 'Lyric' + (own.title ? ' · ' + own.title.replace(/[*_]/g, '') : '')));
  if (edit) hd.append(fs, st.b, st.i, st.u); hd.appendChild(x);
  if (edit) { tx.value = y.t || ''; tx.oninput = () => { y.t = tx.value; say(); }; tx.onkeydown = e => { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && !e.altKey && 'biu'.includes(k) && k.length === 1) { e.preventDefault(); flip(k); } }; }
  else { const i = mk('div'); rich(i, y.t || ''); tx.appendChild(i); }
  bd.appendChild(tx); el.append(hd, bd); paint();
}

/* ---- relationship grid: every character on a circle; knots join them; click a knot or line and the connection's text (and both characters' paragraphs) expand out ---- */
const lc = t => String(t || '').toLowerCase();
export function ringNames(S, c, all) {
  const seen = new Map(), add = (n, g) => { n = String(n || '').trim(); if (n && !seen.has(lc(n))) seen.set(lc(n), { n, g: g === 'f' ? 'f' : 'm' }); };
  S.cards.forEach(x => { if (x.type === 'chars') arr(x.list).forEach(h => add(h.n, h.g)); });
  S.cards.forEach(x => { if (x.type === 'scene' || x.type === 'song') arr(x.chars).forEach(h => add(h.n, h.g)); });
  arr(c.rels).forEach(r => { add(r.a); add(r.b); });
  const hid = arr(c.hide).map(lc), ord = arr(c.order), pos = h => { const i = ord.indexOf(lc(h.n)); return i < 0 ? ord.length : i; }; // c.order: the circle as it was last arranged by dragging
  return [...seen.values()].filter(h => all || !hid.includes(lc(h.n))).sort((a, b) => pos(a) - pos(b));
}
export const missingNames = (S, c) => { const hid = arr(c.hide).map(lc); return ringNames(S, c, true).filter(h => hid.includes(lc(h.n))); };
function chEntry(S, c, name, create, g) { // a character's role + paragraph: from the character chart when there is one, otherwise kept in the grid itself
  const k = S.cards.find(x => x.type === 'chars');
  if (k) { let h = arr(k.list).find(x => lc(x.n) === lc(name)); if (!h && create) { h = { n: name, g: g || 'm', h: '', t: '' }; k.list.push(h); } return h || null; }
  c.cn = c.cn || {}; const key = lc(name); if (!c.cn[key] && create) c.cn[key] = { h: '', t: '' }; return c.cn[key] || null;
}
export function renameChar(S, from, to) { // the character chart, scene/song casts and every wheel; false if the new name is someone else's
  to = String(to || '').trim().slice(0, 60); const old = lc(from), key = lc(to);
  if (!to || to === from) return false;
  if (key !== old && S.cards.some(c => (c.type === 'rel' ? ringNames(S, c, true) : arr(c.type === 'chars' ? c.list : c.chars)).some(h => lc(h.n) === key))) { alert('There is already a character called ' + to + '.'); return false; }
  const is = v => lc(v) === old, ren = h => { if (is(h.n)) h.n = to; };
  S.cards.forEach(c => {
    arr(c.list).forEach(ren); arr(c.chars).forEach(ren);
    if (c.type !== 'rel') return;
    arr(c.rels).forEach(r => { if (is(r.a)) r.a = to; if (is(r.b)) r.b = to; });
    c.hide = arr(c.hide).map(n => is(n) ? to : n); c.order = arr(c.order).map(n => is(n) ? key : n);
    if (c.cn && c.cn[old] && key !== old) { c.cn[key] = c.cn[old]; delete c.cn[old]; }
  });
  return true;
}
function nameEdit(el, box, name) { // a small text field laid right over the name
  const st = el._rel, r = box.getBoundingClientRect(), cs = getComputedStyle(box), z = r.width / box.offsetWidth || 1, i = mk('input', 'rename'), w = Math.max(r.width, 120);
  i.value = name; i.maxLength = 60; i.setAttribute('aria-label', 'Character name');
  i.style.cssText = `left:${Math.max(4, Math.min(innerWidth - w - 4, r.left + (r.width - w) / 2))}px;top:${r.top + r.height / 2 - 15}px;width:${w}px;font-size:${Math.max(13, parseFloat(cs.fontSize) * z)}px`;
  let done = false;
  const end = keep => { if (done) return; done = true; const to = i.value.trim(); i.remove(); if (keep && to && to !== name) { el._rs = el._rc = null; st.o.rename(name, to); } };
  i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); };
  i.onblur = () => end(true);
  document.body.appendChild(i); i.focus(); i.select();
}
// move the names to these angles, taking the lines and link marks with them
function wheelDraw(sq, names, angles) {
  const pt = angles.map(a => [50 + 38 * Math.cos(a), 50 + 38 * Math.sin(a)]), ends = x => x.dataset.ends.split(' ').map(t => pt[+t.slice(1)]);
  names.forEach((p, i) => { p.style.left = pt[i][0] + '%'; p.style.top = pt[i][1] + '%'; });
  sq.querySelectorAll('line').forEach(l => { const [p, q] = ends(l); l.setAttribute('x1', p[0]); l.setAttribute('y1', p[1]); l.setAttribute('x2', q[0]); l.setAttribute('y2', q[1]); });
  sq.querySelectorAll('.rk').forEach(k => { const [p, q] = ends(k); k.style.left = (p[0] + q[0]) / 2 + '%'; k.style.top = (p[1] + q[1]) / 2 + '%'; k.style.setProperty('--a', Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI + 'deg'); });
}
function wheelStill(el, sq) { // put the open boxes away before anything on the wheel moves
  if (el._ro) el._ro.disconnect(); el._rs = el._rc = null;
  sq.querySelectorAll('.rpop,.rcb').forEach(b => b.remove()); sq.querySelectorAll('.on,.hv').forEach(x => x.classList.remove('on', 'hv'));
  sq.classList.remove('dim'); sq.classList.add('moving');
}
function follow(move, up) { // watch the pointer until it lifts
  const end = e => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true); up(e); };
  addEventListener('pointermove', move, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
}
// drag the white part: the wheel glides after the pointer, and a flick lets it coast to a stop
function relSpin(el, e) {
  const sq = el.querySelector('.rgs'), names = [...sq.querySelectorAll('.rn')], n = names.length; if (!n) return;
  const r = sq.getBoundingClientRect(), angle = m => Math.atan2(m.clientY - r.top - r.height / 2, m.clientX - r.left - r.width / 2);
  const st = el._rel, glide = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = false, held = true, raf = 0, last = 0, speed = 0, rot = st.c.rot || 0, goal = rot, prev = angle(e), trail = [];
  const draw = () => wheelDraw(sq, names, names.map((_, i) => -Math.PI / 2 + rot + i * 2 * Math.PI / n));
  const stop = () => { // settle where it is now, and keep that
    cancelAnimationFrame(raf); raf = 0; el._spin = null; el.classList.remove('spin'); sq.classList.remove('moving');
    st.c.rot = Math.atan2(Math.sin(rot), Math.cos(rot)); if (st.o.edit && st.o.relChange) st.o.relChange(st.c);
  };
  const tick = t => {
    const dt = Math.max(0, Math.min(50, t - last)); last = t;
    if (!held) { goal += speed * dt; speed *= Math.exp(-dt / 325); } // coasting: friction
    rot += (goal - rot) * (glide ? 1 - Math.exp(-dt / 45) : 1); draw();
    if (!sq.isConnected || (!held && Math.abs(speed) < .00008 && Math.abs(goal - rot) < .001)) return stop();
    raf = held && Math.abs(goal - rot) < .0005 ? 0 : requestAnimationFrame(tick); // rest while the pointer is still
  };
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  follow(m => {
    if (!on) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) <= 6) return; on = el._moved = true; wheelStill(el, sq); el.classList.add('spin'); el._spin = stop; }
    const a = angle(m); goal += Math.atan2(Math.sin(a - prev), Math.cos(a - prev)); prev = a; // add up the turn, so it never jumps at the back of the circle
    trail.push([performance.now(), goal]); if (trail.length > 8) trail.shift(); run();
  }, up => {
    if (!on || el._spin !== stop) return; held = false;
    const now = performance.now(), from = trail.find(p => now - p[0] < 100), to = trail[trail.length - 1];
    if (glide && up.type === 'pointerup' && from && to[0] > from[0]) speed = Math.max(-.012, Math.min(.012, (to[1] - from[1]) / (to[0] - from[0])));
    run();
  });
}
const NS = 'http://www.w3.org/2000/svg', svgEl = (n, at) => { const e = document.createElementNS(NS, n); Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
// the chain-link mark: two facing 3/4 ovals, split in the middle, joined by a bar (the white fill hides the line underneath)
const LINK = back => '<svg viewBox="0 0 28 14" aria-hidden="true">' + (back ? '<rect x="3" y="2" width="22" height="10" rx="5"/>' : '') + '<path d="M11 2H8a5 5 0 0 0 0 10h3M17 2h3a5 5 0 0 1 0 10h-3M9 7h10"/></svg>';
const relOpen = el => el._rs != null || el._rc != null;
function closeRel(el) { // the boxes shrink back into the knot / names, then go
  if (!relOpen(el)) return; el._rs = el._rc = null; el.classList.add('rclosing');
  setTimeout(() => { el.classList.remove('rclosing'); if (el._rel && !relOpen(el)) el._rel.redo(); }, 170);
}
document.addEventListener('pointerdown', e => { if (e.target.closest('input.rename')) return; document.querySelectorAll('.card.rel').forEach(el => { if (relOpen(el) && !el.contains(e.target)) closeRel(el); }); }, true);
export function relRemove(el, nm) { // take a character out of this box (asks first if it has connections here)
  const st = el._rel, c = st.c, hit = arr(c.rels).filter(r => lc(r.a) === lc(nm) || lc(r.b) === lc(nm));
  if (hit.length && !confirm('Remove ' + nm + ' from this box? Its ' + hit.length + ' connection' + (hit.length > 1 ? 's' : '') + ' here will be deleted too.')) return;
  c.rels = arr(c.rels).filter(r => !hit.includes(r)); c.hide = arr(c.hide).concat(nm); el._rs = el._rc = null; st.o.relChange && st.o.relChange(c); st.redo();
}
export function relShow(el, sel, name) { el.classList.remove('rclosing'); el._rs = sel; el._rc = name; el._rel.redo(); } // open a connection (index) or a character (name)
// drag a name around the circle: the others slide out of its way, lines and marks following
function relDrag(el, e, pill) {
  const sq = pill.parentElement, names = [...sq.querySelectorAll('.rn')], n = names.length, me = names.indexOf(pill), step = 2 * Math.PI / n, rot = el._rel.c.rot || 0, ang = i => -Math.PI / 2 + rot + i * step;
  const cur = names.map((_, i) => ang(i)), goal = cur.slice(), order = names.map((_, i) => i), x0 = e.clientX, y0 = e.clientY;
  let on = false, done = false, raf = 0, last = 0;
  const tick = t => {
    const f = 1 - Math.exp(-Math.min(50, t - last || 16) / 80); last = t; let moving = false;
    cur.forEach((a, i) => { const d = Math.atan2(Math.sin(goal[i] - a), Math.cos(goal[i] - a)); if (Math.abs(d) > .002) { cur[i] = a + d * (i === me && !done ? 1 : f); moving = true; } else cur[i] = goal[i]; });
    wheelDraw(sq, names, cur);
    if (moving) { raf = requestAnimationFrame(tick); return; }
    raf = 0; if (!done || !sq.isConnected) return;
    const st = el._rel, c = st.c, list = order.map(i => lc(names[i].dataset.n));
    if (order.some((v, i) => v !== i)) { c.order = list; st.o.relChange && st.o.relChange(c); }
    st.redo();
  };
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const move = m => {
    if (!on) {
      if (Math.hypot(m.clientX - x0, m.clientY - y0) <= 6) return;
      on = el._moved = true; wheelStill(el, sq); pill.classList.add('held');
    }
    const r = sq.getBoundingClientRect(), a = Math.atan2(m.clientY - r.top - r.height / 2, m.clientX - r.left - r.width / 2);
    const slot = ((Math.round((a + Math.PI / 2 - rot) / step) % n) + n) % n;
    order.splice(order.indexOf(me), 1); order.splice(slot, 0, me); order.forEach((i, at) => { goal[i] = ang(at); }); goal[me] = a; run();
  };
  follow(move, () => { if (!on) return; done = true; pill.classList.remove('held'); goal[me] = ang(order.indexOf(me)); run(); });
}
function relWire(el) { // taps: a knot/line or a name opens its boxes; the ✕ removes a name; a tap anywhere else lets go
  if (el._relw) return; el._relw = 1; let d0 = null, last = null;
  el.addEventListener('pointerdown', e => {
    d0 = [e.clientX, e.clientY]; el._moved = false; if (el._spin) el._spin(); // touching a coasting wheel catches it
    const st = el._rel; if (!st || document.body.classList.contains('cmode') || (e.pointerType !== 'touch' && e.button !== 0) || e.shiftKey || e.ctrlKey || e.metaKey) return;
    if (e.pointerType === 'touch' && !st.o.edit) return; // on phones a swipe pans the board
    const p = e.target.closest('.rn');
    if (p) { if (st.o.edit && !e.target.closest('.rx')) relDrag(el, e, p); }
    else if (e.target.closest('.bd') && !e.target.closest('.rk,.rpop,.rcb,.rz')) relSpin(el, e);
  });
  el.addEventListener('pointerup', e => {
    const st = el._rel; if (!st || el._moved || !d0 || Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) > 6 || document.body.classList.contains('cmode') || (e.pointerType !== 'touch' && e.button !== 0)) return;
    const u = document.elementFromPoint(e.clientX, e.clientY), c = st.c;
    const x = u && u.closest('.rx'); if (x && st.o.edit) return relRemove(el, x.closest('.rn').dataset.n);
    // A second click in the same spot renames. (The first click may have opened a box over the name, so go by where and when.)
    if (last && e.timeStamp - last.t < 450 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 8) {
      const { nm, bubble } = last, box = bubble ? [...el.querySelectorAll('.rn')].find(q => q.dataset.n === nm) : u && u.closest('.rcnm,.rchip'); last = null;
      if (box) return nameEdit(el, box, nm);
    }
    const named = st.o.rename && u && u.closest('.rn,.rcnm,.rchip');
    last = named ? { nm: named.dataset.n, bubble: named.classList.contains('rn'), t: e.timeStamp, x: e.clientX, y: e.clientY } : null;
    const k = u && u.closest('[data-rl]'), p = u && u.closest('.rn');
    if (k) { const i = +k.dataset.rl; if (el._rs === i) closeRel(el); else { el._rs = i; el._rc = null; st.redo(); } return; }
    if (p) { const nm = p.dataset.n; if (el._rc === nm) closeRel(el); else { el._rc = nm; el._rs = null; st.redo(); } return; }
    if (relOpen(el) && !(u && u.closest('.rpop,.rcb'))) closeRel(el);
  });
}
function relCard(el, c, S, o) {
  el.classList.toggle('open', !!c.open); relWire(el);
  const redo = () => { ro(el, c, S, o); if (o.after) o.after(el, c); }; el._rel = { redo, c, o };
  const R = arr(c.rels), names = ringNames(S, c), n = names.length, edit = !!o.edit, say = () => o.relChange && o.relChange(c);
  const at = nm => names.findIndex(x => lc(x.n) === lc(nm)), ok = r => at(r.a) >= 0 && at(r.b) >= 0 && at(r.a) !== at(r.b);
  el.classList.toggle('nomore', !R.some(ok));
  const hd = mk('div', 'hd'), bd = mk('div', 'bd'), sq = mk('div', 'rgs'), svg = svgEl('svg', { class: 'rl', viewBox: '0 0 100 100', preserveAspectRatio: 'none' });
  hd.appendChild(o.title || (c.title ? rt('tt', c.title) : mk('div', 'tt', '\u00a0')));
  const pts = names.map((_, i) => { const a = -Math.PI / 2 + (c.rot || 0) + i * 2 * Math.PI / n; return [50 + 38 * Math.cos(a), 50 + 38 * Math.sin(a)]; });
  let sel = el._rs == null ? -1 : el._rs, rc = el._rc == null ? null : el._rc;
  if (sel >= R.length || (sel >= 0 && !ok(R[sel]))) sel = el._rs = -1; if (rc != null && at(rc) < 0) rc = el._rc = null; if (sel >= 0) rc = el._rc = null;
  const lit = new Set(), L = [];
  R.forEach((r, i) => {
    if (!ok(r)) return; const a = at(r.a), b = at(r.b), [x1, y1] = pts[a], [x2, y2] = pts[b], ends = 'n' + a + ' n' + b, base = { 'data-rl': i, 'data-ends': ends };
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    svg.appendChild(svgEl('line', { class: 'rh', ...base, x1, y1, x2, y2 })); // the wide invisible one catches the mouse
    svg.appendChild(svgEl('line', { class: 'rv' + (i === sel ? ' on' : ''), ...base, x1, y1, x2, y2 }));
    L.push({ i, a, b, mx, my, ends, ang: Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI }); if (i === sel) { lit.add(a); lit.add(b); }
  });
  if (rc != null) lit.add(at(rc));
  sq.appendChild(svg); if (sel >= 0 || rc != null) sq.classList.add('dim');
  names.forEach((h, i) => { const p = mk('div', 'rn' + (lit.has(i) ? ' on' : ''), h.n); p.dataset.n = h.n; p.dataset.i = 'n' + i; p.style.cssText = `left:${pts[i][0]}%;top:${pts[i][1]}%;background:${GC[h.g]}`; if (edit) { const x = mk('span', 'rx', '×'); x.title = 'Remove from this box'; p.appendChild(x); } sq.appendChild(p); });
  L.forEach(q => { const k = mk('button', 'rk' + (q.i === sel ? ' on' : '')); k.type = 'button'; k.dataset.rl = q.i; k.dataset.ends = q.ends; k.setAttribute('aria-label', 'Connection: ' + R[q.i].a + ' and ' + R[q.i].b); k.style.cssText = `left:${q.mx}%;top:${q.my}%;--a:${q.ang}deg`; k.innerHTML = LINK(true); sq.appendChild(k); }); // the link mark, turned to lie along its line
  if (rc != null) sq.querySelectorAll('.rv,.rk').forEach(x => x.classList.toggle('on', x.dataset.ends.split(' ').includes('n' + at(rc)))); // an open name lights its lines too
  // hover: a name lights its lines, a line / link mark lights both of its names
  const clr = () => sq.querySelectorAll('.hv').forEach(x => x.classList.remove('hv'));
  sq.addEventListener('mouseover', e => {
    clr(); const p = e.target.closest('.rn'), k = e.target.closest('[data-rl]');
    if (p) sq.querySelectorAll('[data-ends~="' + p.dataset.i + '"]').forEach(x => x.classList.add('hv'));
    if (k) { sq.querySelectorAll('[data-rl="' + k.dataset.rl + '"]').forEach(x => x.classList.add('hv')); k.dataset.ends.split(' ').forEach(t => { const q = sq.querySelector('.rn[data-i="' + t + '"]'); if (q) q.classList.add('hv'); }); }
  });
  sq.addEventListener('mouseleave', clr);
  /* The boxes are opaque and in front. A character's box grows out of the name (name bar on top, paragraph underneath); the
     connection's box opens over its link mark. Each is as tall as its text needs, so they are placed once measured, and again
     if typing makes one grow. If something is in the way, the character boxes move (the connection's box stays put). */
  const boxes = [];
  const place = (cls, anc, mid) => { const b = mk('div', cls); boxes.push({ b, anc, mid }); return b; };
  const charBox = i => {
    const g = names[i], ent = chEntry(S, c, g.n, false) || {}, b = place('rcb', pts[i]), wr = v => { chEntry(S, c, g.n, true, g.g).t = v; say(); };
    b.dataset.n = g.n; b.style.setProperty('--cc', GC[g.g]); const head = mk('div', 'rcnm', g.n); head.dataset.n = g.n; b.appendChild(head); b.appendChild(edit ? rte('rcp', 'Paragraph', ent.t, true, wr) : bl('rcp', ent.t || '')); sq.appendChild(b);
  };
  if (sel >= 0) {
    const q = L.find(z => z.i === sel), r = R[sel];
    const p = place('rpop', [q.mx, q.my], true); // the connection's paragraph opens right over its link mark
    p.dataset.i = sel; p.appendChild(edit ? rte('rpn', 'Paragraph', r.n, true, v => { r.n = v; say(); }) : bl('rpn', r.n || '')); sq.appendChild(p);
    charBox(q.a); charBox(q.b);
  } else if (rc != null) charBox(at(rc));
  const hit = (a, b) => a.x < b.x + b.w + 1.5 && a.x + a.w + 1.5 > b.x && a.y < b.y + b.h + 1.5 && a.y + a.h + 1.5 > b.y;
  const fit = (v, size) => Math.max(1, Math.min(99 - size, v));
  const layout = () => {
    const W = sq.offsetWidth, H = sq.offsetHeight; if (!W || !H) return;
    const done = [];
    boxes.forEach(o => {
      const w = o.b.offsetWidth / W * 100, h = o.b.offsetHeight / H * 100, [ax, ay] = o.anc;
      const head = o.mid ? h : o.b.firstChild.offsetHeight / H * 100;
      const tx = fit(o.at ? o.at.x : ax - w / 2, w), ty = fit(o.at ? o.at.y : ay - head / 2, h); // where it wants to be (where it already is, once placed)
      let r = { x: tx, y: ty, w, h };
      if (done.some(d => hit(r, d))) {
        let best = Infinity;
        for (let x = 1; x <= 99 - w; x += 1.5) for (let y = 1; y <= 99 - h; y += 1.5) {
          const t = { x, y, w, h }, far = Math.hypot(x - tx, y - ty); if (far < best && !done.some(d => hit(t, d))) { best = far; r = t; }
        }
      }
      o.at = r; done.push(r);
      o.b.style.left = r.x + '%'; o.b.style.top = r.y + '%'; o.b.style.transformOrigin = `${(ax - r.x) / w * 100}% ${(ay - r.y) / h * 100}%`;
    });
  };
  if (el._ro) el._ro.disconnect();
  el._ro = new ResizeObserver(layout); [sq, ...boxes.map(o => o.b)].forEach(x => el._ro.observe(x));
  bd.appendChild(sq); el.append(hd, bd);
  // the strip: every connection's text, side by side (opens with the arrow); the mouse wheel / trackpad scrolls it sideways
  const chips = r => { const w = mk('div', 'rcc'); [r.a, r.b].forEach((nm, j) => { if (j) { const d = mk('span', 'rdash'); d.innerHTML = LINK(); w.appendChild(d); } const h = names[at(nm)], p = mk('span', 'rchip', nm); p.dataset.n = nm; p.style.background = GC[h ? h.g : 'm']; w.appendChild(p); }); return w; };
  const strip = mk('div', 'rstrip');
  R.forEach((r, i) => {
    if (!ok(r)) return; const k = mk('div', 'rcn'); k.appendChild(chips(r));
    k.appendChild(edit ? rte('rpn', 'Paragraph', r.n, true, v => { r.n = v; say(); }) : bl('rpn', r.n || '')); strip.appendChild(k);
  });
  strip.addEventListener('wheel', e => {
    if (e.ctrlKey) return; // pinch / ctrl-wheel still zooms the board
    e.stopPropagation(); const k = e.target.closest('.rcn'), unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? strip.clientWidth : 1, dy = e.deltaY * unit, dx = e.deltaX * unit;
    if (k && Math.abs(dy) > Math.abs(dx) && (dy > 0 ? k.scrollTop + k.clientHeight < k.scrollHeight - 1 : k.scrollTop > 0)) return;
    strip.scrollLeft += Math.abs(dx) > Math.abs(dy) ? dx : dy; e.preventDefault();
  }, { passive: false });
  strip.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest('[contenteditable]') || e.offsetY > e.target.clientHeight) return; // (touch scrolls by itself; leave typing and scrollbars alone)
    const x = e.clientX, from = strip.scrollLeft, z = strip.getBoundingClientRect().width / strip.offsetWidth || 1;
    strip.setPointerCapture(e.pointerId); strip.classList.add('grab');
    strip.onpointermove = m => { strip.scrollLeft = from - (m.clientX - x) / z; };
    strip.onpointerup = strip.onpointercancel = () => { strip.classList.remove('grab'); strip.onpointermove = strip.onpointerup = strip.onpointercancel = null; };
  });
  if (strip.childNodes.length) el.appendChild(wrap(strip));
  foot(el, c, strip.childNodes.length ? o : { ...o, ex: null });
}

/* o: { ex(c), len(c, input), title, body, pic, mid, dot } — the editor passes inputs in place of the read-only bits */
export function ro(el, c, S, o = {}) {
  if (c.type === 'marker') return marker(el, c, o);
  el.innerHTML = '';
  if (c.type === 'lyric') return lyricCard(el, c, S, o);
  if (c.type === 'rel') return relCard(el, c, S, o);
  const t = c.type, open = !!c.open, sk = t === 'sketch', more = hasMore(c) || !!o.body;
  el.classList.toggle('open', open && !sk); el.classList.toggle('nomore', !more);
  const hd = mk('div', 'hd'), bd = mk('div', 'bd'), img = cl => { if (!c.img || !/^data:image\//.test(c.img)) return null; const i = mk('img', cl); i.src = c.img; i.alt = ''; return i; };
  if (t === 'song') { const i = mk('span', 'ico'); i.innerHTML = NOTE; hd.appendChild(i); }
  if (S.done && ['scene', 'song', 'toc'].includes(t)) { const k = doneBadge(doneCount(t === 'toc' ? S.cards : [c])); if (k) hd.prepend(k); }
  hd.appendChild(o.title || (c.title ? rt('tt', c.title) : mk('div', 'tt', '\u00a0')));
  if (o.body) bd.appendChild(o.body);
  else if (sk) bd.appendChild(o.pic || still(c));
  else {
    if (t === 'scene' || t === 'song') {
      const b = bubbles(c), s = segs(c, S, o); if (b) bd.appendChild(wrap(b)); if (s) bd.appendChild(s);
      if (!arr(c.segs).some(g => g.h) && !(c.sketch && c.img)) bd.classList.add('hm'); // nothing to show while collapsed
    }
    else if (t === 'context') bd.appendChild(bl('ctx', c.text || ''));
    else if (t === 'chars') bd.appendChild(chart(c));
    else if (t === 'toc') bd.appendChild(tocList(S));
    if (c.sketch && (t === 'scene' || t === 'song')) { const i = img('th'); if (i) bd.appendChild(i); bd.appendChild(o.pic || still(c)); }
  }
  el.append(hd, bd); foot(el, c, more ? o : { ...o, ex: null });
}
