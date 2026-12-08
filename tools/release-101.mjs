// Publish Goldwater cuckold 1.0.1 from dist/v1.0.1.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OWNER = 'HedgehogInTheGasMask';
const REPO = 'new-york-by-night-Foundry-world';
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error('GH_TOKEN is required');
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
  execFileSync('curl', ['-sS', '--fail-with-body', '-X', 'POST', '-H', `Authorization: token ${TOKEN}`,
    '-H', 'Accept: application/vnd.github+json', '-H', `Content-Type: ${type}`,
    '--data-binary', '@' + file, url], { stdio: ['ignore', 'pipe', 'pipe'] });
  console.log('uploaded', name);
}

const existing = await api('/releases/tags/v1.0.1').catch(() => null);
if (existing) throw new Error('v1.0.1 release already exists');
const created = await api('/releases', {
  method: 'POST',
  body: JSON.stringify({
    tag_name: 'v1.0.1', target_commitish: 'main', name: 'Goldwater cuckold 1.0.1',
    body: fs.readFileSync('docs/RELEASE-NOTES-1.0.1.md', 'utf8'), draft: false, prerelease: false, make_latest: 'true',
  }),
});
const files = [
  ['world.json', 'application/json'], ['module.json', 'application/json'],
  ['world.zip', 'application/zip'], ['goldwater-assets.zip', 'application/zip'],
  ['fxmaster.json', 'application/json'], ['fxmaster-5.0.1.zip', 'application/zip'],
  ['RELEASE-NOTES.md', 'text/markdown'], ['SHA256SUMS.txt', 'text/plain'], ['world.zip.sha256', 'text/plain'],
];
for (const [name, type] of files) upload(created.id, path.resolve('dist/v1.0.1', name), name, type);
console.log('published 1.0.1', created.html_url);
