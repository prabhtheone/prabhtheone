import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const root = new URL('../', import.meta.url);
const at = p => new URL(p, root);
const json = async p => existsSync(at(p)) ? JSON.parse(await readFile(at(p))) : null;
const cfg = await json('profile/config.json');
const data = await json('profile/data/github.json');
// optional local snapshot, used for the calendar only until a live fetch exists
const cal = data ?? await json('profile/data/calendar.json');
const font = await readFile(at('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'));

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const R = (x, y, s, fill, extra = '') => `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${Math.max(1, s / 5)}" fill="${fill}" ${extra}/>`;
const T = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(s)}</text>`;
// elements rest finished, then clear and rebuild in sequence
const A = i => `class="a" style="animation-delay:${(i * 0.03).toFixed(2)}s"`;
const wrap = (s, n) => s.split(' ').reduce((l, w) => {
  const joined = (l.at(-1) + ' ' + w).trim();
  if (joined.length > n) l.push(w); else l[l.length - 1] = joined;
  return l;
}, ['']);
const icon = (key, x, y, size, fill) => {
const i = icons[key];
  const line = `<path d="M8 6 2 12l6 6M16 6l6 6-6 6M14 4l-4 16" fill="none" stroke="${fill}" stroke-width="2"/>`;
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${i ? `<path d="${i.path}" fill="${fill}"/>` : line}</g>`;
};

