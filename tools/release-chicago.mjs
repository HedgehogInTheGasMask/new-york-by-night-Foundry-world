// Publish Chicago Goy 1.0.0: create the GitHub release in chicago-goy-Foundry-world and upload the dist/chicago-v1.0.0 assets.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OWNER = 'HedgehogInTheGasMask';
const REPO = 'chicago-goy-Foundry-world';
const TAG = 'v1.0.0';
const TOKEN = execFileSync('bash', ['-lc', "printf 'protocol=https\\nhost=github.com\\n\\n' | git credential fill | grep '^password=' | cut -d= -f2"], { encoding: 'utf8' }).trim();
if (!TOKEN) throw new Error('no token from git credential fill');
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const H = { Authorization: `token ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

async function api(url, opts = {}) {
  const res = await fetch(url.startsWith('http') ? url : API + url, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${url} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
function upload(releaseId, file, name, type) {
  const url = `https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`;
  console.log('uploading', name, (fs.statSync(file).size / 1048576).toFixed(1) + 'MB');
  execFileSync('curl', ['-sS', '--fail-with-body', '--http1.1', '--retry', '3', '--max-time', '600', '-X', 'POST',
    '-H', `Authorization: token ${TOKEN}`, '-H', 'Accept: application/vnd.github+json', '-H', `Content-Type: ${type}`,
    '--data-binary', '@' + file, url], { stdio: ['ignore', 'inherit', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
  console.log('uploaded', name);
}

const existing = await api(`/releases/tags/${TAG}`).catch(() => null);
if (existing) throw new Error(`${TAG} release already exists`);
const created = await api('/releases', {
  method: 'POST',
  body: JSON.stringify({
    tag_name: TAG, target_commitish: 'main', name: 'Chicago Goy 1.0.0',
    body: fs.readFileSync('docs/CHICAGO-GOY-1.0.0.md', 'utf8'), draft: false, prerelease: false, make_latest: 'true',
  }),
});
console.log('created release', created.id, created.html_url);
const files = [
  ['world.json', 'application/json'], ['world.zip', 'application/zip'],
  ['ru-ru.json', 'application/json'], ['ru-ru.zip', 'application/zip'],
  ['gm-radio.json', 'application/json'], ['gm-radio.zip', 'application/zip'],
  ['vtm-v20-library.json', 'application/json'], ['vtm-v20-library.zip', 'application/zip'],
  ['RELEASE-NOTES.md', 'text/markdown'], ['SHA256SUMS.txt', 'text/plain'],
];
for (const [name, type] of files) upload(created.id, path.resolve('dist/chicago-v1.0.0', name), name, type);
const after = await api(`/releases/tags/${TAG}`);
console.log('assets now:', after.assets.map(a => `${a.name}:${a.size}:${a.state}`).join(', '));
console.log('PUBLISHED', after.html_url);
