const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
const header = document.querySelector('.site-header');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (toggle) {
  toggle.addEventListener('click', () => {
    const isOpen = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', isOpen);
    toggle.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  });
}
document.querySelectorAll('.nav a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('is-open');
  toggle?.setAttribute('aria-expanded', 'false');
}));
document.querySelector('#year').textContent = new Date().getFullYear();

// Urgency banner countdown. Puerto Rico is fixed AST (UTC-4, no DST), so
// anchoring the deadline instant to -04:00 gives an exact whole-day count
// without needing a timezone library.
const urgencyDeadline = new Date('2026-12-31T23:59:59-04:00');
const urgencyDaysEl = document.querySelector('#urgency-days');
const urgencyLabelEl = document.querySelector('#urgency-label');
const updateUrgencyCountdown = () => {
  if (!urgencyDaysEl) return;
  const daysRemaining = Math.ceil((urgencyDeadline - new Date()) / 86400000);
  if (daysRemaining > 0) {
    urgencyDaysEl.textContent = daysRemaining;
    urgencyLabelEl.textContent = `Days Remaining — Act 60 Filing Deadline: December 31, 2026`;
  } else {
    urgencyDaysEl.textContent = '';
    urgencyLabelEl.textContent = 'The December 31, 2026 filing deadline has passed — ask about Track 2 options';
  }
};
updateUrgencyCountdown();
setInterval(updateUrgencyCountdown, 60 * 60 * 1000);

// Smooth wheel scrolling on desktop; touch devices keep native scrolling.
const lenis = !reduceMotion && window.Lenis ? new Lenis({ autoRaf: true, lerp: 0.085, wheelMultiplier: 0.95 }) : null;

// In-page anchors land below the sticky header.
document.querySelectorAll('a[href^="#"]:not(.skip-link)').forEach(link => link.addEventListener('click', event => {
  const target = document.querySelector(link.getAttribute('href'));
  if (!target) return;
  event.preventDefault();
  const offset = -header.offsetHeight;
  if (lenis) {
    lenis.scrollTo(target, { offset, duration: 1.3 });
  } else {
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY + offset, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}));

// Brevo booking popup; falls back to the plain link if the Brevo script fails to load.
document.querySelectorAll('.booking-button').forEach(button => button.addEventListener('click', event => {
  if (!window.BrevoBookingPage) return;
  event.preventDefault();
  BrevoBookingPage.initStaticButton({ url: button.href });
}));

// ─── Analytics (Google Tag Manager) ─────────────────────────────────────────
// Every CTA carries id="cta-…" plus data-cta / data-cta-section / data-cta-type.
// One delegated listener pushes a `cta_click` event to the dataLayer, so GTM
// can measure any button with a single Custom Event trigger — or per button via
// the cta_id variable / Click ID — without touching this file again.
// Lead forms push `lead_form_open`, `lead_form_submit` and `lead_form_error`.
window.dataLayer = window.dataLayer || [];
const track = (event, data) => window.dataLayer.push({ event, ...data });

document.addEventListener('click', event => {
  const el = event.target.closest('[data-cta]');
  if (!el) return;
  track('cta_click', {
    cta_id: el.dataset.cta,
    cta_section: el.dataset.ctaSection || '',
    cta_type: el.dataset.ctaType || '',
    cta_text: el.textContent.replace(/\s+/g, ' ').replace(/[→↗✉☏]/g, '').trim(),
    cta_url: el.getAttribute('href') || '',
  });
}, true);

// ─── Lead forms ─────────────────────────────────────────────────────────────
// Shared submit for every lead form (modal and hero): validates, posts to
// /api/consultation-lead and reports the result to the dataLayer.
// Resolves true when the lead was accepted.
const sendLead = async (form, formId, ctaId) => {
  const status = form.querySelector('.lead-status');
  const submit = form.querySelector('[type="submit"]');
  const data = Object.fromEntries(new FormData(form));
  if (!data.fullName.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email.trim())) {
    status.textContent = 'Please enter your full name and a valid email.';
    return false;
  }
  const params = new URLSearchParams(location.search);
  const payload = {
    ...data,
    fullName: data.fullName.trim(),
    email: data.email.trim(),
    phone: data.phone?.trim() || undefined,
    pageUrl: location.href,
    utmSource: params.get('utm_source') || undefined,
    utmMedium: params.get('utm_medium') || undefined,
    utmCampaign: params.get('utm_campaign') || undefined,
  };
  submit.disabled = true;
  status.textContent = 'Sending…';
  try {
    const res = await fetch('/api/consultation-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) throw new Error(json.error || 'Something went wrong. Please try again.');
    // No personal data in the dataLayer — only which form converted.
    track('lead_form_submit', { form_id: formId, cta_id: ctaId });
    form.reset();
    status.textContent = '';
    return true;
  } catch (err) {
    status.textContent = err.message;
    track('lead_form_error', { form_id: formId, cta_id: ctaId });
    return false;
  } finally {
    submit.disabled = false;
  }
};

// Hero form: always visible, same endpoint and payload as the modal.
const heroLeadForm = document.querySelector('#hero-lead-form');
if (heroLeadForm) {
  const heroSuccess = heroLeadForm.parentElement.querySelector('.lead-success');
  heroLeadForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (await sendLead(heroLeadForm, heroLeadForm.elements.namedItem('form').value, 'hero-form')) {
      heroLeadForm.hidden = true;
      heroSuccess.hidden = false;
    }
  });
}

