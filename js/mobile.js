import { nz, T, DEF, MS, mk, ink } from './consts.js';
import * as db from './supa.js';
import { showAuth } from './auth.js';
import { initComments } from './comments.js';
import { exportStory } from './io.js';

/* Touch-first board: pinch + two-finger pan, one-finger pan, tap an object or empty spot to comment. */
const $ = s => document.querySelector(s), vp = $('#vp'), world = $('#world'), MINZ = .1, MAXZ = 3;
let me = null, meta = null, cur = null, S = null, C = null, els = {}, bgS = [], raf = 0, grid = true, bgImg = '';
const D = id => S.cards.find(c => c.id === id), msg = t => { $('#msg').textContent = t; };

// full=false while fingers are down: skip resizing textured backgrounds (re-rendering them is what makes pinching stutter)
const inv = () => { const l = world.querySelector('.cnl'); if (l) l.style.setProperty('--inv', 1 / S.z); }; // only the notes layer, so cards aren't restyled every frame
function view(full = true) {
  const z = S.z; world.style.transform = `translate3d(${S.px}px,${S.py}px,0) scale(${z})`; inv(); // keeps comment notes a constant, readable size
  vp.style.backgroundPosition = `${S.px}px ${S.py}px`;
  if (DEBUG) dbg.textContent = BUILD + ' ' + `z ${S.z.toFixed(2)}  x ${Math.round(S.px)}  y ${Math.round(S.py)}`;
  if (full || grid) vp.style.backgroundSize = bgS.map(s => `${s * z}px ${s * z}px`).join(',');
}
// add ?debug to the URL for a live z / x / y readout
const BUILD = 'build 10', DEBUG = /[?&]debug/.test(location.search),
  dbg = Object.assign(document.body.appendChild(document.createElement('div')), { textContent: BUILD, style: 'position:fixed;left:6px;bottom:6px;z-index:999;background:#0007;color:#fff;font:11px monospace;padding:3px 6px;border-radius:6px;pointer-events:none' });
const sched = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; view(false); }); };
function bg() {
  const t = T[S.bg]; vp.style.backgroundColor = t[2]; grid = t[1] === 'g';
  if (t[1] === 'g') { const a = t[3], b = t[4]; vp.style.backgroundImage = `linear-gradient(${a} 1px,transparent 1px),linear-gradient(90deg,${a} 1px,transparent 1px),linear-gradient(${b} 1px,transparent 1px),linear-gradient(90deg,${b} 1px,transparent 1px)`; bgS = [32, 32, 160, 160]; }
  else { vp.style.backgroundImage = t[3].map(nz).join(','); bgS = t[3].map(a => a[6]); }
  bgImg = vp.style.backgroundImage;
}

/* ---- read-only rendering ---- */
function build(c) {
  let el = els[c.id]; if (!el) { el = els[c.id] = mk('div'); el.dataset.id = c.id; world.appendChild(el); }
  const mark = c.type === 'mark', col = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : DEF[c.type];
  el.className = mark ? 'mark' : 'card ' + c.type + (c.open && c.type !== 'sketch' ? ' open' : '');
  el.style.cssText = `left:${c.x}px;top:${c.y}px;z-index:${c.z || 1}`; el.innerHTML = '';
  el.style.setProperty('--c', col); el.style.setProperty('--ci', ink(col)); el.style.setProperty('--m', MS[c.size || 2] + 'px');
  if (mark) { el.appendChild(mk('span', 'mt', c.text || '\u00a0')); return; }
  const hd = mk('div', 'hd'), bd = mk('div', 'bd');
  hd.appendChild(mk('div', 'tt', c.title || '\u00a0'));
  const img = cls => { if (!c.img || !/^data:image\//.test(c.img)) return null; const i = mk('img', cls); i.src = c.img; i.alt = ''; return i; };
  if (c.type === 'sketch') bd.appendChild(img('still') || mk('div', 'still'));
  else if (!c.open) { if (c.text || c.meta) bd.appendChild(mk('div', 'pv', (c.text || c.meta).split('\n')[0])); if (c.sketch) { const i = img('th'); if (i) bd.appendChild(i); } }
  else { if (c.meta) bd.appendChild(mk('div', 'nt meta', c.meta)); if (c.text) bd.appendChild(mk('div', 'nt', c.text)); if (c.sketch) { const i = img('still'); if (i) bd.appendChild(i); } }
  el.append(hd, bd);
}
function links() {
  const sv = $('#lk'); if (!sv) return; let h = '';
  S.links.forEach(([a, b]) => {
    const A = D(a), B = D(b); if (!A || !B || !els[a] || !els[b]) return;
    const p = [A.x + els[a].offsetWidth / 2, A.y + els[a].offsetHeight / 2], q = [B.x + els[b].offsetWidth / 2, B.y + els[b].offsetHeight / 2], dx = (q[0] - p[0]) / 2,
      d = `M${p} C${p[0] + dx},${p[1]} ${q[0] - dx},${q[1]} ${q}`;
    h += `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>`;
  });
  sv.innerHTML = h; document.dispatchEvent(new Event('sb:moved')); inv();
}
function fit() {
  const R = vp.getBoundingClientRect();
  if (!S.cards.length) { S.z = 1; S.px = 20; S.py = 20; return view(); }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  S.cards.forEach(c => { const e = els[c.id]; x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + e.offsetWidth); y1 = Math.max(y1, c.y + e.offsetHeight); });
  const m = 24, z = Math.max(MINZ, Math.min(1, (R.width - 2 * m) / (x1 - x0), (R.height - 2 * m) / (y1 - y0)));
  S.z = z; S.px = (R.width - (x1 - x0) * z) / 2 - x0 * z; S.py = (R.height - (y1 - y0) * z) / 2 - y0 * z; view();
}

/* ---- gestures: one finger drags, two fingers pinch-zoom and pan; the + / − buttons also zoom. ---- */
let g = null;
const info = e => {
  const a = [...e.touches].filter(k => vp.contains(k.target)).slice(0, 2), n = a.length; // ignore fingers off the board, and a third finger or resting palm
  if (!n) return { n: 0, cx: 0, cy: 0, d: 1 };
  return { n, cx: a.reduce((t, k) => t + k.clientX, 0) / n, cy: a.reduce((t, k) => t + k.clientY, 0) / n, d: n > 1 ? Math.max(1, Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY)) : 1 };
};
const rebase = e => { const t = info(e); g = t.n ? { ...t, px: S.px, py: S.py, z: S.z, m: false, R: vp.getBoundingClientRect() } : null; };
vp.addEventListener('touchstart', e => {
  if (!S) return;
  if (e.touches.length === 1 && e.target.closest('.cnote,#cc')) { g = null; return; } // a lone press on a note belongs to the note
  world.classList.add('gest'); // lets Safari scale a cached bitmap instead of re-drawing every card each frame
  rebase(e); // any finger added or removed restarts the gesture from the current view, so nothing jumps
}, { passive: true });
vp.addEventListener('touchmove', e => {
  if (!S || !g) return; if (e.cancelable) e.preventDefault();
  const t = info(e); if (t.n !== g.n) return rebase(e);
  if (t.n === 1 && !g.m) { if (Math.hypot(t.cx - g.cx, t.cy - g.cy) < 6) return; g.m = true; } // small jitter stays a tap
  if (!grid) vp.style.backgroundImage = 'none'; // textured boards re-render slowly while scaling; hidden until fingers lift
  const R = g.R, z = Math.max(MINZ, Math.min(MAXZ, g.z * t.d / g.d)),
    wx = (g.cx - R.left - g.px) / g.z, wy = (g.cy - R.top - g.py) / g.z;
  S.z = z; S.px = t.cx - R.left - wx * z; S.py = t.cy - R.top - wy * z; sched();
}, { passive: false });
['touchend', 'touchcancel'].forEach(n => vp.addEventListener(n, e => { if (info(e).n) { if (g) rebase(e); } else { g = null; world.classList.remove('gest'); if (!grid) vp.style.backgroundImage = bgImg; view(true); } }, { passive: true }));
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault()));

