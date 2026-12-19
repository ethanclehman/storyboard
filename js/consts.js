export const svgU = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
export const nz = ([bf, r, g, b, k, o, z]) => svgU(`<svg xmlns="http://www.w3.org/2000/svg" width="${z}" height="${z}"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${bf}" numOctaves="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${k} 0 0 0 ${o}"/></filter><rect width="100%" height="100%" filter="url(#f)"/></svg>`);

// name, kind (g = grid lines, t = texture), base color, then line colors or texture layers
/* Backgrounds are pictures in the images/ folder, named <key>.jpg (e.g. images/sky.jpg), tiled and moving with the board.
   [label, fallback colour (used until/unless the picture loads), colour of the optional grid dots] */
export const BGDIR = 'images/', BGEXT = 'jpg';
export const T = {
  white: ['White', '#ffffff', 'rgba(0,0,0,.28)'],
  black: ['Black', '#141414', 'rgba(255,255,255,.3)'],
  sky: ['Sky', '#7fbfee', 'rgba(255,255,255,.6)'],
  parchment: ['Parchment', '#e6d4a9', 'rgba(90,60,20,.38)'],
  wallpaper: ['Old wallpaper', '#cdb99a', 'rgba(70,40,20,.38)'],
  stone: ['Stone', '#8d8d8a', 'rgba(0,0,0,.32)'],
  blocky: ['Blocky', '#6f8fb3', 'rgba(255,255,255,.4)'],
  ghost: ['Ghost', '#e6eaee', 'rgba(0,0,0,.22)']
};
export const bgLoad = (key, cb) => { const u = BGDIR + key + '.' + BGEXT, i = new Image(); i.onload = () => cb(u, i.naturalWidth || 512, i.naturalHeight || 512); i.src = u; }; // silent if the file isn't there
/* one font for the whole story (cards, markers, notes); the lyric window has its own choice from the same list */
export const FONTS = {
  roboto: ['Roboto', "Roboto, 'Helvetica Neue', Arial, sans-serif"],
  courier: ['Courier', "'Courier Prime', 'Courier New', Courier, monospace"],
  garamond: ['Garamond', "'EB Garamond', Garamond, 'Times New Roman', serif"],
  comic: ['Comic Sans', "'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', cursive"],
  medieval: ['Medieval', "MedievalSharp, 'Old English Text MT', fantasy"]
};
export const DOT = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="#000"/></svg>';
export const KNOT = '<svg viewBox="0 0 24 16" width="100%" height="100%" aria-hidden="true"><circle cx="8.5" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15.5" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
export const OPEN = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>';
export const PAL = ['#673ab7', '#4285f4', '#009688', '#0f9d58', '#f4b400', '#f4801a', '#db4437', '#e91e63', '#607d8b', '#202124'];
export const DEF = { scene: '#673ab7', song: '#4285f4', sketch: '#0f9d58', marker: '#db4437', context: '#9aa0a6', chars: '#455a64', toc: '#607d8b', lyric: '#9aa0a6', rel: '#00897b' };
export const GC = { m: '#4a90e2', f: '#ec6fa0' }; // character bubbles: blue / pink
export const SETC = '#8d6e63'; // set bubble: brown
export const NOTE = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#000" d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>';
export const MS = [0, 14, 18, 24];
export const UP = '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M7 14l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const DN = UP.replace('M7 14l5-5 5 5', 'M7 10l5 5 5-5');

export const uid = () => Math.random().toString(36).slice(2, 9);
export const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const ink = h => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  return (.299 * r + .587 * g + .114 * b) / 255 > .62 ? '#202124' : '#fff';
};
