portfolioReady.then(() => {
  const gallery = document.querySelector('.service-gallery');
  const list = document.querySelector('.service-list');
  if (!designs.length) {
    gallery.hidden = true;
    return;
  }
  const roomTypes = {living:'Living Hall', kitchen:'Kitchen', dining:'Dining', bedroom:'Bedroom', office:'Office', lounge:'Living Hall'};
  gallery.querySelectorAll('[data-room]').forEach((img, index) => {
    const item = designs.find(row => row[0] === img.dataset.key)
      || designs.find(row => row[2] === roomTypes[img.dataset.room])
      || designs[index % designs.length];
    img.src = projectImage(item);
    img.alt = item[3];
    img.dataset.title = item[1];
    img.classList.toggle('is-current', index === 0);
    img.setAttribute('aria-hidden', String(index !== 0));
  });
  const images = new Map([...gallery.querySelectorAll('[data-room]')].map(img => [img.dataset.room, img]));
  const caption = gallery.querySelector('.room-title');
  const playback = gallery.querySelector('.playback');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reducedMotion.matches;
  let visible = false;
  let timer;
  let request = 0;
  let current = gallery.querySelector('.is-current');
  caption.textContent = current.dataset.title;
  let selected = list.querySelector('details[open]');

  function schedule() {
    clearTimeout(timer);
    if (!paused && visible && !document.hidden) timer = setTimeout(advance, 5000);
  }

  function rooms() {
    const keys = selected ? selected.dataset.rooms.split(' ') : [...images.keys()];
    return keys.map(key => images.get(key)).filter(img => !img.complete || img.naturalWidth);
  }

  async function show(img) {
    const ticket = ++request;
    clearTimeout(timer);
    if (img && img !== current) {
      try { await img.decode(); } catch {
        if (ticket === request) schedule();
        return;
      }
      if (ticket !== request) return;
      gallery.querySelector('.is-previous')?.classList.remove('is-previous');
      current.classList.replace('is-current', 'is-previous');
      current.setAttribute('aria-hidden', 'true');
      img.classList.add('is-current');
      img.removeAttribute('aria-hidden');
      caption.textContent = img.dataset.title;
      current = img;
    }
    schedule();
  }

  function advance() {
    const sequence = rooms();
    show(sequence[(sequence.indexOf(current) + 1) % sequence.length]);
  }

  function setPaused(value) {
    paused = value;
    playback.textContent = paused ? 'Play' : 'Pause';
    playback.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
    schedule();
  }

  list.addEventListener('toggle', () => {
    const open = list.querySelector('details[open]');
    if (open === selected) return;
    selected = open;
    show(open ? rooms()[0] : current);
  }, true);

  gallery.querySelector('.slide-controls').hidden = false;
  gallery.querySelector('.next-room').addEventListener('click', advance);
  playback.addEventListener('click', () => setPaused(!paused));
  reducedMotion.addEventListener('change', event => setPaused(event.matches));
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(gallery);
  setPaused(paused);
});
