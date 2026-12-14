import { nz, T, PAL, DEF, MS, UP, DN, mk, ink, uid } from './consts.js';
import * as db from './supa.js';
import { showAuth } from './auth.js';
import { initComments } from './comments.js';
import { exportStory, readImport, pickFile } from './io.js';

const $ = s => document.querySelector(s), vp = $('#vp'), world = $('#world'), stat = $('#stat'), cm = $('#cm'), nm = $('#name');
let C, me = null, RO = false, stories = [], cur = null, meta = null, S = null, zTop = 1, tm = 0, pt = 0, saving = false, lastErr = '', pk,
  ed = null, els = {}, tmp = null, rmoved = false, bgS = [], hist = [], redoH = [], lastJ = '', lastKey = null, lastT = 0;
const D = id => S.cards.find(c => c.id === id);
const blank = () => ({ bg: 'grid', px: 60, py: 40, z: 1, cards: [], links: [] });
const msg = t => { $('#msg').textContent = t; };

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
function save(k) { if (RO) return; pk = k; clearTimeout(tm); tm = setTimeout(flush, 350); st(); }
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
function fillSel() { const s = $('#stories'); s.innerHTML = ''; stories.forEach(o => { const p = mk('option', 0, o.name || 'Untitled'); p.value = o.id; s.appendChild(p); }); s.value = cur; }
async function mkStory() { const r = await db.createStory('Untitled story', blank()); stories.unshift({ id: r.id, name: r.name }); await openStory(r.id); }
async function openStory(id) {
  const row = await db.loadStory(id);
  if (!row) { msg('This story is private or doesn’t exist'); return false; }
  cur = id; ed = null; meta = { id, name: row.name, is_public: row.is_public, owner: row.owner };
  S = row.data && row.data.cards ? row.data : blank();
  if (!T[S.bg]) S.bg = 'grid';
  S.links = S.links || []; S.px = S.px ?? 60; S.py = S.py ?? 40; S.z = S.z || 1;
  zTop = S.cards.reduce((m, c) => Math.max(m, c.z || 1), 1);
  resetHist(); nm.value = meta.name; $('#theme').value = S.bg; msg(''); bg(); render();
  if (!RO && me && S.by !== db.username(me)) { S.by = db.username(me); save(); } // lets the invite popup say who shared it
  if (!RO) { fillSel(); try { localStorage.setItem('sb:last:' + me.id, id); } catch (e) { /* ignore */ } }
  if (C) C.reload();
  return true;
}
function bg() {
  const t = T[S.bg]; vp.style.backgroundColor = t[2];
  if (t[1] === 'g') { const a = t[3], b = t[4]; vp.style.backgroundImage = `linear-gradient(${a} 1px,transparent 1px),linear-gradient(90deg,${a} 1px,transparent 1px),linear-gradient(${b} 1px,transparent 1px),linear-gradient(90deg,${b} 1px,transparent 1px)`; bgS = [32, 32, 160, 160]; }
  else { vp.style.backgroundImage = t[3].map(nz).join(','); bgS = t[3].map(a => a[6]); }
  view();
}
function view() { const z = S.z; world.style.transform = `translate(${S.px}px,${S.py}px) scale(${z})`; vp.style.backgroundPosition = `${S.px}px ${S.py}px`; vp.style.backgroundSize = bgS.map(s => `${s * z}px ${s * z}px`).join(','); $('#zp').textContent = Math.round(z * 100) + '%'; }
function zoomAt(f, cx, cy) { const R = vp.getBoundingClientRect(), mx = cx - R.left, my = cy - R.top, n = Math.max(.25, Math.min(3, S.z * f)), k = n / S.z; S.px = mx - (mx - S.px) * k; S.py = my - (my - S.py) * k; S.z = n; view(); save(); }
const vc = () => { const R = vp.getBoundingClientRect(); return [R.left + R.width / 2, R.top + R.height / 2]; };
const wpt = m => { const R = vp.getBoundingClientRect(); return [(m.clientX - R.left - S.px) / S.z, (m.clientY - R.top - S.py) / S.z]; };

