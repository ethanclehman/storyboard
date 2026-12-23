import { T, FONTS, bgLoad, mk } from './consts.js?v=25';
import { norm, cls, paintEl, ro, setOpen, dropOrphans, hasMore } from './cards.js?v=25';
import * as db from './supa.js';
import { showAuth } from './auth.js';
import { initComments } from './comments.js?v=25';
import { exportStory } from './io.js?v=25';

/* Touch-first board: pinch + two-finger pan, one-finger pan, tap an object or empty spot to comment. */
const $ = s => document.querySelector(s), vp = $('#vp'), world = $('#world'), MINZ = .1, MAXZ = 3;
let me = null, meta = null, cur = null, S = null, C = null, els = {}, bgUrl = '', imgW = 0, imgH = 0, bgTok = 0, raf = 0;
const D = id => S.cards.find(c => c.id === id), msg = t => { $('#msg').textContent = t; };

// add ?debug to the URL for a small zoom/position readout
const BUILD = 'build 24', DEBUG = /[?&]debug/.test(location.search),
  dbg = DEBUG && Object.assign(document.body.appendChild(document.createElement('div')), { textContent: BUILD, style: 'position:fixed;left:6px;bottom:6px;z-index:999;background:#0007;color:#fff;font:11px monospace;padding:3px 6px;border-radius:6px;pointer-events:none' });
const sched = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; view(false); }); }; // gestures redraw once per frame
/* The dots and the picture are two tiled layers just a little bigger than the screen. Panning and pinching only move/scale them with a transform
   (cheap, so the board keeps updating under your fingers); the tiling is re-anchored now and then when you've moved far or zoomed a lot. */
const bgi = vp.insertBefore(mk('div', 'bgl'), vp.firstChild), bgd = vp.insertBefore(mk('div', 'bgl'), vp.firstChild), PAD = 400, mod = (n, m) => ((n % m) + m) % m;
let anc = null; new ResizeObserver(() => { if (S) { retile(); placeBg(bgd); placeBg(bgi); } }).observe(vp);
function lay(el, tw, th, img, size) {
  el.hidden = !tw; if (!tw) return;
  el.style.left = el.style.top = -PAD + 'px'; el.style.width = vp.clientWidth + 2 * PAD + 'px'; el.style.height = vp.clientHeight + 2 * PAD + 'px';
  el.style.backgroundImage = img; el.style.backgroundSize = size; el.style.backgroundPosition = `${mod(S.px + PAD, tw)}px ${mod(S.py + PAD, th)}px`;
  el.style.transformOrigin = `${S.px + PAD}px ${S.py + PAD}px`; // the pattern's origin (= the board's origin) as seen from inside the layer
}
function retile() {
  const z = S.z, t = T[S.bg], r = Math.max(.3, 1.4 * z), d = 32 * z; anc = { px: S.px, py: S.py, z };
  lay(bgd, S.dots ? d : 0, d, `radial-gradient(circle,${t[2]} ${r}px,transparent ${r + .5}px)`, `${d}px ${d}px`);
  lay(bgi, imgW ? imgW * z : 0, imgH * z, `url("${bgUrl}")`, `${imgW * z}px ${imgH * z}px`);
}
function placeBg(el) { if (!el.hidden && anc) el.style.transform = `translate3d(${S.px - anc.px}px,${S.py - anc.py}px,0) scale(${S.z / anc.z})`; }
function paintBg(full) {
  const k = anc ? S.z / anc.z : 0;
  if (!anc || (full && S.z !== anc.z) || k < .7 || k > 1.5 || Math.abs(S.px - anc.px) > PAD * .6 || Math.abs(S.py - anc.py) > PAD * .6) retile();
  placeBg(bgd); placeBg(bgi);
}
function view(full = true) {
  const z = S.z; world.style.transform = `translate3d(${S.px}px,${S.py}px,0) scale(${z})`; // comment notes live in the world, so they scale with the board
  if (DEBUG) dbg.textContent = BUILD + ' ' + `z ${S.z.toFixed(2)}  x ${Math.round(S.px)}  y ${Math.round(S.py)}`;
  paintBg(full);
}
function bg() {
  const k = ++bgTok, t = T[S.bg]; imgW = imgH = 0; anc = null; vp.style.backgroundColor = t[1]; vp.style.setProperty('--ff', FONTS[S.font][1]);
  bgLoad(S.bg, (u, w, h) => { if (k === bgTok) { bgUrl = u; imgW = w; imgH = h; retile(); paintBg(true); } }); retile(); paintBg(true);
}

