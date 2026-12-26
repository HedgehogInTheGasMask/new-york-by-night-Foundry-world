// Download live-world assets (world + module) that are new or changed since the 1.0.4 snapshot.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { pipeline } from 'node:stream/promises';

const BASE = 'http://132.243.125.175:30000/';
const LIVE = 'work/live-110';
const WORLD = 'build/world-v110';
const ASSETS = 'build/goldwater-assets';
const refs = JSON.parse(fs.readFileSync(`${LIVE}/asset-refs.json`, 'utf8'));
fs.mkdirSync(`${WORLD}/assets`, { recursive: true });
fs.mkdirSync(`${ASSETS}/assets/streets`, { recursive: true });

const jobs = [];
for (const [p] of refs) {
  if (/tom-?cartos/i.test(p)) continue;
  if (p.startsWith('worlds/goldwater-cuckold/')) {
    jobs.push({ url: p, dest: path.join(WORLD, p.slice('worlds/goldwater-cuckold/'.length)), group: 'world' });
  } else if (p.startsWith('modules/goldwater-assets/')) {
    jobs.push({ url: p, dest: path.join(ASSETS, p.slice('modules/goldwater-assets/'.length)), group: 'module' });
  } else if (p.startsWith('modules/nyc-2001-streets-v2/')) {
    const rel = p.slice('modules/nyc-2001-streets-v2/'.length);
    jobs.push({ url: p, dest: path.join(ASSETS, 'assets/streets', rel.replace(/^maps\//, '').replace(/^thumbs\//, '')), group: 'module' });
  } else if (p === 'S10_commercial_ave_v3.webp') {
    jobs.push({ url: p, dest: path.join(ASSETS, 'assets/streets', 'S10_commercial_ave_v3.webp'), group: 'module' });
  }
}
const todo = [];
const seen = new Set();
for (const j of jobs) {
  const key = path.resolve(j.dest);
  if (seen.has(key)) continue;
  seen.add(key);
  todo.push(j);
}
console.log('refs', refs.length, 'jobs unique', todo.length);

function head(url) {
  return new Promise((resolve) => {
    const req = http.request(BASE + encodeURI(decodeURIComponent(url)), { method: 'HEAD', headers: { 'User-Agent': 'goldwater-110' } }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, len: Number(res.headers['content-length'] || 0), loc: res.headers.location });
    });
    req.on('error', () => resolve({ status: 0, len: 0 }));
    req.setTimeout(30000, () => { req.destroy(); resolve({ status: 0, len: 0 }); });
    req.end();
  });
}
function get(url) {
  return new Promise((resolve, reject) => {
    http.get(BASE + encodeURI(decodeURIComponent(url)), { headers: { 'User-Agent': 'goldwater-110' } }, (res) => {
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
      const h = await head(j.url);
      if (h.status === 0) { failed.push([j.url, 'HEAD failed']); continue; }
      const local = fs.existsSync(j.dest) ? fs.statSync(j.dest).size : -1;
      if (local === h.len && h.len > 0) { done++; continue; }
      fs.mkdirSync(path.dirname(j.dest), { recursive: true });
      const res = await get(j.url);
      await pipeline(res, fs.createWriteStream(j.dest));
      downloaded.push([j.url, j.dest, local < 0 ? 'new' : `changed ${local}->${h.len}`, j.group]);
      done++;
      if (downloaded.length % 10 === 0) console.log('downloaded', downloaded.length, '/', todo.length);
    } catch (e) {
      failed.push([j.url, String(e.message || e)]);
      console.log('FAIL', j.url, String(e.message || e));
    }
  }
}
const q = [...todo];
await Promise.all(Array.from({ length: 8 }, () => worker(q)));
fs.writeFileSync(`${LIVE}/downloaded-files.json`, JSON.stringify(downloaded, null, 1));
fs.writeFileSync(`${LIVE}/download-failures.json`, JSON.stringify(failed, null, 1));
const byGroup = {};
for (const d of downloaded) byGroup[d[3]] = (byGroup[d[3]] || 0) + 1;
console.log('DONE checked', done, 'downloaded', downloaded.length, byGroup, 'FAILED', failed.length);
process.exit(failed.length ? 1 : 0);