/* ---------- cards ---------- */
function render() { world.innerHTML = '<svg id="lk"></svg>'; els = {}; S.cards.forEach(addEl); view(); links(); }
function paint(el, c) { const col = c.color || DEF[c.type]; el.style.setProperty('--c', col); el.style.setProperty('--ci', ink(col)); if (c.type === 'mark') el.style.setProperty('--m', MS[c.size || 2] + 'px'); }
function addEl(c) {
  const el = mk('div', c.type === 'mark' ? 'mark' : 'card ' + c.type); el.dataset.id = c.id;
  el.style.cssText = `left:${c.x}px;top:${c.y}px;z-index:${c.z || 1}`; els[c.id] = el; build(el, c); world.appendChild(el);
  el.addEventListener('pointerdown', () => { c.z = ++zTop; el.style.zIndex = c.z; });
  el.addEventListener('dblclick', e => { if (!RO && !e.target.closest('input,textarea,canvas,button,.dot')) setEd(c.id); });
  return el;
}
function morph(c, fn) {
  const el = els[c.id]; if (c.type === 'mark') { fn(); return links(); }
  const w0 = el.offsetWidth, h0 = el.offsetHeight; el.style.transition = 'none'; el.style.width = el.style.height = ''; fn();
  const w1 = el.offsetWidth, h1 = el.offsetHeight;
  if (w0 === w1 && h0 === h1) { el.style.transition = ''; return links(); }
  el.style.width = w0 + 'px'; el.style.height = h0 + 'px'; void el.offsetWidth; el.classList.add('anim');
  el.style.transition = 'width .28s cubic-bezier(.2,0,0,1),height .28s cubic-bezier(.2,0,0,1)'; el.style.width = w1 + 'px'; el.style.height = h1 + 'px';
  clearTimeout(el._t); el._t = setTimeout(() => { el.style.transition = el.style.width = el.style.height = ''; el.classList.remove('anim'); links(); }, 320);
  const t0 = performance.now(); (function f() { links(); if (performance.now() - t0 < 330) requestAnimationFrame(f); })();
}
function setEd(id) {
  if (ed === id) return; const o = ed; ed = id;
  if (o && D(o)) morph(D(o), () => build(els[o], D(o)));
  if (id) { const c = D(id); morph(c, () => { if (c.type === 'scene' || c.type === 'song') c.open = true; build(els[id], c); }); save(); const i = els[id].querySelector('textarea,input'); if (i) { i.focus(); if (c.type === 'mark') i.select(); } }
}
function toggleOpen(c) { morph(c, () => { c.open = !c.open; if (!c.open && ed === c.id) ed = null; build(els[c.id], c); }); save(); }
function build(el, c) {
  paint(el, c); const E = ed === c.id; el.classList.toggle('editing', E); if (c.type === 'mark') return buildMark(el, c, E);
  el.innerHTML = ''; const sk = c.type === 'sketch', open = c.open || sk; el.classList.toggle('open', !!c.open && !sk);
  const hd = mk('div', 'hd'), bd = mk('div', 'bd'), pic = () => E ? drawer(c) : still(c); let t;
  if (E) { t = mk('input', 'tt'); t.value = c.title; t.oninput = () => { c.title = t.value; save('t' + c.id); }; } else t = mk('div', 'tt', c.title || '\u00a0');
  hd.appendChild(t);
  if (sk) bd.appendChild(pic());
  else if (!open) { if (c.text || c.meta) bd.appendChild(mk('div', 'pv', (c.text || c.meta).split('\n')[0])); if (c.sketch && c.img) { const im = mk('img', 'th'); im.src = c.img; im.alt = ''; bd.appendChild(im); } }
  else {
    if (c.type === 'song') { if (E) { const m = mk('input', 'meta'); m.value = c.meta || ''; m.placeholder = 'Artist, key, tempo'; m.oninput = () => { c.meta = m.value; save('m' + c.id); }; bd.appendChild(m); } else if (c.meta) bd.appendChild(mk('div', 'nt meta', c.meta)); }
    if (E) { const ta = mk('textarea'); ta.rows = 5; ta.value = c.text || ''; ta.placeholder = 'Notes'; ta.oninput = () => { c.text = ta.value; save('n' + c.id); }; bd.appendChild(ta); } else if (c.text) bd.appendChild(mk('div', 'nt', c.text));
    if (c.sketch) bd.appendChild(pic());
  }
  el.append(hd, bd);
  if (!sk) { const ex = mk('button', 'ex'); ex.innerHTML = c.open ? UP : DN; ex.setAttribute('aria-label', c.open ? 'Collapse' : 'Expand'); ex.onclick = () => toggleOpen(c); el.appendChild(ex); }
  drag(el, c);
}
function buildMark(el, c, E) {
  el.innerHTML = ''; const dt = () => { const d = mk('span', 'dot'); d.onpointerdown = e => conn(e, c); return d; }; let t;
  if (E) { t = mk('input'); t.value = c.text; const f = () => { t.style.width = Math.max(4, c.text.length + 2) + 'ch'; }; f(); t.oninput = () => { c.text = t.value; f(); links(); save('t' + c.id); }; } else t = mk('span', 'mt', c.text || '\u00a0');
  el.append(dt(), t, dt()); drag(el, c);
}
function still(c) { const w = mk('div', 'dr'); if (c.img) { const i = mk('img', 'still'); i.src = c.img; i.alt = ''; w.appendChild(i); } else w.appendChild(mk('div', 'still')); return w; }
function drag(el, c) {
  el.onpointerdown = e => {
    if (RO || e.button === 1 || e.target.closest('input,textarea,canvas,button,.dot')) return;
    el.setPointerCapture(e.pointerId); el.classList.add('drag');
    const G = (c.type === 'mark' && e.altKey ? [...grp(c.id)] : [c.id]).map(id => { const m = D(id); return [m, m.x, m.y]; }); let mv = false;
    el.onpointermove = m => {
      const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY; if (Math.abs(dx) + Math.abs(dy) > 0) mv = true;
      if (e.button === 2 && !rmoved && Math.hypot(dx, dy) > 4) { rmoved = true; hide(); }
      G.forEach(([k, x, y]) => { k.x = Math.round(x + dx / S.z); k.y = Math.round(y + dy / S.z); const q = els[k.id]; q.style.left = k.x + 'px'; q.style.top = k.y + 'px'; }); links();
    };
    el.onpointerup = el.onpointercancel = () => { el.classList.remove('drag'); el.onpointermove = el.onpointerup = el.onpointercancel = null; if (mv) save(); };
  };
}

