/** Nama akun Instagram dari ketikan bebas: tautan, `@nama`, atau nama saja. Kosong bila tidak sah. */
export function instagramName(text: string): string {
  const name = text
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(name) ? name : '';
}
