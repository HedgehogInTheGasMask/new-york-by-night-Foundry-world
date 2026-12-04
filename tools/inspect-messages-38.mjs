// Inspect chat messages vs users: who authored them, which are orphaned.
//   node tools/inspect-messages-38.mjs <worldDir>
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const WORLD = path.resolve(process.argv[2] || 'build/world-v37');

async function readDb(dir, prefix) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const rows = [];
  for await (const [k, v] of db.iterator()) {
    const key = k.toString('utf8');
    if (prefix && !key.startsWith(prefix)) continue;
    const text = v.toString('utf8');
    if (!text || text === 'null') continue;
    try { rows.push({ key, doc: JSON.parse(text) }); } catch {}
  }
  await db.close();
  return rows;
}

const users = (await readDb(path.join(WORLD, 'data/users'), '!users!')).map((r) => r.doc);
const userIds = new Set(users.map((u) => u._id));
console.log('users', users.map((u) => ({ id: u._id, name: u.name, role: u.role, character: u.character })));

const messages = (await readDb(path.join(WORLD, 'data/messages'), '!messages!')).map((r) => r.doc);
console.log('messages', messages.length);

const byUser = {};
const byAuthor = {};
const missing = [];
const missingAuthor = [];
for (const m of messages) {
  const u = m.user ?? '(none)';
  byUser[u] = (byUser[u] || 0) + 1;
  const a = m.author?._id ?? m.author ?? '(none)';
  byAuthor[a] = (byAuthor[a] || 0) + 1;
  if (!m.user || !userIds.has(m.user)) missing.push({ id: m._id, user: m.user, author: m.author, speaker: m.speaker?.alias, content: String(m.content ?? '').slice(0, 60), type: m.type, timestamp: m.timestamp, whisper: m.whisper });
  if (!m.author || (typeof m.author === 'object' && m.author._id && !userIds.has(m.author._id))) missingAuthor.push({ id: m._id, author: m.author });
}
console.log('byUser', byUser);
console.log('byAuthor', byAuthor);
console.log('missingUserCount', missing.length);
console.log('missingUserSample', JSON.stringify(missing.slice(0, 20), null, 2));
console.log('missingAuthorCount', missingAuthor.length);
console.log('missingAuthorSample', JSON.stringify(missingAuthor.slice(0, 10), null, 2));