/* ---------- marks + links ---------- */
function cen(id) { const c = D(id), e = els[id]; return [c.x + e.offsetWidth / 2, c.y + e.offsetHeight / 2]; }
function links() {
  const sv = $('#lk'); if (!sv) return; let h = '';
  const p = (a, b, i) => { const dx = (b[0] - a[0]) / 2, d = `M${a} C${a[0] + dx},${a[1]} ${b[0] - dx},${b[1]} ${b}`; return `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>` + (i >= 0 ? `<path class="hit" data-i="${i}" d="${d}" fill="none" stroke="transparent" stroke-width="18"/>` : ''); };
  S.links.forEach(([a, b], i) => { if (D(a) && D(b) && els[a] && els[b]) h += p(cen(a), cen(b), i); });
  if (tmp) h += p([tmp[0], tmp[1]], [tmp[2], tmp[3]], -1) + `<circle cx="${tmp[2]}" cy="${tmp[3]}" r="7" fill="#000" stroke="#fff" stroke-width="2"/>`;
  sv.innerHTML = h; document.dispatchEvent(new Event('sb:moved'));
}
function grp(id) { const s = new Set([id]), q = [id]; while (q.length) { const a = q.pop(); S.links.forEach(([x, y]) => { const o = x === a ? y : y === a ? x : null; if (o && !s.has(o)) { s.add(o); q.push(o); } }); } return s; }
function recolor(c, col) { grp(c.id).forEach(id => { const m = D(id); m.color = col; paint(els[id], m); }); links(); save(); }
const under = m => { const e = document.elementFromPoint(m.clientX, m.clientY); return e && e.closest('.mark'); };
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
    else if (nw && mv) { const [x, y] = wpt(m), n = addCard('mark', x, y, { color: c.color, size: c.size || 2 }, 1), q = els[n.id]; n.x = Math.round(x - q.offsetWidth / 2); n.y = Math.round(y - q.offsetHeight / 2); q.style.left = n.x + 'px'; q.style.top = n.y + 'px'; S.links.push([c.id, n.id]); links(); }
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
function addCard(type, x, y, props, quiet) {
  const n = S.cards.filter(c => c.type === type).length + 1, R = vp.getBoundingClientRect(), j = (S.cards.length % 6) * 22, z = S.z;
  const c = { id: uid(), type, x: Math.round(x != null ? x : (R.width / 2 - S.px) / z - 150 + j - 60), y: Math.round(y != null ? y : (R.height / 2 - S.py) / z - 120 + j - 60), z: ++zTop, color: DEF[type],
    title: { scene: 'Scene ', song: 'Song ', sketch: 'Sketch ', mark: '' }[type] + (type === 'mark' ? '' : n), text: type === 'mark' ? 'Mark' : '', meta: '', open: false, sketch: false, img: null, size: 2 };
  Object.assign(c, props || {}); S.cards.push(c); addEl(c); links(); save(); if (!quiet) setEd(c.id); return c;
}
function delCard(c) { if (ed === c.id) ed = null; S.cards = S.cards.filter(x => x !== c); S.links = S.links.filter(([a, b]) => a !== c.id && b !== c.id); els[c.id].remove(); delete els[c.id]; links(); save(); }
function dup(c) { const n = JSON.parse(JSON.stringify(c)); n.id = uid(); n.x += 30; n.y += 30; n.z = ++zTop; S.cards.push(n); addEl(n); links(); save(); }
function hide() { cm.style.display = 'none'; }
function menu(x, y, items) {
  cm.innerHTML = ''; items.forEach(it => {
    if (it === '-') { cm.appendChild(mk('hr')); return; }
    if (it.colors) { const r = mk('div', 'sw'); PAL.forEach(p => { const b = mk('button', 's' + (p === it.cur ? ' on' : '')); b.style.background = p; b.setAttribute('aria-label', p); b.onclick = () => { it.f(p); hide(); }; r.appendChild(b); }); const ci = mk('input'); ci.type = 'color'; ci.value = it.cur; ci.title = 'Custom'; ci.oninput = () => it.f(ci.value); r.appendChild(ci); cm.appendChild(r); return; }
    if (it.sizes) { const r = mk('div', 'sz'); [['S', 1], ['M', 2], ['L', 3]].forEach(([l, v]) => { const b = mk('button', v === it.cur ? 'on' : '', l); b.onclick = () => { it.f(v); hide(); }; r.appendChild(b); }); cm.appendChild(r); return; }
    const b = mk('button', 'mi' + (it.danger ? ' dg' : ''), it.l); b.onclick = () => { hide(); it.f(); }; cm.appendChild(b);
  });
  cm.style.display = 'block'; cm.style.left = Math.max(4, Math.min(x, innerWidth - cm.offsetWidth - 8)) + 'px'; cm.style.top = Math.max(4, Math.min(y, innerHeight - cm.offsetHeight - 8)) + 'px';
}
function ctx(x, y, t) {
  if (RO || !t.closest || t.closest('.dot')) return;
  const R = vp.getBoundingClientRect(), wx = (x - R.left - S.px) / S.z, wy = (y - R.top - S.py) / S.z, h = t.closest('.hit'), el = t.closest('.card,.mark');
  if (h) { const i = +h.dataset.i; return menu(x, y, [{ l: 'Remove connection', danger: 1, f: () => { S.links.splice(i, 1); links(); save(); } }]); }
  if (el) {
    const c = D(el.dataset.id), E = ed === c.id, eb = { l: E ? 'Done' : 'Edit', f: () => setEd(E ? null : c.id) };
    if (c.type === 'mark') return menu(x, y, [eb, { colors: 1, cur: c.color, f: col => recolor(c, col) }, { sizes: 1, cur: c.size || 2, f: v => { c.size = v; paint(els[c.id], c); links(); save(); } }, '-',
      { l: 'Disconnect', f: () => { S.links = S.links.filter(([a, b]) => a !== c.id && b !== c.id); links(); save(); } }, { l: 'Duplicate', f: () => dup(c) }, { l: 'Delete', danger: 1, f: () => delCard(c) }]);
    const it = [eb];
    if (c.type !== 'sketch') {
      it.push({ l: c.open ? 'Collapse' : 'Expand', f: () => toggleOpen(c) });
      it.push({ l: c.sketch ? 'Remove sketch' : 'Add sketch', f: () => { if (c.sketch) { c.sketch = false; c.img = null; morph(c, () => build(els[c.id], c)); } else { c.sketch = true; c.open = true; if (ed === c.id) morph(c, () => build(els[c.id], c)); else setEd(c.id); } save(); } });
    }
    it.push({ colors: 1, cur: c.color || DEF[c.type], f: col => { c.color = col; build(els[c.id], c); save(); } }, '-', { l: 'Duplicate', f: () => dup(c) }, { l: 'Bring to front', f: () => { c.z = ++zTop; els[c.id].style.zIndex = c.z; save(); } }, { l: 'Delete', danger: 1, f: () => delCard(c) });
    return menu(x, y, it);
  }
  menu(x, y, [{ l: 'Add scene', f: () => addCard('scene', wx, wy) }, { l: 'Add song', f: () => addCard('song', wx, wy) }, { l: 'Add sketch', f: () => addCard('sketch', wx, wy) }, { l: 'Add mark', f: () => addCard('mark', wx, wy) }, '-', { l: 'Undo', f: undo }, { l: 'Redo', f: redo }]);
}