/* ---- read-only rendering ---- */
function build(c) {
  let el = els[c.id]; if (!el) { el = els[c.id] = mk('div'); el.dataset.id = c.id; world.appendChild(el); }
  el.className = cls(c); el.style.cssText = `left:${c.x}px;top:${c.y}px;z-index:${c.z || 1}`;
  paintEl(el, c); ro(el, c, S, { close: lc => toggleLyric(lc.of), ex: c.type === 'rel' ? () => {} : null }); // (a relationship grid's arrow is handled by the tap code below)
}
function toggleLyric(id) { // tapping the Lyric bubble pops it out onto the board (just for viewing)
  const o = D(id); if (!o) return; const ex = S.cards.find(x => x.type === 'lyric' && x.of === id);
  if (ex) { S.cards = S.cards.filter(x => x !== ex); if (els[ex.id]) { els[ex.id].remove(); delete els[ex.id]; } return; }
  const p = o.ly && o.ly.pos || {}, c = { id: 'ly-' + id, type: 'lyric', of: id, x: p.x != null ? p.x : o.x + 420, y: p.y != null ? p.y : o.y, z: 9999, w: p.w || 380, h: p.h || 280 };
  S.cards.push(c); build(c);
}
function links() {
  const sv = $('#lk'); if (!sv) return; let h = '';
  S.links.forEach(([a, b]) => {
    const A = D(a), B = D(b); if (!A || !B || !els[a] || !els[b]) return;
    const p = [A.x + els[a].offsetWidth / 2, A.y + els[a].offsetHeight / 2], q = [B.x + els[b].offsetWidth / 2, B.y + els[b].offsetHeight / 2], dx = (q[0] - p[0]) / 2,
      d = `M${p} C${p[0] + dx},${p[1]} ${q[0] - dx},${q[1]} ${q}`;
    h += `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>`;
  });
  sv.innerHTML = h; document.dispatchEvent(new Event('sb:moved'));
}
function fit() {
  const R = vp.getBoundingClientRect();
  if (!S.cards.length) { S.z = 1; S.px = 20; S.py = 20; return view(); }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  S.cards.forEach(c => { const e = els[c.id]; x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + e.offsetWidth); y1 = Math.max(y1, c.y + e.offsetHeight); });
  const m = 24, z = Math.max(MINZ, Math.min(1, (R.width - 2 * m) / (x1 - x0), (R.height - 2 * m) / (y1 - y0)));
  S.z = z; S.px = (R.width - (x1 - x0) * z) / 2 - x0 * z; S.py = (R.height - (y1 - y0) * z) / 2 - y0 * z; view();
}

/* ---- gestures: one finger drags, two fingers pinch-zoom and pan. ---- */
let g = null;
const info = e => {
  const a = [...e.touches].filter(k => vp.contains(k.target)).slice(0, 2), n = a.length; // ignore fingers off the board, and a third finger or resting palm
  if (!n) return { n: 0, cx: 0, cy: 0, d: 1 };
  return { n, cx: a.reduce((t, k) => t + k.clientX, 0) / n, cy: a.reduce((t, k) => t + k.clientY, 0) / n, d: n > 1 ? Math.max(1, Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY)) : 1 };
};
const rebase = e => { const t = info(e); g = t.n ? { ...t, px: S.px, py: S.py, z: S.z, m: false, R: vp.getBoundingClientRect() } : null; };
vp.addEventListener('touchstart', e => {
  if (!S) return;
  if (e.touches.length === 1 && e.target.closest('.cnote,#cc,.rstrip')) { g = null; return; } // a lone press on a note belongs to the note
  world.classList.add('gest'); // lets Safari scale a cached bitmap instead of re-drawing every card each frame
  rebase(e); // any finger added or removed restarts the gesture from the current view, so nothing jumps
}, { passive: true });
vp.addEventListener('touchmove', e => {
  if (!S || !g) return; if (e.cancelable) e.preventDefault();
  const t = info(e); if (t.n !== g.n) return rebase(e);
  if (t.n === 1 && !g.m) { if (Math.hypot(t.cx - g.cx, t.cy - g.cy) < 6) return; g.m = true; } // small jitter stays a tap
  const R = g.R, z = Math.max(MINZ, Math.min(MAXZ, g.z * t.d / g.d)),
    wx = (g.cx - R.left - g.px) / g.z, wy = (g.cy - R.top - g.py) / g.z;
  S.z = z; S.px = t.cx - R.left - wx * z; S.py = t.cy - R.top - wy * z; sched();
}, { passive: false });
['touchend', 'touchcancel'].forEach(n => vp.addEventListener(n, e => { if (info(e).n) { if (g) rebase(e); } else { g = null; world.classList.remove('gest'); view(true); } }, { passive: true }));
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault()));
// Safari: a second tap within ~0.35s would zoom the page; swallow it (text fields excepted so they stay editable)
let lt = 0;
document.addEventListener('touchend', e => { const n = Date.now(); if (n - lt < 350 && e.cancelable && !e.target.closest('input,textarea,select,label')) e.preventDefault(); lt = n; }, { passive: false });

