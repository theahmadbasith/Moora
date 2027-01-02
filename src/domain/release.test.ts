import { describe, expect, it } from 'vitest';
import {
  fileSize,
  isNewer,
  parseVersion,
  readNotes,
  readRelease,
} from './release';

const HASH = 'a'.repeat(64);
const BASE = 'https://github.com/theahmadbasith/Moora/releases/download/v1.2.0';
const asset = (name: string, extra = {}) => ({
  name,
  size: 17_479_946,
  digest: `sha256:${HASH}`,
  browser_download_url: `${BASE}/${name}`,
  ...extra,
});
const release = (extra = {}) => ({
  tag_name: 'v1.2.0',
  body: '- Kasir lebih cepat',
  published_at: '2027-01-05T00:00:00Z',
  draft: false,
  prerelease: false,
  assets: [asset('moora-pos-1.2.0.apk'), asset('moora-pos-1.2.0-setup.exe')],
  ...extra,
});

describe('nomor versi', () => {
  it('dibaca dengan atau tanpa huruf v', () => {
    expect(parseVersion('v1.10.2')).toEqual([1, 10, 2]);
    expect(parseVersion(' 2.0.0 ')).toEqual([2, 0, 0]);
  });
  it.each(['1.2', 'v1.2.3-beta', 'terbaru', ''])('menolak "%s"', (text) => {
    expect(parseVersion(text)).toBeNull();
  });
  it('dibandingkan sebagai angka, bukan tulisan', () => {
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    expect(isNewer('1.9.9', '1.10.0')).toBe(false);
    expect(isNewer('2.0.0', '1.99.99')).toBe(true);
  });
  it('tidak menawarkan versi yang sama, lebih lama, atau tidak dikenal', () => {
    expect(isNewer('1.1.0', '1.1.0')).toBe(false);
    expect(isNewer('1.0.9', '1.1.0')).toBe(false);
    expect(isNewer('1.2.0-beta', '1.1.0')).toBe(false);
  });
});

describe('membaca rilis', () => {
  it('mengambil APK dan pemasang Windows', () => {
    const found = readRelease(release())!;
    expect(found.version).toBe('1.2.0');
    expect(found.files.android?.url).toBe(`${BASE}/moora-pos-1.2.0.apk`);
    expect(found.files.windows?.sha256).toBe(HASH);
  });
  it('mengabaikan draf dan versi uji coba', () => {
    expect(readRelease(release({ draft: true }))).toBeNull();
    expect(readRelease(release({ prerelease: true }))).toBeNull();
  });
  it('membuang berkas tanpa sidik jari', () => {
    const files = readRelease(
      release({ assets: [asset('a.apk', { digest: null })] }),
    )!.files;
    expect(files).toEqual({});
  });
  it('membuang berkas dari alamat lain', () => {
    const files = readRelease(
      release({
        assets: [
          asset('a.apk', { browser_download_url: 'https://contoh.com/a.apk' }),
        ],
      }),
    )!.files;
    expect(files).toEqual({});
  });
  it('tidak pernah menawarkan kode sumber', () => {
    const files = readRelease(
      release({ assets: [asset('Source code.zip'), asset('moora.msi')] }),
    )!.files;
    expect(files).toEqual({});
  });
  it.each([null, undefined, {}, { message: 'Not Found' }, 'rusak'])(
    'mengembalikan null untuk jawaban yang tidak dikenal',
    (raw) => {
      expect(readRelease(raw)).toBeNull();
    },
  );
});

describe('catatan rilis', () => {
  it('membuang tanda Markdown', () => {
    expect(
      readNotes(
        '## Baru\n\n- **Peta** dengan `rute`\n* Lihat [panduan](https://a.id)\n1. Satu',
      ),
    ).toEqual(['Baru', 'Peta dengan rute', 'Lihat panduan', 'Satu']);
  });
  it('dibatasi supaya layarnya tidak penuh', () => {
    expect(readNotes('- a\n'.repeat(50))).toHaveLength(20);
  });
});

it('menulis ukuran berkas', () => {
  expect(fileSize(17_479_946)).toBe('16,7 MB');
  expect(fileSize(2048)).toBe('2 KB');
  expect(fileSize(0)).toBe('');
});
