/** Perintah printer thermal ESC/POS. */
export type PaperSize = '58mm' | '80mm';
/** Lebar cetak dalam titik pada 203 dpi. */
export const DOTS: Record<PaperSize, number> = { '58mm': 384, '80mm': 576 };

const INIT = [0x1b, 0x40];
const CENTER = [0x1b, 0x61, 0x01];
const FEED_AND_CUT = [0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00];
const BEEP = [0x1b, 0x42, 0x02, 0x02];
/** Membuka laci uang di kedua pin yang umum dipakai. */
export const DRAWER = Uint8Array.from([
  0x1b, 0x70, 0, 25, 250, 0x1b, 0x70, 1, 25, 250,
]);
/** Printer murah gagal mencetak gambar tinggi sekaligus, jadi dikirim per pita. */
const BAND = 128;

export interface Bitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function rasterize({ width, height, data }: Bitmap): Uint8Array {
  const rowBytes = Math.ceil(width / 8);
  // Buang baris putih di bawah agar kertas tidak terbuang.
  const isInk = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return (
      data[i + 3] > 30 &&
      0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < 140
    );
  };
  let used = height;
  const blank = (y: number) => {
    for (let x = 0; x < width; x++) if (isInk(x, y)) return false;
    return true;
  };
  while (used > 0 && blank(used - 1)) used--;

  const bands = Math.ceil(used / BAND);
  const out = new Uint8Array(bands * 8 + used * rowBytes);
  let at = 0;
  for (let top = 0; top < used; top += BAND) {
    const lines = Math.min(BAND, used - top);
    out.set(
      [
        0x1d,
        0x76,
        0x30,
        0,
        rowBytes & 255,
        rowBytes >> 8,
        lines & 255,
        lines >> 8,
      ],
      at,
    );
    at += 8;
    for (let y = top; y < top + lines; y++, at += rowBytes) {
      for (let x = 0; x < width; x++)
        if (isInk(x, y)) out[at + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

export function buildJob(
  body: Uint8Array,
  options: { copies?: number; beep?: boolean } = {},
): Uint8Array {
  const one = [...INIT, ...CENTER];
  const tail = [...FEED_AND_CUT, ...(options.beep ? BEEP : [])];
  const copies = Math.min(5, Math.max(1, Math.floor(options.copies ?? 1)));
  const size = one.length + body.length + tail.length;
  const out = new Uint8Array(size * copies);
  for (let i = 0; i < copies; i++) {
    out.set(one, i * size);
    out.set(body, i * size + one.length);
    out.set(tail, i * size + one.length + body.length);
  }
  return out;
}

export const textBytes = (text: string): Uint8Array =>
  // Printer thermal umumnya hanya mengenal ASCII.
  // eslint-disable-next-line no-control-regex
  Uint8Array.from(text.normalize('NFKD').replace(/[^\x00-\x7f]/g, ''), (c) =>
    c.charCodeAt(0),
  );

/**
 * Label barcode CODE128 yang digambar printer sendiri, sehingga lebar garisnya selalu titik utuh dan mudah dipindai.
 * Mengembalikan null bila kode tidak bisa dicetak selebar `dots`.
 */
export function barcodeLabel(
  name: string,
  code: string,
  dots: number,
): Uint8Array | null {
  if (!/^[\x20-\x7e]{1,60}$/.test(code)) return null;
  // Tiap karakter 11 modul; awal, checksum, dan akhir 35 modul; ditambah tepi kosong.
  const modules = code.length * 11 + 35 + 20;
  const width = Math.min(3, Math.floor(dots / modules));
  if (width < 1) return null;
  // `{` adalah penanda perintah, jadi harus digandakan.
  const data = textBytes(`{B${code.replace(/\{/g, '{{')}`);
  return Uint8Array.from([
    0x1b,
    0x45,
    1,
    ...textBytes(`${name}\n`),
    0x1b,
    0x45,
    0,
    0x1d,
    0x77,
    width,
    0x1d,
    0x68,
    64,
    0x1d,
    0x48,
    2,
    0x1d,
    0x6b,
    73,
    data.length,
    ...data,
    0x0a,
  ]);
}
