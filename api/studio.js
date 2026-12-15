const { get, head, put, del, BlobNotFoundError, BlobPreconditionFailedError } = require('@vercel/blob');
const { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const seed = require('../portfolio.js');
const derive = promisify(scrypt);
const categories = new Set(['Bedroom','Kitchen','Living Hall','Office','Dining','Bath Area','Learning Spaces']);
const imageKey = /^upload-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const authFile = 'studio/access.json';
const galleryFile = 'studio/gallery.json';
const photoPath = id => 'studio/photos/' + id + '.webp';
const digest = value => createHash('sha256').update(value).digest('hex');
const sessionSeconds = 8 * 3600;
const conflict = 'The saved project list has changed. Refresh the list before editing it again.';
const unavailable = 'Studio sign-in is unavailable. Please check the Vercel configuration.';
const denied = 'Your session has ended. Please sign in again.';
const reject = (status, message) => { throw Object.assign(new Error(message), { httpStatus: status }); };

async function read(path) {
  // Compressed JSON responses can carry a weak ETag unsuitable for If-Match.
  const file = await get(path, {access:'private', useCache:false, headers:{'accept-encoding':'identity'}});
  if (!file) return null;
  if (!file.blob.etag || !file.stream) throw new Error('Invalid store response');
  return { value: await new Response(file.stream).json(), etag:file.blob.etag };
}

// A new gallery and the first session are create-only. Subsequent writes must match the last read.
async function write(path, value, etag) {
  try {
    return await put(path, JSON.stringify(value), {
      access:'private', addRandomSuffix:false, contentType:'application/json',
      ...(etag ? {allowOverwrite:true, ifMatch:etag} : {allowOverwrite:false})
    });
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError || /already exists|precondition failed/i.test(error.message)) {
      reject(409, path === galleryFile ? 'Storage changed during the save. Your form is still open. Try saving again.' : 'Sign-in state changed. Please retry.');
    }
    throw error;
  }
}

async function gallery(forUpdate = false) {
  // Capture the store's own revision before reading the document. A concurrent
  // writer between these calls will fail the conditional put, never be overwritten.
  let etag;
  if (forUpdate) {
    try {
      etag = (await head(galleryFile)).etag;
      if (!etag) throw new Error('Missing gallery revision');
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
  }
  const file = await read(galleryFile);
  if (forUpdate && Boolean(file) !== Boolean(etag)) reject(409, conflict);
  const rows = file ? file.value : seed;
  if (!Array.isArray(rows)) throw new Error('Invalid gallery');
  return { rows, version:digest(JSON.stringify(rows)), etag };
}

async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const hash = await derive(password, salt, 32, { N:32768, r:8, p:3, maxmem:64*1024*1024 });
  return salt + '.' + hash.toString('hex');
}

function same(a,b) {
  return timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
}

function setSession(res, id) {
  res.setHeader('Set-Cookie', '__Host-studio=' + id + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + (id ? sessionSeconds : 0));
}

let initialHash;
async function configuration() {
  const username = process.env.ADMIN_USERNAME?.trim() || 'admin';
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const initial = process.env.ADMIN_PASSWORD || '';
  if (hash ? !/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(hash) : initial.length < 14 || initial.length > 256) {
    reject(503, unavailable);
  }
  // A Vercel password reset also invalidates all previously issued sessions.
  if (!hash && !initialHash) initialHash = passwordHash(initial, digest('shapes-and-shades:' + username).slice(0,32));
  const verifier = hash || await initialHash;
  return {username, hash:verifier, generation:digest(JSON.stringify([username,verifier]))};
}

async function authenticate(req, res, action, body) {
  const config = await configuration();
  const cookie = /(?:^|;\s*)__Host-studio=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  if (!cookie && action !== 'login') reject(401, denied);
  const file = await read(authFile);
  const now = Date.now();
  const state = file?.value.generation === config.generation ? file.value :
    {generation:config.generation, sessions:[], failures:[], hash:config.hash};
  state.sessions = state.sessions.filter(item => item.until > now);
  const valid = cookie && state.sessions.some(item => same(item.id, digest(cookie)));
  if (action !== 'login' && !valid) reject(401, denied);
  const dropCurrent = () => {
    state.sessions = state.sessions.filter(item => item.id !== digest(cookie || ''));
  };
  if (action === 'logout') {
    dropCurrent();
    await write(authFile, state, file.etag);
    setSession(res, '');
    return;
  }
  if (action !== 'login' && action !== 'password') return;

  const ip = digest(String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim());
  state.failures = state.failures.filter(f => f.at > now - 10*60*1000);
  if (state.failures.filter(f => f.ip === ip).length >= 7 || state.failures.length >= 50) {
    res.setHeader('Retry-After', '600');
    reject(429, 'Too many attempts. Try again in 10 minutes.');
  }
  const password = typeof body.password === 'string' && body.password.length <= 256 ? body.password : '';
  const user = action === 'password' ? config.username : String(body.username || '').trim();
  const correct = same(await passwordHash(password, state.hash.split('.')[0]), state.hash);
  if (!correct || !same(user, config.username)) {
    state.failures.push({ip, at:now});
    await write(authFile, state, file?.etag);
    reject(401, 'Incorrect username or password.');
  }
  if (action === 'password') {
    if (typeof body.next !== 'string' || body.next.trim().length < 14 || body.next.length > 256 || body.next === password) {
      reject(400, 'Choose a different password of at least 14 characters.');
    }
    state.hash = await passwordHash(body.next);
    state.sessions = [];
  }
  state.failures = state.failures.filter(f => f.ip !== ip);
  const id = randomBytes(32).toString('hex');
  dropCurrent();
  state.sessions = state.sessions.slice(-4);
  state.sessions.push({id:digest(id), until:now + sessionSeconds*1000});
  await write(authFile, state, file?.etag);
  setSession(res, id);
}

