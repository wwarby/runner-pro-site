// Every page: the phone menu, and sections that fade in as they scroll into view
const header = document.querySelector('.site-header'), menu = header.querySelector('.menu-toggle');
const show = open => { header.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.addEventListener('click', () => show(!header.classList.contains('open')));
header.querySelector('.nav').addEventListener('click', event => { if (event.target.closest('a')) show(false); });
addEventListener('keydown', event => { if (event.key === 'Escape') show(false); });
matchMedia('(min-width:761px)').addEventListener('change', () => show(false));

if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
  const seen = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => { if (isIntersecting) { target.classList.add('seen'); seen.unobserve(target); } }), { rootMargin: '0px 0px -6% 0px' });
  for (const e of document.querySelectorAll('[data-reveal]')) if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('reveal'); seen.observe(e); }
}
