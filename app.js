// Birr Production Technologies: tabs (#home, #about, #services, #work, #games, #contact) and the contact form.
'use strict';

// The contact form sends through Web3Forms, which emails each message to the owner's inbox
// (the address lives in the Web3Forms account, never on this site). The access key is public by design.
// Every message also goes to the Google Form below (a spreadsheet record), so nothing is lost if either fails.
const WEB3FORMS_KEY = 'f0edf197-7771-4ab3-8d58-29500d6cf2c6';
// Visitor messages go to this Google Form (Name, Email, Address, Phone number, Comments).
// The form must accept responses WITHOUT sign-in: in the form's Settings → Responses,
// "Limit to 1 response" and "Restrict to users…" must both be OFF. Flip `ready` to true only
// after a test submission is recorded; until then the page says the form is being set up.
const GOOGLE_FORM = {
  ready: true,
  action: 'https://docs.google.com/forms/d/e/1FAIpQLSf72IF-AoT93oJwQvhaZsso5O08q7nelfmUSPESmj-g_ix38w/formResponse',
  name: 'entry.2005620554',
  email: 'entry.1045781291',
  address: 'entry.1065046570', // required in the form: we send the organization here
  phone: 'entry.1166974658',
  comments: 'entry.839337160',
};

const pages = [...document.querySelectorAll('.page')];
const tabs = [...document.querySelectorAll('.tabs a')];
function show() {
  const id = (location.hash || '#home').slice(1);
  // A hash can be a tab (#services) or a section inside one (#area-media).
  const target = pages.find((p) => p.dataset.page === id) ? null : document.getElementById(id);
  const page = pages.find((p) => p.dataset.page === id) || target?.closest('.page') || pages[0];
  pages.forEach((p) => { p.hidden = p !== page; });
  tabs.forEach((t) => t.classList.toggle('on', t.dataset.tab === page.dataset.page));
  const tab = tabs.find((t) => t.dataset.tab === page.dataset.page);
  document.title = page.dataset.page === 'home' ? 'Birr Production Technologies' : `${page.dataset.title || tab.textContent.replace(/^\W+/u, '')} · Birr Production Technologies`;
  document.body.classList.remove('menu-open');
  document.getElementById('menuBtn').setAttribute('aria-expanded', 'false');
  if (target && target !== page) target.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}
addEventListener('hashchange', show);
show();
// The browser jumps to #home/#about itself after load; put the page back at the top of the tab.
addEventListener('load', () => setTimeout(show, 0));

document.getElementById('menuBtn').addEventListener('click', (e) => {
  const open = document.body.classList.toggle('menu-open');
  e.currentTarget.setAttribute('aria-expanded', String(open));
});
document.getElementById('year').textContent = new Date().getFullYear();