/* ---------- input wiring ---------- */
vp.oncontextmenu = e => { e.preventDefault(); if (rmoved) { rmoved = false; return; } ctx(e.clientX, e.clientY, e.target); };
let lp, lx0, ly0;
vp.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; lx0 = e.clientX; ly0 = e.clientY; const t = e.target; lp = setTimeout(() => ctx(lx0, ly0, t), 600); }, true);
['pointerup', 'pointercancel'].forEach(n => vp.addEventListener(n, () => clearTimeout(lp), true));
vp.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - lx0, e.clientY - ly0) > 8) clearTimeout(lp); }, true);
document.addEventListener('pointerdown', e => {
  rmoved = false; const inCm = e.target.closest('#cm'); if (!inCm) hide(); flush();
  if (!e.target.closest('#sh,#shr')) $('#sh').hidden = true;
  if (ed && !inCm && !e.target.closest('[data-id="' + ed + '"]')) setEd(null);
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { hide(); if (S) setEd(null); }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key) && !e.target.closest('input,textarea')) { e.preventDefault(); (e.key.toLowerCase() === 'y' || e.shiftKey) ? redo() : undo(); }
});
document.addEventListener('selectstart', e => { const n = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (!n || !n.closest('input:not([readonly]),textarea,#cl,#lnk')) e.preventDefault(); });
document.addEventListener('dragstart', e => e.preventDefault());
vp.onpointerdown = e => {
  if (!S || e.target !== vp || e.button === 1) return; vp.setPointerCapture(e.pointerId); vp.classList.add('pan'); const sx = e.clientX - S.px, sy = e.clientY - S.py;
  vp.onpointermove = m => { if (e.button === 2 && !rmoved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > 4) { rmoved = true; hide(); } S.px = Math.round(m.clientX - sx); S.py = Math.round(m.clientY - sy); view(); };
  vp.onpointerup = () => { vp.classList.remove('pan'); vp.onpointermove = vp.onpointerup = null; save(); };
};
vp.addEventListener('wheel', e => { if (!S || (e.target.closest('textarea') && !e.ctrlKey)) return; e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });
let pd = 0; const td = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
vp.addEventListener('touchstart', e => { if (e.touches.length === 2) pd = td(e); }, { passive: true });
vp.addEventListener('touchmove', e => { if (S && e.touches.length === 2 && pd) { e.preventDefault(); const d = td(e); zoomAt(d / pd, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2); pd = d; } }, { passive: false });
vp.addEventListener('touchend', () => { pd = 0; });