async function svg(name, mode, w, h, label, body) {
  const t = cfg.themes[mode];
  const text = [...body.matchAll(/>([^<]+)<\/text>/g)].map(m => unesc(m[1])).join('');
  const b64 = (await subsetFont(font, [...new Set(text || ' ')].join(''), { targetFormat: 'woff2' })).toString('base64');
  const css = `@font-face{font-family:JBM;src:url(data:font/woff2;base64,${b64}) format('woff2')}text{font-family:JBM,monospace}
.a{animation:a 12s ease-in-out infinite}@keyframes a{0%,68%{opacity:1}73%,76%{opacity:.08}83%,100%{opacity:1}}
.s{animation:s 12s linear infinite}@keyframes s{0%,20%{transform:translateX(0);opacity:0}25%{opacity:.18}45%{transform:translateX(760px);opacity:0}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.a,.s{animation:none!important}}`;
  await writeFile(at(`profile/cards/${name}-${mode}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><style>${css}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${t.bg}" stroke="${t.border}" stroke-width="2"/>${body}</svg>`);
}

const G = 'A01110,10001,10001,11111,10001,10001,10001 B11110,10001,10001,11110,10001,10001,11110 C01111,10000,10000,10000,10000,10000,01111 D11110,10001,10001,10001,10001,10001,11110 E11111,10000,10000,11110,10000,10000,11111 F11111,10000,10000,11110,10000,10000,10000 G01111,10000,10000,10111,10001,10001,01111 H10001,10001,10001,11111,10001,10001,10001 I11111,00100,00100,00100,00100,00100,11111 J00111,00010,00010,00010,00010,10010,01100 K10001,10010,10100,11000,10100,10010,10001 L10000,10000,10000,10000,10000,10000,11111 M10001,11011,10101,10101,10001,10001,10001 N10001,11001,10101,10011,10001,10001,10001 O01110,10001,10001,10001,10001,10001,01110 P11110,10001,10001,11110,10000,10000,10000 Q01110,10001,10001,10001,10101,10010,01101 R11110,10001,10001,11110,10100,10010,10001 S01111,10000,10000,01110,00001,00001,11110 T11111,00100,00100,00100,00100,00100,00100 U10001,10001,10001,10001,10001,10001,01110 V10001,10001,10001,10001,10001,01010,00100 W10001,10001,10001,10101,10101,11011,10001 X10001,01010,00100,00100,00100,01010,10001 Y10001,01010,00100,00100,00100,00100,00100 Z11111,00001,00010,00100,01000,10000,11111';
const GLYPHS = Object.fromEntries(G.split(' ').map(g => [g[0], g.slice(1).split(',')]));
const pixels = (word, x, y, cell, fill) => [...word.toUpperCase()].flatMap((ch, n) =>
  (GLYPHS[ch] ?? []).flatMap((row, r) => [...row].map((b, c) =>
    b === '1' ? R(x + (n * 6 + c) * cell, y + r * cell, cell - 2, fill, A(n * 6 + c)) : ''))).join('');


// 40x40 grid for initials fallback; -1 = empty square
async function faceGrid() {
  console.log(`No ${cfg.photo} found: header shows your initials.`);
  const g = Array(1600).fill(-1);
  cfg.fullName.split(' ').slice(0, 2).forEach((word, n) => GLYPHS[word[0].toUpperCase()].forEach((row, r) => [...row].forEach((b, c) => {
    if (b === '1') for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g[(9 + r * 3 + y) * 40 + 3 + n * 18 + c * 3 + x] = 4;
  })));
  return g;
}

async function portraitImage() {
  if (!existsSync(at(cfg.photo))) {
    return null;
  }

  const buffer = await sharp(await readFile(at(cfg.photo)))
    .rotate()
    .resize(320, 320, {
    fit: 'cover',
    position: sharp.strategy.attention
    })
    .recomb([
      [0.299, 0.587, 0.114],
      [0.075, 0.147, 0.028],
      [0.06, 0.117, 0.023]
    ])
    .png()
    .toBuffer();
  return `data:image/png;base64,${buffer.toString('base64')}`;
}

function streaks(days) {
  let best = [], run = [];
  for (const d of days) { run = d.count ? [...run, d] : []; if (run.length > best.length) best = run; }
  let i = days.length - 1;
  if (!days[i]?.count) i--; // today may not be over yet
  const current = [];
  while (days[i]?.count) current.unshift(days[i--]);
  return { best, current };
}
const day = d => new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const span = a => a.length ? `${day(a[0].date)} - ${day(a.at(-1).date)}` : 'No active streak';

await mkdir(at('profile/cards/'), { recursive: true });
const portrait = await portraitImage();
const face = portrait ? null : await faceGrid();
for (const mode of ['light', 'dark']) {
  const t = cfg.themes[mode], sq = t.sq;
  let b = '';
  for (let x = 0; x < 51; x++) for (let y = 0; y < 13; y++) b += R(430 + x * 16, 60 + y * 16, 13, sq[0], 'opacity=".55"');
  if (portrait) {
    b += `<defs>
      <clipPath id="portraitClip">
        <circle cx="220" cy="210" r="155"/>
      </clipPath>
    </defs>
    <image href="${portrait}"
      x="65" y="55"
      width="310" height="310"
      preserveAspectRatio="xMidYMid slice"
      clip-path="url(#portraitClip)"/>`;
  } else {
  b += face.map((l, i) => R(30 + (i % 40) * 9, 30 + Math.floor(i / 40) * 9, 8, l < 0 ? sq[0] : t.face[l], l < 0 ? '' : A((i % 40) + Math.floor(i / 40)))).join('');
  }
  b += pixels(cfg.heroText, 440, 106, Math.min(17, Math.floor(820 / (cfg.heroText.length * 6))), sq[3]);
  b += `<rect class="s" x="430" y="60" width="50" height="206" fill="${sq[4]}" opacity="0"/>`;
  b += T(440, 320, cfg.role, 18, t.text) + T(440, 356, cfg.location, 18, t.muted);
  await svg('header', mode, 1280, 420, `${cfg.fullName}, ${cfg.role}, ${cfg.location}`, b);

  b = T(40, 52, '$ git log --graph --oneline', 22, t.text) + `<path class="a" d="M54 100V${100 + (cfg.about.length - 1) * 70}" stroke="${sq[2]}" stroke-width="4"/>`;
  cfg.about.forEach((c, i) => {
    const y = 100 + i * 70, hash = createHash('sha1').update(c.text).digest('hex').slice(0, 7);
    b += R(46, y - 8, 16, sq[i ? 2 : 3], A(i * 15)) + T(84, y + 6, hash, 18, sq[3]) + T(186, y + 6, `(${c.ref})`, 18, t.text) + T(1240, y + 6, c.date, 16, t.muted, 'text-anchor="end"') + T(186, y + 34, c.text, 17, t.muted);
  });
  await svg('about', mode, 1280, 140 + cfg.about.length * 70, cfg.about.map(c => c.text).join(' '), b);

  b = cfg.stack.map(([n, k], i) => {
    const x = 32 + (i % 8) * 154, y = 32 + Math.floor(i / 8) * 154;
    return `<g ${A(i * 6)}>${R(x, y, 138, sq[0])}${icon(k, x + 45, y + 28, 48, sq[3])}${T(x + 69, y + 112, n, 16, t.text, 'text-anchor="middle"')}</g>`;
  }).join('');
  await svg('stack', mode, 1280, 48 + Math.ceil(cfg.stack.length / 8) * 154, 'Tech stack: ' + cfg.stack.map(s => s[0]).join(', '), b);

  const s = data ?? cfg.sample;
  const metrics = [['Commits', s.commits], ['PRs', s.pullRequests], ['Issues', s.issues], ['Stars', s.stars], ['Repos', s.repositories]];
  const max = Math.log10(Math.max(...metrics.map(m => m[1]), 9) + 1);
  b = T(32, 48, 'GitHub stats', 24, t.text) + T(598, 48, data ? 'Commits: past year' : 'Sample data', 14, data ? t.muted : sq[3], 'text-anchor="end"');
  metrics.forEach(([n, v], i) => {
    const x = 48 + i * 114, blocks = v ? Math.max(1, Math.round(Math.log10(v + 1) / max * 10)) : 0;
    for (let k = 0; k < blocks; k++) for (const dx of [14, 36]) b += R(x + dx, 330 - k * 23, 20, sq[1 + Math.min(3, Math.floor(k / 3))], A(i * 8 + k * 3));
    b += T(x + 35, 374, v, 22, t.text, 'text-anchor="middle"') + T(x + 35, 398, n, 14, t.muted, 'text-anchor="middle"');
  });
  await svg('stats', mode, 630, 420, (data ? '' : 'Sample data. ') + metrics.map(m => `${m[0]} ${m[1]}`).join(', '), b);

  // largest-remainder rounding so the squares total exactly 100
  let langs = Object.entries(s.languages).sort((a, z) => z[1] - a[1]);
  if (langs.length > 5) langs = [...langs.slice(0, 4), ['Other', langs.slice(4).reduce((n, l) => n + l[1], 0)]];
  const total = langs.reduce((n, l) => n + l[1], 0) || 1;
  const parts = langs.map(([n, v]) => ({ n, exact: v / total * 100, q: Math.floor(v / total * 100) }));
  if (parts.length) [...parts].sort((a, z) => (z.exact % 1) - (a.exact % 1)).slice(0, 100 - parts.reduce((n, p) => n + p.q, 0)).forEach(p => p.q++);
  const shade = [sq[4], sq[3], sq[2], sq[1], t.muted];
  const cells = parts.flatMap((p, i) => Array(p.q).fill(shade[i]));
  b = T(32, 48, 'Languages', 24, t.text) + (data ? '' : T(598, 48, 'Sample data', 14, sq[3], 'text-anchor="end"'));
  for (let i = 0; i < 100; i++) b += R(32 + (i % 10) * 32, 78 + Math.floor(i / 10) * 32, 28, cells[i] ?? sq[0], cells[i] ? A(i) : '');
  parts.forEach((p, i) => b += R(380, 92 + i * 50, 18, shade[i]) + T(408, 107 + i * 50, p.n, 17, t.text) + T(598, 107 + i * 50, p.exact.toFixed(1) + '%', 15, t.muted, 'text-anchor="end"'));
  await svg('languages', mode, 630, 420, (data ? '' : 'Sample data. ') + parts.map(p => `${p.n} ${p.exact.toFixed(1)}%`).join(', '), b);

  const days = cal?.days ?? [];
  const { best, current } = streaks(days);
  const peak = Math.max(1, ...days.map(d => d.count));
  b = T(40, 48, 'Contribution streak', 24, t.text) + (cal ? T(1240, 48, `Data as of ${day(cal.fetchedAt)}`, 14, t.muted, 'text-anchor="end"') : T(640, 180, 'No contribution data yet', 20, t.muted, 'text-anchor="middle"'));
  const offset = days.length ? new Date(days[0].date + 'T00:00:00Z').getUTCDay() : 0;
  const inBest = new Set(best.map(d => d.date));
  let k = 0;
  days.forEach((d, i) => {
    const x = 50 + Math.floor((i + offset) / 7) * 22, y = 76 + ((i + offset) % 7) * 22;
    b += R(x, y, 18, sq[d.count ? Math.min(4, 1 + Math.floor(Math.sqrt(d.count / peak) * 3.99)) : 0]);
    if (inBest.has(d.date)) b += R(x, y, 18, 'none', `stroke="${t.text}" stroke-width="2" ${A(k++ * 5)}`);
  });
  const boxes = cal ? [['Total contributions', days.reduce((n, d) => n + d.count, 0), span(days)], ['Current streak', `${current.length} ${current.length === 1 ? "day" : "days"}`, span(current)], ['Longest streak (outlined)', `${best.length} days`, span(best)]] : [];
  boxes.forEach(([n, v, when], i) => b += T(50 + i * 420, 268, v, 34, sq[3]) + T(50 + i * 420, 298, n, 16, t.text) + T(50 + i * 420, 322, when, 14, t.muted));
  await svg('streak', mode, 1280, 350, cal ? boxes.map(x => `${x[0]}: ${x[1]}`).join(', ') : 'No contribution data yet', b);

  await svg('projects-heading', mode, 1280, 130, 'Featured projects', pixels('PROJECTS', 40, 30, 10, sq[3]) + [...Array(28)].map((_, i) => R(560 + i * 24, 56, 18, sq[i % 5], A(i))).join(''));
  for (const [i, p] of cfg.projects.entries()) {
    b = T(32, 58, p.name, 30, t.text) + wrap(p.description, 56).map((l, n) => T(32, 102 + n * 26, l, 16, t.muted)).join('');
    let x = 32;
    for (const tag of p.tags) { const w = tag.length * 8.4 + 20; b += `<rect x="${x}" y="212" width="${w}" height="30" rx="4" fill="${sq[0]}"/>` + T(x + 10, 232, tag, 14, t.text); x += w + 10; }
    b += R(32, 266, 14, sq[3]) + T(56, 278, p.language, 15, t.text);
    for (let n = 0; n < 40; n++) b += R(280 + (n % 20) * 16, 262 + Math.floor(n / 20) * 16, 12, sq[(n * 7 + i * 3) % 5], A(n));
    await svg(`project-${i + 1}`, mode, 630, 310, `${p.name}: ${p.description}`, b);
  }
  for (const [i, l] of cfg.links.entries()) {
    const logo = icons[l.icon] ? icon(l.icon, 110, 76, 80, sq[3]) : T(150, 144, l.name === 'LinkedIn' ? 'in' : '@', 80, sq[3], 'text-anchor="middle"');
    b = logo + T(150, 224, l.name, 26, t.text, 'text-anchor="middle"') + [...Array(12)].map((_, n) => R(42 + n * 18, 254, 14, sq[1 + n % 4], A(n * 4))).join('');
    await svg(`link-${i + 1}`, mode, 300, 300, l.name, b);
  }
  b = T(40, 56, '$ ' + cfg.footer.command, 24, t.text) + [...Array(50)].map((_, n) => R(40 + n * 24, 80, 18, sq[3], A(n * 2))).join('') + T(40, 140, cfg.footer.done, 20, t.muted);
  await svg('footer', mode, 1280, 170, `${cfg.footer.command}: ${cfg.footer.done}`, b);
}

const pic = (n, alt, w) => `<picture><source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${n}-dark.svg"><img src="./profile/cards/${n}-light.svg" width="${w}" alt="${esc(alt)}"></picture>`;
const link = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const p = x => `<p align="center">\n  ${x.join('\n  ')}\n</p>`;
await writeFile(at('README.md'), [
  p([pic('header', `${cfg.displayName} - ${cfg.role}, ${cfg.location}`, '100%')]),
  p([pic('about', cfg.about.map(c => c.text).join(' '), '100%')]),
  p([pic('stack', 'Tech stack: ' + cfg.stack.map(s => s[0]).join(', '), '100%')]),
  p([pic('stats', 'GitHub statistics', '49%'), pic('languages', 'Languages used across public repositories', '49%')]),
  p([pic('streak', 'Contribution calendar and streaks', '100%')]),
  p([pic('projects-heading', 'Featured projects', '100%')]),
  p(cfg.projects.map((x, i) => link(x.url, pic(`project-${i + 1}`, `${x.name}: ${x.description}`, '49%')))),
  p(cfg.links.map((x, i) => link(x.url, pic(`link-${i + 1}`, x.name, '23%')))),
  p([pic('footer', `${cfg.footer.command}: ${cfg.footer.done}`, '100%')]),
].join('\n\n') + '\n');

const names = ['header', 'about', 'stack', 'stats', 'languages', 'streak', 'projects-heading', ...cfg.projects.map((_, i) => `project-${i + 1}`), ...cfg.links.map((_, i) => `link-${i + 1}`), 'footer'];
const width = n => /^(stats|languages|project-\d)/.test(n) ? '49%' : n.startsWith('link') ? '23%' : '100%';
await writeFile(at('preview/index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Profile preview</title>
<style>body{margin:0;background:#fff;color:#1f2328;font:14px system-ui}body.dark{background:#0d1117;color:#e6edf3}main{max-width:896px;margin:auto;padding:16px;text-align:center}img{vertical-align:top;margin-bottom:12px;max-width:100%}</style>
<main><button id="t">Switch light / dark</button> <span>Click a card to open it alone.</span><p>${names.map(n => `<a href="../profile/cards/${n}-light.svg" target="_blank"><img data-n="${n}" src="../profile/cards/${n}-light.svg" width="${width(n)}" alt="${n}"></a>`).join('\n')}</p></main>
<script>t.onclick=()=>{const m=document.body.classList.toggle('dark')?'dark':'light';for(const i of document.images)i.src=i.parentNode.href='../profile/cards/'+i.dataset.n+'-'+m+'.svg'}</script>\n`);
console.log(`Rendered ${names.length * 2} cards${data ? '' : ' (stats and languages use SAMPLE data)'}.`);
