// Private games (#private): a password-locked list of game links for testing.
// The list is stored encrypted (PBKDF2-SHA256 + AES-GCM); it only decrypts with the right password.
// To change the list or password, re-run the generator script and paste its output into LOCKED.
'use strict';
(() => {
  const LOCKED = {"s":"Mq2GNTSikj15mc00U/CNcw==","i":"o9MBIyqCFvo6JDfU","c":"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"};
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