document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addCard(b.dataset.add));
Object.entries(T).forEach(([k, v]) => { const o = mk('option', 0, v[0]); o.value = k; $('#theme').appendChild(o); });
$('#theme').onchange = e => { S.bg = e.target.value; bg(); save(); };
$('#un').onclick = undo; $('#re').onclick = redo;
$('#zi').onclick = () => zoomAt(1.25, ...vc()); $('#zo').onclick = () => zoomAt(.8, ...vc()); $('#zp').onclick = () => zoomAt(1 / S.z, ...vc());
$('#stories').onchange = async e => { await pushNow(); await openStory(e.target.value); };
nm.ondblclick = () => { if (RO) return; nm.readOnly = false; nm.focus(); nm.select(); };
nm.onblur = () => { nm.readOnly = true; }; nm.onkeydown = e => { if (e.key === 'Enter') nm.blur(); };
nm.oninput = () => { meta.name = nm.value; const o = stories.find(x => x.id === cur); if (o) o.name = nm.value; fillSel(); save(); };
$('#new').onclick = async () => { await pushNow(); await mkStory(); };
sure($('#delS'), async () => {
  clearTimeout(tm); tm = 0; clearTimeout(pt); pt = 0;
  try { await db.deleteStory(cur); } catch (e) { lastErr = db.nice(e); return st(); }
  stories = stories.filter(o => o.id !== cur);
  if (!stories.length) await mkStory(); else await openStory(stories[0].id);
});

