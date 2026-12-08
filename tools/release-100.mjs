// Renumber the old releases under 1.0.0, patch their manifests, and publish the new 1.0.0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OWNER = 'HedgehogInTheGasMask';
const REPO = 'new-york-by-night-Foundry-world';
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error('GH_TOKEN is required');
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const H = { Authorization: `token ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

const MAP = [
  ['v0.9.8', 'v0.0.13'],
  ['v1.0.0', 'v0.9.8'],
  ['v0.6.0', 'v0.0.1'],
  ['v0.6.1', 'v0.0.2'],
  ['v0.7.0', 'v0.0.3'],
  ['v0.8.0', 'v0.0.4'],
  ['v0.9.0', 'v0.0.5'],
  ['v0.9.1', 'v0.0.6'],
  ['v0.9.2', 'v0.0.7'],
  ['v0.9.3', 'v0.0.8'],
  ['v0.9.4', 'v0.0.9'],
  ['v0.9.5', 'v0.0.10'],
  ['v0.9.6', 'v0.0.11'],
  ['v0.9.7', 'v0.0.12'],
  ['v0.9.9', 'v0.0.14'],
];
const NOTES = {
  '0.0.1': 'первый тестовый архив мира',
  '0.0.2': 'правка первой сборки',
  '0.0.3': 'графика вынесена в отдельный модуль Goldwater Assets',
  '0.0.4': 'все 66 сцен и зависимости',
  '0.0.5': '66 → 12 сцен, самодостаточная сборка',
  '0.0.6': 'второй облик токенов',
  '0.0.7': 'круглые варианты токенов',
  '0.0.8': 'шляхта Мадагастана и новые NPC',
  '0.0.9': 'синхронизация с живым миром',
  '0.0.10': 'инструмент аудита мира',
  '0.0.11': 'полные данные NPC',
  '0.0.12': 'возвращены дисциплины и заметки',
  '0.0.13': 'переназначены осиротевшие сообщения чата',
  '0.0.14': 'картинки листов вынесены из документов',
};
async function tagCommit(tag) {
  const ref = await api(`/git/ref/tags/${tag}`);
  let s = ref.object.sha;
  if (ref.object.type === 'tag') s = (await api(`/git/tags/${s}`)).object.sha;
  return s;
}

async function api(url, opts = {}) {
  const res = await fetch(url.startsWith('http') ? url : API + url, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${url} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

function bodyFor(version, tag) {
  if (version === '1.0.0') return fs.readFileSync('docs/RELEASE-NOTES-1.0.0.md', 'utf8');
  if (version === '0.9.8') return fs.readFileSync('docs/RELEASE-NOTES-0.9.8.md', 'utf8');
  return `# Goldwater cuckold ${version}

${NOTES[version] || 'тестовая сборка'}. Это промежуточная версия до 1.0.0: она оставлена для истории,
но может работать нестабильно. Актуальная сборка — **1.0.0** с живописными портретами «Населения»,
фиолетовой картой 4934 × 5278, реальными дисциплинами и NPC **Bogatyr**.

**Manifest URL** (Setup → Game Worlds → Install World → Manifest URL):

\`\`\`
https://github.com/${OWNER}/${REPO}/releases/download/${tag}/world.json
\`\`\`

Ставится как отдельный мир; модуль ассетов — **Goldwater Assets 1.1.0** (общий для всех версий).
`;
}

async function patchWorldJson(release, version, tag) {
  const assets = release.assets || await api(`/releases/${release.id}/assets`);
  const asset = assets.find(a => a.name === 'world.json');
  if (!asset) { console.log('no world.json on', tag); return; }
  const res = await fetch(asset.url, { headers: { ...H, Accept: 'application/octet-stream' } });
  const manifest = JSON.parse(await res.text());
  manifest.version = version;
  manifest.manifest = `https://github.com/${OWNER}/${REPO}/releases/download/${tag}/world.json`;
  manifest.download = `https://github.com/${OWNER}/${REPO}/releases/download/${tag}/world.zip`;
  const tmp = path.resolve(`work/manifests/world-${version}.json`);
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(manifest, null, 2) + '\n');
  await api(`/releases/assets/${asset.id}`, { method: 'DELETE' });
  upload(release.id, tmp, 'world.json', 'application/json');
  console.log('patched world.json', version);
}

