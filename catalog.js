// Each project contains an ID, title, category, image description, slideshow position and image key.
const categories = ['Bedroom','Kitchen','Living Hall','Office','Dining','Bath Area','Learning Spaces'];
const staticMirror = ['smitchauhan25.github.io','shapes-and-shades-designstudio.aheadduet3.chatgpt.site'].includes(location.hostname);
const studioHost = staticMirror ? 'https://shapes-and-shades.vercel.app' : '';

function projectImage(item) {
  const key = item[5];
  if (key.startsWith('upload-')) return studioHost + '/api/studio?action=image&id=' + encodeURIComponent(key);
  return (typeof designs === 'undefined' ? '../' : '') + 'assets/' + key + '.webp';
}

async function loadPublishedPortfolio() {
  if (typeof designs === 'undefined' || location.protocol === 'file:') return;
  try {
    const response = await fetch(studioHost + '/api/studio?action=gallery', {
      credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(5000)
    });
    if (!response.ok) return;
    const {rows} = await response.json();
    if (!Array.isArray(rows) || !rows.every(row => Array.isArray(row) && row.length === 6 &&
        categories.includes(row[2]) && /^[a-z0-9-]+$/.test(row[5]))) return;
    designs.splice(0,designs.length,...rows);
  } catch {
    // Keep the bundled projects available when the live gallery cannot be reached.
  }
}
const portfolioReady = loadPublishedPortfolio();
