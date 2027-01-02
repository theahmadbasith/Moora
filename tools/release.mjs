/**
 * Menerbitkan APK dan pemasang Windows sebagai rilis GitHub. Dipakai GitHub Actions setelah semua uji lulus.
 * Versi diambil dari package.json. Bila versinya sudah terbit, tidak ada yang dikerjakan.
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2] ?? 'hasil';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const tag = `v${version}`;
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });

const published = JSON.parse(
  gh('release', 'list', '--limit', '100', '--json', 'tagName'),
).some((release) => release.tagName === tag);
if (published) {
  console.log(
    `${tag} sudah terbit. Naikkan versi di package.json untuk merilis lagi.`,
  );
  process.exit(0);
}

const find = (dir, ending) =>
  readdirSync(dir, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(ending))
    .map((name) => join(dir, name));
const [apk] = find(folder, '.apk');
const [exe] = find(folder, '-setup.exe');
if (!apk || !exe) {
  console.error('APK atau pemasang Windows tidak ditemukan.');
  process.exit(1);
}

mkdirSync('rilis', { recursive: true });
const files = [
  [apk, join('rilis', `moora-pos-${version}.apk`)],
  [exe, join('rilis', `moora-pos-${version}-setup.exe`)],
];
for (const [from, to] of files) copyFileSync(from, to);

// Catatan rilis adalah bagian versi ini di CATATAN-RILIS.md. Aplikasi menampilkannya apa adanya.
const notes = existsSync('CATATAN-RILIS.md')
  ? (readFileSync('CATATAN-RILIS.md', 'utf8')
      .split(/^## /m)
      .find((part) => part.startsWith(version))
      ?.split('\n')
      .slice(1)
      .join('\n')
      .trim() ?? '')
  : '';
writeFileSync(join('rilis', 'catatan.md'), notes || `Moora POS ${version}`);

gh(
  'release',
  'create',
  tag,
  ...files.map(([, to]) => to),
  '--title',
  `Moora POS ${version}`,
  '--notes-file',
  join('rilis', 'catatan.md'),
  '--latest',
);
console.log(`${tag} terbit.`);
