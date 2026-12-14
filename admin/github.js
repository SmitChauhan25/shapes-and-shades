// Only the owner can manage this repository. GitHub authenticates and authorizes every write.
const github = (() => {
  const repo = '/repos/SmitChauhan25/shapes-and-shades';
  const ownerId = 232367876;
  let access = '';
  let base;
  let publishing = false;

  function signOut() {
    access = '';
    base = null;
  }

  async function request(path, method = 'GET', payload, raw = false) {
    const headers = {
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      Authorization: 'Bearer ' + access
    };
    if (payload) headers['Content-Type'] = 'application/json';
    const response = await fetch('https://api.github.com' + path, {
      method, headers, cache: 'no-store', credentials: 'omit', redirect: 'error',
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(60000)
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error('Your token is invalid or expired. Sign in with a new GitHub token.');
      if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0') {
        throw new Error('GitHub’s request limit was reached. Try again later.');
      }
      if (response.status === 403 || response.status === 404) {
        throw new Error('Check that your token includes shapes-and-shades and Contents access set to Read and write.');
      }
      if ([409,422].includes(response.status)) throw new Error('GitHub could not apply this change. Refresh the portfolio and check the latest version before trying again.');
      throw new Error('GitHub could not complete the request (' + response.status + '). Try again in a moment.');
    }
    return raw ? response.text() : response.json();
  }

  async function load() {
    const commit = await request(repo + '/commits/main');
    const source = await request(repo + '/contents/portfolio.js?ref=' + commit.sha, 'GET', undefined, true);
    const rows = parsePortfolio(source);
    base = { head: commit.sha, tree: commit.commit.tree.sha };
    return rows;
  }

  async function signIn(value) {
    signOut();
    if (!value.startsWith('github_pat_')) throw new Error('Enter a fine-grained GitHub access token from the setup link below.');
    access = value;
    try {
      const user = await request('/user');
      if (user.id !== ownerId) throw new Error('Only the repository owner, SmitChauhan25, can sign in.');
      const project = await request(repo);
      if (project.permissions?.push !== true) throw new Error('This account needs write access to shapes-and-shades.');
      return await load();
    } catch (error) {
      signOut();
      throw error;
    }
  }

  function previewURL(row) {
    return 'https://raw.githubusercontent.com/SmitChauhan25/shapes-and-shades/' + base.head + '/assets/' + row[5] + '.webp';
  }

  function encodeImage(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the image. Select it again.'));
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
  }

  async function publish(rows, original, replacement, photo) {
    if (!access || !base || publishing) throw new Error('Sign in again before saving.');
    publishing = true;
    try {
      const source = 'const designs = [\n  ' + rows.map(row => JSON.stringify(row)).join(',\n  ') + '\n];\n';
      parsePortfolio(source);
      const head = await request(repo + '/git/ref/heads/main');
      if (head.object.sha !== base.head) throw new Error('Another edit is already live. Close this form and refresh the project list before editing again.');

      const tree = [{path:'portfolio.js', mode:'100644', type:'blob', content:source}];
      if (photo) {
        const content = await encodeImage(photo);
        const blob = await request(repo + '/git/blobs', 'POST', {content, encoding:'base64'});
        tree.push({path:'assets/' + replacement[5] + '.webp', mode:'100644', type:'blob', sha:blob.sha});
      }
      if (original && !rows.some(row => row[5] === original[5])) {
        tree.push({path:'assets/' + original[5] + '.webp', mode:'100644', type:'blob', sha:null});
      }

      // A single fast-forward publishes the image and its gallery entry together.
      const next = await request(repo + '/git/trees', 'POST', {base_tree:base.tree, tree});
      const verb = !original ? 'Add' : replacement ? 'Edit' : 'Remove';
      const commit = await request(repo + '/git/commits', 'POST', {
        message: verb + ' portfolio project: ' + (replacement || original)[1],
        tree: next.sha,
        parents: [base.head]
      });
      try {
        await request(repo + '/git/refs/heads/main', 'PATCH', {sha:commit.sha, force:false});
      } catch {
        // A connection drop may occur after the server has advanced main.
        const latest = await request(repo + '/git/ref/heads/main').catch(() => null);
        if (latest?.object.sha !== commit.sha) {
          throw new Error('Could not confirm publication. Refresh the list before retrying. Check your token’s Contents write permission if the change is missing.');
        }
      }
      base = {head:commit.sha, tree:next.sha};
    } finally {
      publishing = false;
    }
  }
  return {signIn, signOut, load, previewURL, publish};
})();
