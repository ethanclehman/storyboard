import { nz, T, DEF, MS, mk, ink } from './consts.js';
import * as db from './supa.js';
import { showAuth } from './auth.js';
import { initComments } from './comments.js';
import { exportStory } from './io.js';

/* Touch-first board: pinch + two-finger pan, one-finger pan, tap an object or empty spot to comment. */
const $ = s => document.querySelector(s), vp = $('#vp'), world = $('#world'), MINZ = .1, MAXZ = 4;
let me = null, meta = null, cur = null, S = null, C = null, els = {}, bgS = [], raf = 0, grid = true;
const D = id => S.cards.find(c => c.id === id), msg = t => { $('#msg').textContent = t; };

// full=false while fingers are down: skip resizing textured backgrounds (re-rendering them is what makes pinching stutter)
function view(full = true) {
  const z = S.z; world.style.transform = `translate3d(${S.px}px,${S.py}px,0) scale(${z})`; world.style.setProperty('--inv', 1 / z); // keeps comment notes a constant, readable size
  vp.style.backgroundPosition = `${S.px}px ${S.py}px`;
  if (full || grid) vp.style.backgroundSize = bgS.map(s => `${s * z}px ${s * z}px`).join(',');
}
const sched = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; view(false); }); };
function bg() {
  const t = T[S.bg]; vp.style.backgroundColor = t[2]; grid = t[1] === 'g';
  if (t[1] === 'g') { const a = t[3], b = t[4]; vp.style.backgroundImage = `linear-gradient(${a} 1px,transparent 1px),linear-gradient(90deg,${a} 1px,transparent 1px),linear-gradient(${b} 1px,transparent 1px),linear-gradient(90deg,${b} 1px,transparent 1px)`; bgS = [32, 32, 160, 160]; }
  else { vp.style.backgroundImage = t[3].map(nz).join(','); bgS = t[3].map(a => a[6]); }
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

/* ---- gestures: every pointer is tracked; the board point under the finger centre stays under it ---- */
const P = new Map(); let g = null;
const pts = () => [...P.values()];
const ctr = () => { const a = pts(); return [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length]; };
const dist = () => { const a = pts(); return a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 1; };
const base = () => { g = { c: ctr(), d: dist(), px: S.px, py: S.py, z: S.z, m: false }; };
vp.addEventListener('pointerdown', e => {
  if (!S || (!P.size && e.target.closest('.cnote,#cc'))) return; // a lone press on a note belongs to the note
  if (e.isPrimary) P.clear(); // a new first finger means anything still in the map is stale
  try { vp.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
  P.set(e.pointerId, [e.clientX, e.clientY]); base();
});
vp.addEventListener('pointermove', e => {
  if (!P.has(e.pointerId)) return; P.set(e.pointerId, [e.clientX, e.clientY]);
  const [cx, cy] = ctr();
  if (P.size === 1 && !g.m) { if (Math.hypot(cx - g.c[0], cy - g.c[1]) < 6) return; g.m = true; } // small jitter stays a tap
  const R = vp.getBoundingClientRect(), z = Math.max(MINZ, Math.min(MAXZ, g.z * (P.size > 1 ? dist() / g.d : 1))),
    wx = (g.c[0] - R.left - g.px) / g.z, wy = (g.c[1] - R.top - g.py) / g.z;
  S.z = z; S.px = cx - R.left - wx * z; S.py = cy - R.top - wy * z; sched();
});
const up = e => { if (!P.delete(e.pointerId)) return; if (P.size) base(); else view(true); };
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => vp.addEventListener(n, up));
// Safari sometimes never sends pointerup; when the OS reports no fingers down, drop stale pointers
['touchend', 'touchcancel'].forEach(n => vp.addEventListener(n, e => { if (!e.touches.length && P.size) { P.clear(); view(true); } }, { passive: true }));
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault()));

function zoomAt(f, cx, cy) {
  const R = vp.getBoundingClientRect(), mx = cx - R.left, my = cy - R.top, n = Math.max(MINZ, Math.min(MAXZ, S.z * f)), k = n / S.z;
  S.px = mx - (mx - S.px) * k; S.py = my - (my - S.py) * k; S.z = n; view();
}
const mid = () => { const R = vp.getBoundingClientRect(); return [R.left + R.width / 2, R.top + R.height / 2]; };
vp.addEventListener('wheel', e => { if (!S) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });
$('#zi').onclick = () => zoomAt(1.4, ...mid()); $('#zo').onclick = () => zoomAt(1 / 1.4, ...mid()); $('#zf').onclick = () => S && fit();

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
