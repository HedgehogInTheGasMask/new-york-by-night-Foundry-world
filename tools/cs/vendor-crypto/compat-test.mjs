import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto as wc } from 'node:crypto';
const src = fs.readFileSync('bundle.js', 'utf8');
const ctx = { crypto: wc, TextEncoder, TextDecoder, console, Uint8Array, ArrayBuffer, Math, Object, Array, Error, TypeError, RangeError, String, Number, Boolean, Symbol, Promise, JSON, Map, Set, WeakMap, BigInt };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const V = ctx.NYCSIM_VENDOR_CRYPTO;
if (!V) throw new Error('vendor not loaded');
const te = (s) => new TextEncoder().encode(s);
const pw = 'Compat#Password-2026', salt = wc.getRandomValues(new Uint8Array(16)), iter = 310000;
let t = performance.now();
const soft = V.pbkdf2(V.sha256, te(pw), salt, { c: iter, dkLen: 32 });
const tPbk = Math.round(performance.now() - t); t = performance.now();
const base = await wc.subtle.importKey('raw', te(pw), 'PBKDF2', false, ['deriveKey']);
const wk = await wc.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
const raw = new Uint8Array(await wc.subtle.exportKey('raw', wk));
console.log('pbkdf2 equal:', Buffer.from(soft).equals(Buffer.from(raw)), 'softKdfMs', tPbk);
const aad = te('rec-1'), pt = te(JSON.stringify({ a: 1, ru: 'секрет' })), iv = wc.getRandomValues(new Uint8Array(12));
// noble encrypt -> subtle decrypt
const ct1 = V.gcm(soft, iv, aad).encrypt(pt); t = performance.now();
const d1 = new Uint8Array(await wc.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, wk, ct1));
console.log('noble->subtle ok:', new TextDecoder().decode(d1) === JSON.stringify({ a: 1, ru: 'секрет' }));
// subtle encrypt -> noble decrypt
const ct2 = new Uint8Array(await wc.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, wk, pt));
const d2 = V.gcm(soft, iv, aad).decrypt(ct2);
console.log('subtle->noble ok:', new TextDecoder().decode(d2) === JSON.stringify({ a: 1, ru: 'секрет' }));
// empty aad + roundtrip noble + gcm speed
t = performance.now(); const c3 = V.gcm(soft, iv).encrypt(te('x'.repeat(20000))); const gcmMs = Math.round(performance.now() - t);
console.log('noble roundtrip:', new TextDecoder().decode(V.gcm(soft, iv).decrypt(c3)).length === 20000, 'gcm20kMs', gcmMs, 'ctLen', c3.length, '(tag16:', c3.length === 20016, ')');
// tamper
const bad = c3.slice(); bad[3] ^= 1; let fails = false; try { V.gcm(soft, iv).decrypt(bad); } catch (e) { fails = true; } console.log('tamper fails:', fails);
let fails2 = false; try { V.gcm(soft, iv, te('other')).decrypt(c3); } catch (e) { fails2 = true; } console.log('aad mismatch fails:', fails2);
