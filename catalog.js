// Each row holds the stable ID, title, category, alt text, slideshow order and image key.
const categories = ['Bedroom', 'Kitchen', 'Living Hall', 'Office', 'Dining', 'Bath Area', 'Learning Spaces'];
const publicSite = 'https://smitchauhan25.github.io/shapes-and-shades/';
let assetBase = '';

function parsePortfolio(source) {
  const data = source.trim().match(/^const designs = (\[[\s\S]*\]);$/);
  if (!data) throw new Error('Unexpected portfolio format. Reload the site before editing.');
  const rows = JSON.parse(data[1]);
  const identifiers = new Set();
  const validKey = key => typeof key === 'string' && /^[a-z0-9-]+$/.test(key) && key !== 'mark';
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 6 || !validKey(row[0]) || identifiers.has(row[0]) ||
        typeof row[1] !== 'string' || !categories.includes(row[2]) || typeof row[3] !== 'string' ||
        !Number.isSafeInteger(row[4]) || row[4] < 0 || !validKey(row[5])) {
      throw new Error('A project has invalid data. Check the portfolio before saving.');
    }
    identifiers.add(row[0]);
  }
  return rows;
}

function projectImage(item) {
  return assetBase + 'assets/' + item[5] + '.webp';
}

// GitHub Pages publishes the gallery. The private studio preview follows its live copy.
async function loadPublishedPortfolio() {
  if (typeof designs === 'undefined' || location.hostname !== 'shapes-and-shades-designstudio.aheadduet3.chatgpt.site') return;
  try {
    const response = await fetch(publicSite + 'portfolio.js', {
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(4000)
    });
    if (!response.ok) return;
    const published = parsePortfolio(await response.text());
    designs.splice(0, designs.length, ...published);
    assetBase = publicSite;
  } catch {
    // The bundled gallery is available even if the public site is offline.
  }
}
const portfolioReady = loadPublishedPortfolio();
