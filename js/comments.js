import { listComments, addComment, deleteComment, nice } from './supa.js';
import { mk } from './consts.js';

const $ = s => document.querySelector(s);

// ctx: { sid(), me(), owner(), isPublic() }
export function initComments(ctx) {
  const cp = $('#cp'), cl = $('#cl'), note = $('#cnote'), cn = $('#cn'), cb = $('#cb');
  let timer = 0;
  try { cn.value = localStorage.getItem('sb:guest') || ''; } catch (e) { /* ignore */ }

  async function load() {
    const sid = ctx.sid();
    if (!sid) return;
    try { draw(await listComments(sid)); note.textContent = ''; }
    catch (e) { note.textContent = nice(e); }
  }

  function draw(rows) {
    cl.innerHTML = '';
    if (!rows.length) { cl.appendChild(mk('div', 'cempty', 'No comments yet')); return; }
    const me = ctx.me();
    rows.forEach(r => {
      const d = mk('div', 'c1'), h = mk('div', 'ch');
      h.append(mk('b', 0, r.author_name), mk('span', 'ct', new Date(r.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })));
      if (me && (r.user_id === me.id || ctx.owner())) {
        const x = mk('button', 'cdel', '✕');
        x.setAttribute('aria-label', 'Delete comment');
        x.onclick = async () => { try { await deleteComment(r.id); load(); } catch (e) { note.textContent = nice(e); } };
        h.appendChild(x);
      }
      d.append(h, mk('div', 'cbody', r.body));
      cl.appendChild(d);
    });
    cl.scrollTop = cl.scrollHeight;
  }

  function setOpen(v) {
    cp.hidden = !v;
    clearInterval(timer);
    if (!v) return;
    cn.hidden = !!ctx.me();
    note.textContent = ctx.owner() && !ctx.isPublic() ? 'Turn on sharing to let others comment' : '';
    load();
    timer = setInterval(load, 20000);
  }

  $('#cbtn').onclick = () => setOpen(cp.hidden);
  $('#cx').onclick = () => setOpen(false);

  $('#cf').onsubmit = async e => {
    e.preventDefault();
    const body = cb.value.trim();
    if (!body) return;
    const me = ctx.me();
    const name = me ? (me.user_metadata && me.user_metadata.username) || 'user' : cn.value.trim();
    if (!name) { note.textContent = 'Enter a name'; cn.focus(); return; }
    if (!me) { try { localStorage.setItem('sb:guest', name); } catch (x) { /* ignore */ } }
    try { await addComment(ctx.sid(), name, body); cb.value = ''; note.textContent = ''; load(); }
    catch (err) { note.textContent = nice(err); }
  };
}
