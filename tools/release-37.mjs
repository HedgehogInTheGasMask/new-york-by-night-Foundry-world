// Create the v3.7.0 GitHub release from docs/RELEASE-NOTES-3.7.0.md.
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const token = execSync("printf 'protocol=https\\nhost=github.com\\n\\n' | git credential fill", { encoding: 'utf8' })
  .split(/\r?\n/).filter((l) => l.startsWith('password='))[0].slice(9).trim();
const repo = 'HedgehogInTheGasMask/new-york-by-night-Foundry-world';
const body = fs.readFileSync('docs/RELEASE-NOTES-3.7.0.md', 'utf8');

const existing = await (await fetch(`https://api.github.com/repos/${repo}/releases/tags/v3.7.0`, {
  headers: { Authorization: `Bearer ${token}` },
})).json();
if (existing.id) {
  console.log(JSON.stringify({ existing: existing.id, assets: existing.assets.map((a) => a.name) }));
} else {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag_name: 'v3.7.0', target_commitish: 'main', name: 'Goldwater cuckold 3.7.0', body, draft: false, prerelease: false }),
  });
  const out = await res.json();
  console.log(JSON.stringify({ status: res.status, id: out.id, url: out.html_url, tag: out.tag_name, published: out.published_at }));
}
