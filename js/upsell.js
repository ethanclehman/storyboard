/* "Upgrade to Pro" popup (a joke). Everything for it lives in this one file — its look, its markup and its timing —
   so the main app files stay clean. Pages just load it with:  <script type="module" src="js/upsell.js"></script>
   It shows once, about 5 seconds after the page loads, and closes with the ✕, the Esc key, clicking outside it, or the button. */

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { PRO } from './prodefaults.js';

// three sayings picked at random from the list on admin.html; the stock lines fill any gap (empty list, offline, not set up yet)
const STOCK = ['No more annoying pop ups like this one', 'AI does everything for you', 'Share your work online with strangers in India'];
let sayings = [];
const get = path => fetch(SUPABASE_URL + '/rest/v1/' + path, { headers: { apikey: SUPABASE_ANON_KEY } }).then(r => r.ok ? r.json() : []).catch(() => []);
let cfg = PRO;
function fillMenu() { // the "upgrade" button in the account menu (editor only)
  const b = document.getElementById('pro'); if (!b) return;
  b.querySelector('strong').textContent = cfg.menuText; b.querySelector('.pt span').textContent = [cfg.currency + cfg.price, cfg.period].join(' ').trim(); b.querySelector('.finger').textContent = cfg.menuEmoji;
}
fillMenu();
const ready = Promise.all([
  get('sayings?select=text&limit=1000').then(rows => { sayings = rows.map(r => r.text); }),
  get('pro_settings?select=data&id=eq.1').then(rows => { if (rows[0]) { cfg = Object.assign({}, PRO, rows[0].data); fillMenu(); } })
]).catch(() => {});
function pick3() {
  const a = sayings.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.concat(STOCK).slice(0, 3);
}

const DELAY = 5000; // ms after load
const FANCY = !matchMedia('(prefers-reduced-motion: reduce)').matches; // everything just appears at once if motion is turned off

const CSS = `
#upsell{position:fixed;inset:0;z-index:100001;display:grid;place-items:center;padding:14px;background:rgba(10,8,30,.55);opacity:0;transition:opacity .3s}
#upsell.on{opacity:1}
#upsell .up-card{position:relative;width:min(420px,100%);max-height:92vh;overflow:auto;border-radius:18px;background:#fff;color:#1c1b29;box-shadow:0 18px 60px rgba(0,0,0,.5);font-family:Roboto,'Helvetica Neue',Arial,sans-serif;transform:translateY(14px) scale(.97);transition:transform .3s}
#upsell.on .up-card{transform:none}
#upsell .up-head{padding:22px 54px 18px 22px;background:linear-gradient(135deg,#6a3df0,#c13cf0 60%,#ff5e8a);color:#fff;font-size:26px;font-weight:800;line-height:1.15;letter-spacing:-.3px}
#upsell .up-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.28);color:#fff;font-size:26px;line-height:1;cursor:pointer}
#upsell .up-x:hover{background:rgba(255,255,255,.5)}
#upsell .up-body{padding:18px 22px 22px}
#upsell .up-em{display:inline-block;margin-left:10px;animation:upfloat 1.1s ease-in-out infinite}
#upsell .up-em:empty{display:none}
@keyframes upfloat{50%{transform:translateY(-5px) scale(1.18)}}
@media (prefers-reduced-motion:reduce){#upsell .up-em{animation:none}}
#upsell .up-sub{margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6b6880}
#upsell ul{margin:0 0 18px;padding:0;list-style:none}
#upsell li{margin:7px 0;font-size:16px;line-height:1.35}
#upsell .up-only{font-size:14px;color:#6b6880;margin-bottom:2px}
#upsell .up-price{display:flex;align-items:baseline;min-height:68px;font-weight:800;color:#1c1b29;letter-spacing:-1px}
#upsell .up-price>span{opacity:0;transition:opacity 1s ease}
#upsell .up-price>span.show{opacity:1}
#upsell .up-d{font-size:34px;margin-right:2px}
#upsell .up-a{font-size:64px}
#upsell .up-b{font-size:50px}
#upsell .up-c{font-size:36px}
#upsell .up-w{font-size:20px;font-weight:600;letter-spacing:0;margin-left:8px;color:#6b6880}
#upsell .up-fine{margin:2px 0 16px;font-size:9px;line-height:1.3;color:#8c89a0}
#upsell .up-go{display:block;width:100%;padding:14px;border:0;border-radius:12px;background:linear-gradient(135deg,#6a3df0,#c13cf0);color:#fff;font:800 18px Roboto,Arial,sans-serif;cursor:pointer}
#upsell .up-go:hover{filter:brightness(1.1)}
#upsell .up-go.no{background:#d93025}
`;

