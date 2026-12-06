// Birr Production Technologies: tabs (#home, #about, #services, #games, #contact) and the contact form.
'use strict';

// The address the contact form writes to (opens the visitor's email app). Set it before going live.
const CONTACT_EMAIL = '';

const pages = [...document.querySelectorAll('.page')];
const tabs = [...document.querySelectorAll('.tabs a')];
function show() {
  const id = (location.hash || '#home').slice(1);
  const page = pages.find((p) => p.dataset.page === id) || pages[0];
  pages.forEach((p) => { p.hidden = p !== page; });
  tabs.forEach((t) => t.classList.toggle('on', t.dataset.tab === page.dataset.page));
  document.title = page.dataset.page === 'home' ? 'Birr Production Technologies' : `${tabs.find((t) => t.dataset.tab === page.dataset.page).textContent.replace(/^\W+/u, '')} · Birr Production Technologies`;
  document.body.classList.remove('menu-open');
  document.getElementById('menuBtn').setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
}
addEventListener('hashchange', show);
show();

document.getElementById('menuBtn').addEventListener('click', (e) => {
  const open = document.body.classList.toggle('menu-open');
  e.currentTarget.setAttribute('aria-expanded', String(open));
});
document.getElementById('year').textContent = new Date().getFullYear();
if (CONTACT_EMAIL) {
  const link = document.getElementById('emailLink');
  link.href = `mailto:${CONTACT_EMAIL}`; link.textContent = CONTACT_EMAIL;
  document.getElementById('emailCard').hidden = false;
}

document.getElementById('contactForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target), note = document.getElementById('contactNote');
  if (!CONTACT_EMAIL) { note.textContent = 'Email contact is being set up. Please check back soon.'; return; }
  const body = `${f.get('message')}\n\n${f.get('name')}\n${f.get('email')}`;
  location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Website: ${f.get('topic')}`)}&body=${encodeURIComponent(body)}`;
  note.textContent = 'Your email app is opening with the message ready to send.';
});
