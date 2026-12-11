// Private games (#private): a password-locked list of game links for testing.
// The list is stored encrypted (PBKDF2-SHA256 + AES-GCM); it only decrypts with the right password.
// To change the list or password, re-run the generator script and paste its output into LOCKED.
'use strict';
(() => {
  const LOCKED = {"s":"gRSZIAliBtVfQh5v2y5igw==","i":"XV2L+rfKtdEfSA4L","c":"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"};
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