/* export + import */
$('#exp').onclick = () => exportStory(meta.name, S);
$('#imp').onclick = async () => {
  try {
    const t = await pickFile(); if (!t) return; const list = readImport(t); await pushNow(); let first;
    for (const s of list) { const r = await db.createStory(s.name, s.data); stories.unshift({ id: r.id, name: r.name }); first = first || r.id; }
    await openStory(first);
  } catch (e) { alert(e.message || db.nice(e)); }
};

/* share + account */
const link = () => `${location.origin}${location.pathname}?v=${cur}`;
$('#shr').onclick = () => { const p = $('#sh'); p.hidden = !p.hidden; $('#pub').checked = !!meta.is_public; $('#lnk').value = link(); };
$('#pub').onchange = async e => {
  const v = e.target.checked;
  try { await db.setPublic(cur, v); meta.is_public = v; } catch (x) { e.target.checked = !v; lastErr = db.nice(x); st(); }
};
$('#cpy').onclick = async () => { try { await navigator.clipboard.writeText($('#lnk').value); $('#cpy').textContent = 'Copied'; setTimeout(() => { $('#cpy').textContent = 'Copy'; }, 1500); } catch (e) { $('#lnk').select(); } };
$('#lo').onclick = async () => { await pushNow(); await db.signOut(); location.reload(); };
$('#li').onclick = () => showAuth(() => location.reload(), true);

/* ---------- boot ---------- */
async function boot() {
  if (!db.configured) { msg('Add your Supabase URL and anon key to js/config.js'); return; }
  const vid = new URLSearchParams(location.search).get('v');
  try { me = await db.getUser(); } catch (e) { me = null; }
  RO = !!vid; document.body.classList.toggle('ro', RO);
  $('#who').textContent = me ? db.username(me) : '';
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
