import * as db from './supa.js';
import { mk } from './consts.js?v=25';
import { showAuth } from './auth.js';
import { PRO } from './prodefaults.js';

const $ = s => document.querySelector(s);
async function run(fn) { $('#pe').textContent = ''; try { await fn(); } catch (e) { $('#pe').textContent = db.nice(e); } }

async function refresh() {
  const rows = await db.listSayings(), ul = $('#list'); ul.innerHTML = '';
  $('#count').textContent = rows.length + ' in the list';
  rows.forEach(r => {
    const li = mk('li'), b = mk('button', 0, 'Delete'); li.append(mk('span', 0, r.text), b); ul.appendChild(li);
    b.onclick = () => run(async () => { if (!confirm('Delete this saying?')) return; await db.deleteSaying(r.id); await refresh(); });
  });
}
let lastEmoji = null;
document.addEventListener('focusin', e => { if (e.target.classList.contains('emoji')) lastEmoji = e.target; });
['🫵', '🔥', '💸', '💎', '🚀', '👑', '⭐', '🎉', '🤑', '😱', '👀', '✨'].forEach(c => { const b = mk('button', 0, c); b.type = 'button'; b.onclick = () => { if (lastEmoji && lastEmoji.isConnected) { lastEmoji.value = c; lastEmoji.focus(); } }; $('#picks').appendChild(b); });
function headRow(h) {
  const d = mk('div'), t = mk('input'), em = mk('input', 'emoji'), x = mk('button', 0, 'Remove');
  t.value = h.text; t.placeholder = 'Header'; t.setAttribute('aria-label', 'Header'); em.value = h.emoji; em.placeholder = '😀'; em.setAttribute('aria-label', 'Emoji'); x.type = 'button'; x.onclick = () => d.remove();
  d.append(t, em, x); $('#heads').appendChild(d);
}
$('#addh').onclick = () => headRow({ text: '', emoji: '' });
async function loadSettings() {
  const cfg = Object.assign({}, PRO, await db.getProSettings());
  $('#heads').textContent = ''; cfg.headers.forEach(headRow);
  document.querySelectorAll('[data-k]').forEach(i => { i.value = cfg[i.dataset.k]; });
  $('#set').hidden = false;
}
$('#save').onclick = () => run(async () => {
  const cfg = {}; document.querySelectorAll('[data-k]').forEach(i => { cfg[i.dataset.k] = i.value.trim(); });
  cfg.minutes = Math.min(1440, Math.max(1, +cfg.minutes || 15));
  cfg.headers = [...document.querySelectorAll('#heads>div')].map(d => { const [t, em] = d.querySelectorAll('input'); return { text: t.value.trim(), emoji: em.value.trim() }; }).filter(h => h.text);
  $('#saved').textContent = ''; await db.saveProSettings(cfg); $('#saved').textContent = 'Saved';
});
$('#add').onclick = () => run(async () => {
  const list = $('#new').value.split('\n').map(t => t.trim().slice(0, 200)).filter(Boolean); if (!list.length) return;
  $('#add').disabled = true;
  try { await db.addSayings(list); $('#new').value = ''; await refresh(); } finally { $('#add').disabled = false; }
});
$('#lo').onclick = async () => { await db.signOut(); location.reload(); };

async function boot() {
  let me = null; try { me = await db.getUser(); } catch (e) { /* not logged in */ }
  if (!me) { showAuth(boot); return; }
  $('#who').textContent = db.username(me); $('#lo').hidden = false;
  run(async () => {
    if (!await db.isAdmin(me.id)) { $('#pe').textContent = 'This account doesn’t have access to this page.'; return; }
    $('#ed').hidden = false; await refresh(); await loadSettings();
  });
}
boot();
