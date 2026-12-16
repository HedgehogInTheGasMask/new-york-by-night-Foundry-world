// Download all host world asset files missing from the 1.0.4 build.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { pipeline } from 'node:stream/promises';
const BASE = 'http://132.243.125.175:30000/';
const missing = JSON.parse(fs.readFileSync('work/host-missing-104.json', 'utf8')).world;
const todo = missing.map((p) => ({ url: p, dest: path.join('build/world-v104', p.slice('worlds/goldwater-cuckold/'.length)) }));
console.log('to download', todo.length);
function get(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(BASE + encodeURI(url), { headers: { 'User-Agent': 'goldwater-104' } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`${url} HTTP ${res.statusCode}`)); return; }
      resolve(res);
    });
    req.on('error', reject);
    req.setTimeout(120000, () => req.destroy(new Error('timeout ' + url)));
  });
}
let done = 0; const failed = [];
async function worker(q) {
  while (q.length) {
    const j = q.shift();
    try {
      fs.mkdirSync(path.dirname(j.dest), { recursive: true });
      const res = await get(j.url);
      await pipeline(res, fs.createWriteStream(j.dest));
      done++;
    } catch (e) { failed.push([j.url, String(e.message || e)]); console.log('FAIL', j.url, String(e.message || e)); }
  }
}
await Promise.all(Array.from({ length: 6 }, () => worker([...todo])));
console.log('DONE', done, 'FAILED', failed.length);
process.exit(failed.length ? 1 : 0);
