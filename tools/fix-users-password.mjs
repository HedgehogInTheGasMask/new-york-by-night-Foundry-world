import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ClassicLevel } from 'classic-level';

// Foundry v12 core/auth.mjs
const DEFAULT_SALT = '17c4f39053ac5a50d5797c665ad1f4e6';
const hashPassword = (pw, salt) => crypto.pbkdf2Sync(pw, salt, 1000, 64, 'sha512').toString('hex');
export const testPassword = (pw, hash, salt) => {
  try {
    const n = crypto.pbkdf2Sync(pw, salt, 1000, 64, 'sha512');
    const e = Buffer.from(hash, 'hex');
    return n.length === e.length && crypto.timingSafeEqual(n, e);
  } catch { return false; }
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = process.argv.slice(2);
if (!dirs.length) dirs.push(path.join(ROOT, 'build/world-v40/data/users'));

for (const dir of dirs) {
  const db = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db.open();
  const patches = [];
  try {
    for await (const [k, v] of db.iterator()) {
      const key = k.toString('utf8');
      if (!key.startsWith('!users!')) continue;
      const u = JSON.parse(v.toString('utf8'));
      const beforeOk = testPassword('', u.password, u.passwordSalt);
      if (beforeOk) { console.log('ok   ', key, u.name); continue; }
      const salt = (typeof u.passwordSalt === 'string' && u.passwordSalt) ? u.passwordSalt : DEFAULT_SALT;
      u.password = hashPassword('', salt);
      u.passwordSalt = salt;
      patches.push([key, Buffer.from(JSON.stringify(u), 'utf8')]);
      console.log('patch', key, u.name, '-> blank password hash');
    }
  } finally { await db.close(); }

  if (patches.length) {
    const db2 = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
    await db2.open();
    try { for (const [key, value] of patches) await db2.put(key, value); } finally { await db2.close(); }
  }

  // verify
  const db3 = new ClassicLevel(dir, { keyEncoding: 'buffer', valueEncoding: 'buffer', createIfMissing: false });
  await db3.open();
  let fails = 0;
  try {
    for await (const [k, v] of db3.iterator()) {
      const key = k.toString('utf8');
      if (!key.startsWith('!users!')) continue;
      const u = JSON.parse(v.toString('utf8'));
      const blank = testPassword('', u.password, u.passwordSalt);
      const wrong = testPassword('x', u.password, u.passwordSalt);
      if (!blank || wrong) fails++;
      console.log(`${blank && !wrong ? 'PASS' : 'FAIL'} ${u.name} role=${u.role} blank=${blank} wrong=${wrong}`);
    }
  } finally { await db3.close(); }
  console.log(dir, 'failures:', fails);
}
