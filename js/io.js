import { T, DEF, FONTS } from './consts.js?v=25';

const FMT = 'storyboard-table', hex = /^#[0-9a-f]{6}$/i, TY = ['scene', 'song', 'sketch', 'marker', 'mark', 'context', 'chars', 'toc', 'lyric', 'rel'];
const num = (v, d) => (v !== null && v !== '' && Number.isFinite(+v)) ? +v : d;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const lim = (v, d, lo, hi) => Math.max(lo, Math.min(hi, Math.round(num(v, d)))), arr = (v, n) => Array.isArray(v) ? v.slice(0, n) : [], gen = g => g === 'f' ? 'f' : 'm';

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
  const cards = d.cards.filter(c => c && TY.includes(c.type) && typeof c.id === 'string' && c.id && !ids.has(c.id) && ids.add(c.id)).map((c, i) => {
    const type = c.type === 'mark' ? 'marker' : c.type;
    const o = {
      id: c.id.slice(0, 20), type, x: Math.round(num(c.x, 0)), y: Math.round(num(c.y, 0)), z: i + 1,
      color: hex.test(c.color) ? c.color : DEF[type], title: str(c.title, 200), text: str(c.text, 20000), meta: str(c.meta, 300),
      open: !!c.open, sketch: !!c.sketch, size: [1, 2, 3].includes(c.size) ? c.size : 2,
      img: typeof c.img === 'string' && /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(c.img) ? c.img : null
    };
    if (type === 'marker') { o.kind = c.kind === 'title' || c.kind === 'act' ? c.kind : 'marker'; if (c.sz != null) o.sz = lim(c.sz, 18, 10, 48); o.drop = lim(c.drop, 400, 40, 1600); }
    if (type === 'context') { o.w = lim(c.w, 300, 120, 3000); o.h = lim(c.h, 140, 50, 3000); }
    if (type === 'rel') { o.w = o.h = lim(Math.max(num(c.w, 0), num(c.h, 0)), 420, 200, 3000); o.rot = num(c.rot, 0); o.order = arr(c.order, 200).map(x => str(x, 60).toLowerCase()).filter(Boolean); o.hide = arr(c.hide, 100).map(x => str(x, 60)).filter(Boolean); if (c.cn && typeof c.cn === 'object') { o.cn = {}; Object.keys(c.cn).slice(0, 100).forEach(k => { const v = c.cn[k]; if (v && typeof v === 'object') o.cn[str(k, 60).toLowerCase()] = { h: str(v.h, 200), t: str(v.t, 5000) }; }); } o.rels = arr(c.rels, 300).map(r => ({ a: str(r && r.a, 60), b: str(r && r.b, 60), t: str(r && r.t, 200), n: str(r && r.n, 5000) })).filter(r => r.a && r.b && r.a.toLowerCase() !== r.b.toLowerCase()); }
    if (c.note) o.note = str(c.note, 20000);
    if (type === 'lyric') { o.of = str(c.of, 20); o.w = lim(c.w, 380, 160, 3000); o.h = lim(c.h, 280, 100, 3000); }
    if ((type === 'scene' || type === 'song') && typeof c.len === 'string' && /^\d{1,2}:[0-5]\d$/.test(c.len)) o.len = c.len;
    if ((type === 'scene' || type === 'song') && c.ly && typeof c.ly === 'object') o.ly = { t: str(c.ly.t, 20000), f: FONTS[c.ly.f] ? c.ly.f : '', b: !!c.ly.b, i: !!c.ly.i, u: !!c.ly.u, ...(c.ly.pos && typeof c.ly.pos === 'object' ? { pos: { x: Math.round(num(c.ly.pos.x, 0)), y: Math.round(num(c.ly.pos.y, 0)), w: lim(c.ly.pos.w, 380, 160, 3000), h: lim(c.ly.pos.h, 280, 100, 3000) } } : {}) };
    if (type === 'scene' || type === 'song') {
      o.set = str(c.set, 100); o.chars = arr(c.chars, 60).map(h => ({ n: str(h && h.n, 60), g: gen(h && h.g) }));
      if (Array.isArray(c.segs)) o.segs = c.segs.slice(0, 100).map(g => ({ h: str(g && g.h, 200), t: str(g && g.t, 20000), ...(g && g.d ? { d: true } : {}) }));
    }
    if (type === 'chars') o.list = arr(c.list, 100).map(h => ({ n: str(h && h.n, 60), g: gen(h && h.g), h: str(h && h.h, 200), t: str(h && h.t, 5000) }));
    return o;
  });
  const ok = new Set(cards.map(c => c.id));
  const links = (Array.isArray(d.links) ? d.links : []).filter(l => Array.isArray(l) && ok.has(l[0]) && ok.has(l[1])).map(l => [l[0], l[1]]);
  return { ...(d.done ? { done: true } : {}), bg: typeof d.bg === 'string' ? d.bg.slice(0, 20) : 'white', ...(typeof d.dots === 'boolean' ? { dots: d.dots } : {}), ...(FONTS[d.font] ? { font: d.font } : {}), px: Math.round(num(d.px, 60)), py: Math.round(num(d.py, 40)), z: Math.max(.25, Math.min(3, num(d.z, 1))), cards, links };
}

// Accepts a single export, an "export all" file, or a raw story object.
export function readImport(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error('That file isn’t valid JSON'); }
  const list = Array.isArray(o.stories) ? o.stories : o.cards ? [{ name: 'Imported story', data: o }] : o.data ? [o] : [];
  if (!list.length) throw new Error('No stories found in that file');
  return list.slice(0, 50).map(s => ({ name: str(s.name, 80) || 'Imported story', data: clean(s.data) }));
}
