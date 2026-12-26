import { listComments, addComment, deleteComment, ownerName, nice } from './supa.js';
import { mk } from './consts.js?v=25';

const $ = s => document.querySelector(s), touch = matchMedia('(pointer:coarse)').matches;

/* ctx: { sid, me, owner, isPublic, invited, vp, world, view() -> {px,py,z}, pos(cardId) -> [x,y] | null }
   Comments are yellow notes living inside the world layer, so they pan/zoom with the board.
   A note anchored to a card/marker stores an offset from it and follows it when it moves. */
export function initComments(ctx) {
  const { vp, world } = ctx, cp = $('#cp'), cl = $('#cl'), note = $('#cnote'), cn = $('#cn'), cb = $('#cb'), mb = $('#cmode'), layer = mk('div', 'cnl');
  let rows = [], mode = false, openId = null, first = true, sheet = null, lastSid = null, sig = '';
  const KIND = { chars: 'character chart', toc: 'table of contents' }, label = el => el.classList.contains('marker') ? 'marker' : (KIND[el.classList[1]] || el.classList[1]);
  try { cn.value = localStorage.getItem('sb:guest') || ''; } catch (e) { /* ignore */ }
  const mine = r => { const me = ctx.me(); return !!me && (r.user_id === me.id || ctx.owner()); };
  const verb = touch ? 'Tap' : 'Click';
  // Touch viewers use press-and-hold; mouse users (and touch owners in the editor) keep click-to-comment.
  const useHold = () => touch && !!(ctx.hold ?? ctx.invited());
  let popEl = null, hm = null, hmT = 0, vvOff = null, sw = null;

  function setMode(v) {
    mode = v; document.body.classList.toggle('cmode', v);
    if (mb) { mb.classList.toggle('pri', v); mb.textContent = v ? verb + ' to comment ✓' : '💬 Comment'; }
    if (!v) closeSheet();
  }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } unpop(); if (vvOff) { vvOff(); vvOff = null; } }

  /* A note on a card sits beside it, joined to the spot you commented on by a thin line. Notes on the same side stack so they never overlap. */
  function place() {
    if (!layer.isConnected) world.appendChild(layer);
    const svg = layer.querySelector('.cln'), G = {}, out = [], GAP = 26;
    layer.querySelectorAll('.cnote').forEach(el => {
      const r = rows.find(x => x.id === el.dataset.id); if (!r) return;
      if (!r.card) { el.hidden = false; el.style.left = r.ax + 'px'; el.style.top = r.ay + 'px'; return; }
      const p = ctx.pos(r.card), ce = world.querySelector('[data-id="' + CSS.escape(r.card) + '"]');
      if (!p || !ce) { el.hidden = true; return; }
      el.hidden = false; const w = ce.offsetWidth, side = r.ax > w / 2 ? 1 : -1;
      (G[r.card + side] = G[r.card + side] || []).push({ el, r, p, w, side });
    });
    Object.values(G).forEach(L => {
      L.sort((a, b) => a.r.ay - b.r.ay); let bottom = -1e9;
      L.forEach(({ el, r, p, w, side }) => {
        const nw = el.offsetWidth, nh = el.offsetHeight, ax = p[0] + r.ax, ay = p[1] + r.ay;
        const x = side > 0 ? p[0] + w + GAP : p[0] - GAP - nw, y = Math.max(ay - 12, bottom + 6);
        el.style.left = x + 'px'; el.style.top = y + 'px'; bottom = y + nh;
        out.push(`<line x1="${ax}" y1="${ay}" x2="${side > 0 ? x : x + nw}" y2="${y + Math.min(14, nh / 2)}"/><circle cx="${ax}" cy="${ay}" r="2.5"/>`);
      });
    });
    if (svg) svg.innerHTML = out.join('');
  }
  document.addEventListener('sb:moved', place);

  function draw() {
    cl.innerHTML = ''; layer.innerHTML = '<svg class="cln"></svg>';
    $('#cbtn').textContent = 'Comments' + (rows.length ? ' (' + rows.length + ')' : '');
    if (!rows.length) cl.appendChild(mk('div', 'cempty', 'No comments yet'));
    const kids = id => rows.filter(r => r.parent === id), when = r => new Date(r.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
    const kill = r => async () => { try { await deleteComment(r.id); reload(); } catch (e) { note.textContent = nice(e); } };
    const entry = (r, rep) => {
      const d = mk('div', 'c1' + (rep ? ' rep' : '')), h = mk('div', 'ch');
      h.append(mk('b', 0, r.author_name), mk('span', 'ct', when(r)));
      if (mine(r)) { const x = mk('button', 'cdel', '✕'); x.setAttribute('aria-label', 'Delete comment'); x.onclick = kill(r); h.appendChild(x); }
      d.append(h, mk('div', 'cbody', r.body)); cl.appendChild(d);
    };
    rows.filter(r => !r.parent).forEach(r => {
      entry(r, false); kids(r.id).forEach(k => entry(k, true));
      if (r.ax == null) return;
      const open = openId === r.id, ks = kids(r.id), n = mk('div', 'cnote' + (open ? ' open' : '')); n.dataset.id = r.id;
      n.append(mk('b', 0, open ? r.author_name : r.author_name.replace(/ \(guest\)$/, '')), mk('div', 'cb', r.body)); // “(guest)” only when expanded
      if (!open && ks.length) n.appendChild(mk('span', 'rc', ks.length + (ks.length === 1 ? ' reply' : ' replies')));
      if (open) {
        n.appendChild(mk('div', 'ct', when(r)));
        ks.forEach(k => { // replies live in the same bubble, each under a dividing line
          const q = mk('div', 'rp'); q.append(mk('b', 0, k.author_name.replace(/ \(guest\)$/, '')), mk('div', 'cb', k.body), mk('div', 'ct', when(k)));
          if (mine(k)) { const x = mk('button', 'cdel', 'Delete'); x.onclick = kill(k); q.appendChild(x); }
          n.appendChild(q);
        });
        const rb = mk('button', 'rpl', 'Reply'); rb.onclick = () => { const b = n.getBoundingClientRect(); compose(b.left, b.bottom - 24, null, r); }; n.appendChild(rb);
        if (mine(r)) { const x = mk('button', 'cdel', 'Delete'); x.onclick = kill(r); n.appendChild(x); }
      }
      n.onclick = e => { if (e.target.closest('button')) return; openId = open ? null : r.id; draw(); };
      layer.appendChild(n);
    });
    place();
  }

  async function reload() {
    const sid = ctx.sid(); if (!sid) return;
    if (sid !== lastSid) { lastSid = sid; rows = []; openId = null; sig = ''; draw(); }
    try { const nr = await listComments(sid), sg = JSON.stringify(nr.map(r => [r.id, r.body, r.parent])); note.textContent = ''; rows = nr; if (sg !== sig) { sig = sg; draw(); } } catch (e) { note.textContent = nice(e); }
    if (first) { first = false; if (mb) mb.hidden = useHold(); if (ctx.invited()) { if (mb && !useHold()) setMode(true); invite(); } }
  }

  /* “You’ve been invited to comment on X by Y!” popup, once per story per device */
  async function invite() {
    const sid = ctx.sid(), k = 'sb:inv:' + sid;
    try { if (localStorage.getItem(k)) return; } catch (e) { /* ignore */ }
    let by = ''; try { by = (await ownerName(sid)) || ''; } catch (e) { console.warn('story_owner lookup failed (run migration_owner_name.sql):', e); }
    if (!by && ctx.by) by = ctx.by() || ''; // fallback: name stored in the story by its owner
    if (!by) by = 'Ethan';
    by = by.charAt(0).toUpperCase() + by.slice(1);
    if (sid !== ctx.sid()) return;
    const title = ((ctx.title && ctx.title()) || ($('#name') && $('#name').value) || '').trim();
    const o = mk('div'), b = mk('div', 'ib'), go = mk('button', 'pri', 'Start commenting'); o.id = 'inv';
    const p = mk('p');
    p.append('You’ve been invited to comment' + (title ? ' on “' + title + '”' : '') + (by ? ' by ' : ''));
    if (by) p.appendChild(mk('b', 0, by));
    const me = ctx.me(), who = mk('label', 'iwho'); who.append(mk('span', 0, 'Commenting as:'));
    let nm = null;
    if (me) who.appendChild(mk('b', 0, (me.user_metadata && me.user_metadata.username) || 'user'));
    else { nm = mk('input'); nm.placeholder = 'Your name'; nm.maxLength = 30; nm.value = cn.value; nm.setAttribute('autocomplete', 'nickname'); nm.onkeydown = e => { if (e.key === 'Enter') go.click(); }; who.appendChild(nm); }
    b.append(mk('h2', 0, 'Congratulations! 🥳🎈'), p, who, go);
    go.onclick = () => { if (nm) { const v = nm.value.trim(); if (v) { cn.value = v; try { localStorage.setItem('sb:guest', v); } catch (e) { /* ignore */ } } } try { localStorage.setItem(k, '1'); } catch (e) { /* ignore */ } o.remove(); };
    o.appendChild(b); document.body.appendChild(o);
  }

  /* tap / click to comment on an object or the board */
  let t0 = null;
  vp.addEventListener('pointerdown', e => { t0 = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: Date.now(), tg: e.target } : null; }, true);
  vp.addEventListener('pointerup', e => {
    const s = t0; t0 = null;
    if (useHold() || !mode || !s || !e.isPrimary || Date.now() - s.t > 600 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) return;
    if (s.tg.closest('.cnote,#cc,button,input,textarea,canvas,.dot')) return;
    compose(e.clientX, e.clientY, s.tg);
  }, true);

  /* press and hold: the section pops, the phone ticks, a small “Add comment” menu appears */
  function haptic() {
    try { if (navigator.vibrate && navigator.vibrate(12)) return; } catch (e) { /* ignore */ }
    try { // iOS Safari has no vibrate(); toggling a hidden <input switch> gives a tick on iOS 17.4+
      if (!sw) { sw = mk('label'); sw.style.cssText = 'position:fixed;left:-99px;top:0;opacity:0;pointer-events:none'; const i = mk('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); sw.appendChild(i); document.body.appendChild(sw); }
      sw.click();
    } catch (e) { /* ignore */ }
  }
  function pop(el) { unpop(); popEl = el; el.classList.add('pop'); }
  function unpop() { if (popEl) { popEl.classList.remove('pop'); popEl = null; } }
  function closeHold() { clearTimeout(hmT); if (hm) { hm.remove(); hm = null; if (!sheet) unpop(); } }
  function holdAt(x, y, tg) {
    closeHold(); closeSheet();
    const el = tg.closest('.card,.marker');
    if (el) pop(el); else { const r = mk('div', 'cring'); r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 500); }
    haptic();
    hm = mk('button', 0, 'Add comment'); hm.id = 'hm';
    hm.style.left = Math.max(70, Math.min(x, innerWidth - 70)) + 'px'; hm.style.top = Math.max(8, y - 70) + 'px';
    hm.onclick = () => { haptic(); const h = hm; hm = null; clearTimeout(hmT); h.remove(); compose(x, y, tg); };
    document.body.appendChild(hm); hmT = setTimeout(closeHold, 5000);
  }
  let lp = 0, lpS = null;
  const cancelLp = () => { clearTimeout(lp); lp = 0; };
  vp.addEventListener('pointerdown', e => {
    cancelLp(); // a second finger (pinch) also lands here and cancels
    if (!useHold() || !e.isPrimary || e.pointerType === 'mouse' || e.target.closest('.cnote,#cc,button,input,textarea,canvas,.dot')) return;
    const x = e.clientX, y = e.clientY, tg = e.target; lpS = [x, y];
    lp = setTimeout(() => { lp = 0; holdAt(x, y, tg); }, 420);
  }, true);
  vp.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lpS[0], e.clientY - lpS[1]) > 6) cancelLp(); }, true);
  ['pointerup', 'pointercancel'].forEach(n => vp.addEventListener(n, cancelLp, true));
  document.addEventListener('pointerdown', e => { if (hm && !e.target.closest('#hm')) closeHold(); }, true);
  vp.addEventListener('contextmenu', e => { if (useHold()) e.preventDefault(); });

  function compose(cx, cy, tg, reply) {
    closeSheet();
    const me = ctx.me(), R = vp.getBoundingClientRect(), v = ctx.view(), wx = (cx - R.left - v.px) / v.z, wy = (cy - R.top - v.py) / v.z;
    const el = !reply && tg.closest('.card,.marker'), id = el && el.dataset.id, p = id && ctx.pos(id);
    const a = reply ? { card: reply.card, ax: reply.ax, ay: reply.ay, parent: reply.id } : p ? { card: id, ax: Math.round(wx - p[0]), ay: Math.round(wy - p[1]) } : { card: null, ax: Math.round(wx), ay: Math.round(wy) };
    const name = me ? (me.user_metadata && me.user_metadata.username) || 'user' : cn.value.trim();
    const s = sheet = mk('form'), nm = mk('input'), ta = mk('textarea'), row = mk('div', 'row'), x = mk('button', 0, 'Cancel'), ok = mk('button', 'pri', 'Post'), er = mk('div', 'cerr'), as = mk('div', 'cas');
    s.id = 'cc'; x.type = 'button'; ok.type = 'submit';
    s.appendChild(mk('div', 'cct', reply ? 'Reply to ' + reply.author_name.replace(/ \(guest\)$/, '') : p ? 'Comment on this ' + label(el) : 'Comment on the board'));
    nm.placeholder = 'Your name'; nm.maxLength = 30; nm.value = name; nm.setAttribute('autocomplete', 'nickname');
    if (!name) s.appendChild(nm); // first time only: ask for a name
    else { // name already known: go straight to the comment box
      as.append('Commenting as ', mk('b', 0, name));
      if (!me) { const ch = mk('button', 'clk', 'Change'); ch.type = 'button'; ch.onclick = () => { as.replaceWith(nm); nm.focus(); }; as.append(' · ', ch); }
      s.appendChild(as);
    }
    ta.placeholder = reply ? 'Add a reply' : 'Add a comment'; ta.rows = 3; ta.maxLength = 1000; row.append(x, ok); s.append(ta, er, row);
    s.style.left = Math.max(8, Math.min(cx + 10, innerWidth - 316)) + 'px'; s.style.top = Math.max(8, Math.min(cy + 10, innerHeight - 240)) + 'px';
    x.onclick = closeSheet;
    s.onsubmit = async e => {
      e.preventDefault();
      const body = ta.value.trim(), nn = me ? name : nm.isConnected ? nm.value.trim() : name;
      if (!body) return;
      if (!nn) { er.textContent = 'Enter a name'; nm.focus(); return; }
      if (!me) { cn.value = nn; try { localStorage.setItem('sb:guest', nn); } catch (z) { /* ignore */ } }
      ok.disabled = true;
      try { await addComment(ctx.sid(), nn, body, a); if (reply) openId = reply.id; closeSheet(); await reload(); } catch (z) { er.textContent = nice(z); ok.disabled = false; }
    };
    document.body.appendChild(s); if (el) pop(el);
    const vv = window.visualViewport; // lift the sheet above the on-screen keyboard
    if (touch && vv) {
      const fit = () => { const kb = Math.max(0, document.documentElement.clientHeight - vv.offsetTop - vv.height); s.style.bottom = kb > 0 ? kb + 8 + 'px' : ''; };
      fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
      vvOff = () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
    }
    (name ? ta : nm).focus({ preventScroll: true });
  }

  /* list panel (also posts a note at the middle of the current view) */
  function setOpen(v) {
    cp.hidden = !v; if (!v) return;
    cn.hidden = !!ctx.me();
    note.textContent = ctx.owner() && !ctx.isPublic() ? 'Turn on sharing to let others comment' : '';
    reload();
  }
  const pv = window.visualViewport;
  if (touch && pv) { const f = () => { cp.style.bottom = Math.max(0, document.documentElement.clientHeight - pv.offsetTop - pv.height) + 'px'; }; pv.addEventListener('resize', f); pv.addEventListener('scroll', f); }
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
  return { reload, mode: () => mode, setMode, at: (x, y, tg) => compose(x, y, tg) };
}