const form = document.getElementById('contactForm');
// Spam guards. Bots that post straight to Web3Forms skip this page, so the real block is hCaptcha:
// it must be switched on in the Web3Forms dashboard (form settings, Block Spam: hCaptcha), and then
// Web3Forms rejects any message without a solved captcha. The checks below stop bots that fill the page.
// The hCaptcha script (free Web3Forms sitekey in index.html) loads only once the form is on screen.
const shownAt = { t: 0 };
let captchaLoading = false;
function loadCaptcha() {
  if (captchaLoading) return;
  captchaLoading = true;
  const sc = document.createElement('script');
  sc.src = 'https://js.hcaptcha.com/1/api.js'; sc.async = true; sc.defer = true;
  document.head.appendChild(sc);
}
new IntersectionObserver((ents) => {
  if (ents.some((x) => x.isIntersecting)) { if (!shownAt.t) shownAt.t = performance.now(); loadCaptcha(); }
}).observe(form);
form.addEventListener('focusin', () => { if (!shownAt.t) shownAt.t = performance.now(); loadCaptcha(); });
const LINK = /(https?:\/\/|www\.|\[url|<a\s)/i;
function spamReason(f) {
  const name = String(f.get('name') || ''), msg = String(f.get('message') || ''), org = String(f.get('org') || '');
  if (f.get('botcheck')) return 'bot';
  if (!shownAt.t || performance.now() - shownAt.t < 4000) return 'fast';
  if (LINK.test(name) || LINK.test(org)) return 'link';
  if ((msg.match(new RegExp(LINK.source, 'gi')) || []).length > 2) return 'links';
  return '';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(form), note = document.getElementById('contactNote'), btn = form.querySelector('button');
  const org = (f.get('org') || '').trim();
  if (!GOOGLE_FORM.ready) {
    note.className = 'small err';
    note.textContent = 'Our online form is being set up and will be ready very soon. Please check back shortly.';
    return;
  }
  const why = spamReason(f);
  if (why === 'link' || why === 'links') {
    note.className = 'small err';
    note.textContent = 'Please leave out web links (up to two in the message), then send again.';
    return;
  }
  if (why) { // looks automated: act as if sent, send nothing
    form.reset(); if (window.hcaptcha) try { window.hcaptcha.reset(); } catch { /* not rendered */ }
    note.className = 'small ok';
    note.textContent = '✅ Thank you! Your message was sent. We usually reply within one business day.';
    return;
  }
  const token = String(f.get('h-captcha-response') || '');
  if (!token) {
    note.className = 'small err';
    note.textContent = 'Please tick “I am human” above the Send button.';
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
    let sent = false;
    try {
      const w = new FormData();
      for (const [k, v] of Object.entries({
        access_key: WEB3FORMS_KEY, subject: `Website message: ${f.get('topic')}`, from_name: 'birrprotech.com',
        name: f.get('name'), email: f.get('email'), organization: org || 'Not given', phone: f.get('phone') || 'Not given',
        topic: f.get('topic'), message: f.get('message'), 'h-captcha-response': token,
      })) w.append(k, v);
      const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { Accept: 'application/json' }, body: w });
      sent = (await r.json()).success === true;
    } catch { /* fall back below */ }
    // Record in the Google spreadsheet too. Google Forms does not allow reading the reply cross-site,
    // so a finished request counts as sent; if Web3Forms failed, this one must go through.
    try { await fetch(GOOGLE_FORM.action, { method: 'POST', mode: 'no-cors', body: data }); } catch (err) { if (!sent) throw err; }
    form.reset();
    note.className = 'small ok';
    note.textContent = '✅ Thank you! Your message was sent. We usually reply within one business day.';
  } catch {
    note.className = 'small err';
    note.textContent = 'Sorry, the message could not be sent. Please check your connection and try again.';
  } finally {
    btn.disabled = false;
    if (window.hcaptcha) try { window.hcaptcha.reset(); } catch { /* not rendered */ }
  }
});

// ---------- Scroll effects: progress bar, solid header, reveal-on-scroll, hero depth, count-up ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const progress = document.getElementById('progress');
let ticking = false;
function onScroll() {
  ticking = false;
  const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  progress.style.setProperty('--p', max > 0 ? Math.min(1, y / max) : 0);
  document.body.classList.toggle('scrolled', y > 12);
  if (!calm && y < 900) document.documentElement.style.setProperty('--sy', y);
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('hashchange', () => requestAnimationFrame(onScroll));
onScroll();

const REVEAL = '.page > h1, .page > .lead, .section-head, .work-strip .shot, .cards .card, .stats > div, .band, .industries, .project, '
  + '.area, .leader, .mv-card, .split > div > p, .faq details, .contact, .contact-info li, .trust, .games-hero';
if (!calm && 'IntersectionObserver' in window) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      e.target.classList.add('in');
      seen.unobserve(e.target);
      const n = e.target.querySelector('[data-count]');
      if (n) countUp(n);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  document.querySelectorAll(REVEAL).forEach((el) => {
    // Stagger siblings in a grid so cards arrive one after another.
    const sibs = [...el.parentElement.children].filter((c) => c.matches(REVEAL));
    el.style.setProperty('--d', Math.min(sibs.indexOf(el), 6));
    el.classList.add('reveal');
    seen.observe(el);
  });
}
function countUp(el) {
  const end = Number(el.dataset.count), t0 = performance.now(), dur = 1100;
  (function step(t) {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

// ---------- Installable app: offline support and an "Install the app" button where the browser allows it ----------
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));
let installPrompt = null;
const installBtn = document.getElementById('installBtn');
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; installBtn.hidden = false; });
installBtn.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => {});
  installPrompt = null; installBtn.hidden = true;
});
addEventListener('appinstalled', () => { installBtn.hidden = true; });