function zoomAt(f, cx, cy, full = true) {
  const R = vp.getBoundingClientRect(), mx = cx - R.left, my = cy - R.top, n = Math.max(MINZ, Math.min(MAXZ, S.z * f)), k = n / S.z;
  S.px = mx - (mx - S.px) * k; S.py = my - (my - S.py) * k; S.z = n; view(full);
}
const mid = () => { const R = vp.getBoundingClientRect(); return [R.left + R.width / 2, R.top + R.height / 2]; };
vp.addEventListener('wheel', e => { if (!S) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });
let zt = 0;
function glide(f) { // smooth zoom step about the screen centre
  if (!S) return; cancelAnimationFrame(zt);
  const [cx, cy] = mid(), z0 = S.z, z1 = Math.max(MINZ, Math.min(MAXZ, z0 * f)), t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 180), e = 1 - (1 - k) ** 3; zoomAt(z0 * (z1 / z0) ** e / S.z, cx, cy, k === 1); if (k < 1) zt = requestAnimationFrame(step); };
  zt = requestAnimationFrame(step);
}
function zoomBtn(btn, f) {
  let t = 0, run = false;
  const stop = () => { clearTimeout(t); t = 0; if (run) { run = false; view(true); } };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); stop();
    t = setTimeout(() => { if (!S) return; run = true; cancelAnimationFrame(zt); (function tick() { if (!run) return; zoomAt(f ** .1, ...mid(), false); requestAnimationFrame(tick); })(); }, 350);
  });
  btn.addEventListener('pointerup', () => { const tap = t && !run; stop(); if (tap) glide(f); });
  ['pointercancel', 'pointerleave'].forEach(n => btn.addEventListener(n, stop));
}
zoomBtn($('#zi'), 1.5); zoomBtn($('#zo'), 1 / 1.5);

/* tap a card (when not in comment mode) to expand / collapse it locally */
let tp = null;
vp.addEventListener('pointerdown', e => { tp = e.isPrimary ? { x: e.clientX, y: e.clientY, t: Date.now(), el: e.target.closest('.card') } : null; }, true);
vp.addEventListener('pointerup', e => {
  const s = tp; tp = null;
  if (!s || !s.el || (C && C.mode()) || Date.now() - s.t > 300 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) return;
  const c = D(s.el.dataset.id); if (c && c.type !== 'sketch') { c.open = !c.open; build(c); links(); }
}, true);

/* ---- load + boot ---- */
async function open(id) {
  const row = await db.loadStory(id);
  if (!row) { msg('This story is private or doesn’t exist'); return; }
  cur = id; meta = row; S = row.data && row.data.cards ? row.data : { bg: 'grid', cards: [], links: [] };
  S.links = S.links || []; if (!T[S.bg]) S.bg = 'grid';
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
