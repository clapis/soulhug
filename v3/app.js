/* ---------- 1. Helpers & URL handling ---------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => root.querySelectorAll(selector);

// Base URL of the site, derived from this script's location
const BASE = new URL('.', document.currentScript.src).href;

// Resolve an image file name to its URL inside /images
const asset = name =>
  name.startsWith('http')
    ? name
    : BASE + 'images/' + encodeURIComponent(name.replace(/^\/?images\//, '')).replace(/%2F/g, '/');

// Current path relative to BASE, e.g. "/", "/about", "/workshops"
const path =
  '/' +
  location.pathname
    .slice(new URL(BASE).pathname.length)
    .replace(/\/+$/, '')
    .replace(/\.html$/, '')
    .replace(/^index$/, '');

/* Compact header once the page is scrolled */
{
  const header = $('.site-header');
  const update = () => header?.classList.toggle('scrolled', window.scrollY > 40);
  update();
  addEventListener('scroll', update, { passive: true });
}

/* ---------- 2. Config ---------- */

const WEB3FORMS_URL = 'https://api.web3forms.com/submit';
const WEB3FORMS_KEY = '498e8bbd-1539-4034-a5c7-d5e505b3b578';
const CONTACT_EMAIL = 'hello@soulhug.nl';


/* ---------- 3. Mobile menu (header + footer markup lives in _includes/v3) ---------- */

function setupMobileMenu() {
  const toggle = $('.menu-toggle');
  const nav = $('.nav-links');

  const close = () => {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    toggle.classList.remove('active');
  };

  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    toggle.classList.toggle('active', open);
  });

  nav.addEventListener('click', e => {
    if (e.target.closest('a')) close();
  });
  window.addEventListener('pageshow', close);
  window.addEventListener('popstate', close);
}

/* ---------- 4. Data loading ---------- */

async function loadJSON(name) {
  const res = await fetch(BASE + 'content/' + name);
  if (!res.ok) throw Error('Could not load ' + name);
  return res.json();
}

/* ---------- 5. Events ---------- */

const formatEventDate = (date) => new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

function eventCard(e, past = false) {
  const img = e.image ? `<img src="${asset(e.image)}" alt="" loading="lazy">` : '';
  const date = e.date ? formatEventDate(e.date) : 'Weekly';
  const meta = [date, e.time, e.location].filter(Boolean).join(' · ');
  const href = e.bookingUrl || '';
  const external = href.startsWith('http') ? 'target="_blank" rel="noopener"' : '';
  const button = href
    ? `<a class="button event-button" href="${href}" ${external}>${e.button || 'Read more'} →</a>`
    : `<span class="coming-label">Details coming soon</span>`;

  return `
<article class="event-card ${past ? 'past' : ''}">
  ${img}
  <div class="event-body">
    <h3>${e.title}</h3>
    <p class="event-subtitle">${e.subtitle || ''}</p>
    ${e.description ? `<p class="event-description">${e.description}</p>` : ''}
    <p class="event-meta">${meta}</p>
    ${button}
  </div>
</article>`;
}

// Events without a date are recurring and always listed as "upcoming"
function filterEvents(events, tab) {
  const now = new Date();
  const endOfDay = e => new Date(e.date + 'T23:59:59');
  return events.filter(e => {
    if (!e.date) return tab === 'upcoming';
    return tab === 'past' ? endOfDay(e) < now : endOfDay(e) >= now;
  });
}

// Undated events last; upcoming ascending, past descending
function sortEvents(events, tab) {
  return events.sort((a, b) => {
    if (!a.date) return 1;
    if (!b.date) return -1;
    return tab === 'past' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
  });
}

async function renderEvents() {
  const el = $('#events-list');
  if (!el) return;

  const data = await loadJSON('events.json');
  let tab = 'upcoming';

  const render = () => {
    const events = sortEvents(filterEvents(data, tab), tab);
    el.innerHTML = events.length
      ? events.map(e => eventCard(e, tab === 'past')).join('')
      : '<p>No past sessions to show just yet.</p>';
  };

  $$('[data-event-tab]').forEach(button =>
    button.addEventListener('click', () => {
      tab = button.dataset.eventTab;
      $$('[data-event-tab]').forEach(b => {
        b.classList.toggle('active', b === button);
        b.setAttribute('aria-selected', String(b === button));
      });
      render();
    })
  );

  render();
}

/* ---------- 6. Testimonials ---------- */

function testimonialsTemplate(data) {
  const cards = data
    .map(
      t => `<article class="quote-card"><blockquote>“${t.quote}”</blockquote><p class="byline"><strong>${t.name}</strong> · ${t.activity} · ${t.date}</p></article>`
    )
    .join('');

  return `
<div class="testimonial-track">${cards}</div>
<div class="carousel-controls">
  <button type="button" data-test-prev aria-label="Previous review">←</button>
  <button type="button" data-test-next aria-label="Next review">→</button>
</div>`;
}

