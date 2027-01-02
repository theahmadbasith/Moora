/** Rilis di GitHub yang dibaca aplikasi untuk memperbarui dirinya. */
export type UpdateTarget = 'android' | 'windows';

export interface ReleaseFile {
  url: string;
  size: number;
  /** Sidik jari SHA-256 dalam huruf kecil. Tanpa ini berkasnya tidak dipasang. */
  sha256: string;
}
export interface Release {
  version: string;
  notes: string[];
  publishedAt: string;
  files: Partial<Record<UpdateTarget, ReleaseFile>>;
}

const TRUSTED = 'https://github.com/theahmadbasith/Moora/releases/download/';

/** Mengubah `v1.10.2` menjadi [1, 10, 2]. Null bila bukan nomor versi biasa, misalnya versi uji coba. */
export function parseVersion(text: string): [number, number, number] | null {
  const found = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text.trim());
  return found ? [Number(found[1]), Number(found[2]), Number(found[3])] : null;
}

export function isNewer(candidate: string, installed: string): boolean {
  const next = parseVersion(candidate);
  const now = parseVersion(installed);
  if (!next || !now) return false;
  for (let i = 0; i < 3; i++) if (next[i] !== now[i]) return next[i] > now[i];
  return false;
}

/** Catatan rilis ditulis sebagai daftar. Tanda Markdown dibuang karena ditampilkan sebagai tulisan biasa. */
export function readNotes(body: unknown): string[] {
  if (typeof body !== 'string') return [];
  return body
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
        .replace(/^#+\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 20);
}

const targetOf = (name: string): UpdateTarget | null =>
  name.endsWith('.apk')
    ? 'android'
    : name.endsWith('-setup.exe')
      ? 'windows'
      : null;

interface RawAsset {
  name?: unknown;
  size?: unknown;
  digest?: unknown;
  browser_download_url?: unknown;
}

/** Jawaban GitHub diperiksa satu per satu. Berkas tanpa sidik jari atau dari alamat lain diabaikan. */
export function readRelease(raw: unknown): Release | null {
  const row = raw as {
    tag_name?: unknown;
    body?: unknown;
    published_at?: unknown;
    draft?: unknown;
    prerelease?: unknown;
    assets?: unknown;
  } | null;
  if (!row || row.draft === true || row.prerelease === true) return null;
  const parts = parseVersion(String(row.tag_name ?? ''));
  if (!parts) return null;
  const files: Release['files'] = {};
  for (const asset of Array.isArray(row.assets)
    ? (row.assets as RawAsset[])
    : []) {
    const target = targetOf(String(asset.name ?? ''));
    const url = String(asset.browser_download_url ?? '');
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(String(asset.digest ?? ''));
    if (!target || !sha256 || !url.startsWith(TRUSTED)) continue;
    files[target] = { url, size: Number(asset.size) || 0, sha256: sha256[1] };
  }
  return {
    version: parts.join('.'),
    notes: readNotes(row.body),
    publishedAt: String(row.published_at ?? ''),
    files,
  };
}

export function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mega = bytes / 1_048_576;
  return mega >= 1
    ? `${mega.toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
