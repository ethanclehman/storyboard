import { listComments, addComment, deleteComment, nice } from './supa.js';
import { mk } from './consts.js';

const $ = s => document.querySelector(s), touch = matchMedia('(pointer:coarse)').matches;

/* ctx: { sid, me, owner, isPublic, invited, vp, world, view() -> {px,py,z}, pos(cardId) -> [x,y] | null }
   Comments are yellow notes living inside the world layer, so they pan/zoom with the board.
   A note anchored to a card/marker stores an offset from it and follows it when it moves. */
export function initComments(ctx) {
  const { vp, world } = ctx, cp = $('#cp'), cl = $('#cl'), note = $('#cnote'), cn = $('#cn'), cb = $('#cb'), mb = $('#cmode'), layer = mk('div', 'cnl');
  let rows = [], mode = false, openId = null, first = true, sheet = null, lastSid = null;
  try { cn.value = localStorage.getItem('sb:guest') || ''; } catch (e) { /* ignore */ }
  const mine = r => { const me = ctx.me(); return !!me && (r.user_id === me.id || ctx.owner()); };
  const verb = touch ? 'Tap' : 'Click';

  function setMode(v) {
    mode = v; document.body.classList.toggle('cmode', v);
    if (mb) { mb.classList.toggle('pri', v); mb.textContent = v ? verb + ' to comment ✓' : '💬 Comment'; }
    if (!v) closeSheet();
  }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }

  function place() {
    if (!layer.isConnected) world.appendChild(layer);
    layer.querySelectorAll('.cnote').forEach(el => {
      const r = rows.find(x => x.id === el.dataset.id); if (!r) return;
      let bx = 0, by = 0;
      if (r.card) { const p = ctx.pos(r.card); if (!p) { el.hidden = true; return; } [bx, by] = p; }
      el.hidden = false; el.style.left = bx + r.ax + 'px'; el.style.top = by + r.ay + 'px';
    });
  }
  document.addEventListener('sb:moved', place);

  function draw() {
    cl.innerHTML = ''; layer.innerHTML = '';
    $('#cbtn').textContent = 'Comments' + (rows.length ? ' (' + rows.length + ')' : '');
    if (!rows.length) cl.appendChild(mk('div', 'cempty', 'No comments yet'));
    rows.forEach(r => {
      const when = new Date(r.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
      const del = () => mk('button', 'cdel', '✕'), kill = async () => { try { await deleteComment(r.id); reload(); } catch (e) { note.textContent = nice(e); } };
      const d = mk('div', 'c1'), h = mk('div', 'ch');
      h.append(mk('b', 0, r.author_name), mk('span', 'ct', when));
      if (mine(r)) { const x = del(); x.setAttribute('aria-label', 'Delete comment'); x.onclick = kill; h.appendChild(x); }
      d.append(h, mk('div', 'cbody', r.body)); cl.appendChild(d);
      if (r.ax == null) return;
      const open = openId === r.id, n = mk('div', 'cnote' + (open ? ' open' : '')); n.dataset.id = r.id;
      n.append(mk('b', 0, r.author_name), mk('div', 'cb', r.body));
      if (open) { n.appendChild(mk('div', 'ct', when)); if (mine(r)) { const x = mk('button', 'cdel', 'Delete'); x.onclick = kill; n.appendChild(x); } }
      n.onclick = e => { if (e.target.closest('button')) return; openId = open ? null : r.id; draw(); };
      layer.appendChild(n);
    });
    place();
  }

  async function reload() {
    const sid = ctx.sid(); if (!sid) return;
    if (sid !== lastSid) { lastSid = sid; rows = []; openId = null; draw(); }
    try { rows = await listComments(sid); note.textContent = ''; draw(); } catch (e) { note.textContent = nice(e); }
    if (first) { first = false; if (ctx.invited()) { setMode(true); invite(); } }
  }

  /* “You’ve been invited to comment” popup, once per story per device */
  function invite() {
    const k = 'sb:inv:' + ctx.sid();
    try { if (localStorage.getItem(k)) return; } catch (e) { /* ignore */ }
    const o = mk('div'), b = mk('div', 'ib'), ol = mk('ol'), go = mk('button', 'pri', 'Start commenting'); o.id = 'inv';
    (touch
      ? ['Drag to move around, pinch with two fingers to zoom.', 'Tap a scene, song, sketch or marker — or any empty spot on the board.', 'Type your note and press Post. It appears as a small yellow note right where you tapped.', 'Tap a yellow note to read it in full. “Comments” lists them all.']
      : ['Drag to move around, scroll to zoom.', 'Click a scene, song, sketch or marker — or any empty spot on the board.', 'Type your note and press Post. It appears as a small yellow note right where you clicked.', 'Click a yellow note to read it in full. “Comments” lists them all.']
    ).forEach(t => ol.appendChild(mk('li', 0, t)));
    b.append(mk('h2', 0, 'You’ve been invited to comment'), mk('p', 0, 'This storyboard was shared with you. Look around and leave feedback — no account needed.'), ol, go);
    go.onclick = () => { try { localStorage.setItem(k, '1'); } catch (e) { /* ignore */ } o.remove(); };
    o.appendChild(b); document.body.appendChild(o);
  }

  /* tap / click to comment on an object or the board */
  let t0 = null;
  vp.addEventListener('pointerdown', e => { t0 = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: Date.now(), tg: e.target } : null; }, true);
  vp.addEventListener('pointerup', e => {
    const s = t0; t0 = null;
    if (!mode || !s || !e.isPrimary || Date.now() - s.t > 600 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) return;
    if (s.tg.closest('.cnote,#cc,button,input,textarea,canvas,.dot')) return;
    compose(e.clientX, e.clientY, s.tg);
  }, true);

  function compose(cx, cy, tg) {
    closeSheet();
    const me = ctx.me(), R = vp.getBoundingClientRect(), v = ctx.view(), wx = (cx - R.left - v.px) / v.z, wy = (cy - R.top - v.py) / v.z;
    const el = tg.closest('.card,.mark'), id = el && el.dataset.id, p = id && ctx.pos(id);
    const a = p ? { card: id, ax: Math.round(wx - p[0]), ay: Math.round(wy - p[1]) } : { card: null, ax: Math.round(wx), ay: Math.round(wy) };
    const s = sheet = mk('form'), nm = mk('input'), ta = mk('textarea'), row = mk('div', 'row'), x = mk('button', 0, 'Cancel'), ok = mk('button', 'pri', 'Post'), er = mk('div', 'cerr');
    s.id = 'cc'; x.type = 'button'; ok.type = 'submit';
    s.appendChild(mk('div', 'cct', p ? 'Comment on this ' + (el.classList.contains('mark') ? 'marker' : el.classList[1]) : 'Comment on the board'));
    if (!me) { nm.placeholder = 'Your name'; nm.maxLength = 30; nm.value = cn.value; nm.setAttribute('autocomplete', 'nickname'); s.appendChild(nm); }
    ta.placeholder = 'Add a comment'; ta.rows = 3; ta.maxLength = 1000; row.append(x, ok); s.append(ta, er, row);
    s.style.left = Math.max(8, Math.min(cx + 10, innerWidth - 316)) + 'px'; s.style.top = Math.max(8, Math.min(cy + 10, innerHeight - 220)) + 'px';
    x.onclick = closeSheet;
    s.onsubmit = async e => {
      e.preventDefault();
      const body = ta.value.trim(), name = me ? (me.user_metadata && me.user_metadata.username) || 'user' : nm.value.trim();
      if (!body) return;
      if (!name) { er.textContent = 'Enter a name'; nm.focus(); return; }
      if (!me) { cn.value = name; try { localStorage.setItem('sb:guest', name); } catch (z) { /* ignore */ } }
      ok.disabled = true;
      try { await addComment(ctx.sid(), name, body, a); closeSheet(); await reload(); } catch (z) { er.textContent = nice(z); ok.disabled = false; }
    };
    document.body.appendChild(s); (me ? ta : nm).focus();
  }

  /* list panel (also posts a note at the middle of the current view) */
  function setOpen(v) {
    cp.hidden = !v; if (!v) return;
    cn.hidden = !!ctx.me();
    note.textContent = ctx.owner() && !ctx.isPublic() ? 'Turn on sharing to let others comment' : '';
    reload();
  }
  $('#cbtn').onclick = () => setOpen(cp.hidden);
  $('#cx').onclick = () => setOpen(false);
  if (mb) mb.onclick = () => setMode(!mode);
  setInterval(() => { if (!document.hidden) reload(); }, 30000);

  $('#cf').onsubmit = async e => {
    e.preventDefault();
    const body = cb.value.trim(); if (!body) return;
    const me = ctx.me(), name = me ? (me.user_metadata && me.user_metadata.username) || 'user' : cn.value.trim();
    if (!name) { note.textContent = 'Enter a name'; cn.focus(); return; }
    if (!me) { try { localStorage.setItem('sb:guest', name); } catch (x) { /* ignore */ } }
    const R = vp.getBoundingClientRect(), v = ctx.view();
    const a = { card: null, ax: Math.round((R.width / 2 - v.px) / v.z - 66), ay: Math.round((R.height / 2 - v.py) / v.z - 30) };
    try { await addComment(ctx.sid(), name, body, a); cb.value = ''; note.textContent = ''; reload(); }
    catch (err) { note.textContent = nice(err); }
  };
  return { reload, mode: () => mode, setMode };
}
