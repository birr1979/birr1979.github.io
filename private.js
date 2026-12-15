// Private games (#private): a password-locked list of game links for testing.
// The list is stored encrypted (PBKDF2-SHA256 + AES-GCM); it only decrypts with the right password.
// To change the list or password, re-run the generator script and paste its output into LOCKED.
'use strict';
(() => {
  const LOCKED = {"s":"yI3VPoPC+iE534Yf1Y9rdw==","i":"QdQuW6/WxDsT2/MJ","c":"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"};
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