function zoomAt(f, cx, cy, full = true) {
  const R = vp.getBoundingClientRect(), mx = cx - R.left, my = cy - R.top, n = Math.max(MINZ, Math.min(MAXZ, S.z * f)), k = n / S.z;
  S.px = mx - (mx - S.px) * k; S.py = my - (my - S.py) * k; S.z = n; view(full);
}
vp.addEventListener('wheel', e => { if (!S) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });

/* tapping a title in the table of contents glides to that scene or song */
let fly = 0;
function goTo(id) {
  const c = D(id), el = els[id]; if (!c || !el) return;
  const R = vp.getBoundingClientRect(), z1 = Math.max(S.z, .6), x1 = R.width / 2 - (c.x + el.offsetWidth / 2) * z1, y1 = R.height / 2 - (c.y + el.offsetHeight / 2) * z1, x0 = S.px, y0 = S.py, z0 = S.z, t0 = performance.now();
  cancelAnimationFrame(fly);
  (function f(t) { const k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); S.px = x0 + (x1 - x0) * e; S.py = y0 + (y1 - y0) * e; S.z = z0 + (z1 - z0) * e; view(); if (k < 1) fly = requestAnimationFrame(f); })(t0);
}
/* tap a card (when not in comment mode) to expand / collapse it locally */
let tp = null;
vp.addEventListener('pointerdown', e => { tp = e.isPrimary ? { x: e.clientX, y: e.clientY, t: Date.now(), el: e.target.closest('.card') } : null; }, true);
vp.addEventListener('pointerup', e => {
  const s = tp; tp = null;
  if (!s || !s.el || (C && C.mode()) || Date.now() - s.t > 300 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) return;
  const u = document.elementFromPoint(e.clientX, e.clientY), g = u && u.closest('[data-go]'); if (g) return goTo(g.dataset.go);
  const ly = u && u.closest('[data-ly]'); if (ly && D(ly.dataset.ly)) return toggleLyric(ly.dataset.ly);
  const c = D(s.el.dataset.id);
  if (c && c.type === 'rel' && u && u.closest('.ex')) { c.open = !c.open; setOpen(els[c.id], c); links(); return; } // the arrow under a relationship grid opens its connection strip
  if (c && ['scene', 'song', 'chars'].includes(c.type) && hasMore(c)) { c.open = !c.open; setOpen(els[c.id], c); links(); }
}, true);

/* ---- load + boot ---- */
async function open(id) {
  const row = await db.loadStory(id);
  if (!row) { msg('This story is private or doesn’t exist'); return; }
  cur = id; meta = row; S = row.data && row.data.cards ? row.data : { bg: 'white', dots: true, cards: [], links: [] };
  norm(S); dropOrphans(S); S.links = S.links || [];
  $('#mtitle').textContent = row.name; document.title = row.name; msg('');
  bg(); world.innerHTML = '<svg id="lk"></svg>'; els = {}; S.cards.forEach(build); fit(); links();
  $('#exp').hidden = !(me && row.owner === me.id); C.reload();
}
async function boot() {
  if (!db.configured) { msg('Add your Supabase URL and anon key to js/config.js'); return; }
  const q = new URLSearchParams(location.search), id = q.get('v') || q.get('s');
  try { me = await db.getUser(); } catch (e) { me = null; }
  if (!id) { if (me) location.replace('projects.html'); else showAuth(() => location.replace('projects.html')); return; }
  $('#pj').hidden = !me; $('#li').hidden = !!me;
  $('#li').onclick = () => showAuth(() => location.reload(), true);
  $('#exp').onclick = () => exportStory(meta.name, S);
  C = initComments({ sid: () => cur, me: () => me, owner: () => !!(me && meta && meta.owner === me.id), isPublic: () => !!(meta && meta.is_public), hold: true, title: () => (meta && meta.name) || '',
    invited: () => !(me && meta && meta.owner === me.id), vp, world, view: () => S, pos: i => { const c = D(i); return c ? [c.x, c.y] : null; } });
  try { await open(id); } catch (e) { msg(db.nice(e)); }
}
boot();
