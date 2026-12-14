import { T, DEF } from './consts.js';

const FMT = 'storyboard-table', hex = /^#[0-9a-f]{6}$/i, TY = ['scene', 'song', 'sketch', 'mark'];
const num = (v, d) => (v !== null && v !== '' && Number.isFinite(+v)) ? +v : d;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

function dl(name, obj) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  a.download = (name.replace(/[^\w\- ]+/g, '').trim() || 'storyboard') + '.storyboard.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
export const exportStory = (name, data) => dl(name, { format: FMT, v: 1, stories: [{ name, data }] });
export const exportAll = list => dl('all-storyboards', { format: FMT, v: 1, stories: list });

// Resolves with the file's text, or null if cancelled.
export const pickFile = () => new Promise((res, rej) => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = () => {
    const f = i.files[0]; if (!f) return res(null);
    if (f.size > 25e6) return rej(new Error('File is too large (25 MB max)'));
    f.text().then(res, rej);
  };
  i.oncancel = () => res(null);
  i.click();
});

// Never trust imported data: whitelist every field.
function clean(d) {
  if (!d || !Array.isArray(d.cards)) throw new Error('This file isn’t a Storyboard Table export');
  const ids = new Set();
  const cards = d.cards.filter(c => c && TY.includes(c.type) && typeof c.id === 'string' && c.id && !ids.has(c.id) && ids.add(c.id)).map((c, i) => ({
    id: c.id.slice(0, 20), type: c.type, x: Math.round(num(c.x, 0)), y: Math.round(num(c.y, 0)), z: i + 1,
    color: hex.test(c.color) ? c.color : DEF[c.type], title: str(c.title, 200), text: str(c.text, 20000), meta: str(c.meta, 300),
    open: !!c.open, sketch: !!c.sketch, size: [1, 2, 3].includes(c.size) ? c.size : 2,
    img: typeof c.img === 'string' && /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(c.img) ? c.img : null
  }));
  const ok = new Set(cards.map(c => c.id));
  const links = (Array.isArray(d.links) ? d.links : []).filter(l => Array.isArray(l) && ok.has(l[0]) && ok.has(l[1])).map(l => [l[0], l[1]]);
  return { bg: T[d.bg] ? d.bg : 'grid', px: Math.round(num(d.px, 60)), py: Math.round(num(d.py, 40)), z: Math.max(.25, Math.min(3, num(d.z, 1))), cards, links };
}

// Accepts a single export, an "export all" file, or a raw story object.
export function readImport(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error('That file isn’t valid JSON'); }
  const list = Array.isArray(o.stories) ? o.stories : o.cards ? [{ name: 'Imported story', data: o }] : o.data ? [o] : [];
  if (!list.length) throw new Error('No stories found in that file');
  return list.slice(0, 50).map(s => ({ name: str(s.name, 80) || 'Imported story', data: clean(s.data) }));
}
