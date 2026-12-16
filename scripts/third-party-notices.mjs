// Writes public/THIRD_PARTY_NOTICES.txt: the license text of every package that ships in the app.
// Runs before each build (see "prebuild" in package.json).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath, not .pathname, so Windows paths come out right (the desktop build runs there).
const root = fileURLToPath(new URL('..', import.meta.url));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
// Runtime packages, plus the service worker library that vite-plugin-pwa bundles into the site.
const shipped = Object.entries(lock.packages)
  .filter(([p, v]) => p.startsWith('node_modules/') && (!v.dev || /node_modules\/workbox-(core|precaching|routing|strategies|window)$/.test(p)))
  .filter(([p]) => !p.includes('/@types/') && !p.endsWith('/csstype'))
  .sort(([a], [b]) => a.localeCompare(b));

const out = [
  'LDGraph includes the following third-party software. Each is used under the license shown.',
  'LDGraph itself is licensed under the GNU AGPL-3.0-or-later: https://github.com/scott-jeffers/ldgraph',
  '',
];
for (const [p, v] of shipped) {
  const dir = join(root, p);
  const name = p.slice('node_modules/'.length);
  out.push('='.repeat(72), `${name} ${v.version ?? ''}  (${v.license ?? 'see below'})`, '='.repeat(72));
  const file = existsSync(dir) && readdirSync(dir).find((f) => /^(licen[cs]e|copying|ofl)(\.|$)/i.test(f));
  out.push(file ? readFileSync(join(dir, file), 'utf8').trim() : `License: ${v.license}. No license file was included in the package.`, '');
}
// Fonts copied into public/fonts for PDF export, each folder with its license. Most are subset to
// the characters graphs use; Carlito has a Reserved Font Name, so it ships unmodified.
const UNMODIFIED = new Set(['carlito']);
const fonts = join(root, 'public', 'fonts');
for (const f of existsSync(fonts) ? readdirSync(fonts).sort() : []) {
  const lic = join(fonts, f, 'OFL.txt');
  if (!existsSync(lic)) continue;
  out.push('='.repeat(72), `${f} font, ${UNMODIFIED.has(f) ? 'unmodified' : 'subset'}, for PDF export  (OFL-1.1)`, '='.repeat(72), readFileSync(lic, 'utf8').trim(), '');
}
writeFileSync(join(root, 'public', 'THIRD_PARTY_NOTICES.txt'), out.join('\n'));
console.log(`Third-party notices: ${shipped.length} packages`);
