// Birr Production Technologies: tabs (#home, #about, #services, #work, #games, #contact) and the contact form.
'use strict';

// The contact form posts in the background to this Google Form. Responses (and the owner's email
// notifications) stay inside Google; no email address is shown on the site.
// Set this to a Google Form that accepts responses WITHOUT sign-in (Settings → Responses →
// "Restrict to users…" and "Limit to 1 response" both OFF). Field ids come from the form's page.
// Left null, the form shows a "call us" note instead of pretending to send.
const GOOGLE_FORM = null; /* {
  action: 'https://docs.google.com/forms/d/e/<FORM_ID>/formResponse',
  name: 'entry.…', email: 'entry.…', phone: 'entry.…', comments: 'entry.…',
} */

const pages = [...document.querySelectorAll('.page')];
const tabs = [...document.querySelectorAll('.tabs a')];
function show() {
  const id = (location.hash || '#home').slice(1);
  // A hash can be a tab (#services) or a section inside one (#area-media).
  const target = pages.find((p) => p.dataset.page === id) ? null : document.getElementById(id);
  const page = pages.find((p) => p.dataset.page === id) || target?.closest('.page') || pages[0];
  pages.forEach((p) => { p.hidden = p !== page; });
  tabs.forEach((t) => t.classList.toggle('on', t.dataset.tab === page.dataset.page));
  document.title = page.dataset.page === 'home' ? 'Birr Production Technologies' : `${tabs.find((t) => t.dataset.tab === page.dataset.page).textContent.replace(/^\W+/u, '')} · Birr Production Technologies`;
  document.body.classList.remove('menu-open');
  document.getElementById('menuBtn').setAttribute('aria-expanded', 'false');
  if (target && target !== page) target.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}
addEventListener('hashchange', show);
show();

document.getElementById('menuBtn').addEventListener('click', (e) => {
  const open = document.body.classList.toggle('menu-open');
  e.currentTarget.setAttribute('aria-expanded', String(open));
});
document.getElementById('year').textContent = new Date().getFullYear();

const form = document.getElementById('contactForm');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(form), note = document.getElementById('contactNote'), btn = form.querySelector('button');
  const org = (f.get('org') || '').trim();
  if (!GOOGLE_FORM) {
    note.className = 'small err';
    note.textContent = 'Our online form is being upgraded. Please call 301-728-0161 (Mon–Fri, 9–6 Eastern) and we will gladly help.';
    return;
  }
  const data = new URLSearchParams({
    [GOOGLE_FORM.name]: f.get('name'),
    [GOOGLE_FORM.email]: f.get('email'),
    ...(GOOGLE_FORM.address ? { [GOOGLE_FORM.address]: org || 'Not given' } : {}),
    [GOOGLE_FORM.phone]: f.get('phone') || '',
    [GOOGLE_FORM.comments]: `Topic: ${f.get('topic')}\nOrganization: ${org || 'Not given'}\n\n${f.get('message')}`,
  });
  btn.disabled = true; note.className = 'small'; note.textContent = 'Sending…';
  try {
    // Google Forms does not allow reading the reply cross-site, so a finished request counts as sent.
    await fetch(GOOGLE_FORM.action, { method: 'POST', mode: 'no-cors', body: data });
    form.reset();
    note.className = 'small ok';
    note.textContent = '✅ Thank you! Your message was sent. We usually reply within one business day.';
  } catch {
    note.className = 'small err';
    note.textContent = 'Sorry, the message could not be sent. Please check your connection and try again, or call us.';
  } finally {
    btn.disabled = false;
  }
});
