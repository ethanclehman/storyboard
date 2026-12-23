import * as db from './supa.js';
import { mk } from './consts.js';
import { showAuth } from './auth.js';
import { exportStory, exportAll, pickFile, readImport } from './io.js?v=25';

const $ = s => document.querySelector(s);
let me = null, rows = [];
const blank = () => ({ bg: 'grid', px: 60, py: 40, z: 1, cards: [], links: [] });
const when = t => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const hue = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const mob = /iPhone|iPod|iPad|Android.+Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const page = mob ? 'mobile.html' : 'index.html';
const go = id => { location.href = page + '?s=' + id; };

async function run(fn) { $('#pe').textContent = ''; try { await fn(); } catch (e) { $('#pe').textContent = e.message || db.nice(e); } }
async function refresh() { rows = await db.listStories(me.id); draw(); }

function arm(b, fn) { // two-tap confirm, like the editor
  const o = b.textContent; let t;
  b.onclick = () => { if (b.dataset.arm) { clearTimeout(t); delete b.dataset.arm; b.textContent = o; run(fn); return; } b.dataset.arm = 1; b.textContent = 'Sure?'; t = setTimeout(() => { delete b.dataset.arm; b.textContent = o; }, 2500); };
}

function draw() {
  const q = $('#q').value.trim().toLowerCase(), g = $('#pg'); g.innerHTML = '';
  const list = rows.filter(r => !q || (r.name || '').toLowerCase().includes(q));
  if (!list.length) { g.appendChild(mk('div', 'pe0', rows.length ? 'No projects match your search' : 'No projects yet. Create one, or import a file.')); return; }
  list.forEach(r => {
    const c = mk('article', 'pc'), a = mk('a', 'pt', r.name || 'Untitled'), bar = mk('div', 'pb'); c.style.setProperty('--h', hue(r.id)); a.href = page + '?s=' + r.id;
    const btn = (l, f, cls) => { const b = mk('button', cls || 0, l); b.onclick = () => run(f); bar.appendChild(b); return b; };
    btn('Open', () => go(r.id));
    btn('Rename', async () => { const n = prompt('Project name', r.name || ''); if (n && n.trim()) { await db.renameStory(r.id, n.trim().slice(0, 80)); await refresh(); } });
    btn('Duplicate', async () => { const row = await db.loadStory(r.id); await db.createStory((row.name + ' copy').slice(0, 80), row.data); await refresh(); });
    btn('Export', async () => { const row = await db.loadStory(r.id); exportStory(row.name, row.data); });
    arm(btn('Delete', null, 'dg'), async () => { await db.deleteStory(r.id); await refresh(); });
    c.append(a, mk('div', 'pm', 'Edited ' + when(r.updated_at) + (r.is_public ? ' · Shared' : '')), bar); g.appendChild(c);
  });
}

$('#q').oninput = draw;
$('#new').onclick = () => run(async () => { const r = await db.createStory('Untitled story', blank()); location.href = 'index.html?s=' + r.id + (mob ? '&desktop' : ''); }); // a new empty board needs the editor
$('#imp').onclick = () => run(async () => {
  const t = await pickFile(); if (!t) return; const list = readImport(t);
  for (const s of list) await db.createStory(s.name, s.data);
  await refresh(); $('#pe').textContent = ''; alert('Imported ' + list.length + (list.length === 1 ? ' project' : ' projects'));
});
$('#expall').onclick = () => run(async () => {
  if (!rows.length) throw new Error('Nothing to export yet');
  const out = []; for (const r of rows) { const row = await db.loadStory(r.id); out.push({ name: row.name, data: row.data }); }
  exportAll(out);
});
$('#lo').onclick = async () => { await db.signOut(); location.reload(); };

async function boot() {
  if (!db.configured) { $('#pe').textContent = 'Add your Supabase URL and anon key to js/config.js'; return; }
  try { me = await db.getUser(); } catch (e) { me = null; }
  if (!me) { showAuth(boot); return; }
  $('#who').textContent = db.username(me); $('#lo').hidden = false;
  db.isAdmin(me.id).then(yes => { $('#adm').hidden = !yes; }).catch(() => {});
  run(refresh);
}
boot();
