if (staticMirror) location.replace(studioHost + '/admin/');

async function studioRequest(action, body = {}) {
  if (staticMirror) throw new Error('Open the studio admin on Vercel.');
  const res = await fetch('/api/studio?action=' + action, {
    method:'POST', credentials:'same-origin', redirect:'error', cache:'no-store',
    headers:{'Content-Type':'application/json', 'X-Studio':'1'},
    body:JSON.stringify(body), signal:AbortSignal.timeout(45000)
  });
  if (res.status === 413) throw new Error('The photo is too large. Choose a smaller image.');
  const result = await res.json().catch(() => null);
  if (res.status === 401 && !manager.hidden && result?.error?.startsWith('Your session')) {
    showLogin('Session expired. Sign in again.');
  }
  if (!res.ok || !result) {
    throw new Error(result?.error || 'The studio service is unavailable. Please try again.');
  }
  return result;
}

function encodePhoto(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Unable to read photo.'));
    reader.readAsDataURL(blob);
  });
}
