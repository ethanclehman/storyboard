import { T, PAL, DEF, GC, SETC, FONTS, bgLoad, mk, uid } from './consts.js?v=25';
import { norm, cls, msz, paintEl as paint, ro, setOpen, pill, tocList, fixLen, lyricBubble, dropOrphans, rte, hasMore, textOf, allText, ringNames, missingNames, relRemove, relShow, renameChar, doneCount, doneBadge } from './cards.js?v=25';
import * as db from './supa.js';
import { showAuth } from './auth.js';
import { initComments } from './comments.js?v=25';
import { exportStory, readImport, pickFile } from './io.js?v=25';

const $ = s => document.querySelector(s), vp = $('#vp'), world = $('#world'), stat = $('#stat'), cm = $('#cm'), nm = $('#name');
let C, me = null, RO = false, stories = [], cur = null, meta = null, S = null, zTop = 1, tm = 0, pt = 0, saving = false, lastErr = '', pk,
  ed = null, els = {}, tmp = null, rmoved = false, bgUrl = '', imgW = 0, bgTok = 0, sel = new Set(), clickT = 0, hist = [], redoH = [], lastJ = '', lastKey = null, lastT = 0;
const D = id => S.cards.find(c => c.id === id);
const blank = () => ({ bg: 'white', dots: true, font: 'roboto', px: 60, py: 40, z: 1, cards: [], links: [] });
const msg = t => { $('#msg').textContent = t; };
async function copyText(t) { // clipboard, with a fallback for browsers that block the async API
  try { await navigator.clipboard.writeText(t); } catch (e) { const a = mk('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
  msg('Copied text'); setTimeout(() => msg(''), 1600);
}

/* ---------- history + cloud saving ---------- */
const snapJ = () => JSON.stringify({ cards: S.cards, links: S.links }, (k, v) => k === 'z' ? undefined : v);
function resetHist() { hist = []; redoH = []; lastJ = snapJ(); lastKey = null; }
function commit(k) {
  const j = snapJ(); if (j === lastJ) return;
  const n = Date.now();
  if (!(k && k === lastKey && n - lastT < 1500)) { hist.push(lastJ); if (hist.length > 40) hist.shift(); }
  lastKey = k; lastT = n; lastJ = j; redoH = [];
}
function st() { stat.className = lastErr ? 'e' : (tm || pt || saving) ? 's' : ''; stat.title = lastErr || (stat.className ? 'Saving' : 'Saved'); }
let relSig = '';
function relSync() { if (!S) return; const sig = S.cards.filter(c => c.type === 'rel').map(c => ringNames(S, c).map(h => h.n + h.g).join('|')).join('||'); if (sig !== relSig) { const first = relSig === ''; relSig = sig; if (!first) S.cards.forEach(c => { if (c.type === 'rel' && els[c.id]) build(els[c.id], c); }); } }
function save(k) { if (RO) return; tocSync(); relSync(); pk = k; clearTimeout(tm); tm = setTimeout(flush, 350); st(); }
function flush() { if (!tm) return; clearTimeout(tm); tm = 0; commit(pk); clearTimeout(pt); pt = setTimeout(push, 900); st(); }
async function push() {
  pt = 0; if (RO || !cur) return;
  if (saving) { pt = setTimeout(push, 500); return; }
  saving = true; lastErr = ''; st();
  try { await db.saveStory(cur, meta.name, S); } catch (e) { lastErr = db.nice(e); pt = setTimeout(push, 6000); }
  saving = false; st();
}
async function pushNow() {
  flush();
  if (pt) { clearTimeout(pt); pt = 0; await push(); }
  while (saving) await new Promise(r => setTimeout(r, 100));
}
addEventListener('beforeunload', e => { if (!RO && (tm || pt || saving)) { e.preventDefault(); e.returnValue = ''; } });
function applyJ(j) {
  const o = JSON.parse(j), zm = {}; S.cards.forEach(c => zm[c.id] = c.z);
  o.cards.forEach(c => c.z = zm[c.id] || ++zTop);
  S.cards = o.cards; S.links = o.links; if (ed && !D(ed)) ed = null; render(); save();
}
function undo() { if (RO) return; flush(); if (!hist.length) return; redoH.push(lastJ); lastJ = hist.pop(); lastKey = null; applyJ(lastJ); }
function redo() { if (RO) return; flush(); if (!redoH.length) return; hist.push(lastJ); lastJ = redoH.pop(); lastKey = null; applyJ(lastJ); }
function sure(b, fn) { let t; const o = b.textContent; b.onclick = () => { if (b.dataset.arm) { clearTimeout(t); delete b.dataset.arm; b.textContent = o; fn(); return; } b.dataset.arm = 1; b.textContent = 'Sure?'; t = setTimeout(() => { delete b.dataset.arm; b.textContent = o; }, 2500); }; }

/* ---------- stories ---------- */
async function mkStory() { const r = await db.createStory('Untitled story', blank()); stories.unshift({ id: r.id, name: r.name }); await openStory(r.id); }
async function openStory(id) {
  const row = await db.loadStory(id);
  if (!row) { msg('This story is private or doesn’t exist'); return false; }
  cur = id; ed = null; meta = { id, name: row.name, is_public: row.is_public, owner: row.owner };
  S = row.data && row.data.cards ? row.data : blank();
  norm(S); dropOrphans(S); S.links = S.links || []; S.px = S.px ?? 60; S.py = S.py ?? 40; S.z = S.z || 1;
  zTop = S.cards.reduce((m, c) => Math.max(m, c.z || 1), 1);
  resetHist(); nm.value = meta.name; msg(''); bg(); render(); doneSync(); fitBar();
  if (!RO && me && S.by !== db.username(me)) { S.by = db.username(me); save(); } // lets the invite popup say who shared it
  if (!RO) { try { localStorage.setItem('sb:last:' + me.id, id); } catch (e) { /* ignore */ } }
  if (C) C.reload();
  return true;
}
function bg() { // picture backgrounds (images/<key>.jpg); the colour shows if the picture is missing
  const k = ++bgTok, t = T[S.bg]; imgW = 0; vp.style.backgroundColor = t[1]; vp.style.setProperty('--ff', FONTS[S.font][1]);
  bgLoad(S.bg, (u, w) => { if (k === bgTok) { bgUrl = u; imgW = w; view(); } }); view();
}
function view() {
  const z = S.z, t = T[S.bg], L = [], Z = []; world.style.transform = `translate(${S.px}px,${S.py}px) scale(${z})`;
  if (S.dots) { const r = Math.max(.3, 1.4 * z); L.push(`radial-gradient(circle,${t[2]} ${r}px,transparent ${r + .5}px)`); Z.push(`${32 * z}px ${32 * z}px`); } // dots grow and shrink with the zoom
  if (imgW) { L.push(`url("${bgUrl}")`); Z.push(`${imgW * z}px auto`); }
  vp.style.backgroundImage = L.join(',') || 'none'; vp.style.backgroundSize = Z.join(','); vp.style.backgroundPosition = `${S.px}px ${S.py}px`; $('#zp').textContent = Math.round(z * 100) + '%'; $('#zs').value = Math.round(z * 100);
}
function zoomAt(f, cx, cy) { const R = vp.getBoundingClientRect(), mx = cx - R.left, my = cy - R.top, n = Math.max(.25, Math.min(3, S.z * f)), k = n / S.z; S.px = mx - (mx - S.px) * k; S.py = my - (my - S.py) * k; S.z = n; view(); save(); }
const vc = () => { const R = vp.getBoundingClientRect(); return [R.left + R.width / 2, R.top + R.height / 2]; };
const wpt = m => { const R = vp.getBoundingClientRect(); return [(m.clientX - R.left - S.px) / S.z, (m.clientY - R.top - S.py) / S.z]; };

/* ---------- cards ---------- */
let wasOpen = {}; // card open/closed state from before it was put into editing
function render() { relSig = ''; sel = new Set([...sel].filter(id => D(id))); wasOpen = {}; world.innerHTML = '<svg id="lk"></svg>'; els = {}; S.cards.forEach(addEl); view(); links(); syncAdd(); }
function addEl(c) {
  const el = mk('div', cls(c)); el.dataset.id = c.id;
  el.style.cssText = `left:${c.x}px;top:${c.y}px;z-index:${c.z || 1}`; els[c.id] = el; build(el, c); world.appendChild(el);
  el.addEventListener('pointerdown', () => { c.z = ++zTop; el.style.zIndex = c.z; });
  if (sel.has(c.id)) el.classList.add('sel');
  el.addEventListener('dblclick', e => { clearTimeout(clickT); if (!RO && c.type !== 'lyric' && (c.type !== 'rel' || e.target.closest('.hd')) && !e.target.closest('input,textarea,select,canvas,button,.dot,.rz,.rgs,.rstrip,[contenteditable]')) setEd(c.id); });
  return el;
}
function morph(c, fn) {
  const el = els[c.id]; if (c.type === 'marker' || c.type === 'context' || c.type === 'lyric' || c.type === 'rel') { fn(); return links(); }
  const w0 = el.offsetWidth, h0 = el.offsetHeight; el.style.transition = 'none'; el.style.width = el.style.height = ''; fn();
  const w1 = el.offsetWidth, h1 = el.offsetHeight;
  if (w0 === w1 && h0 === h1) { el.style.transition = ''; return links(); }
  el.style.width = w0 + 'px'; el.style.height = h0 + 'px'; void el.offsetWidth; el.classList.add('anim');
  el.style.transition = 'width .2s cubic-bezier(.2,0,0,1),height .2s cubic-bezier(.2,0,0,1)'; el.style.width = w1 + 'px'; el.style.height = h1 + 'px';
  clearTimeout(el._t); el._t = setTimeout(() => { el.style.transition = el.style.width = el.style.height = ''; el.classList.remove('anim'); links(); }, 240);
  const t0 = performance.now(); (function f() { links(); if (performance.now() - t0 < 250) requestAnimationFrame(f); })();
}
const FOLD = ['scene', 'song', 'chars'];
function toggleLyric(id) { // the Lyric bubble pops the lyric out as a card on the board (or closes it again)
  const o = D(id); if (!o) return; const ex = S.cards.find(x => x.type === 'lyric' && x.of === id); if (ex) return delMany([ex.id]);
  o.ly = o.ly || { t: '', f: '', b: false, i: false, u: false }; const p = o.ly.pos || {};
  addCard('lyric', p.x != null ? p.x : o.x + 420, p.y != null ? p.y : o.y, { of: id, w: p.w || 380, h: p.h || 280 }, 1);
}
let lastCol = {}; try { lastCol = JSON.parse(localStorage.getItem('sb:lc') || '{}') || {}; } catch (e) { lastCol = {}; }
const defCol = k => /^#[0-9a-f]{6}$/i.test(lastCol[k]) ? lastCol[k] : (DEF[k] || DEF.marker); // new things start in the colour last used for that feature
const ckey = c => c.type === 'marker' ? c.kind : c.type;
const remember = c => { lastCol[ckey(c)] = c.color; try { localStorage.setItem('sb:lc', JSON.stringify(lastCol)); } catch (e) { /* ignore */ } };
function setEd(id) {
  if (ed === id) return; const o = ed; ed = id;
  if (o && D(o)) { const c = D(o); if (o in wasOpen) { c.open = wasOpen[o]; delete wasOpen[o]; save(); } morph(c, () => build(els[o], c)); } // leaving edit puts it back the way it was
  if (id) { const c = D(id); morph(c, () => { if (FOLD.includes(c.type)) { wasOpen[id] = !!c.open; c.open = true; } build(els[id], c); }); save(); const i = els[id].querySelector('[contenteditable],textarea,input'); if (i) { i.focus(); if (c.type === 'marker') document.execCommand('selectAll'); } }
}
function toggleOpen(c) {
  delete wasOpen[c.id]; const el = els[c.id];
  if (ed === c.id) { ed = null; c.open = false; morph(c, () => build(el, c)); } // collapsing while editing leaves edit mode
  else { c.open = !c.open; setOpen(el, c); } // no rebuild: the content squashes/expands in place
  save();
}
function setLen(c, L) { const n = fixLen(L.value); if (n) { c.len = n; save('l' + c.id); } L.value = c.len; }
function build(el, c) {
  paint(el, c); const E = ed === c.id; el.classList.toggle('editing', E);
  if (c.type === 'marker') return buildMark(el, c, E);
  const o = { ex: toggleOpen, len: RO ? null : setLen, edit: !RO, check: RO ? null : x => { build(els[x.id], x); save(); }, change: own => save('ly' + own.id), close: lc => delMany([lc.id]), rename: (from, to) => { if (!renameChar(S, from, to)) return build(el, c); S.cards.forEach(x => { if (['chars', 'scene', 'song', 'rel'].includes(x.type)) build(els[x.id], x); }); links(); save(); }, relChange: rc => { save('r' + rc.id); const k = S.cards.find(x => x.type === 'chars'); if (k && els[k.id] && ed !== k.id) build(els[k.id], k); }, after: (e2, c2) => { const b = e2.querySelector('.bd'); if (c2.type === 'rel' && !RO && b) b.appendChild(resizer(e2, c2)); } };
  if (E && c.type !== 'lyric') {
    o.title = rte('tt', 'Title', c.title, false, v => { c.title = v; save('t' + c.id); });
    if (c.type === 'sketch') o.pic = drawer(c);
    else if (c.type === 'context') o.body = ctxEd(c);
    else if (c.type === 'scene' || c.type === 'song') o.body = sceneEd(c);
    else if (c.type === 'chars') o.body = charsEd(c);
  }
  ro(el, c, S, o);
  if ((c.type === 'context' || c.type === 'lyric') && !RO) el.appendChild(resizer(el, c));
  if (c.type === 'rel') o.after(el, c);
  drag(el, c);
}
function buildMark(el, c, E) {
  let mid; if (E) mid = rte('mt', 'Marker', c.text, false, v => { c.text = v; links(); save('t' + c.id); });
  ro(el, c, S, { dot: conn, mid }); drag(el, c);
}

/* editing bodies: no instructions, just fields and a + rectangle */
const fld = (k, ph, v, f, key) => rte(k, ph, v, false, t => { f(t); save(key); });
const area = (ph, v, rows, f, key) => rte('', ph, v, true, t => { f(t); save(key); });
const plus = fn => { const b = mk('button', 'plus', '+'); b.setAttribute('aria-label', 'Add'); b.onclick = fn; return b; };
const rmb = fn => { const b = mk('button', 'rm', '×'); b.setAttribute('aria-label', 'Remove'); b.onclick = fn; return b; };
const rebuild = (c, sel) => { morph(c, () => build(els[c.id], c)); if (sel) { const l = els[c.id].querySelectorAll(sel); if (l.length) l[l.length - 1].focus(); } };
const chartList = () => { const k = S.cards.find(x => x.type === 'chars'); return k ? k.list : []; };
/* grey bubble dropdowns: pick something known, or create it; right-click a bubble to edit it */
const knownChars = () => { const m = new Map(); chartList().concat(...S.cards.map(x => x.chars || [])).forEach(h => { if (h.n && !m.has(h.n.toLowerCase())) m.set(h.n.toLowerCase(), { n: h.n, g: h.g === 'f' ? 'f' : 'm' }); }); return [...m.values()]; };
const knownSets = () => [...new Set(S.cards.map(x => x.set).filter(Boolean))].sort();
function dd(label, cur, opts, pick, make, bg) { // a bubble "Label ▾": click anywhere on it to open the list (even when something is already chosen)
  const w = mk('label', 'pl dd'), t = mk('span', 0, (cur || label) + ' ▾'), s = mk('select'); if (bg) w.style.background = bg; else w.classList.add('gry');
  s.setAttribute('aria-label', label); s.appendChild(Object.assign(mk('option', 0, cur || label), { value: '' }));
  opts.filter(o => o !== cur).forEach(o => s.appendChild(Object.assign(mk('option', 0, o), { value: o })));
  s.appendChild(Object.assign(mk('option', 0, 'Create…'), { value: '\u0001new' })); if (cur) s.appendChild(Object.assign(mk('option', 0, 'Remove'), { value: '\u0001none' }));
  s.onchange = () => { const v = s.value; s.value = ''; if (v === '\u0001new') make(w); else if (v === '\u0001none') pick(''); else if (v) pick(v); };
  w.append(t, s); return w;
}
function bform(init, withGender, done) { // small inline form in a grey bubble; done(name, gender) or done(null) when cancelled
  const f = mk('span', 'pl gry cf'), i = mk('input'); let g = init.g || 'm'; i.value = init.n || ''; i.placeholder = withGender ? 'Name' : 'Set'; f.appendChild(i);
  const fin = () => { const n = i.value.trim(); done(n || null, g); };
  if (withGender) ['m', 'f'].forEach(k => { const b = mk('button', 'gb ' + k + (k === g ? ' on' : '')); b.title = k === 'm' ? 'Male' : 'Female'; b.setAttribute('aria-label', b.title); b.onclick = () => { g = k; fin(); }; f.appendChild(b); });
  i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); fin(); } if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
  setTimeout(() => i.focus()); return f;
}
const pctx = (p, items) => { p.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY, items); }; p.title = 'Right-click to edit'; };
function sceneEd(c) {
  const w = mk('div', 'ed'), bub = mk('div', 'bub'); bub.appendChild(lyricBubble(c));
  // set
  { const p = dd('Set', c.set, knownSets(), v => { c.set = v; save(); rebuild(c); }, sel => sel.replaceWith(bform({}, false, n => { if (n) { c.set = n; save(); } rebuild(c); })), c.set ? SETC : '');
    if (c.set) pctx(p, [{ l: 'Edit…', f: () => p.replaceWith(bform({ n: c.set }, false, n => { if (n) { c.set = n; save(); } rebuild(c); })) }, { l: 'Remove', danger: 1, f: () => { c.set = ''; save(); rebuild(c); } }]);
    bub.appendChild(p); }
  // characters
  c.chars.forEach((h, i) => {
    const p = pill(h.n, GC[h.g] || GC.m), x = mk('button', 'px', '×'); x.onclick = () => { c.chars.splice(i, 1); save(); rebuild(c); }; p.appendChild(x);
    pctx(p, [{ l: 'Edit…', f: () => p.replaceWith(bform(h, true, (n, g) => { if (n) { h.n = n; h.g = g; save(); } rebuild(c); })) }, { l: 'Remove', danger: 1, f: () => { c.chars.splice(i, 1); save(); rebuild(c); } }]); bub.appendChild(p);
  });
  const known = knownChars(), left = known.filter(h => !c.chars.some(x => (x.n || '').toLowerCase() === h.n.toLowerCase()));
  bub.appendChild(dd('Character', '', left.map(h => h.n), v => { const h = left.find(x => x.n === v); if (h) { c.chars.push({ n: h.n, g: h.g }); save(); rebuild(c); } },
    sel => sel.replaceWith(bform({}, true, (n, g) => { if (n) { c.chars.push({ n, g }); const k = S.cards.find(x => x.type === 'chars'); if (k && !k.list.some(h => (h.n || '').toLowerCase() === n.toLowerCase())) { k.list.push({ n, g, h: '', t: '' }); if (els[k.id]) build(els[k.id], k); } save(); } rebuild(c); }))));
  w.appendChild(bub);
  c.segs.forEach((g, i) => { const r = mk('div', 'sg'); if (S.done) { const b = mk('button', 'cbx' + (g.d ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-label', 'Done'); b.setAttribute('aria-pressed', !!g.d); b.onclick = () => { g.d = !g.d; b.classList.toggle('on', g.d); b.setAttribute('aria-pressed', g.d); save(); doneHead(c); }; r.classList.add('ck'); r.appendChild(b); } r.append(fld('sh', 'Header', g.h, v => { g.h = v; }, 'h' + c.id + i), area('Notes', g.t, 3, v => { g.t = v; }, 'g' + c.id + i), rmb(() => { c.segs.splice(i, 1); save(); rebuild(c); })); w.appendChild(r); });
  w.appendChild(plus(() => { c.segs.push({ h: '', t: '' }); save(); rebuild(c, '.sh.rte'); }));
  if (c.sketch) w.appendChild(drawer(c));
  return w;
}
function charsEd(c) {
  const w = mk('div', 'ed');
  c.list.forEach((h, i) => {
    const r = mk('div', 'cr'), top = mk('div', 'crt'), gs = mk('div', 'gs'); r.style.background = GC[h.g] || GC.m;
    ['m', 'f'].forEach(g => { const b = mk('button', 'gb ' + g + (h.g === g ? ' on' : '')); b.title = g === 'm' ? 'Male' : 'Female'; b.setAttribute('aria-label', b.title); b.onclick = () => { h.g = g; r.style.background = GC[g]; gs.querySelectorAll('.gb').forEach(x => x.classList.toggle('on', x === b)); save(); }; gs.appendChild(b); });
    top.append(fld('cin cnm', 'Name', h.n, v => { h.n = v; }, 'a' + c.id + i), fld('cin', 'Header', h.h, v => { h.h = v; }, 'b' + c.id + i), gs);
    r.append(top, area('Notes', h.t, 2, v => { h.t = v; }, 'c' + c.id + i), rmb(() => { c.list.splice(i, 1); save(); rebuild(c); })); w.appendChild(r);
  });
  w.appendChild(plus(() => { c.list.push({ n: '', g: 'm', h: '', t: '' }); save(); rebuild(c, '.cnm'); }));
  return w;
}
function ctxEd(c) { return rte('ctxe', '', c.text, true, v => { c.text = v; save('n' + c.id); }); }
function resizer(el, c) {
  const r = mk('div', 'rz');
  r.onpointerdown = e => {
    e.stopPropagation(); e.preventDefault(); r.setPointerCapture(e.pointerId); const w0 = c.w, h0 = c.h;
    r.onpointermove = m => { if (c.type === 'rel') { c.w = c.h = Math.max(240, Math.round(w0 + Math.max(m.clientX - e.clientX, m.clientY - e.clientY) / S.z)); el.style.width = c.w + 'px'; return; } c.w = Math.max(160, Math.round(w0 + (m.clientX - e.clientX) / S.z)); c.h = Math.max(70, Math.round(h0 + (m.clientY - e.clientY) / S.z)); el.style.width = c.w + 'px'; el.style.height = c.h + 'px'; };
    r.onpointerup = r.onpointercancel = () => { r.onpointermove = r.onpointerup = r.onpointercancel = null; save(); };
  };
  return r;
}
/* clicking a title in the table of contents glides the view to that scene or song */
let flyT = 0, p0 = [0, 0];
function goTo(id) {
  const c = D(id), el = els[id]; if (!c || !el) return;
  const R = vp.getBoundingClientRect(), z1 = Math.max(S.z, .6), x1 = Math.round(R.width / 2 - (c.x + el.offsetWidth / 2) * z1), y1 = Math.round(R.height / 2 - (c.y + el.offsetHeight / 2) * z1);
  const x0 = S.px, y0 = S.py, z0 = S.z, t0 = performance.now(); cancelAnimationFrame(flyT);
  (function f(t) { const k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); S.px = x0 + (x1 - x0) * e; S.py = y0 + (y1 - y0) * e; S.z = z0 + (z1 - z0) * e; view(); if (k < 1) flyT = requestAnimationFrame(f); else save(); })(t0);
}
world.addEventListener('pointerdown', e => { p0 = [e.clientX, e.clientY]; }, true);
world.addEventListener('click', e => {
  const ly = e.target.closest('[data-ly]'); if (ly && D(ly.dataset.ly)) return RO ? 0 : toggleLyric(ly.dataset.ly);
  const u = document.elementFromPoint(e.clientX, e.clientY), r = u && u.closest('[data-go]'); /* a dragged card captures the pointer, so look under the cursor */ if (r && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) < 6) goTo(r.dataset.go); });
// the contents card lists every scene and song, so it re-reads the board whenever anything is saved
function tocSync() { if (!S) return; S.cards.forEach(c => { const e = c.type === 'toc' && els[c.id], b = e && e.querySelector('.bd'); if (b) b.replaceChildren(tocList(S)); }); doneSync(); }
function doneHead(c) { // refresh the box in one card's header
  const hd = els[c.id] && els[c.id].querySelector('.hd'); if (!hd) return; const old = hd.querySelector('.dn'); if (old) old.remove();
  const k = S.done && doneBadge(doneCount(c.type === 'toc' ? S.cards : [c])); if (k) hd.prepend(k);
}
function doneSync() { // the bar in the main header, and every header box that depends on other cards
  const box = $('#done'); if (!box || !S) return; box.hidden = !S.done; $('#tb').classList.toggle('doing', !!S.done);
  const k = doneCount(S.cards); box.querySelector('i').style.width = k.pct + '%'; box.querySelector('b').textContent = k.pct + '%';
  box.classList.toggle('all', !!k.n && k.d === k.n); box.querySelector('.bar').setAttribute('aria-valuenow', k.pct);
  S.cards.forEach(c => { if (['scene', 'song', 'toc'].includes(c.type)) doneHead(c); });
}
/* ---------- selection, moving, clicking ---------- */
function setSel(n) { sel.forEach(id => els[id] && els[id].classList.remove('sel')); sel = n; sel.forEach(id => els[id] && els[id].classList.add('sel')); }
function delCard(c) { delMany([c.id]); }
function keepPos(c) { if (c && c.type === 'lyric') { const o = D(c.of); if (o) { o.ly = o.ly || { t: '', f: '', b: false, i: false, u: false }; o.ly.pos = { x: c.x, y: c.y, w: c.w, h: c.h }; } } } // closing a lyric remembers where it was
function delMany(ids) {
  const set = new Set(ids.filter(id => D(id))); S.cards.forEach(c => { if (c.type === 'lyric' && set.has(c.of)) set.add(c.id); }); if (!set.size) return; if (set.has(ed)) ed = null;
  set.forEach(id => keepPos(D(id)));
  S.cards = S.cards.filter(c => !set.has(c.id)); S.links = S.links.filter(([a, b]) => !set.has(a) && !set.has(b));
  set.forEach(id => { els[id].remove(); delete els[id]; }); setSel(new Set()); links(); syncAdd(); save();
}
function dupMany(ids) {
  const map = {}, made = [];
  ids.forEach(id => { const c = D(id); if (!c || c.type === 'chars' || c.type === 'toc' || c.type === 'lyric') return; const n = JSON.parse(JSON.stringify(c)); n.id = uid(); n.x += 30; n.y += 30; n.z = ++zTop; map[id] = n.id; S.cards.push(n); addEl(n); made.push(n.id); });
  S.links.slice().forEach(([a, b]) => { if (map[a] && map[b]) S.links.push([map[a], map[b]]); });
  setSel(new Set(made)); links(); save();
}
function clickCard(c, t) { // a click (no drag): body of a scene/song/chart expands or collapses; headers, bubbles and buttons just select
  if (ed === c.id || document.body.classList.contains('cmode')) return;
  if (!FOLD.includes(c.type) || !hasMore(c) || t.closest('.hd,.pl,.len,.ex,.th,.dr')) return setSel(new Set([c.id]));
  toggleOpen(c); // instant (a double-click just toggles twice, then edits)
}
function drag(el, c) { // left button only: right and middle always drag the board (see vp.onpointerdown)
  el.onpointerdown = e => {
    if (RO || (e.pointerType !== 'touch' && e.button !== 0) || e.target.closest('input,textarea,select,canvas,button,.dot,.rz,.rstrip,[contenteditable]')) return;
    if (e.shiftKey || e.ctrlKey || e.metaKey) { const n = new Set(sel); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); setSel(n); return; }
    if (!sel.has(c.id)) setSel(new Set());
    const ids = sel.size > 1 ? [...sel] : c.type === 'marker' && e.altKey ? [...grp(c.id)] : [c.id], hit = e.target;
    const fixed = !!e.target.closest('.card.rel .bd'); // dragging on the relationship wheel never moves the card
    el.setPointerCapture(e.pointerId); const G = ids.map(id => { const m = D(id); return [m, m.x, m.y]; }); let mv = false;
    el.onpointermove = m => {
      const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY;
      if (!mv) { if (Math.hypot(dx, dy) < 5) return; mv = true; hide(); if (!fixed) el.classList.add('drag'); }
      if (fixed) return;
      G.forEach(([k, x, y]) => { k.x = Math.round(x + dx / S.z); k.y = Math.round(y + dy / S.z); const q = els[k.id]; q.style.left = k.x + 'px'; q.style.top = k.y + 'px'; }); links();
    };
    el.onpointerup = el.onpointercancel = ev => { el.classList.remove('drag'); el.onpointermove = el.onpointerup = el.onpointercancel = null; if (mv) return fixed ? undefined : save(); if (ev.type === 'pointerup') clickCard(c, hit); };
  };
}
/* ---------- markers + links ---------- */
function cen(id) { const c = D(id), e = els[id]; return [c.x + e.offsetWidth / 2, c.y + e.offsetHeight / 2]; }
function links() {
  const sv = $('#lk'); if (!sv) return; let h = '';
  const p = (a, b, i) => { const dx = (b[0] - a[0]) / 2, d = `M${a} C${a[0] + dx},${a[1]} ${b[0] - dx},${b[1]} ${b}`; return `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>` + (i >= 0 ? `<path class="hit" data-i="${i}" d="${d}" fill="none" stroke="transparent" stroke-width="18"/>` : ''); };
  S.links.forEach(([a, b], i) => { if (D(a) && D(b) && els[a] && els[b]) h += p(cen(a), cen(b), i); });
  if (tmp) h += p([tmp[0], tmp[1]], [tmp[2], tmp[3]], -1) + `<circle cx="${tmp[2]}" cy="${tmp[3]}" r="7" fill="#000" stroke="#fff" stroke-width="2"/>`;
  sv.innerHTML = h; document.dispatchEvent(new Event('sb:moved'));
}
function grp(id) { const s = new Set([id]), q = [id]; while (q.length) { const a = q.pop(); S.links.forEach(([x, y]) => { const o = x === a ? y : y === a ? x : null; if (o && !s.has(o)) { s.add(o); q.push(o); } }); } return s; }
function recolor(c, col) { grp(c.id).forEach(id => { const m = D(id); m.color = col; paint(els[id], m); }); remember(c); links(); save(); }
function setKind(c, k) { // title / act: no dots, so any connections are dropped
  const was = c.color === defCol(c.kind); c.kind = k; if (was && lastCol[k]) c.color = defCol(k); if (k !== 'marker') S.links = S.links.filter(([a, b]) => a !== c.id && b !== c.id);
  build(els[c.id], c); links(); save();
}
const under = m => { const e = document.elementFromPoint(m.clientX, m.clientY); return e && e.closest('.marker.k-marker'); };
function conn(e, c) {
  if (RO || e.button === 1) return; e.stopPropagation(); e.preventDefault();
  const nw = e.button === 2, d = e.currentTarget; d.setPointerCapture(e.pointerId); let mv = false;
  const clr = () => document.querySelectorAll('.tg').forEach(x => x.classList.remove('tg'));
  d.onpointermove = m => {
    const a = cen(c.id), [x, y] = wpt(m);
    if (nw && !mv && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > 6) { mv = rmoved = true; hide(); }
    tmp = [a[0], a[1], x, y]; links(); clr(); const o = under(m); if (o && o.dataset.id !== c.id) o.classList.add('tg');
  };
  d.onpointerup = m => {
    d.onpointermove = d.onpointerup = null; tmp = null; clr(); const o = under(m), id = o && o.dataset.id;
    if (id && id !== c.id) { if (!S.links.some(([x, y]) => (x === c.id && y === id) || (y === c.id && x === id))) { S.links.push([c.id, id]); recolor(D(id), c.color); } else links(); }
    else if (nw && mv) { const [x, y] = wpt(m), n = addCard('marker', x, y, { color: c.color, sz: msz(c) }, 1), q = els[n.id]; n.x = Math.round(x - q.offsetWidth / 2); n.y = Math.round(y - q.offsetHeight / 2); q.style.left = n.x + 'px'; q.style.top = n.y + 'px'; S.links.push([c.id, n.id]); links(); }
    else links();
    save();
  };
}

/* ---------- drawing ---------- */
function drawer(c) {
  const w = mk('div', 'dr'), t = mk('div', 'tbr'), t2 = mk('div', 'tbr'); let tool = 'pen', si = 1, cc = '#202124', d = false, lx, ly; const SZ = [2, 5, 10, 18, 30], ch = {};
  ['Pen', 'Fill', 'Shade', 'Erase'].forEach(n => { const b = mk('button', 'chip' + (n === 'Pen' ? ' on' : ''), n); b.onclick = () => { tool = n.toLowerCase(); Object.values(ch).forEach(x => x.classList.remove('on')); b.classList.add('on'); }; ch[n] = b; t.appendChild(b); });
  const un = mk('button', 'chip', 'Undo'), re = mk('button', 'chip', 'Redo'), cl = mk('button', 'chip', 'Clear'); un.onclick = undo; re.onclick = redo; t.append(un, re, cl);
  const sb = SZ.map((s, i) => { const b = mk('button', 'dotb' + (i === 1 ? ' on' : '')), n = mk('i'), z = [4, 8, 12, 17, 23][i]; n.style.cssText = `width:${z}px;height:${z}px`; b.appendChild(n); b.setAttribute('aria-label', 'Size ' + (i + 1)); b.onclick = () => { si = i; sb.forEach((x, j) => x.classList.toggle('on', j === i)); }; t2.appendChild(b); return b; });
  const ci = mk('input'); ci.type = 'color'; ci.value = cc; ci.oninput = () => { cc = ci.value; };
  ['#202124', '#db4437', '#f4b400', '#0f9d58', '#4285f4', '#673ab7', '#ffffff'].forEach(p => { const q = mk('button', 'q'); q.style.background = p; q.setAttribute('aria-label', p); q.onclick = () => { cc = p; ci.value = p; }; t2.appendChild(q); }); t2.appendChild(ci);
  const cv = mk('canvas'); cv.width = 480; cv.height = 300; const g = cv.getContext('2d', { willReadFrequently: true }); g.lineCap = g.lineJoin = 'round';
  if (c.img) { const im = new Image(); im.onload = () => g.drawImage(im, 0, 0); im.src = c.img; }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), done = () => { c.img = cv.toDataURL('image/png'); save(); };
  const pt2 = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 480 / r.width, (e.clientY - r.top) * 300 / r.height]; };
  sure(cl, () => { g.clearRect(0, 0, 480, 300); c.img = null; save(); });
  const seg = (a, b, x, y) => {
    if (tool === 'shade') {
      const r = SZ[si] * 1.4 + 5, n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / (r / 4))), [R, G, B] = rgb(cc); g.globalCompositeOperation = 'source-over';
      for (let i = 1; i <= n; i++) { const px = a + (x - a) * i / n, py = b + (y - b) * i / n, gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(${R},${G},${B},.1)`); gr.addColorStop(1, `rgba(${R},${G},${B},0)`); g.fillStyle = gr; g.fillRect(px - r, py - r, 2 * r, 2 * r); } return;
    }
    g.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over'; g.strokeStyle = cc; g.lineWidth = SZ[si] * (tool === 'erase' ? 1.6 : 1); g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke();
  };
  cv.onpointerdown = e => { if (e.button) return; const [x, y] = pt2(e); if (tool === 'fill') { flood(g, Math.max(0, Math.min(479, x | 0)), Math.max(0, Math.min(299, y | 0)), rgb(cc)); done(); return; } d = true; cv.setPointerCapture(e.pointerId); lx = x; ly = y; seg(x, y, x + .01, y); };
  cv.onpointermove = e => { if (!d) return; const [x, y] = pt2(e); seg(lx, ly, x, y); lx = x; ly = y; };
  cv.onpointerup = cv.onpointercancel = () => { if (d) { d = false; done(); } };
  w.append(t, t2, cv); return w;
}
function flood(g, x, y, col) {
  const W = 480, H = 300, im = g.getImageData(0, 0, W, H), d = im.data, i = (y * W + x) * 4, t = [d[i], d[i + 1], d[i + 2], d[i + 3]], [R, G, B] = col;
  if (t[3] === 255 && t[0] === R && t[1] === G && t[2] === B) return;
  const ok = p => Math.abs(d[p] - t[0]) + Math.abs(d[p + 1] - t[1]) + Math.abs(d[p + 2] - t[2]) + Math.abs(d[p + 3] - t[3]) < 70, seen = new Uint8Array(W * H), s = [y * W + x];
  while (s.length) { const p = s.pop(); if (seen[p]) continue; seen[p] = 1; if (!ok(p * 4)) continue; d[p * 4] = R; d[p * 4 + 1] = G; d[p * 4 + 2] = B; d[p * 4 + 3] = 255; const px = p % W; if (px > 0) s.push(p - 1); if (px < W - 1) s.push(p + 1); if (p >= W) s.push(p - W); if (p < W * H - W) s.push(p + W); }
  g.putImageData(im, 0, 0);
}

/* ---------- actions + menus ---------- */
const NAMES = { scene: 'Scene ', song: 'Song ', sketch: 'Sketch ', marker: '', context: 'Context', chars: 'Characters', toc: 'Table of Contents', lyric: '', rel: 'Relationships' };
function syncAdd() { ['chars', 'toc'].forEach(t => { const has = !!S && S.cards.some(c => c.type === t); document.querySelectorAll(`[data-add="${t}"]`).forEach(b => { b.hidden = has; }); }); }
function addCard(type, x, y, props, quiet) {
  if ((type === 'chars' || type === 'toc') && S.cards.some(c => c.type === type)) return; // only one of each
  const n = S.cards.filter(c => c.type === type).length + 1, R = vp.getBoundingClientRect(), j = (S.cards.length % 6) * 22, z = S.z;
  const c = { id: uid(), type, x: Math.round(x != null ? x : (R.width / 2 - S.px) / z - 190 + j - 60), y: Math.round(y != null ? y : (R.height / 2 - S.py) / z - 120 + j - 60), z: ++zTop, color: defCol(type),
    title: NAMES[type] + (/^(scene|song|sketch)$/.test(type) ? n : ''), text: type === 'marker' ? 'Marker' : '', meta: '', open: false, sketch: false, img: null, size: 2 };
  Object.assign(c, props || {}); norm({ cards: [c] }); S.cards.push(c); addEl(c); links(); syncAdd(); save(); if (!quiet) setEd(c.id); return c;
}
function convert(c) { // scene <-> song
  const to = c.type === 'scene' ? 'song' : 'scene', was = c.color === defCol(c.type) || c.color === DEF[c.type], el = els[c.id];
  c.type = to; if (was) c.color = defCol(to);
  c.title = c.title.replace(/^(Scene|Song) (\d+)$/, (m, w, n) => (to === 'song' ? 'Song ' : 'Scene ') + n);
  el.className = cls(c); if (sel.has(c.id)) el.classList.add('sel'); build(el, c); links(); syncAdd(); save();
}
function dup(c) { if (c.type === 'chars' || c.type === 'toc' || c.type === 'lyric') return; const n = JSON.parse(JSON.stringify(c)); n.id = uid(); n.x += 30; n.y += 30; n.z = ++zTop; S.cards.push(n); addEl(n); links(); save(); }
let brT = 0, barMenu = null;
function hide() { clearTimeout(brT); barMenu = null; cm.style.display = 'none'; }
function fill(box, items) {
  items.forEach(it => {
    if (it.build) return it.build(box);
    if (it === '-') { box.appendChild(mk('hr')); return; }
    if (it.colors) { const r = mk('div', 'sw'); PAL.forEach(p => { const b = mk('button', 's' + (p === it.cur ? ' on' : '')); b.style.background = p; b.setAttribute('aria-label', p); b.onclick = () => { it.f(p); hide(); }; r.appendChild(b); }); const ci = mk('input'); ci.type = 'color'; ci.value = it.cur; ci.title = 'Custom'; ci.oninput = () => it.f(ci.value); r.appendChild(ci); box.appendChild(r); return; }
    if (it.slider) { const r = mk('div', 'sl'), i = mk('input'); i.type = 'range'; i.min = it.min; i.max = it.max; i.value = it.cur; i.setAttribute('aria-label', it.slider); i.oninput = () => it.f(+i.value); r.append(mk('span', 0, it.slider), i); box.appendChild(r); return; }
    if (it.kinds) { const r = mk('div', 'sz'); [['Marker', 'marker'], ['Title', 'title'], ['Act', 'act']].forEach(([l, v]) => { const b = mk('button', v === it.cur ? 'on' : '', l); b.onclick = () => { it.f(v); hide(); }; r.appendChild(b); }); box.appendChild(r); return; }
    const b = mk('button', 'mi' + (it.danger ? ' dg' : '') + (it.sub ? ' more' : ''), it.l); box.appendChild(b);
    if (it.sub) { b.setAttribute('aria-haspopup', 'true'); b.onclick = () => branch(b, it.sub, it.sticky); }
    else b.onclick = () => { hide(); it.f(); };
    if (box === cm) b.onpointerenter = e => { if (e.pointerType === 'touch') return; clearTimeout(brT); if (cm.querySelector('.fly[data-sticky]')) return; brT = setTimeout(() => it.sub ? branch(b, it.sub, it.sticky) : unbranch(), it.sub ? 60 : 250); };
  });
}
function unbranch() { clearTimeout(brT); const f = cm.querySelector('.fly'); if (f) f.remove(); cm.querySelectorAll('.more.open').forEach(b => b.classList.remove('open')); }
function branch(b, items, sticky) { // the side menu next to its parent, flipped to the left if there's no room
  if (b.classList.contains('open')) return clearTimeout(brT);
  unbranch(); b.classList.add('open');
  const f = mk('div', 'fly'); if (sticky) f.dataset.sticky = 1; fill(f, items); cm.appendChild(f); f.onpointerenter = () => clearTimeout(brT);
  const r = b.getBoundingClientRect(), w = f.offsetWidth, h = f.offsetHeight;
  f.style.left = Math.max(4, r.right + w + 4 < innerWidth ? r.right + 2 : r.left - w - 2) + 'px'; f.style.top = Math.max(4, Math.min(r.top - 6, innerHeight - h - 8)) + 'px';
}
function menu(x, y, items) {
  clearTimeout(brT); barMenu = null; cm.innerHTML = ''; fill(cm, items);
  cm.style.display = 'block'; cm.style.left = Math.max(4, Math.min(x, innerWidth - cm.offsetWidth - 8)) + 'px'; cm.style.top = Math.max(4, Math.min(y, innerHeight - cm.offsetHeight - 8)) + 'px';
}
/* ---------- copy / paste (also works between stories) ---------- */
let clip = null;
const getClip = () => { try { return JSON.parse(localStorage.getItem('sb:clip')) || clip; } catch (e) { return clip; } };
function copyItems(ids) {
  const cards = ids.map(D).filter(c => c && c.type !== 'lyric'); if (!cards.length) return;
  const has = new Set(cards.map(c => c.id));
  clip = JSON.parse(JSON.stringify({ cards, links: S.links.filter(([a, b]) => has.has(a) && has.has(b)) }));
  try { localStorage.setItem('sb:clip', JSON.stringify(clip)); } catch (e) { try { localStorage.removeItem('sb:clip'); } catch (z) { /* too big to share: this tab still has it */ } }
  bubble(cards.length > 1 ? cards.length + ' items copied' : 'Copied');
}
function pasteItems(x, y) {
  const k = getClip(); if (!k || !k.cards.length) return;
  if (x == null) { const R = vp.getBoundingClientRect(); x = Math.round((R.width / 2 - S.px) / S.z - 190); y = Math.round((R.height / 2 - S.py) / S.z - 120); }
  const x0 = Math.min(...k.cards.map(c => c.x)), y0 = Math.min(...k.cards.map(c => c.y)), map = {}, made = [];
  JSON.parse(JSON.stringify(k.cards)).forEach(n => {
    if ((n.type === 'chars' || n.type === 'toc') && S.cards.some(c => c.type === n.type)) return bubble('This story already has one of those');
    const old = n.id; n.id = uid(); n.x += x - x0; n.y += y - y0; n.z = ++zTop; map[old] = n.id; S.cards.push(n); made.push(n.id);
  });
  norm({ cards: made.map(D), bg: S.bg, dots: S.dots, font: S.font }); made.forEach(id => addEl(D(id)));
  (k.links || []).forEach(([a, b]) => { if (map[a] && map[b]) S.links.push([map[a], map[b]]); });
  setSel(new Set(made)); links(); syncAdd(); save();
}
function bubble(text, more) { // a short notice near the top of the screen
  let b = $('#bubble'); if (!b) { b = mk('div'); b.id = 'bubble'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
  b.textContent = ''; b.appendChild(mk('b', 0, text)); if (more) b.appendChild(mk('span', 0, more));
  b.style.top = vp.getBoundingClientRect().top + 10 + 'px'; b.classList.add('on');
  clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('on'), more ? 4000 : 1600);
}
const CONVERT = [['Scene', 'scene'], ['Song', 'song'], ['Sketch', 'sketch'], ['Context', 'context'], ['Marker', 'marker'], ['Title', 'title'], ['Act', 'act']];
const kindOf = c => c.type === 'marker' ? c.kind : c.type;
function convertTo(c, to) { // turn one item into another, taking its writing with it
  const from = c.type, mark = ['marker', 'title', 'act'].includes(to), casted = t => t === 'scene' || t === 'song';
  if (from === 'marker' && mark) return setKind(c, to);
  if (casted(from) && casted(to)) return convert(c);
  if (ed === c.id) setEd(null);
  const was = c.color === defCol(from) || c.color === DEF[from];
  const body = casted(from) ? (c.segs || []).map(g => [g.h === 'Notes' ? '' : g.h, g.t].filter(Boolean).join('\n')).filter(Boolean).join('\n\n') : from === 'marker' ? c.note || '' : c.text || '';
  const name = from === 'marker' ? c.text || '' : c.title || '';
  S.cards.filter(o => o.type === 'lyric' && o.of === c.id).forEach(o => { S.cards = S.cards.filter(x => x !== o); els[o.id].remove(); delete els[o.id]; });
  delete c.segs; delete c.note; c.type = mark ? 'marker' : to; c.title = name; c.text = body;
  if (mark) { c.kind = to; c.text = name || 'Marker'; c.note = body; c.sz = 0; }
  if (casted(to)) { c.segs = body ? [{ h: 'Notes', t: body }] : []; c.text = ''; c.sketch = !!c.img; }
  if (to === 'context') { c.w = c.w || 0; c.h = c.h || 0; }
  if (was) c.color = defCol(mark ? to : c.type);
  norm({ cards: [c], bg: S.bg, dots: S.dots, font: S.font });
  els[c.id].remove(); addEl(c); links(); syncAdd(); save();
}
const convertMenu = c => ({ l: 'Convert to', sub: CONVERT.filter(([, t]) => t !== kindOf(c)).map(([l, t]) => ({ l, f: () => convertTo(c, t) })) });
const commentItem = (x, y, t) => ({ l: 'Comment', f: () => C.at(x, y, t) });
function addCharacters(card, c) { // stays open, so several can go in one after another
  const lc = v => v.toLowerCase();
  const done = () => { card._rs = card._rc = null; build(card, c); save(); };
  const put = names => { c.hide = c.hide.filter(n => !names.some(m => lc(m) === lc(n))); done(); };
  const create = name => {
    if (!ringNames(S, c, true).some(h => lc(h.n) === lc(name))) { // new to the story: it goes on the character chart
      const k = S.cards.find(o => o.type === 'chars') || addCard('chars', c.x + c.w + 40, c.y, null, true);
      k.list.push({ n: name, g: 'm', h: '', t: '' }); build(els[k.id], k);
    }
    put([name]);
  };
  return { l: 'Add characters', sticky: 1, sub: [{ build: box => {
    const draw = () => {
      box.textContent = ''; const out = missingNames(S, c), i = mk('input', 'newch');
      const item = (l, f) => { const b = mk('button', 'mi', l); b.onclick = () => { f(); draw(); }; box.appendChild(b); };
      out.forEach(h => item('+ ' + h.n, () => put([h.n])));
      if (out.length > 1) item('Add all', () => put(out.map(h => h.n)));
      i.placeholder = 'New name, then Enter'; i.maxLength = 60; i.setAttribute('aria-label', 'New character name'); box.appendChild(i);
      i.onkeydown = e => { const v = i.value.trim(); if (e.key === 'Enter' && v) { e.preventDefault(); create(v); draw(); box.querySelector('.newch').focus(); } };
    };
    draw();
  } }] };
}
function wheelMenu(x, y, t) { // right-click inside the relationship wheel: characters and connections only
  const card = t.closest('.card.rel'), c = D(card.dataset.id), names = ringNames(S, c).map(h => h.n), same = (p, q) => p.toLowerCase() === q.toLowerCase();
  const find = (a, b) => c.rels.findIndex(r => (same(r.a, a) && same(r.b, b)) || (same(r.a, b) && same(r.b, a)));
  const change = () => { card._rs = card._rc = null; build(card, c); save(); };
  const connect = (a, b) => { c.rels.push({ a, b, t: '', n: '' }); save(); relShow(card, c.rels.length - 1, null); };
  const tail = [addCharacters(card, c), '-', commentItem(x, y, t)];
  const line = t.closest('[data-rl]'), pop = t.closest('.rpop'), who = t.closest('.rn,.rcb');
  if (line || pop) {
    const i = +(line ? line.dataset.rl : pop.dataset.i);
    return menu(x, y, [{ l: 'Edit connection', f: () => relShow(card, i, null) }, { l: 'Remove connection', danger: 1, f: () => { c.rels.splice(i, 1); change(); } }, '-', ...tail]);
  }
  if (who) {
    const a = who.dataset.n, others = names.filter(b => !same(a, b));
    return menu(x, y, [{ l: 'Edit ' + a, f: () => relShow(card, null, a) },
      ...others.filter(b => find(a, b) < 0).map(b => ({ l: 'Connect to ' + b, f: () => connect(a, b) })),
      ...others.filter(b => find(a, b) >= 0).map(b => ({ l: 'Disconnect from ' + b, f: () => { c.rels.splice(find(a, b), 1); change(); } })),
      { l: 'Remove ' + a, danger: 1, f: () => relRemove(card, a) }, '-', ...tail]);
  }
  menu(x, y, tail);
}
function ctx(x, y, t) {
  if (!RO && t && t.closest && t.closest('.rgs')) return wheelMenu(x, y, t);
  if (!t.closest || t.closest('.dot')) return;
  if (RO) { if (!matchMedia('(pointer:coarse)').matches) menu(x, y, [commentItem(x, y, t)]); return; } // (touch viewers press and hold instead)
  const R = vp.getBoundingClientRect(), wx = (x - R.left - S.px) / S.z, wy = (y - R.top - S.py) / S.z, h = t.closest('.hit'), el = t.closest('.card,.marker');
  if (h) { const i = +h.dataset.i; return menu(x, y, [{ l: 'Remove connection', danger: 1, f: () => { S.links.splice(i, 1); links(); save(); } }]); }
  if (el) {
    const c = D(el.dataset.id);
    const paste = getClip() ? [{ l: 'Paste', f: () => pasteItems(Math.round(wx), Math.round(wy)) }] : [];
    if (sel.size > 1 && sel.has(c.id)) return menu(x, y, [{ l: 'Copy text', f: () => copyText(allText(S, [...sel].map(D).filter(Boolean))) }, { l: `Copy ${sel.size} items`, f: () => copyItems([...sel]) }, ...paste, { l: `Duplicate ${sel.size} items`, f: () => dupMany([...sel]) }, commentItem(x, y, t), '-', { l: `Delete ${sel.size} items`, danger: 1, f: () => delMany([...sel]) }]);
    if (c.type === 'lyric') return menu(x, y, [{ l: 'Copy text', f: () => copyText(textOf(c, S)) }, { l: 'Close lyric', f: () => delMany([c.id]) }, { colors: 1, cur: c.color, f: col => { c.color = col; remember(c); build(els[c.id], c); save(); } }, commentItem(x, y, t)]);
    const E = ed === c.id, eb = { l: E ? 'Done' : 'Edit', f: () => setEd(E ? null : c.id) };
    if (c.type === 'marker') {
      const m = [eb, { colors: 1, cur: c.color, f: col => recolor(c, col) },
        { slider: 'Size', min: 10, max: 48, cur: msz(c), f: v => { c.sz = v; paint(els[c.id], c); links(); save('z' + c.id); } },
        convertMenu(c)];
      if (c.kind === 'act') m.push({ slider: 'Line', min: 40, max: 1600, cur: c.drop || 400, f: v => { c.drop = v; paint(els[c.id], c); save('d' + c.id); } });
      m.push({ l: 'Copy text', f: () => copyText(textOf(c, S)) }, { l: 'Copy', f: () => copyItems([c.id]) }, ...paste, commentItem(x, y, t), '-'); if (c.kind === 'marker') m.push({ l: 'Disconnect', f: () => { S.links = S.links.filter(([a, b]) => a !== c.id && b !== c.id); links(); save(); } });
      m.push({ l: 'Duplicate', f: () => dup(c) }, { l: 'Delete', danger: 1, f: () => delCard(c) });
      return menu(x, y, m);
    }
    const it = [eb];
    if (FOLD.includes(c.type) && hasMore(c)) it.push({ l: c.open ? 'Collapse' : 'Expand', f: () => toggleOpen(c) });
    if (c.type === 'rel' && hasMore(c)) it.push({ l: c.open ? 'Collapse connections' : 'Show connections', f: () => toggleOpen(c) });
    if (c.type === 'rel') it.push(addCharacters(el, c));
    if (c.type !== 'sketch') it.push({ l: 'Copy text', f: () => copyText(textOf(c, S)) });
    it.push({ l: 'Copy', f: () => copyItems([c.id]) }, ...paste);
    if (['scene', 'song', 'sketch', 'context'].includes(c.type)) it.push(convertMenu(c));
    if (c.type === 'scene' || c.type === 'song') {
      it.push({ l: c.sketch ? 'Remove sketch' : 'Add sketch', f: () => { if (c.sketch) { c.sketch = false; c.img = null; morph(c, () => build(els[c.id], c)); } else { c.sketch = true; c.open = true; if (ed === c.id) morph(c, () => build(els[c.id], c)); else setEd(c.id); } save(); } });
    }
    it.push(commentItem(x, y, t), { colors: 1, cur: c.color || DEF[c.type], f: col => { c.color = col; remember(c); build(els[c.id], c); save(); } }, '-', ...(c.type === 'chars' || c.type === 'toc' ? [] : [{ l: 'Duplicate', f: () => dup(c) }]), { l: 'Delete', danger: 1, f: () => delCard(c) });
    return menu(x, y, it);
  }
  menu(x, y, [{ l: 'Add', sub: adds(Math.round(wx), Math.round(wy)) }, ...(getClip() ? [{ l: 'Paste', f: () => pasteItems(Math.round(wx), Math.round(wy)) }] : []), commentItem(x, y, t), '-', { l: 'Undo', f: undo }, { l: 'Redo', f: redo }]);
}

/* ---------- input wiring ---------- */
let pend = null; // some systems fire the context menu on mouse-down; wait for the button to come up so right-drag can still pan
vp.oncontextmenu = e => { const a = document.activeElement; if (a && a.matches('[contenteditable],input:not([readonly]),textarea') && a.contains(e.target)) return; e.preventDefault(); if (rmoved) { rmoved = false; return; } const t = document.elementFromPoint(e.clientX, e.clientY) || e.target; if (e.buttons & 2) pend = [e.clientX, e.clientY, t]; else ctx(e.clientX, e.clientY, t); };
document.addEventListener('pointerup', e => { if (pend && e.button === 2) { const p = pend; pend = null; if (!rmoved) ctx(p[0], p[1], p[2]); } }, true);
vp.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); }); // no middle-click autoscroll
let lp, lx0, ly0;
vp.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; lx0 = e.clientX; ly0 = e.clientY; const t = e.target; lp = setTimeout(() => ctx(lx0, ly0, t), 600); }, true);
['pointerup', 'pointercancel'].forEach(n => vp.addEventListener(n, () => clearTimeout(lp), true));
vp.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - lx0, e.clientY - ly0) > 8) clearTimeout(lp); }, true);
document.addEventListener('pointerdown', e => {
  rmoved = false; pend = null; const inCm = e.target.closest('#cm'); if (!inCm) hide(); flush();
  if (!e.target.closest('#sh')) $('#sh').hidden = true;
  if (ed && !inCm && !e.target.closest('[data-id="' + ed + '"]')) setEd(null);
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { hide(); if (S) { setEd(null); setSel(new Set()); } }
  const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable],#ly');
  if (S && !RO && !typing && sel.size && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); delMany([...sel]); }
  if (S && !RO && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel(new Set(S.cards.map(c => c.id))); }
  if (S && !RO && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && sel.size) { e.preventDefault(); copyItems([...sel]); }
  if (S && !RO && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteItems(); }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key) && !e.target.closest('input,textarea,[contenteditable]')) { e.preventDefault(); (e.key.toLowerCase() === 'y' || e.shiftKey) ? redo() : undo(); }
});
document.addEventListener('selectstart', e => { const n = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (!n || !n.closest('input:not([readonly]),textarea,[contenteditable],#cl,#lnk')) e.preventDefault(); });
document.addEventListener('dragstart', e => e.preventDefault());
/* Right or middle button: drag the board from anywhere. A right click that doesn't move opens the edit menu.
   Left button on empty board: blue selection square. (A finger on the empty board still pans.) */
function panFrom(e) {
  let lx = e.clientX, ly = e.clientY, moved = false; // moves are applied as steps, so zooming mid-drag can't make it jump
  vp.onpointermove = m => {
    if (!moved) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return; moved = true; vp.setPointerCapture(e.pointerId); vp.classList.add('pan'); }
    S.px += m.clientX - lx; S.py += m.clientY - ly; lx = m.clientX; ly = m.clientY; view();
  };
  vp.onpointerup = vp.onpointercancel = () => { vp.classList.remove('pan'); vp.onpointermove = vp.onpointerup = vp.onpointercancel = null; if (moved) { S.px = Math.round(S.px); S.py = Math.round(S.py); view(); save(); } else if (e.button === 0 && !(e.shiftKey || e.ctrlKey || e.metaKey)) setSel(new Set()); };
}
function relDraw(e, rn) { // right-drag from one name to another draws a relationship between them
  const card = rn.closest('.card.rel'), c = D(card.dataset.id), R = vp.getBoundingClientRect(), b = rn.getBoundingClientRect(), x0 = b.left + b.width / 2, y0 = b.top + b.height / 2; let svg = null, ln = null, hot = null;
  const tgt = m => { const u = document.elementFromPoint(m.clientX, m.clientY), t = u && u.closest('.rn'); return t && card.contains(t) && t !== rn ? t : null; };
  vp.onpointermove = m => {
    if (!svg) { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return; rmoved = true; pend = null; hide(); setSel(new Set()); svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'rdraw'); ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'); svg.appendChild(ln); vp.appendChild(svg); vp.setPointerCapture(e.pointerId); }
    ln.setAttribute('x1', x0 - R.left); ln.setAttribute('y1', y0 - R.top); ln.setAttribute('x2', m.clientX - R.left); ln.setAttribute('y2', m.clientY - R.top);
    const t = tgt(m); if (t !== hot) { if (hot) hot.classList.remove('hot'); hot = t; if (hot) hot.classList.add('hot'); }
  };
  vp.onpointerup = vp.onpointercancel = m => {
    vp.onpointermove = vp.onpointerup = vp.onpointercancel = null; if (hot) hot.classList.remove('hot'); if (svg) svg.remove();
    const t = svg && m.type === 'pointerup' && tgt(m); if (!t) return;
    const a = rn.dataset.n, b2 = t.dataset.n, same = (p, q) => p.toLowerCase() === q.toLowerCase();
    if (c.rels.some(r => (same(r.a, a) && same(r.b, b2)) || (same(r.a, b2) && same(r.b, a)))) return;
    c.rels.push({ a, b: b2, t: '', n: '' }); save(); relShow(card, c.rels.length - 1, null); // its text box opens on the line
  };
}
function marquee(e) { // right-drag (anywhere) draws the blue square; a right click that doesn't move still opens the menu
  const R = vp.getBoundingClientRect(), add = e.shiftKey || e.ctrlKey || e.metaKey, base = add ? new Set(sel) : new Set(); let q = null;
  vp.onpointermove = m => {
    const x0 = Math.min(e.clientX, m.clientX), x1 = Math.max(e.clientX, m.clientX), y0 = Math.min(e.clientY, m.clientY), y1 = Math.max(e.clientY, m.clientY);
    if (!q) { if (x1 - x0 + y1 - y0 < 6) return; rmoved = true; pend = null; hide(); if (!add) setSel(new Set()); q = mk('div', 'mq'); vp.appendChild(q); vp.setPointerCapture(e.pointerId); }
    q.style.cssText = `left:${x0 - R.left}px;top:${y0 - R.top}px;width:${x1 - x0}px;height:${y1 - y0}px`;
    const hit = new Set(base); Object.keys(els).forEach(id => { const b = els[id].getBoundingClientRect(); if (b.left < x1 && b.right > x0 && b.top < y1 && b.bottom > y0) hit.add(id); }); setSel(hit);
  };
  vp.onpointerup = vp.onpointercancel = () => { if (q) q.remove(); vp.onpointermove = vp.onpointerup = vp.onpointercancel = null; };
}
vp.onpointerdown = e => {
  if (!S) return; const touch = e.pointerType === 'touch';
  if (!touch && e.button === 2 && !RO) { const rn = e.target.closest && e.target.closest('.rn'); if (rn && rn.closest('.card.rel')) return relDraw(e, rn); return marquee(e); }
  if (!touch && (e.button === 1 || e.button === 2)) return panFrom(e);
  if (e.button !== 0 || e.target !== vp || document.body.classList.contains('cmode')) return;
  panFrom(e);
};
vp.addEventListener('wheel', e => { if (!S || (e.target.closest('textarea') && !e.ctrlKey)) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });
let pd = 0; const td = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
vp.addEventListener('touchstart', e => { if (e.touches.length === 2) pd = td(e); }, { passive: true });
vp.addEventListener('touchmove', e => { if (S && e.touches.length === 2 && pd) { e.preventDefault(); const d = td(e); zoomAt(d / pd, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2); pd = d; } }, { passive: false });
vp.addEventListener('touchend', () => { pd = 0; });

document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addCard(b.dataset.add));
$('#un').onclick = undo; $('#re').onclick = redo;
$('#zs').oninput = e => { if (S) zoomAt(e.target.value / 100 / S.z, ...vc()); }; $('#zp').onclick = () => { if (S) zoomAt(1 / S.z, ...vc()); };
nm.onpointerdown = () => { if (!RO) nm.readOnly = false; };
nm.onfocus = () => { if (!RO) nm.readOnly = false; };
nm.onblur = () => { nm.readOnly = true; }; nm.onkeydown = e => { if (e.key === 'Enter') nm.blur(); };
nm.oninput = () => { meta.name = nm.value; const o = stories.find(x => x.id === cur); if (o) o.name = nm.value; save(); };

/* ---------- everything that can be added ---------- */
const marker = (kind, x, y) => () => addCard('marker', x, y, { kind, color: defCol(kind), text: kind === 'act' ? 'Act' : 'Title' });
const adds = (x, y) => [['Scene', 'scene'], ['Song', 'song'], ['Sketch', 'sketch'], ['Marker', 'marker'], ['Title', marker('title', x, y)], ['Act', marker('act', x, y)], ['Context', 'context'], ['Characters', 'chars'], ['Relationship grid', 'rel'], ['Table of contents', 'toc']]
  .filter(([, t]) => !((t === 'chars' || t === 'toc') && S.cards.some(c => c.type === t))) // only one of each
  .map(([l, t]) => ({ l, f: typeof t === 'function' ? t : () => addCard(t, x, y) }));
const tb = $('#tb'), addp = $('#addp');
const showAdd = on => { addp.hidden = !on; tb.classList.toggle('adding', on); };
$('#plus').onclick = () => {
  if (!S) return; const box = $('#addl'); box.innerHTML = '';
  adds().forEach(it => { const b = mk('button', 'add', '+ ' + it.l); b.onclick = () => { showAdd(false); it.f(); }; box.appendChild(b); });
  showAdd(true);
};
$('#addx').onclick = () => showAdd(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') showAdd(false); });
const fitBar = () => { const small = tb.clientWidth < (S && S.done ? 1240 : 1060); tb.classList.toggle('sm', small); tb.classList.toggle('xs', tb.clientWidth < 620); if (!small) showAdd(false); };
new ResizeObserver(fitBar).observe(tb);

/* ---------- File / Edit / View / Share menus ---------- */
const link = () => `${location.origin}${location.pathname}?v=${cur}`;
async function deleteStory() {
  if (!confirm('Delete “' + (meta.name || 'Untitled') + '”? This can’t be undone.')) return;
  clearTimeout(tm); tm = 0; clearTimeout(pt); pt = 0;
  try { await db.deleteStory(cur); } catch (e) { lastErr = db.nice(e); return st(); }
  stories = stories.filter(o => o.id !== cur);
  if (!stories.length) await mkStory(); else await openStory(stories[0].id);
}
async function importStory() {
  try {
    const t = await pickFile(); if (!t) return; const list = readImport(t); await pushNow(); let first;
    for (const s of list) { const r = await db.createStory(s.name, s.data); stories.unshift({ id: r.id, name: r.name }); first = first || r.id; }
    await openStory(first);
  } catch (e) { alert(e.message || db.nice(e)); }
}
const tick = (on, l) => (on ? '✓ ' : '') + l;
async function copyLink() {
  const url = link();
  try { await navigator.clipboard.writeText(url); } catch (e) { const a = mk('textarea'); a.value = url; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
  bubble(meta.is_public ? 'Link copied' : 'Link copied. Sharing is off, so only you can open it.', url);
}
const MENUS = {
  file: () => [
    { l: 'New story', f: async () => { await pushNow(); await mkStory(); } },
    { l: 'Open', sub: stories.map(o => ({ l: tick(o.id === cur, o.name || 'Untitled'), f: async () => { await pushNow(); await openStory(o.id); } })) },
    { l: 'Rename', f: () => { nm.readOnly = false; nm.focus(); nm.select(); } },
    '-', { l: 'Import', f: importStory }, { l: 'Export', f: () => exportStory(meta.name, S) },
    '-',
    { l: 'Delete story', danger: 1, f: deleteStory }],
  edit: () => [
    { l: 'Add new', sub: adds() }, { l: tick(S.done, 'Get \u2019er Done Mode'), f: () => { S.done = !S.done; if (ed) setEd(null); save(); render(); doneSync(); fitBar(); } }, '-',
    { l: 'Undo', f: undo }, { l: 'Redo', f: redo }, '-',
    ...(sel.size ? [{ l: 'Copy', f: () => copyItems([...sel]) }] : []), ...(getClip() ? [{ l: 'Paste', f: () => pasteItems() }] : []),
    { l: 'Select all', f: () => setSel(new Set(S.cards.map(c => c.id))) },
    ...(sel.size ? [{ l: 'Delete selected', danger: 1, f: () => delMany([...sel]) }] : [])],
  view: () => [
    { l: 'Zoom in', f: () => zoomAt(1.25, ...vc()) }, { l: 'Zoom out', f: () => zoomAt(.8, ...vc()) }, { l: 'Actual size', f: () => zoomAt(1 / S.z, ...vc()) },
    ...(RO ? [] : ['-',
      { l: tick(S.dots, 'Dots'), f: () => { S.dots = !S.dots; view(); save(); } },
      { l: 'Background', sub: Object.entries(T).map(([k, v]) => ({ l: tick(S.bg === k, v[0]), f: () => { S.bg = k; bg(); save(); } })) },
      { l: 'Font', sub: Object.entries(FONTS).map(([k, v]) => ({ l: tick(S.font === k, v[0]), f: () => { S.font = k; bg(); save(); } })) }])],
  share: () => [
    { l: 'Sharing settings', f: () => { const p = $('#sh'); p.style.top = vp.getBoundingClientRect().top + 8 + 'px'; p.hidden = false; $('#pub').checked = !!meta.is_public; $('#lnk').value = link(); } },
    { l: 'Copy link', f: copyLink }]
};
const openBar = b => { if (!S) return; const r = b.getBoundingClientRect(); menu(r.left, r.bottom + 4, MENUS[b.dataset.menu]()); barMenu = b; };
document.querySelectorAll('[data-menu]').forEach(b => {
  b.onclick = () => openBar(b);
  b.onpointerenter = e => { if (e.pointerType !== 'touch' && barMenu && barMenu !== b) openBar(b); }; // with one open, hovering moves along the bar
});

/* share + account */
$('#pub').onchange = async e => {
  const v = e.target.checked;
  try { await db.setPublic(cur, v); meta.is_public = v; } catch (x) { e.target.checked = !v; lastErr = db.nice(x); st(); }
};
$('#cpy').onclick = () => { $('#sh').hidden = true; copyLink(); };
$('#lo').onclick = async () => { await pushNow(); await db.signOut(); location.reload(); };
$('#li').onclick = () => showAuth(() => location.reload(), true);


const acct = $('#acct'), pfp = $('#pfp');
const showAcct = on => { acct.hidden = !on; pfp.setAttribute('aria-expanded', on); if (on) { const r = pfp.getBoundingClientRect(); acct.style.left = Math.max(8, r.right - acct.offsetWidth) + 'px'; acct.style.top = r.bottom + 6 + 'px'; } };
pfp.onclick = () => showAcct(acct.hidden);
document.addEventListener('pointerdown', e => { if (!e.target.closest('#acct,#pfp')) showAcct(false); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') showAcct(false); });
$('#pro').onclick = () => { showAcct(false); document.dispatchEvent(new Event('upsell:show')); };
// the logo is whatever is at images/logo.(png|svg|jpg|webp); the clapperboard shows until there is one
(function tryLogo(exts) {
  if (!exts.length) return; const i = new Image(); i.alt = '';
  i.onload = () => { $('#logo').textContent = ''; $('#logo').appendChild(i); }; i.onerror = () => tryLogo(exts.slice(1)); i.src = 'images/logo.' + exts[0];
})(['png', 'svg', 'jpg', 'webp']);

/* ---------- boot ---------- */
async function boot() {
  if (!db.configured) { msg('Add your Supabase URL and anon key to js/config.js'); return; }
  const vid = new URLSearchParams(location.search).get('v');
  try { me = await db.getUser(); } catch (e) { me = null; }
  RO = !!vid; document.body.classList.toggle('ro', RO);
  $('#who').textContent = me ? db.username(me) : 'Not logged in';
  pfp.textContent = me ? db.username(me).charAt(0).toUpperCase() : '?';
  $('#lo').hidden = !me || RO; $('#li').hidden = !!me || !RO; $('#home').hidden = !(me && RO);
  C = initComments({ sid: () => cur, me: () => me, owner: () => !!(me && meta && meta.owner === me.id), isPublic: () => !!(meta && meta.is_public),
    invited: () => RO && !(me && meta && meta.owner === me.id), by: () => S && S.by, vp, world, view: () => S, pos: id => { const c = D(id); return c ? [c.x, c.y] : null; } });
  try {
    if (vid) { await openStory(vid); return; }
    if (!me) { showAuth(boot); return; }
    stories = await db.listStories(me.id);
    if (!stories.length) { await mkStory(); return; }
    let last = null; try { last = localStorage.getItem('sb:last:' + me.id); } catch (e) { /* ignore */ }
    const want = new URLSearchParams(location.search).get('s'), has = i => stories.some(o => o.id === i);
    await openStory(has(want) ? want : has(last) ? last : stories[0].id);
  } catch (e) { msg(db.nice(e)); }
}
boot();
