// Read-only full dump of a live Foundry world on the remote host, as GM.
// Usage: node tools/dump-live-world.mjs --world <worldId> --gm <GM name regex> --out <dir> [--module <id,id>] [--no-launch]
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => { if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : '1']); return a; }, []));
const HOST = 'http://132.243.125.175:30000';
const WORLD = args.world || 'goldwater-cuckold';
const GM_RE = new RegExp(args.gm || 'Ejatina', 'i');
const OUT = path.resolve(args.out || 'work/live-dump');
const EXTRA_MODULES = (args.module || '').split(',').map(s => s.trim()).filter(Boolean);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
page.on('console', m => { if (/error/i.test(m.type())) console.log('PAGE ERR', m.text().slice(0, 300)); });

// make sure the requested world is the active one: launch it from the setup page if needed
const status = await (await fetch(HOST + '/api/status')).json();
console.log('server status', JSON.stringify(status));
if (!args['no-launch']) {
  await page.goto(HOST + '/setup', { waitUntil: 'networkidle2', timeout: 120000 });
  await sleep(3500);
  const setup = await page.evaluate((wid) => {
    const card = document.querySelector(`li[data-package-id="${wid}"]`);
    const launch = card?.querySelector('[data-action="worldLaunch"]');
    return { hasCard: !!card, hasLaunch: !!launch, tag: launch?.tagName };
  }, WORLD);
  console.log('setup card', JSON.stringify(setup));
  if (setup.hasLaunch) {
    await page.evaluate((wid) => document.querySelector(`li[data-package-id="${wid}"] [data-action="worldLaunch"]`).click(), WORLD);
    await sleep(6000);
    await page.waitForFunction(() => !!document.querySelector('select[name="userid"], #join-game'), { timeout: 120000 }).catch(() => {});
  }
}
await page.goto(HOST + '/game', { waitUntil: 'networkidle2', timeout: 120000 });
await sleep(4500);
const users = await page.evaluate(() => [...document.querySelectorAll('select[name="userid"] option')].map(o => [o.value, o.textContent]));
console.log('users', JSON.stringify(users));
const target = args.gm === 'any' ? users.find(u => u[0]) : users.find(u => GM_RE.test(u[1]));
if (!target) throw new Error('GM user not found: ' + JSON.stringify(users));
await page.evaluate((v) => { const sel = document.querySelector('select[name="userid"]'); sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }, target[0]);
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /JOIN GAME SESSION/i.test(b.textContent))?.click());
await page.waitForFunction('window.game?.ready === true', { timeout: 300000 });
await sleep(3000);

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
const env = await page.evaluate(() => ({
  world: JSON.parse(JSON.stringify({ id: game.world.id, title: game.world.title, version: game.world.version, system: game.world.system, coreVersion: game.world.coreVersion, compatibility: game.world.compatibility, systemVersion: game.world.systemVersion, background: game.world.background, description: game.world.description, joinTheme: game.world.joinTheme, packs: game.world.packs, relationships: game.world.relationships, flags: game.world.flags })),
  dataWorld: JSON.parse(JSON.stringify(game.data.world || null)),
  system: JSON.parse(JSON.stringify(game.system ? { id: game.system.id, version: game.system.version, title: game.system.title } : game.data.system || null)),
  modules: [...game.modules.values()].map(m => ({ id: m.id, title: m.title, version: m.version, active: m.active, description: m.description })),
  user: { name: game.user.name, id: game.user.id, isGM: game.user.isGM, role: game.user.role },
  version: game.version,
}));
const meta = { user: env.user.name, userId: env.user.id, isGM: env.user.isGM, role: env.user.role, liveWorldVersion: env.world.version, serverVersion: env.version, world: env.world, system: env.system, modulesActive: env.modules.filter(m => m.active), modulesAll: env.modules, collections: {}, packs: {} };
fs.writeFileSync(path.join(OUT, 'world-live.json'), JSON.stringify(env.world, null, 1));
fs.writeFileSync(path.join(OUT, 'world-data.json'), JSON.stringify(env.dataWorld, null, 1));
fs.writeFileSync(path.join(OUT, 'modules.json'), JSON.stringify(env.modules, null, 1));
console.log('world', env.world.id, env.world.title, 'user', env.user.name, 'isGM', env.user.isGM);

for (const coll of COLLS) {
  const n = await page.evaluate((p) => game[p].size, coll);
  meta.collections[coll] = n;
  const tops = [], embedded = [];
  for (let i = 0; i < n; i += 25) {
    const chunk = await page.evaluate(({ prop, i }) => {
      const arr = game[prop].contents.slice(i, i + 25);
      const out = [];
      for (const d of arr) out.push(window.__dumper.pick(d));
      return JSON.stringify(out);
    }, { prop: coll, i });
    for (const r of JSON.parse(chunk)) { tops.push(...r.top); embedded.push(...r.emb); }
    if (i % 100 === 0 && n > 25) console.log(coll, i + '/' + n);
  }
  fs.writeFileSync(path.join(OUT, `${coll}.json`), JSON.stringify(tops));
  fs.writeFileSync(path.join(OUT, `${coll}-embedded.json`), JSON.stringify(embedded));
  console.log('saved', coll, 'top', tops.length, 'embedded', embedded.length);
}

const settings = await page.evaluate(() => {
  const st = game.settings.storage.get('world');
  return JSON.stringify(st.contents.map(d => JSON.parse(JSON.stringify(d._source ?? d.toObject()))));
});
fs.writeFileSync(path.join(OUT, 'settings.json'), settings);
console.log('saved settings');

const packList = await page.evaluate(({ wid, mods }) => [...game.packs].filter(p => p.metadata.packageType === 'world' || p.metadata.packageName === wid || mods.includes(p.metadata.packageName)).map(p => ({ id: p.collection, meta: JSON.parse(JSON.stringify(p.metadata)) })), { wid: WORLD, mods: EXTRA_MODULES });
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
    if (i % 100 === 0 && count > 25) console.log('pack', p.id, i + '/' + count);
  }
  fs.writeFileSync(path.join(OUT, `pack-${tag}.json`), JSON.stringify(tops));
  fs.writeFileSync(path.join(OUT, `pack-${tag}-embedded.json`), JSON.stringify(embedded));
  // pack folders (compendium folders live in the LevelDB pack itself)
  let folders = [];
  try {
    folders = await page.evaluate(async (id) => {
      const pack = game.packs.get(id);
      const f = pack.folders;
      const arr = f ? (f.contents || [...f]) : [];
      return JSON.parse(JSON.stringify(arr.map(d => d._source ?? d.toObject())));
    }, p.id);
  } catch (e) { console.log('folders err', p.id, String(e).slice(0, 120)); }
  fs.writeFileSync(path.join(OUT, `pack-${tag}-folders.json`), JSON.stringify(folders));
  console.log('saved pack', p.id, 'docs', tops.length, 'embedded', embedded.length, 'folders', folders.length, 'docName', p.meta.type);
}

fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
console.log('DONE', OUT);
await browser.close();
