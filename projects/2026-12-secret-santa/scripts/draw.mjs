// Draws Secret Santa assignments and builds web/index.html with an encrypted vault.
// Each person's link carries a random token after the #. The token derives the
// lookup id and the AES-GCM key, so the published page holds no readable names
// and no token. Assignments are never printed.
//
// Usage: node scripts/draw.mjs <base-url> <links-out-file>
import { webcrypto as crypto } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PEOPLE = ['James', 'Bianca', 'Chas', 'Laurie', 'Andrew', 'Kristina'];
const [baseUrl, linksOut] = process.argv.slice(2);
if (!baseUrl || !linksOut) throw new Error('usage: node scripts/draw.mjs <base-url> <links-out-file>');

const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n; // n is tiny; bias is negligible

// Uniform random derangement by rejection: shuffle until nobody draws themselves.
function derangement(n) {
  for (;;) {
    const p = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); [p[i], p[j]] = [p[j], p[i]]; }
    if (p.every((v, i) => v !== i)) return p;
  }
}

const enc = new TextEncoder();
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hex = (u) => Buffer.from(u).toString('hex');
const b64 = (u) => Buffer.from(u).toString('base64');
const b64url = (u) => Buffer.from(u).toString('base64url');

const perm = derangement(PEOPLE.length);
const vault = {};
const links = [];
for (let i = 0; i < PEOPLE.length; i++) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(12))); // 96 bits
  const id = hex(await sha('ss-id:' + token)).slice(0, 24);
  const key = await crypto.subtle.importKey('raw', await sha('ss-key:' + token), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key,
    enc.encode(JSON.stringify({ name: PEOPLE[i], giftee: PEOPLE[perm[i]] }))));
  vault[id] = { iv: b64(iv), ct: b64(ct) };
  links.push(`${PEOPLE[i]}: ${baseUrl}#${token}`);
}

// Shuffle vault key order so position does not hint at who is who.
const ordered = Object.fromEntries(Object.entries(vault).sort(() => rand(3) - 1));

const here = dirname(fileURLToPath(import.meta.url));
const tpl = readFileSync(join(here, '../web/template.html'), 'utf8');
writeFileSync(join(here, '../web/index.html'), tpl.replace('/*VAULT*/{}', JSON.stringify(ordered)));
writeFileSync(linksOut, links.join('\n') + '\n');
console.log(`Draw complete: ${PEOPLE.length} people, no self-assignments. Links written to ${linksOut}`);
