// Every page: the phone menu, and sections that fade in as they scroll into view
const header = document.querySelector('.site-header'), menu = header.querySelector('.menu-toggle');
const show = open => { header.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.addEventListener('click', () => show(!header.classList.contains('open')));
header.querySelector('.nav').addEventListener('click', event => { if (event.target.closest('a')) show(false); });
addEventListener('keydown', event => { if (event.key === 'Escape') show(false); });
matchMedia('(min-width:761px)').addEventListener('change', () => show(false));

if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
  const seen = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => { if (isIntersecting) { target.classList.add('seen'); seen.unobserve(target); } }), { rootMargin: '0px 0px -6% 0px' });
  // Measured together before any is changed, so the page is laid out once
  const below = [...document.querySelectorAll('[data-reveal]')].filter(e => e.getBoundingClientRect().top > innerHeight);
  for (const e of below) { e.classList.add('reveal'); seen.observe(e); }
}

// A language picked here is kept, and what follows the address goes along
const keep = e => { try { localStorage.setItem('lang', e.dataset.language); } catch { /* storage is off: this page changes all the same */ } };
for (const languages of document.querySelectorAll('[data-languages]')) languages.addEventListener('change', () => {
  const [chosen] = languages.selectedOptions;
  keep(chosen);
  location.assign(chosen.value + location.search + location.hash);
});
for (const type of ['click', 'auxclick']) document.querySelector('.languages').addEventListener(type, event => { const link = event.target.closest('a'); if (link) keep(link); });
// Coming back with the back button, the menu says what this page is in
addEventListener('pageshow', () => { for (const option of document.querySelectorAll('[data-languages] option[selected]')) option.selected = true; });
