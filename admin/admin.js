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
let version;
const passwordEditor = find('#password-editor');
const passwordField = find('#password');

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
    return 'Could not reach the studio. Check your connection and try again.';
  }
  return error.message;
}



function render() {
  const term = search.value.trim().toLowerCase();
  const visible = projects.filter(row => (!filter.value || row[2] === filter.value) &&
    (row[1] + ' ' + row[2]).toLowerCase().includes(term));
  find('#grid').replaceChildren(...visible.map(row => {
    const card = find('#card').content.cloneNode(true);
    const image = card.querySelector('img');
    image.src = projectImage(row);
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
function showProjects(data) {
  version = data.version;
  projects = data.rows;
  resetFilters();
  render();
  login.hidden = true;
  manager.hidden = false;
  find('#logout').hidden = false;
  find('#change-password').hidden = false;
  find('#add').focus({preventScroll:true});
}

function showLogin(reason = '') {
  session++;
  projects = [];
  version = null;
  editor.close();
  confirmation.close();
  passwordEditor.close();
  find('#grid').replaceChildren();
  find('#login-form').reset();
  find('#logout').hidden = true;
  find('#change-password').hidden = true;
  manager.hidden = true;
  login.hidden = false;
  message(statusMessage);
  message(find('#login-error'), reason);
  window.scrollTo(0,0);
}

function revealPassword(show) {
  passwordField.type = show ? 'text' : 'password';
  find('#reveal').textContent = show ? 'Hide' : 'Show';
  find('#reveal').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  find('#reveal').setAttribute('aria-pressed', String(show));
}
find('#reveal').onclick = () => revealPassword(passwordField.type === 'password');

find('#login-form').onsubmit = async event => {
  event.preventDefault();
  const submit = find('#sign-in');
  if (submit.disabled) return;
  message(find('#login-error'));
  submit.disabled = true;
  submit.textContent = 'Signing in…';
  const attempt = ++session;
  try {
    const data = await studioRequest('login', {username:find('#username').value.trim(), password:passwordField.value});
    if (attempt === session) showProjects(data);
  } catch (error) {
    message(find('#login-error'), errorText(error));
    passwordField.focus();
  } finally {
    passwordField.value = '';
    revealPassword(false);
    submit.disabled = false;
    submit.textContent = 'Sign in';
  }
};

find('#logout').onclick = async () => {
  const button = find('#logout');
  button.disabled = true;
  try {
    await studioRequest('logout');
    showLogin();
  } catch (error) {
    message(statusMessage, errorText(error));
  } finally { button.disabled = false; }
};

find('#change-password').onclick = () => {
  message(find('#password-error'));
  passwordEditor.showModal();
};
find('#close-password').onclick = () => passwordEditor.close();
passwordEditor.onclose = () => find('#password-form').reset();
find('#password-form').onsubmit = async event => {
  event.preventDefault();
  const next = find('#new-password').value;
  if (next !== find('#repeat-password').value) {
    message(find('#password-error'),'Passwords do not match.');
    return;
  }
  find('#change').disabled = true;
  try {
    await studioRequest('password', {password:find('#current').value,next});
    passwordEditor.close();
    message(statusMessage, 'Password changed. Other devices have been signed out.');
  } catch (error) {
    message(find('#password-error'),errorText(error));
  } finally { find('#change').disabled = false; }
};

window.addEventListener('pageshow', async event => {
  if (staticMirror) return;
  if (event.persisted) showLogin();
  const attempt = session;
  try {
    const data = await studioRequest('session');
    if (attempt === session) showProjects(data);
  } catch {
    // Stay on the sign-in form if the browser has no valid session.
  }
});

find('#refresh').onclick = async () => {
  const refresh = find('#refresh');
  const attempt = session;
  refresh.disabled = true;
  find('#grid').inert = true;
  find('#add').disabled = true;
  message(statusMessage, 'Checking for changes…');
  try {
    const data = await studioRequest('session');
    if (attempt !== session) return;
    projects = data.rows;
    version = data.version;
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
    preview.src = projectImage(row);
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
  for (const quality of [.88, .78, .65, .5]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob?.type !== 'image/webp') throw new Error('Use a recent version of Chrome or Edge to optimise this photo.');
    if (blob.size <= 3000000) return blob;
  }
  throw new Error('This photo is still too large. Choose a smaller photo.');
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
  try {
    const payload = {version, id:editing?.[0] || null, ...replacement};
    if (replacement && upload) payload.image = await encodePhoto(upload);
    const data = await studioRequest(replacement ? 'save' : 'delete',payload);
    if (attempt !== session) return;
    projects = data.rows;
    version = data.version;
    if (replacement) resetFilters();
    confirmation.close();
    editor.close();
    render();
    message(statusMessage, (replacement ? 'Project saved.' : 'Project removed.') + ' The live portfolio has been updated.');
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
  submitChange({
    title, category:find('#category').value, description:find('#description').value.trim(),
    featured:find('#featured').checked
  });
};
