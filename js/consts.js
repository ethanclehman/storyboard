export const svgU = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
export const nz = ([bf, r, g, b, k, o, z]) => svgU(`<svg xmlns="http://www.w3.org/2000/svg" width="${z}" height="${z}"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${bf}" numOctaves="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${k} 0 0 0 ${o}"/></filter><rect width="100%" height="100%" filter="url(#f)"/></svg>`);

// name, kind (g = grid lines, t = texture), base color, then line colors or texture layers
export const T = {
  grid: ['Grid', 'g', '#f4f5f7', 'rgba(60,64,67,.07)', 'rgba(60,64,67,.15)'],
  gridd: ['Dark grid', 'g', '#202124', 'rgba(255,255,255,.06)', 'rgba(255,255,255,.13)'],
  parchment: ['Parchment', 't', '#e6d4a9', [[.012, .45, .3, .1, 1.2, -.3, 400], [.8, .35, .22, .05, .6, -.15, 200]]],
  sky: ['Sky', 't', '#7fbfee', [[.005, 1, 1, 1, 3.2, -1.1, 600]]],
  kraft: ['Kraft', 't', '#b48a5a', [['.7 .03', .25, .15, .05, 1.2, -.3, 300], [.02, .3, .18, .07, 1.2, -.3, 400]]],
  chalk: ['Chalkboard', 't', '#2c3b36', [[.008, 1, 1, 1, 1.6, -.6, 500], [.9, 1, 1, 1, .5, -.2, 200]]],
  linen: ['Linen', 't', '#e9e4d8', [['.9 .02', .4, .35, .25, 1.3, -.45, 200], ['.02 .9', .4, .35, .25, 1.3, -.45, 200]]]
};
export const PAL = ['#673ab7', '#4285f4', '#009688', '#0f9d58', '#f4b400', '#f4801a', '#db4437', '#e91e63', '#607d8b', '#202124'];
export const DEF = { scene: '#673ab7', song: '#4285f4', sketch: '#0f9d58', marker: '#db4437', context: '#9aa0a6', chars: '#455a64', toc: '#607d8b' };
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
