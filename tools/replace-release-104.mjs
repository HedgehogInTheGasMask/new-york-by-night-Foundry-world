// Replace assets and notes of the existing v1.0.4 GitHub release from dist/v1.0.4.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OWNER = 'HedgehogInTheGasMask';
const REPO = 'new-york-by-night-Foundry-world';
const TAG = 'v1.0.4';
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
  console.log('uploading', name, (fs.statSync(file).size / 1048576).toFixed(1) + 'MB');
  execFileSync('curl', ['-sS', '--fail-with-body', '--max-time', '2400', '-X', 'POST',
    '-H', `Authorization: token ${TOKEN}`, '-H', 'Accept: application/vnd.github+json', '-H', `Content-Type: ${type}`,
    '--data-binary', '@' + file, url], { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
  console.log('uploaded', name);
}

const rel = await api(`/releases/tags/${TAG}`);
console.log('release', rel.id, rel.html_url);
const notes = fs.readFileSync('docs/RELEASE-NOTES-1.0.4.md', 'utf8');
await api(`/releases/${rel.id}`, { method: 'PATCH', body: JSON.stringify({ body: notes }) });
for (const a of rel.assets) {
  console.log('deleting old asset', a.name);
  await api(`/releases/assets/${a.id}`, { method: 'DELETE' });
}
const files = [
  ['world.json', 'application/json'], ['module.json', 'application/json'],
  ['fxmaster.json', 'application/json'], ['RELEASE-NOTES.md', 'text/markdown'],
  ['SHA256SUMS.txt', 'text/plain'], ['world.zip.sha256', 'text/plain'],
  ['world.zip', 'application/zip'], ['fxmaster-5.0.1.zip', 'application/zip'],
  ['goldwater-assets.zip', 'application/zip'],
];
for (const [name, type] of files) upload(rel.id, path.resolve('dist/v1.0.4', name), name, type);
const after = await api(`/releases/tags/${TAG}`);
console.log('assets now:', after.assets.map(a => `${a.name}:${a.size}`).join(', '));
console.log('REPLACED', after.html_url);