function decodeImage(value) {
  if (typeof value !== 'string' || value.length > 4000000 || /[^A-Za-z0-9+/=]/.test(value)) {
    reject(400, 'Choose a smaller WebP photo.');
  }
  const data = Buffer.from(value, 'base64');
  if (data.length < 24 || data.toString('latin1',0,4) !== 'RIFF' ||
      data.readUInt32LE(4) + 8 !== data.length || data.toString('latin1',8,12) !== 'WEBP' ||
      !['VP8 ', 'VP8L', 'VP8X'].includes(data.toString('latin1',12,16))) reject(400, 'Invalid WebP photo.');
  return data;
}

async function change(action, body) {
  const { rows, version, etag } = await gallery(true);
  if (body.version !== version) reject(409, conflict);
  const next = rows.slice();
  const index = rows.findIndex(row => row[0] === body.id);
  const old = rows[index];
  if ((action === 'delete' || body.id !== null) && !old) reject(404,'Project not found.');
  let replacement;
  if (action === 'delete') {
    next.splice(index, 1);
  } else {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const alt = typeof body.description === 'string' ? body.description.trim() : '';
    if (!title || title.length > 85 || alt.length > 350 || !categories.has(body.category) ||
        typeof body.featured !== 'boolean' || (!old && !body.image)) reject(400, 'Check your project name, photo and category.');
    if (body.image) {
      const photo = decodeImage(body.image);
      replacement = 'upload-' + randomUUID();
      await put(photoPath(replacement), photo, {access:'private', contentType:'image/webp', addRandomSuffix:false, allowOverwrite:false});
    }
    const rank = body.featured ? (old?.[4] || 1 + rows.reduce((max,row) => Math.max(max,row[4]),0)) : 0;
    const row = [old?.[0] || replacement, title, body.category, alt || title, rank, replacement || old[5]];
    if (old) next[index] = row;
    else next.unshift(row);
  }
  try {
    await write(galleryFile, next, etag);
  } catch (error) {
    // Only clean up a definitely rejected upload. An interrupted response may already have committed.
    if (replacement && error.httpStatus === 409) await del(photoPath(replacement)).catch(() => {});
    throw error;
  }
  if (old && imageKey.test(old[5]) && !next.some(row => row[5] === old[5])) {
    await del(photoPath(old[5])).catch(() => {});
  }
  return {rows:next,version:digest(JSON.stringify(next))};
}

module.exports = async function studio(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const json = (status, data) => {
    res.statusCode = status;
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url, 'https://studio.local');
    const action = url.searchParams.get('action');
    const connected = Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
    if (req.method === 'GET' && (action === 'gallery' || action === 'image')) {
      res.setHeader('Access-Control-Allow-Origin','*');
      if (action === 'gallery') {
        const rows = connected ? (await gallery()).rows : seed;
        return json(200, {rows});
      }
      const id = url.searchParams.get('id');
      if (!connected || !imageKey.test(id)) reject(404, 'Photo not found.');
      const photo = await get(photoPath(id), {access:'private',useCache:false});
      if (!photo) reject(404, 'Photo not found.');
      res.setHeader('Content-Type','image/webp');
      res.setHeader('Cache-Control','public, max-age=86400, s-maxage=86400');
      return res.end(Buffer.from(await new Response(photo.stream).arrayBuffer()));
    }
    if (req.method !== 'POST' || !['login','logout','password','session','save','delete'].includes(action)) reject(405,'Method not allowed.');
    const host = req.headers.host;
    const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && !process.env.VERCEL ? 'http' : 'https';
    if (req.headers.origin !== protocol + '://' + host || req.headers['x-studio'] !== '1' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json') reject(403,'Open the admin panel on the studio website.');
    if (!connected) reject(503, unavailable);
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) reject(400,'Invalid request.');
    await authenticate(req,res,action,body);
    if (action === 'password' || action === 'logout') return json(200,{ok:true});
    if (action === 'save' || action === 'delete') return json(200,await change(action,body));
    const { rows,version } = await gallery();
    return json(200,{rows,version});
  } catch (error) {
    if (error.httpStatus) return json(error.httpStatus, {error:error.message});
    console.error('Studio request failed',error.name);
    return json(503, {error:'Could not reach studio storage. Refresh and try again.'});
  }
};
