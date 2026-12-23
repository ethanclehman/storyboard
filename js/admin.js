import * as db from './supa.js';
import { mk } from './consts.js?v=25';
import { showAuth } from './auth.js';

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
    $('#ed').hidden = false; await refresh();
  });
}
boot();
