const find = selector => document.querySelector(selector);
const login = find('#login');
const manager = find('#manager');
const editor = find('#editor');
const confirmation = find('#confirmation');
const form = find('#project-form');
const file = find('#file');
const preview = find('#preview');
const filter = find('#filter');
const search = find('#search');
const save = find('#save');
const remove = find('#remove');
const statusMessage = find('#status');
let projects = [];
let editing = null;
let upload = null;
let objectURL = '';
let processing = false;
let saving = false;
let imageRequest = 0;
let session = 0;

for (const category of categories) {
  filter.add(new Option(category, category));
  find('#category').add(new Option(category, category));
}

function message(element, text = '') {
  element.textContent = text;
  element.hidden = !text;
}

function errorText(error) {
  if (error.name === 'TimeoutError' || error instanceof TypeError) {
    return 'Could not reach GitHub. Check your connection and try again.';
  }
  return error.message;
}

async function displayCover() {
  try {
    const data = await fetch('../portfolio.js');
    const cover = parsePortfolio(await data.text())[0];
    if (cover) find('#cover').src = '../assets/' + cover[5] + '.webp';
  } catch {
    find('#cover').hidden = true;
  }
}
displayCover();

function render() {
  const term = search.value.trim().toLowerCase();
  const visible = projects.filter(row => (!filter.value || row[2] === filter.value) &&
    (row[1] + ' ' + row[2]).toLowerCase().includes(term));
  find('#grid').replaceChildren(...visible.map(row => {
    const card = find('#card').content.cloneNode(true);
    const image = card.querySelector('img');
    image.src = github.previewURL(row);
    image.alt = row[3];
    card.querySelector('small').textContent = row[2];
    card.querySelector('h2').textContent = row[1];
    card.querySelector('.picture span').hidden = !row[4];
    const edit = card.querySelector('button');
    edit.setAttribute('aria-label', 'Edit ' + row[1]);
    edit.onclick = () => openEditor(row);
    return card;
  }));
  find('#count').textContent = visible.length + ' of ' + projects.length + ' projects';
  message(find('#empty'), visible.length ? '' : projects.length ? 'No matches. Try a different name or category.' : 'Add your first project to start the gallery.');
}

function resetFilters() {
  filter.value = '';
  search.value = '';
}

search.oninput = render;
filter.onchange = render;
find('#login-form').onsubmit = async event => {
  event.preventDefault();
  const token = find('#token');
  const submit = find('#sign-in');
  if (submit.disabled) return;
  message(find('#login-error'));
  submit.disabled = true;
  submit.textContent = 'Signing in…';
  const attempt = ++session;
  try {
    const loading = github.signIn(token.value.trim());
    token.value = '';
    const rows = await loading;
    if (attempt !== session) return;
    projects = rows;
    resetFilters();
    render();
    login.hidden = true;
    manager.hidden = false;
    find('#logout').hidden = false;
    find('#add').focus({preventScroll:true});
  } catch (error) {
    message(find('#login-error'), errorText(error));
  } finally {
    submit.disabled = false;
    submit.textContent = 'Sign in';
  }
};

function signOut() {
  session++;
  github.signOut();
  projects = [];
  editor.close();
  confirmation.close();
  find('#grid').replaceChildren();
  find('#token').value = '';
  find('#logout').hidden = true;
  manager.hidden = true;
  login.hidden = false;
  message(statusMessage);
  message(find('#login-error'));
  window.scrollTo(0,0);
}
find('#logout').onclick = signOut;
window.addEventListener('pagehide', signOut);

find('#refresh').onclick = async () => {
  const refresh = find('#refresh');
  const attempt = session;
  refresh.disabled = true;
  find('#grid').inert = true;
  find('#add').disabled = true;
  message(statusMessage, 'Checking GitHub…');
  try {
    const rows = await github.load();
    if (attempt !== session) return;
    projects = rows;
    render();
    message(statusMessage, 'Project list refreshed.');
  } catch (error) {
    message(statusMessage, errorText(error));
  } finally {
    refresh.disabled = false;
    find('#grid').inert = false;
    find('#add').disabled = false;
  }
};

function resetUpload() {
  imageRequest++;
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = '';
  upload = null;
  processing = false;
  preview.removeAttribute('src');
  preview.hidden = true;
}

