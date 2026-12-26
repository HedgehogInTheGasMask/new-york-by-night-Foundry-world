// Download Chicago Goy world assets (Data/chicago/*, Data/music/*, world thumbnails) and the files of the self-hosted modules.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { pipeline } from 'node:stream/promises';

const HOST = 'http://132.243.125.175:30000/';
const LIVE = 'work/live-cg';
const W = 'build/chicago-goy';
const MODS = 'build/chicago-modules';
fs.mkdirSync(path.join(W, 'assets'), { recursive: true });

const refs = new Set();
const walk = (v) => {
  if (typeof v === 'string') {
    if (/^worlds\/chicago-goy\//.test(v) || /^(chicago|music)\//.test(v)) refs.add(v);
    return;
  }
  if (Array.isArray(v)) { v.forEach(walk); return; }
  if (v && typeof v === 'object') Object.values(v).forEach(walk);
};
for (const f of fs.readdirSync(LIVE)) {
  if (!f.endsWith('.json') || f === 'meta.json') continue;
  const data = JSON.parse(fs.readFileSync(path.join(LIVE, f), 'utf8'));
  if (Array.isArray(data)) data.forEach(walk);
}

const jobs = [];
const seen = new Set();
for (const raw of refs) {
  const urlPath = raw.replace(/\?.*$/, '');
  let rel;
  if (urlPath.startsWith('worlds/chicago-goy/')) rel = decodeURIComponent(urlPath.slice('worlds/chicago-goy/'.length));
  else rel = 'assets/' + decodeURIComponent(urlPath);
  const dest = path.join(W, rel);
  if (seen.has(dest)) continue;
  seen.add(dest);
  jobs.push({ url: urlPath, dest, group: 'world' });
}
// does the live host keep the '/' root file chicago/...? yes: Data/chicago/... is served at /chicago/...
const MODULE_FILES = {
  'ru-ru': ['module.json', 'i18n/core/foundry-v12.json', 'i18n/core/extras.json', 'i18n/core/adjectives_m.json', 'i18n/core/adjectives_f.json', 'i18n/modules/ru-ru.json', 'i18n/systems/worldofdarkness.json', 'i18n/modules/simple-calendar.json'],
  'gm-radio': ['module.json', 'scripts/gm-radio.js', 'styles/gm-radio.css'],
  'vtm-v20-library': ['module.json'],
};
for (const [id, files] of Object.entries(MODULE_FILES)) {
  for (const f of files) jobs.push({ url: `modules/${id}/${f}`, dest: path.join(MODS, id, f), group: 'module' });
}
console.log('jobs', jobs.length, 'world refs', refs.size);

function head(url) {
  return new Promise((resolve) => {
    const req = http.request(HOST + encodeURI(decodeURIComponent(url)), { method: 'HEAD', headers: { 'User-Agent': 'chicago-goy' } }, (res) => { res.resume(); resolve({ status: res.statusCode, len: Number(res.headers['content-length'] || 0) }); });
    req.on('error', () => resolve({ status: 0, len: 0 }));
    req.setTimeout(30000, () => { req.destroy(); resolve({ status: 0, len: 0 }); });
    req.end();
  });
}
function get(url) {
  return new Promise((resolve, reject) => {
    http.get(HOST + encodeURI(decodeURIComponent(url)), { headers: { 'User-Agent': 'chicago-goy' } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`${url} HTTP ${res.statusCode}`)); return; }
      resolve(res);
    }).on('error', reject);
  });
}

const downloaded = [], failed = [];
let done = 0;
async function worker(q) {
  while (q.length) {
    const j = q.shift();
    try {
      if (j.group === 'module') {
        fs.mkdirSync(path.dirname(j.dest), { recursive: true });
        const res = await get(j.url);
        await pipeline(res, fs.createWriteStream(j.dest));
        downloaded.push([j.url, j.dest, 'module']); done++; continue;
      }
      const h = await head(j.url);
      if (h.status === 404) { failed.push([j.url, 'HTTP 404']); continue; }
      if (h.status !== 200) { failed.push([j.url, 'HEAD ' + h.status]); continue; }
      const local = fs.existsSync(j.dest) ? fs.statSync(j.dest).size : -1;
      if (local === h.len && h.len > 0) { done++; continue; }
      fs.mkdirSync(path.dirname(j.dest), { recursive: true });
      const res = await get(j.url);
      await pipeline(res, fs.createWriteStream(j.dest));
      downloaded.push([j.url, j.dest, 'world']); done++;
    } catch (e) { failed.push([j.url, String(e.message || e)]); console.log('FAIL', j.url, String(e.message || e)); }
  }
}
const q = [...jobs];
await Promise.all(Array.from({ length: 6 }, () => worker(q)));
fs.writeFileSync(`${LIVE}/chicago-download-files.json`, JSON.stringify(downloaded, null, 1));
fs.writeFileSync(`${LIVE}/chicago-download-failures.json`, JSON.stringify(failed, null, 1));
console.log('DONE checked', done, 'downloaded', downloaded.length, 'FAILED', failed.length);
for (const f of failed) console.log('  fail', f.join(' | '));
process.exit(failed.length ? 1 : 0);
