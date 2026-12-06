// Second pass: old releases must point at their own tag, not at releases/latest (which is 1.0.0 now).
// Otherwise installing 0.9.9 would download the 1.0.0 archive and the 1.1.0 assets module it does not fit.
const REPO = 'HedgehogInTheGasMask/new-york-by-night-Foundry-world';
const API = 'https://api.github.com';
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error('set GH_TOKEN');
const H = { Authorization: `token ${TOKEN}`, 'User-Agent': 'goldwater-release-renumber' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(p, opts = {}) {
  const res = await fetch(API + p, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${p} -> ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
async function del(p, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      await api(p, { method: 'DELETE' });
      return true;
    } catch (e) {
      if (!/-> 404/.test(e.message)) throw e;
      await sleep(400 * (i + 1));
    }
  }
  return false;
}
async function downloadAsset(id) {
  const res = await fetch(`${API}/repos/${REPO}/releases/assets/${id}`, {
    headers: { ...H, Accept: 'application/octet-stream' },
  });
  if (!res.ok) throw new Error(`asset ${id} -> ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
async function uploadAsset(releaseId, name, buf) {
  const res = await fetch(
    `https://uploads.github.com/repos/${REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
    { method: 'POST', headers: { ...H, 'Content-Type': 'application/octet-stream' }, body: buf },
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`upload ${name} -> ${res.status} ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

const LATEST = `https://github.com/${REPO}/releases/latest/download/`;
const OLD = ['0.6.0', '0.6.1', '0.7.0', '0.8.0', '0.9.0', '0.9.1', '0.9.2', '0.9.3', '0.9.4', '0.9.5', '0.9.6', '0.9.7', '0.9.8', '0.9.9'];

for (const version of OLD) {
  const tag = `v${version}`;
  const rel = await api(`/repos/${REPO}/releases/tags/${tag}`);
  const own = `https://github.com/${REPO}/releases/download/${tag}/`;
  console.log(`\n== ${tag} (${rel.assets.length} assets)`);
  for (const asset of rel.assets.filter((a) => a.name === 'world.json' || a.name === 'module.json')) {
    const raw = await downloadAsset(asset.id);
    let json;
    try {
      json = JSON.parse(raw.toString('utf8'));
    } catch {
      console.log('  skip unparsable', asset.name);
      continue;
    }
    json.manifest = typeof json.manifest === 'string' ? json.manifest.replace(LATEST, own) : own + asset.name;
    json.download = typeof json.download === 'string' ? json.download.replace(LATEST, own) : undefined;
    if (!json.download) json.download = own + (asset.name === 'world.json' ? 'world.zip' : 'goldwater-assets.zip');
    const walk = (o) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (o && typeof o === 'object') {
        for (const k of Object.keys(o)) {
          if (typeof o[k] === 'string') o[k] = o[k].replace(LATEST, own);
          else walk(o[k]);
        }
      }
    };
    walk(json);
    if (json.id === 'goldwater-cuckold') json.version = version;
    await del(`/repos/${REPO}/releases/assets/${asset.id}`);
    await uploadAsset(rel.id, asset.name, Buffer.from(JSON.stringify(json, null, 2) + '\n'));
    console.log('  ', asset.name, '->', json.manifest, '|', json.download);
  }
  await sleep(200);
}
