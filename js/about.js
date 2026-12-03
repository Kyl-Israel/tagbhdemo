(function () {
  'use strict';

  const header = document.querySelector('.site-header');
  const nav = document.querySelector('.about-nav');
  if (!nav) return;
  const links = Array.from(nav.querySelectorAll('a'));
  const sections = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });

  // The page links sit right below the header
  function measure() {
    if (header) document.documentElement.style.setProperty('--hdr', header.offsetHeight + 'px');
  }
  measure();
  window.addEventListener('resize', measure);

  function setActive(i) {
    links.forEach(function (a, n) {
      a.classList.toggle('is-active', n === i);
      if (n === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    // On phones the links scroll sideways; keep the current one in view
    const a = links[i];
    if (a && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' });
    }
  }

  // Highlight the part of the page being read
  let current = -1;
  function update() {
    const line = (header ? header.offsetHeight : 0) + nav.offsetHeight + 24;
    let i = 0;
    sections.forEach(function (s, n) { if (s && s.getBoundingClientRect().top <= line) i = n; });
    // At the very bottom, the last section counts as read
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) i = sections.length - 1;
    if (i !== current) { current = i; setActive(i); }
  }
  let ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }, { passive: true });
  update();
})();
