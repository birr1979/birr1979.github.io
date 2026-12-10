// Private games (#private): a password-locked list of game links for testing.
// The list is stored encrypted (PBKDF2-SHA256 + AES-GCM); it only decrypts with the right password.
// To change the list or password, re-run the generator script and paste its output into LOCKED.
'use strict';
(() => {
  const LOCKED = {"s":"fYH7FDqGFKotkPgzpnabKA==","i":"8JMmbVFpKtnplftK","c":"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"};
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
