// Download every asset referenced by the live world that is not a Tom Cartos file.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { pipeline } from 'node:stream/promises';

const BASE = 'http://132.243.125.175:30000/';
const LIVE = 'work/live-104';
const WORLD = 'build/world-v104';
const ASSETS = 'build/goldwater-assets';
const refs = JSON.parse(fs.readFileSync(`${LIVE}/asset-refs.json`, 'utf8'));
fs.mkdirSync(`${WORLD}/assets`, { recursive: true });
fs.mkdirSync(`${ASSETS}/assets/streets`, { recursive: true });

const jobs = [];
for (const [p] of refs) {
  if (/tom-?cartos/i.test(p)) continue;
  if (p.startsWith('worlds/goldwater-cuckold/')) {
    const rel = p.slice('worlds/goldwater-cuckold/'.length);
    jobs.push({ url: p, dest: path.join(WORLD, rel) });
  } else if (p.startsWith('modules/goldwater-assets/')) {
    const rel = p.slice('modules/goldwater-assets/'.length);
    jobs.push({ url: p, dest: path.join(ASSETS, rel), skipIfExists: true });
  } else if (p.startsWith('modules/nyc-2001-streets-v2/')) {
    const rel = p.slice('modules/nyc-2001-streets-v2/'.length);
    jobs.push({ url: p, dest: path.join(ASSETS, 'assets/streets', rel.replace(/^maps\//, '').replace(/^thumbs\//, '')) });
  } else if (p === 'S10_commercial_ave_v3.webp') {
    jobs.push({ url: p, dest: path.join(ASSETS, 'assets/streets', 'S10_commercial_ave_v3.webp') });
  }
}
// dedupe dest
const todo = [];
const seen = new Set();
for (const j of jobs) {
  const key = path.resolve(j.dest);
  if (seen.has(key)) continue;
  seen.add(key);
  if (j.skipIfExists && fs.existsSync(j.dest) && fs.statSync(j.dest).size > 0) continue;
  todo.push(j);
}
console.log('jobs', jobs.length, 'todo', todo.length);

function get(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(BASE + encodeURI(url), { headers: { 'User-Agent': 'goldwater-104' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, BASE).toString();
        http.get(next, { headers: { 'User-Agent': 'goldwater-104' } }, (r2) => resolve(r2)).on('error', reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`${url} HTTP ${res.statusCode}`)); return; }
      resolve(res);
    });
    req.on('error', reject);
    req.setTimeout(120000, () => req.destroy(new Error('timeout ' + url)));
  });
}
let done = 0, failed = [];
async function worker(queue) {
  while (queue.length) {
    const j = queue.shift();
    try {
      fs.mkdirSync(path.dirname(j.dest), { recursive: true });
      const res = await get(j.url);
      await pipeline(res, fs.createWriteStream(j.dest));
      done++;
      if (done % 50 === 0) console.log('done', done, '/', todo.length);
    } catch (e) {
      // retry once
      try {
        const res = await get(j.url);
        await pipeline(res, fs.createWriteStream(j.dest));
        done++;
      } catch (e2) {
        failed.push([j.url, String(e2.message || e2)]);
        console.log('FAIL', j.url, String(e2.message || e2));
      }
    }
  }
}
const q = [...todo];
await Promise.all(Array.from({ length: 8 }, () => worker(q)));
console.log('DONE', done, 'FAILED', failed.length);
fs.writeFileSync(`${LIVE}/download-failures.json`, JSON.stringify(failed, null, 1));
process.exit(failed.length ? 1 : 0);
