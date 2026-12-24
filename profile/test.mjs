import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const cfg = JSON.parse(await readFile('profile/config.json'));
const files = (await readdir('profile/cards')).filter(f => f.endsWith('.svg'));
assert.equal(files.length, 2 * (8 + cfg.projects.length + cfg.links.length));
const size = { header: [1280, 420], stats: [630, 420], languages: [630, 420] };
for (const f of files) {
  const s = await readFile(`profile/cards/${f}`, 'utf8');
  const m = await sharp(Buffer.from(s)).metadata();
  await sharp(Buffer.from(s)).png().toBuffer(); // throws on malformed SVG
  const want = size[f.replace(/-(light|dark)\.svg$/, '')];
  if (want) assert.deepEqual([m.width, m.height], want, f);
  if (f.startsWith('streak')) assert.equal(m.width, 1280);
  assert.match(s, /@font-face.*base64,[A-Za-z0-9+/]{100}/, f + ' font');
  assert.match(s, /prefers-reduced-motion/, f);
  assert.match(s, /animation:a 12s/, f);
  assert.doesNotMatch(s, /<script|@import|:hover|href="https?:|href="\/\/|url\((?!data:|#)/, f + ' external content');
}
const readme = await readFile('README.md', 'utf8');
for (const [, p] of readme.matchAll(/(?:src|srcset)="\.\/([^"]+)"/g)) assert.ok(existsSync(p), 'missing ' + p);
for (const tag of ['picture', 'a', 'p']) assert.equal(readme.split(new RegExp(`<${tag}[ >]`)).length, readme.split(`</${tag}>`).length, tag);
for (const x of [...cfg.projects, ...cfg.links]) assert.ok(readme.includes(`<a href="${x.url}">`), x.url);
assert.equal([...readme.matchAll(/<img [^>]*alt="[^"]+"/g)].length, files.length / 2);
console.log(`PASS: ${files.length} SVGs parse and rasterise; dimensions, font, motion, self-containment and README checks OK`);
