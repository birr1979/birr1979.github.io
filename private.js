// Private games (#private): a password-locked list of game links for testing.
// The list is stored encrypted (PBKDF2-SHA256 + AES-GCM); it only decrypts with the right password.
// To change the list or password, re-run the generator script and paste its output into LOCKED.
'use strict';
(() => {
  const LOCKED = {"s":"qmjXpmqJH3bLa46qZ75byQ==","i":"ttCMDfIHw1MvXK3j","c":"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"};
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
