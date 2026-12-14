import { signIn, signUp, cleanName, nice } from './supa.js';

const $ = s => document.querySelector(s);

export function showAuth(done, closable) {
  const box = $('#auth'), u = $('#au'), p = $('#ap'), er = $('#ae');
  box.hidden = false;
  $('#ax').hidden = !closable;
  u.focus();

  const run = async fn => {
    er.textContent = '';
    const name = cleanName(u.value);
    if (!/^[a-z0-9_]{3,24}$/.test(name)) { er.textContent = 'Username: 3–24 letters, numbers or _'; return; }
    if (p.value.length < 6) { er.textContent = 'Password: at least 6 characters'; return; }
    try {
      await fn(name, p.value);
      box.hidden = true;
      p.value = '';
      done();
    } catch (e) { er.textContent = nice(e); }
  };

  $('#af').onsubmit = e => { e.preventDefault(); run(signIn); };
  $('#asu').onclick = () => run(signUp);
  $('#ax').onclick = () => { box.hidden = true; };
}