// Modal forms opened from the section CTAs.
const LEAD_FORMS = {
  'review-case': {
    title: 'Review My Relocation Case',
    intro: 'Tell us briefly about your situation. Ricky Díaz will review it personally.',
    phone: false,
  },
  'advisor-intro': {
    title: 'Request Advisor Introduction',
    intro: 'Share a few details and we will introduce you to the right Act 60 advisor for your case.',
    phone: true,
  },
};
const leadDialog = document.querySelector('#lead-dialog');
const leadForm = document.querySelector('#lead-form');
if (leadDialog && leadForm && typeof leadDialog.showModal === 'function') {
  const success = leadDialog.querySelector('.lead-success');
  const status = leadForm.querySelector('.lead-status');
  const phoneLabel = leadForm.querySelector('.lead-phone');
  let currentForm = 'review-case';
  let currentCta = '';

  const openLead = (formId, ctaId) => {
    const cfg = LEAD_FORMS[formId];
    if (!cfg) return;
    currentForm = formId;
    currentCta = ctaId || '';
    leadForm.elements.namedItem('form').value = formId;
    leadDialog.querySelector('#lead-dialog-title').textContent = cfg.title;
    leadDialog.querySelector('#lead-dialog-intro').textContent = cfg.intro;
    phoneLabel.hidden = !cfg.phone;
    leadForm.hidden = false;
    success.hidden = true;
    status.textContent = '';
    leadDialog.showModal();
    lenis?.stop();
    track('lead_form_open', { form_id: formId, cta_id: currentCta });
  };
  const closeLead = () => leadDialog.close();
  leadDialog.addEventListener('close', () => lenis?.start());

  document.querySelectorAll('.lead-form-open').forEach(button =>
    button.addEventListener('click', () => openLead(button.dataset.form, button.dataset.cta)));
  leadDialog.querySelector('.lead-dialog-close').addEventListener('click', closeLead);
  leadDialog.querySelector('.lead-dialog-done').addEventListener('click', closeLead);
  // Click on the backdrop closes the modal.
  leadDialog.addEventListener('click', event => { if (event.target === leadDialog) closeLead(); });

  leadForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (await sendLead(leadForm, currentForm, currentCta)) {
      leadForm.hidden = true;
      success.hidden = false;
    }
  });
}

// Pause smooth scrolling while the Brevo popup is open so the page behind it stays put.
if (lenis) {
  new MutationObserver(() => {
    document.querySelector('.brevo-overlay') ? lenis.stop() : lenis.start();
  }).observe(document.body, { childList: true });
}

// Header shadow, reading progress and a slow parallax on the hero symbol.
const heroSymbol = document.querySelector('.hero-symbol');
let ticking = false;
const onScroll = () => {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  header.classList.toggle('is-scrolled', y > 8);
  header.style.setProperty('--progress', max > 0 ? Math.min(y / max, 1) : 0);
  if (heroSymbol && !reduceMotion && y < window.innerHeight * 1.2) heroSymbol.style.translate = `0 ${y * 0.14}px`;
  ticking = false;
};
window.addEventListener('scroll', () => {
  if (!ticking) {
    ticking = true;
    requestAnimationFrame(onScroll);
  }
}, { passive: true });
onScroll();

// Scroll reveals: elements entering together are staggered, then released from the reveal styles.
const revealTargets = document.querySelectorAll('[data-reveal], [data-reveal-group] > *');
const finishReveal = element => element.classList.add('reveal-done');
if (reduceMotion || !('IntersectionObserver' in window)) {
  revealTargets.forEach(finishReveal);
} else {
  const observer = new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach((entry, index) => {
      const delay = Math.min(index * 90, 450);
      entry.target.style.setProperty('--reveal-delay', `${delay}ms`);
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
      setTimeout(() => finishReveal(entry.target), delay + 2600);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  revealTargets.forEach(element => observer.observe(element));
}
