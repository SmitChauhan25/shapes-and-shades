const $ = selector => document.querySelector(selector);
const dock = $('.menu-dock');
const trigger = $('.menu-trigger');
const panel = $('#studio-menu');
if (['smitchauhan25.github.io','shapes-and-shades-designstudio.aheadduet3.chatgpt.site'].includes(location.hostname)) {
  panel.querySelector('.admin-link').href = 'https://shapes-and-shades.vercel.app/admin/';
}
const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function toggleMenu(open) {
  dock.classList.toggle('is-open', open);
  trigger.setAttribute('aria-expanded', String(open));
  trigger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  panel.inert = !open;
}
trigger.addEventListener('click', () => toggleMenu(panel.inert));
document.addEventListener('pointerdown', event => {
  if (!dock.contains(event.target) && !panel.inert) toggleMenu(false);
});
document.addEventListener('focusin', event => {
  if (!dock.contains(event.target) && !panel.inert) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.inert) {
    toggleMenu(false);
    trigger.focus();
  }
});

let framePending = false;
function updateRing() {
  const distance = root.scrollHeight - innerHeight;
  const progress = distance > 0 ? Math.max(0, Math.min(1, scrollY / distance)) : 0;
  trigger.style.setProperty('--scroll-angle', (progress * 360) + 'deg');
  framePending = false;
}
function queueRing() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(updateRing);
}
addEventListener('scroll', queueRing, {passive:true});
addEventListener('resize', queueRing);
new ResizeObserver(queueRing).observe(document.body);
updateRing();

const studioFiles = new Set(['index.html','projects.html','about.html','services.html','contact.html']);
const studioDirectory = new URL('.', location.href).href;
document.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
  const url = new URL(link.href);
  if (!['http:','https:','file:'].includes(url.protocol) || new URL('.',url).href !== studioDirectory ||
      !studioFiles.has(url.pathname.split('/').pop()) || url.hash) return;
  if (url.href === location.href) {
    event.preventDefault();
    toggleMenu(false);
    trigger.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:reduceMotion.matches?'instant':'smooth'});
    return;
  }
  if (reduceMotion.matches) return;
  event.preventDefault();
  if (root.classList.contains('leaving')) return;
  toggleMenu(false);
  try { sessionStorage.setItem('studio-next-page',url.pathname); } catch {}
  root.classList.remove('entering');
  root.classList.add('leaving');
  window.setTimeout(() => location.assign(url.href), 320);
});
window.addEventListener('pageshow', event => {
  root.classList.remove('leaving');
  if (event.persisted) {
    root.classList.remove('entering');
    toggleMenu(false);
    queueRing();
  }
});

if ($('#studio')) portfolioReady.then(startShowcase);

function startShowcase() {
  const showcase = $('.home-showcase');
  const frames = [$('.feature-photos'), $('.word-image.first'), $('.word-image.second')];
  const scenes = designs.filter(item => item[4] > 0).sort((a,b) => a[4] - b[4]);
  const featured = scenes.length ? scenes : designs;
  const studioImages = document.querySelectorAll('.studio-img img');
  if (designs.length) {
    studioImages.forEach((img, index) => {
      const item = designs.find(row => row[0] === img.dataset.key) || designs[index % designs.length];
      img.src = projectImage(item);
      img.alt = item[3];
    });
    startStudio();
    document.querySelectorAll('.intro-stack img').forEach((img, index) => {
      img.src = projectImage(featured[[1,3,0][index] % featured.length]);
    });
  } else {
    $('#intro').hidden = true;
    $('#studio').hidden = true;
  }
  if (!scenes.length) {
    $('.feature-scene').hidden = true;
    document.querySelectorAll('.word-image').forEach(frame => { frame.hidden = true; });
    return;
  }
  frames.forEach((frame, index) => {
    const item = scenes[[0,1,3][index] % scenes.length];
    frame.firstElementChild.src = projectImage(item);
    frame.firstElementChild.alt = index ? '' : item[3];
  });
  $('#scene').textContent = scenes[0][1];
  $('.feature-bar .slider').hidden = scenes.length === 1;
  const playback = $('#playback');
  $('#total').textContent = scenes.length;
  let scene = 0;
  let paused = reduceMotion.matches;
  let inView = false;
  let timer;
  let request = 0;

  function scheduleSlide() {
    clearTimeout(timer);
    if (scenes.length < 2 || paused || !inView || document.hidden || !$('#intro').hidden) return;
    timer = setTimeout(() => moveScene(1), 5000);
  }

  async function updateFrame(frame, index, ticket) {
    const item = scenes[index];
    const image = new Image();
    image.src = projectImage(item);
    image.alt = frame === frames[0] ? item[3] : '';
    try {
      await image.decode();
    } catch {
      return;
    }
    if (ticket !== request) return;
    // Keep the outgoing image underneath until its replacement has faded in.
    if (frame.children.length > 1) frame.firstElementChild.remove();
    frame.lastElementChild.setAttribute('aria-hidden', 'true');
    image.className = 'incoming';
    frame.append(image);
    if (frame === frames[0]) {
      $('#scene').textContent = item[1];
      $('#number').textContent = String(index + 1).padStart(2, '0');
    }
  }

  function moveScene(step) {
    scene = (scene + step + scenes.length) % scenes.length;
    const ticket = ++request;
    updateFrame(frames[0], scene, ticket);
    updateFrame(frames[1], (scene + 1) % scenes.length, ticket);
    updateFrame(frames[2], (scene + 3) % scenes.length, ticket);
    scheduleSlide();
  }

  function setPlayback(stop) {
    paused = stop;
    showcase.classList.toggle('paused', paused);
    playback.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
    $('#scene').setAttribute('aria-live', paused ? 'polite' : 'off');
    scheduleSlide();
  }

  $('#prev').onclick = () => moveScene(-1);
  $('#next').onclick = () => moveScene(1);
  playback.onclick = () => setPlayback(!paused);
  reduceMotion.addEventListener('change', event => setPlayback(event.matches));
  document.addEventListener('visibilitychange', scheduleSlide);
  new MutationObserver(scheduleSlide).observe($('#intro'), {attributeFilter:['hidden']});
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    scheduleSlide();
  }).observe(showcase);
  setPlayback(paused);

}

function startStudio() {
  const studioMotion = matchMedia('(min-width:761px) and (prefers-reduced-motion:no-preference)');
  const studioSteps = [...document.querySelectorAll('.studio-steps article')];
  const studioImages = [...document.querySelectorAll('.studio-img img')];
  let scheduled = false;
  function syncStudio() {
    scheduled = false;
    if (!studioMotion.matches) return;
    const box = $('#studio').getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - window.innerHeight)));
    const stage = Math.min(2, Math.floor(progress * 3));
    studioSteps.forEach((step,i) => {
      step.classList.toggle('on', i === stage);
      studioImages[i].classList.toggle('on', i === stage);
    });
    $('.step-line span').style.width = (stage + 1) * 100 / 3 + '%';
  }
  function queueStudio() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(syncStudio); }
  }
  addEventListener('scroll',queueStudio,{passive:true});
  addEventListener('resize',queueStudio);
  studioMotion.addEventListener('change',queueStudio);
  syncStudio();
}

const intro = $('#intro');
if (intro && !intro.hidden) {
  const dismiss = () => { intro.hidden = true; };
  $('#skip-intro').onclick = dismiss;
  intro.addEventListener('animationend', event => {
    if (event.target === intro) dismiss();
  });
  window.setTimeout(dismiss, 3100);
  window.addEventListener('pageshow', event => { if (event.persisted) dismiss(); });
}
