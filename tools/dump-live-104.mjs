// Read-only full dump of the live Foundry world (as GM Ejatina) into work/live-104.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('work/live-104');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
page.on('console', m => { if (/error/i.test(m.type())) console.log('PAGE ERR', m.text().slice(0, 300)); });
await page.goto('http://132.243.125.175:30000/game', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
const users = await page.evaluate(() => [...document.querySelectorAll('select[name="userid"] option')].map(o => [o.value, o.textContent]));
const target = users.find(u => /Ejatina/i.test(u[1]));
await page.evaluate((v) => { const sel = document.querySelector('select[name="userid"]'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, target[0]);
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
await page.waitForFunction('window.game?.ready === true', { timeout: 240000 });
await new Promise(r => setTimeout(r, 3000));

// install helper in page
await page.evaluate(() => {
  window.__dumper = {
    pick(doc) {
      const out = { top: [], emb: [] };
      const src = JSON.parse(JSON.stringify(doc._source ?? doc.toObject()));
      const emb = (coll, list) => {
        if (!list || !list.contents) return;
        src[coll] = [];
        for (const e of list.contents) {
          const es = JSON.parse(JSON.stringify(e._source ?? e.toObject()));
          out.emb.push([`!${coll}!${doc.id}.${e.id}`, es]);
          src[coll].push(e.id);
        }
      };
      if (doc.documentName === 'Actor') { emb('items', doc.items); emb('effects', doc.effects); }
      if (doc.documentName === 'Item') { emb('effects', doc.effects); }
      if (doc.documentName === 'JournalEntry') { emb('pages', doc.pages); }
      if (doc.documentName === 'Scene') {
        for (const c of ['tokens','notes','walls','lights','drawings','tiles','sounds','regions','templates']) emb(c, doc[c]);
      }
      if (doc.documentName === 'Playlist') { emb('sounds', doc.sounds); }
      if (doc.documentName === 'RollTable') { emb('results', doc.results); }
      if (doc.documentName === 'Cards') { emb('cards', doc.cards); }
      if (doc.documentName === 'Combat') { emb('combatants', doc.combatants); }
      out.top.push(src);
      return out;
    },
  };
});

const COLLS = ['actors','items','journal','scenes','folders','users','playlists','macros','tables','cards','combats','messages'];
const meta = { user: await page.evaluate(() => game.user.name), isGM: await page.evaluate(() => game.user.isGM), liveWorldVersion: await page.evaluate(() => game.world.version), collections: {}, packs: {} };
for (const c of COLLS) {
  const prop = c;
  const n = await page.evaluate((p) => game[p].size, prop);
  meta.collections[c] = n;
  const tops = [], embedded = [];
  for (let i = 0; i < n; i += 25) {
    const chunk = await page.evaluate(({ prop, i }) => {
      const arr = game[prop].contents.slice(i, i + 25);
      const out = [];
      for (const d of arr) out.push(window.__dumper.pick(d));
      return JSON.stringify(out);
    }, { prop, i });
    const parsed = JSON.parse(chunk);
    for (const r of parsed) { tops.push(...r.top); embedded.push(...r.emb); }
    if (i % 100 === 0) console.log(c, i + '/' + n);
  }
  fs.writeFileSync(path.join(OUT, `${c}.json`), JSON.stringify(tops));
  fs.writeFileSync(path.join(OUT, `${c}-embedded.json`), JSON.stringify(embedded));
  console.log('saved', c, 'top', tops.length, 'embedded', embedded.length);
}

// world settings
const settings = await page.evaluate(() => {
  const st = game.settings.storage.get('world');
  return JSON.stringify(st.contents.map(d => JSON.parse(JSON.stringify(d._source ?? d.toObject()))));
});
fs.writeFileSync(path.join(OUT, 'settings.json'), settings);
console.log('saved settings');

// packs owned by the world
const packList = await page.evaluate(() => [...game.packs].filter(p => p.metadata.packageType === 'world' || p.metadata.packageName === 'goldwater-cuckold').map(p => ({ id: p.collection, meta: p.metadata })));
meta.packs = packList;
for (const p of packList) {
  const tag = p.id.replace(/[^a-z0-9_-]/gi, '_');
  const count = await page.evaluate(async (id) => { const pack = game.packs.get(id); window.__p = await pack.getDocuments(); return window.__p.length; }, p.id);
  const tops = [], embedded = [];
  for (let i = 0; i < count; i += 25) {
    const chunk = await page.evaluate((i) => {
      const arr = window.__p.slice(i, i + 25);
      const out = [];
      for (const d of arr) out.push(window.__dumper.pick(d));
      return JSON.stringify(out);
    }, i);
    for (const r of JSON.parse(chunk)) { tops.push(...r.top); embedded.push(...r.emb); }
    if (i % 100 === 0) console.log('pack', p.id, i + '/' + count);
  }
  fs.writeFileSync(path.join(OUT, `pack-${tag}.json`), JSON.stringify(tops));
  fs.writeFileSync(path.join(OUT, `pack-${tag}-embedded.json`), JSON.stringify(embedded));
  console.log('saved pack', p.id, 'docs', tops.length, 'embedded', embedded.length, 'docName', p.meta.type);
}

fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
console.log('META', JSON.stringify(meta, null, 1));
await browser.close();
