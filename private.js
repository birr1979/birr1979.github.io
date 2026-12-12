// Private games (#private): a password-locked list of game links for testing.
// The list is stored encrypted (PBKDF2-SHA256 + AES-GCM); it only decrypts with the right password.
// To change the list or password, re-run the generator script and paste its output into LOCKED.
'use strict';
(() => {
  const LOCKED = {"s":"KDAwnL2ebM1Tm/B29tf7XA==","i":"/5g81msq0YK3nhZO","c":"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"};
  const KEEP = 'bp-private-pass';
  const $ = (id) => document.getElementById(id);
  const form = $('privForm'), out = $('privList'), note = $('privNote');
  if (!form) return;
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function open(pw) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(LOCKED.s), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(LOCKED.i) }, key, b64(LOCKED.c));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function render(groups) {
    out.innerHTML = groups.map((g) => `<h2>${esc(g.title)}</h2><div class="cards priv-cards">${g.items.map((it) =>
      `<a class="card priv-card" href="${esc(it.u)}" target="_blank" rel="noopener"><span class="pe">${esc(it.e)}</span><span><b>${esc(it.t)}</b><small>${esc(it.d)}</small></span></a>`).join('')}</div>`).join('');
    form.hidden = true; $('privLock').hidden = false; out.hidden = false;
  }
  async function tryOpen(pw, remember) {
    try {
      render(await open(pw)); note.textContent = '';
      if (remember) localStorage.setItem(KEEP, pw);
    } catch (e) {
      note.textContent = 'Wrong password.'; localStorage.removeItem(KEEP);
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
    }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); tryOpen(form.pw.value, form.keep.checked); form.pw.value = ''; });
  $('privLock').addEventListener('click', () => {
    localStorage.removeItem(KEEP); out.innerHTML = ''; out.hidden = true; form.hidden = false; $('privLock').hidden = true;
  });
  const saved = localStorage.getItem(KEEP);
  if (saved) tryOpen(saved, true);
})();