function openEditor(row) {
  form.reset();
  resetUpload();
  editing = row;
  message(find('#form-error'));
  find('#form-title').textContent = row ? 'Edit project' : 'Add project';
  find('#title').value = row ? row[1] : '';
  find('#category').value = row ? row[2] : filter.value;
  find('#description').value = row ? row[3] : '';
  find('#featured').checked = row ? Boolean(row[4]) : true;
  remove.hidden = !row;
  if (row) {
    preview.src = github.previewURL(row);
    preview.hidden = false;
  }
  find('#choose').textContent = row ? 'Replace image' : 'Choose image';
  save.textContent = row ? 'Save changes' : 'Publish project';
  save.disabled = false;
  editor.showModal();
  editor.scrollTop = 0;
}

find('#add').onclick = () => openEditor(null);
find('#close').onclick = () => editor.close();
editor.onclose = resetUpload;
find('#cancel').onclick = () => confirmation.close();
for (const modal of [editor, confirmation]) {
  modal.oncancel = event => { if (saving) event.preventDefault(); };
}

async function optimise(input) {
  if (!['image/jpeg','image/png','image/webp'].includes(input.type) || input.size > 20 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG or WebP image up to 20 MB.');
  }
  const bitmap = await createImageBitmap(input).catch(() => null);
  if (!bitmap) throw new Error('This image could not be opened. Try another photo.');
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .88));
  if (blob?.type !== 'image/webp') throw new Error('Use a recent version of Chrome or Edge to optimise this photo.');
  return blob;
}

file.onchange = async () => {
  const input = file.files[0];
  if (!input) return;
  const ticket = ++imageRequest;
  processing = true;
  save.disabled = true;
  message(find('#form-error'));
  find('#choose').textContent = 'Preparing preview…';
  try {
    const result = await optimise(input);
    if (ticket !== imageRequest) return;
    if (objectURL) URL.revokeObjectURL(objectURL);
    upload = result;
    objectURL = URL.createObjectURL(result);
    preview.src = objectURL;
    preview.hidden = false;
  } catch (error) {
    if (ticket === imageRequest) message(find('#form-error'), errorText(error));
  } finally {
    if (ticket === imageRequest) {
      file.value = '';
      processing = false;
      save.disabled = false;
      find('#choose').textContent = preview.hidden ? 'Choose image' : 'Replace image';
    }
  }
};

remove.onclick = () => {
  message(find('#delete-error'));
  find('#confirm-text').textContent = 'Remove “' + editing[1] + '” and its image from the live portfolio and slideshow?';
  confirmation.showModal();
};

async function submitChange(replacement) {
  if (saving || (processing && replacement)) return;
  const button = replacement ? save : find('#confirm');
  const notice = find(replacement ? '#form-error' : '#delete-error');
  const attempt = session;
  const label = button.textContent;
  saving = true;
  const controls = [...document.querySelectorAll('dialog button, dialog fieldset')];
  controls.forEach(control => { control.disabled = true; });
  message(notice);
  button.textContent = replacement ? 'Saving…' : 'Deleting…';
  const next = projects.slice();
  if (!editing) next.unshift(replacement);
  else if (replacement) next[next.indexOf(editing)] = replacement;
  else next.splice(next.indexOf(editing), 1);
  try {
    await github.publish(next, editing, replacement, replacement ? upload : null);
    if (attempt !== session) return;
    projects = next;
    if (replacement) resetFilters();
    confirmation.close();
    editor.close();
    render();
    message(statusMessage, (replacement ? 'Project saved.' : 'Project removed.') + ' GitHub Pages will publish the changes shortly.');
    statusMessage.scrollIntoView({block:'nearest'});
  } catch (error) {
    message(notice, errorText(error));
    notice.scrollIntoView({block:'nearest'});
  } finally {
    saving = false;
    controls.forEach(control => { control.disabled = false; });
    button.textContent = label;
  }
}

find('#confirm').onclick = () => submitChange(null);
form.onsubmit = event => {
  event.preventDefault();
  const title = find('#title').value.trim();
  if (!title || (!editing && !upload)) {
    message(find('#form-error'), !title ? 'Enter a project name.' : 'Choose an image for this project.');
    return;
  }
  const newKey = upload ? 'project-' + crypto.randomUUID() : null;
  const id = editing ? editing[0] : newKey;
  const image = newKey || editing[5];
  const description = find('#description').value.trim() || title;
  let rank = 0;
  if (find('#featured').checked) {
    rank = editing?.[4] || 1 + Math.max(0, ...projects.map(row => row[4]));
  }
  submitChange([id, title, find('#category').value, description, rank, image]);
};