function upload(releaseId, file, name, type) {
  const url = `https://uploads.github.com/repos/${OWNER}/${REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`;
  execFileSync('curl', ['-sS', '--fail-with-body', '-X', 'POST', '-H', `Authorization: token ${TOKEN}`,
    '-H', 'Accept: application/vnd.github+json', '-H', `Content-Type: ${type}`,
    '--data-binary', '@' + file, url], { stdio: ['ignore', 'pipe', 'pipe'] });
  console.log('uploaded', name);
}

const releases = await api('/releases?per_page=100');
const byTag = new Map(releases.map(r => [r.tag_name, r]));

for (const [oldTag, newTag] of MAP) {
  const rel = byTag.get(oldTag);
  if (!rel) { console.log('missing release', oldTag); continue; }
  const version = newTag.slice(1);
  let shaCommit = await tagCommit(oldTag);
  try {
    await api('/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/tags/${newTag}`, sha: shaCommit }) });
  } catch (e) {
    console.log('ref exists?', newTag, String(e).slice(0, 120));
  }
  const updated = await api(`/releases/${rel.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ tag_name: newTag, name: `Goldwater cuckold ${version}`, body: bodyFor(version, newTag), prerelease: true, make_latest: 'false' }),
  });
  console.log('renamed', oldTag, '->', newTag);
  if (oldTag !== newTag) {
    try { await api(`/git/refs/tags/${oldTag}`, { method: 'DELETE' }); } catch (e) { console.log('old ref', oldTag, String(e).slice(0, 100)); }
  }
  await patchWorldJson(updated, version, newTag);
  if (version === '0.9.8' && fs.existsSync('dist/v0.9.8/world.zip')) {
    const assets = await api(`/releases/${rel.id}/assets`);
    for (const name of ['world.zip', 'world.zip.sha256', 'SHA256SUMS.txt']) {
      const a = assets.find(x => x.name === name);
      if (a) await api(`/releases/assets/${a.id}`, { method: 'DELETE' });
    }
    upload(rel.id, 'dist/v0.9.8/world.zip', 'world.zip', 'application/zip');
    upload(rel.id, 'dist/v0.9.8/world.zip.sha256', 'world.zip.sha256', 'text/plain');
    upload(rel.id, 'dist/v0.9.8/SHA256SUMS.txt', 'SHA256SUMS.txt', 'text/plain');
  }
}

// New 1.0.0 release
const existing = await api('/releases/tags/v1.0.0').catch(() => null);
if (existing) throw new Error('v1.0.0 release already exists');
const created = await api('/releases', {
  method: 'POST',
  body: JSON.stringify({
    tag_name: 'v1.0.0', target_commitish: 'main', name: 'Goldwater cuckold 1.0.0',
    body: fs.readFileSync('docs/RELEASE-NOTES-1.0.0.md', 'utf8'), draft: false, prerelease: false, make_latest: 'true',
  }),
});
const files = [
  ['world.json', 'application/json'], ['module.json', 'application/json'],
  ['world.zip', 'application/zip'], ['goldwater-assets.zip', 'application/zip'],
  ['fxmaster.json', 'application/json'], ['fxmaster-5.0.1.zip', 'application/zip'],
  ['RELEASE-NOTES.md', 'text/markdown'], ['SHA256SUMS.txt', 'text/plain'], ['world.zip.sha256', 'text/plain'],
];
for (const [name, type] of files) upload(created.id, path.resolve('dist/v1.0.0', name), name, type);
console.log('published 1.0.0', created.html_url);
