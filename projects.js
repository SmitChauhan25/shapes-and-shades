const previewSize = 8;

const dialog = $('#viewer');
let filter = 'All';
let expanded = false;
let current = 0;
function matchingDesigns() {
  return designs.filter(item => filter === 'All' || item[2] === filter);
}
function showDesign(index) {
  const items = matchingDesigns();
  current = (index + items.length) % items.length;
  const item = items[current];
  $('#viewimg').src = projectImage(item);
  $('#viewimg').alt = item[3];
  $('#viewtitle').textContent = item[1];
  $('#viewcat').textContent = item[2] + (items.length > 1 ? ' · ' + (current+1) + ' / ' + items.length : '');
  dialog.querySelector('.pair').hidden = items.length === 1;
  if (!dialog.open) dialog.showModal();
  document.body.style.overflow = 'hidden';
}
dialog.querySelector('.close').onclick = () => dialog.close();
dialog.addEventListener('close', () => { document.body.style.overflow = ''; });
dialog.addEventListener('click', e => {
  const r = dialog.getBoundingClientRect();
  if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
});
$('#vprev').onclick = () => showDesign(current - 1);
$('#vnext').onclick = () => showDesign(current + 1);
dialog.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') showDesign(current - 1);
  if (e.key === 'ArrowRight') showDesign(current + 1);
});
function renderGallery() {
  const items = matchingDesigns();
  $('#no-designs').hidden = items.length > 0;
  const canExpand = filter === 'All' && items.length > previewSize;
  const visible = canExpand && !expanded ? items.slice(0, previewSize) : items;
  $('#gallery').replaceChildren(...visible.map((item, index) => {
    const button = document.createElement('button');
    button.className = 'design';
    button.setAttribute('aria-label','View '+item[1]);
    const thumb = document.createElement('span');
    thumb.className = 'thumb';
    const img = new Image();
    img.loading = 'lazy';
    img.src = projectImage(item);
    img.alt = item[3];
    const zoom = document.createElement('span');
    zoom.className = 'zoom';
    zoom.setAttribute('aria-hidden','true');
    zoom.textContent = '+';
    thumb.append(img, zoom);
    const caption = document.createElement('span');
    caption.className = 'caption';
    const title = document.createElement('strong');
    title.textContent = item[1];
    const category = document.createElement('small');
    category.textContent = item[2];
    caption.append(title, category);
    button.append(thumb, caption);
    button.onclick = () => showDesign(index);
    return button;
  }));
  $('#more').hidden = !canExpand;
  $('#more').textContent = expanded ? 'Show fewer images' : 'View all ' + items.length + ' images';
}
document.querySelectorAll('[data-filter]').forEach(button => {
  button.onclick = () => {
    filter = button.dataset.filter;
    expanded = false;
    document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    renderGallery();
  };
});
$('#more').onclick = () => {
  expanded = !expanded;
  renderGallery();
  if (!expanded) $('#work').scrollIntoView();
  else $('#gallery').children[previewSize]?.focus();
};
portfolioReady.then(renderGallery);