async function renderTestimonials() {
  const el = $('#testimonials');
  if (!el) return;

  const data = await loadJSON('testimonials.json');
  el.innerHTML = testimonialsTemplate(data);

  const track = $('.testimonial-track', el);
  const step = () => {
    const card = track.querySelector('.quote-card');
    return card ? card.getBoundingClientRect().width + 18 : 300;
  };
  const scroll = left => track.scrollBy({ left, behavior: 'smooth' });

  // Auto-advance (wrapping back to start) until the user hovers
  const timer = setInterval(() => {
    if (!el.matches(':hover')) scroll(step());
    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 8) {
      track.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, 6500);
  el.addEventListener('mouseenter', () => clearInterval(timer), { once: true });

  $('[data-test-next]', el).onclick = () => scroll(step());
  $('[data-test-prev]', el).onclick = () => scroll(-step());
}

/* ---------- 7. FAQs ---------- */

async function renderFaqs() {
  const home = $('#home-faqs');
  const all = $('#all-faqs');
  if (!home && !all) return;

  const data = await loadJSON('faqs.json');
  const html = items =>
    items
      .map(f => `<details class="faq-item"><summary>${f.question}</summary><p>${f.answer}</p></details>`)
      .join('');

  if (home) home.innerHTML = html(data.slice(0, 3));
  if (all) all.innerHTML = html(data);
}

/* ---------- 8. Gallery & lightbox ---------- */

function createLightbox() {
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.innerHTML =
    '<button class="lightbox-close" aria-label="Close">×</button>' +
    '<button class="lightbox-prev" aria-label="Previous image">‹</button>' +
    '<img alt="">' +
    '<button class="lightbox-next" aria-label="Next image">›</button>';
  document.body.append(box);
  return box;
}

async function renderGallery() {
  const el = $('#gallery');
  if (!el) return;

  const items = await loadJSON('gallery.json');
  el.innerHTML = items
    .map(
      (item, i) => `<figure class="gallery-item"><img src="${asset(item.image)}" alt="Soul Hug creative moment ${i + 1}" loading="lazy"></figure>`
    )
    .join('');

  const box = createLightbox();
  let index = 0;

  const show = i => {
    index = (i + items.length) % items.length;
    $('img', box).src = asset(items[index].image);
    box.classList.add('open');
    document.body.classList.add('no-scroll');
  };
  const close = () => {
    box.classList.remove('open');
    document.body.classList.remove('no-scroll');
  };

  el.addEventListener('click', e => {
    const img = e.target.closest('img');
    if (img) show([...el.querySelectorAll('img')].indexOf(img));
  });
  $('.lightbox-close', box).onclick = close;
  $('.lightbox-prev', box).onclick = () => show(index - 1);
  $('.lightbox-next', box).onclick = () => show(index + 1);
  box.addEventListener('click', e => {
    if (e.target === box) close();
  });
  document.addEventListener('keydown', e => {
    if (!box.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(index + 1);
    if (e.key === 'ArrowLeft') show(index - 1);
  });
}

/* ---------- 9. Forms ---------- */

function setupContactForms() {
  $$('[data-web3form]').forEach(form =>
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const status = form.querySelector('.form-status');
      const button = form.querySelector('button');

      button.disabled = true;
      status.textContent = 'Sending…';
      try {
        const res = await fetch(WEB3FORMS_URL, { method: 'POST', body: new FormData(form) });
        const json = await res.json();
        if (res.ok && json.success) {
          status.textContent = 'Thank you — your message has been sent.';
          form.reset();
        } else {
          status.textContent = `Your message could not be sent. Please try again or email ${CONTACT_EMAIL}.`;
        }
      } catch {
        status.textContent = `Could not send right now. Please email ${CONTACT_EMAIL}.`;
      } finally {
        button.disabled = false;
      }
    })
  );
}

function setupNewsletterForms() {
  const failure = `Sorry, your signup could not be sent. Please try again or email ${CONTACT_EMAIL}.`;

  $$('[data-newsletter]').forEach(form =>
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const status = form.parentElement.querySelector('.form-status');
      const button = form.querySelector('button');

      // Honeypot: bots fill the hidden field
      if (form.elements.company_website.value) {
        status.textContent = 'This signup could not be processed. Please try again.';
        return;
      }

      button.disabled = true;
      status.textContent = 'Sending…';
      try {
        const res = await fetch(WEB3FORMS_URL, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new FormData(form),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          form.reset();
          status.textContent = 'Thank you for subscribing - You will receive the next newsletter :-)';
        } else {
          status.textContent = failure;
        }
      } catch {
        status.textContent = failure;
      } finally {
        button.disabled = false;
      }
    })
  );
}

function setupForms() {
  setupContactForms();
  setupNewsletterForms();
}

/* ---------- 10. Site-wide fixes ---------- */

// Optional image overrides from content/site-images.json
async function applySiteImages() {
  try {
    const records = await loadJSON('site-images.json');
    const byKey = Object.fromEntries(records.map(r => [r.key, r.image]));
    $$('[data-site-image]').forEach(img => {
      const src = byKey[img.dataset.siteImage];
      if (src && img.src !== new URL(asset(src), location.href).href) img.src = asset(src);
    });
  } catch (err) {
    console.warn('Optional site image overrides could not be loaded.', err);
  }
}

// Redirect old embed anchor to the agenda section
function legacy() {
  if (location.hash === '#codeembed-1' && path === '/') {
    location.replace(BASE + '#agenda');
  }
}

/* ---------- 11. Init ---------- */

setupMobileMenu();
applySiteImages();
renderEvents();
renderTestimonials();
renderFaqs();
renderGallery();
setupForms();
legacy();