const HTML = `
<div class="up-card" role="dialog" aria-modal="true" aria-label="Upgrade to Pro">
  <button class="up-x" type="button" aria-label="Close">✕</button>
  <div class="up-head"><span class="up-t"></span><span class="up-em" aria-hidden="true"></span></div>
  <div class="up-body">
    <p class="up-sub"><span class="up-pt"></span><span class="up-em" aria-hidden="true"></span></p>
    <ul>
    </ul>
    <div class="up-only"></div>
    <div class="up-price">
      <span class="up-d show"></span><span class="up-a"></span><span class="up-b"></span><span class="up-c"></span><span class="up-w show"></span>
    </div>
    <p class="up-fine"></p>
    <button class="up-go" type="button"></button>
  </div>
</div>`;

document.addEventListener('upsell:show', () => show()); // "Upgrade to Pro" in the account menu

function show() {
  if (document.getElementById('upsell')) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const ov = document.createElement('div'); ov.id = 'upsell'; ov.innerHTML = HTML; document.body.appendChild(ov);
  const put = (sel, v) => { ov.querySelector(sel).textContent = v || ''; };
  const list = (cfg.headers || []).filter(h => h.text), head = list[Math.floor(Math.random() * list.length)] || PRO.headers[0];
  put('.up-t', head.text); put('.up-head .up-em', head.emoji); put('.up-pt', cfg.perksTitle); put('.up-sub .up-em', cfg.perksEmoji);
  put('.up-only', cfg.only); put('.up-fine', cfg.terms); put('.up-go', cfg.button); put('.up-d', cfg.currency); put('.up-w', cfg.period);
  const m = /^(\d)(\d*)([.,]\d+)?$/.exec(cfg.price); // a number builds up in pieces; anything else ("FREE") shows whole
  put('.up-a', m ? m[1] : cfg.price); put('.up-b', m ? m[2] : ''); put('.up-c', m ? m[3] : '');
  ov.querySelector('.up-price').setAttribute('aria-label', [cfg.currency + cfg.price, cfg.period].join(' '));
  pick3().forEach(t => { const li = document.createElement('li'); li.textContent = '⭐ ' + t; ov.querySelector('ul').appendChild(li); });
  const price = ov.querySelectorAll('.up-price>span:not(.show)'), timers = [];
  const close = () => { timers.forEach(clearTimeout); document.removeEventListener('keydown', key, true); ov.classList.remove('on'); setTimeout(() => { ov.remove(); st.remove(); }, 300); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  ov.querySelector('.up-x').onclick = close; const go = ov.querySelector('.up-go');
  go.onclick = () => { go.classList.add('no'); go.textContent = cfg.clicked; };
  ov.addEventListener('pointerdown', e => { if (e.target === ov) close(); });
  document.addEventListener('keydown', key, true);
  requestAnimationFrame(() => ov.classList.add('on'));
  // the price builds up: a big 9, then 99 a little smaller, then .99 a few seconds later ("$" and "/ wk" are there from the start)
  const when = FANCY ? [500, 1700, 5000] : [0, 0, 0];
  price.forEach((el, i) => timers.push(setTimeout(() => el.classList.add('show'), when[i])));
}

setTimeout(() => ready.then(show), DELAY);
// …and again at a random moment in every stretch of so many minutes (15 unless changed), while the page stays open
ready.then(function cycle() {
  const span = Math.max(1, +cfg.minutes || 15) * 60000;
  setTimeout(show, Math.max(30000, Math.random() * span)); setTimeout(cycle, span);
});
