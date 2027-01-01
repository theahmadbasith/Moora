import { describe, expect, it } from 'vitest';
import {
  alphaOf,
  clearBackdrop,
  clearConnected,
  contentBox,
  dragBox,
  softenEdge,
  type Raster,
} from './pixels';

/** Gambar kecil dari huruf: P putih, K krem, H hitam, titik berarti kosong. */
const INK: Record<string, number[]> = {
  P: [255, 255, 255, 255],
  K: [250, 245, 235, 255],
  H: [20, 20, 20, 255],
  '.': [0, 0, 0, 0],
};
const draw = (...rows: string[]): Raster => ({
  width: rows[0].length,
  height: rows.length,
  data: Uint8ClampedArray.from(
    rows
      .join('')
      .split('')
      .flatMap((letter) => INK[letter]),
  ),
});
const shape = (image: Raster) =>
  Array.from({ length: image.height }, (_, y) =>
    Array.from({ length: image.width }, (__, x) =>
      image.data[(y * image.width + x) * 4 + 3] ? '#' : '.',
    ).join(''),
  );

describe('penghapus latar', () => {
  it('hanya menghapus daerah yang menyambung', () => {
    const image = draw('PPPPP', 'PHHHP', 'PHPHP', 'PHHHP', 'PPPPP');
    expect(clearConnected(image, 0, 0, 10)).toBe(16);
    expect(shape(image)).toEqual(['.....', '.###.', '.###.', '.###.', '.....']);
  });
  it('batas toleransi menentukan warna mirip yang ikut terhapus', () => {
    expect(clearConnected(draw('PPKK'), 0, 0, 1)).toBe(2);
    expect(clearConnected(draw('PPKK'), 0, 0, 10)).toBe(4);
  });
  it('titik di luar gambar dan titik kosong tidak berbuat apa-apa', () => {
    expect(clearConnected(draw('PP'), 5, 0, 50)).toBe(0);
    expect(clearConnected(draw('PP'), 0, -1, 50)).toBe(0);
    expect(clearConnected(draw('.P'), 0, 0, 50)).toBe(0);
  });
  it('latar yang terpotong benda tetap terhapus dari semua sisi', () => {
    const image = draw('PPHPP', 'PPHPP', 'PPHPP');
    clearBackdrop(image, 10);
    expect(shape(image)).toEqual(['..#..', '..#..', '..#..']);
  });
  it('foto besar tidak menghabiskan tumpukan', () => {
    const image = {
      width: 1200,
      height: 1200,
      data: new Uint8ClampedArray(1200 * 1200 * 4).fill(255),
    };
    expect(clearConnected(image, 600, 600, 5)).toBe(1_440_000);
  });
  it('tepi dilunakkan, bagian dalam tetap utuh', () => {
    const image = draw('PPPPPPP', 'PHHHHHP', 'PHHHHHP', 'PHHHHHP', 'PPPPPPP');
    const old = alphaOf(image);
    clearConnected(image, 0, 0, 10);
    softenEdge(image, old);
    const alpha = (x: number, y: number) => image.data[(y * 7 + x) * 4 + 3];
    expect(alpha(1, 1)).toBeLessThan(255);
    expect(alpha(3, 2)).toBe(255);
    expect(alpha(0, 0)).toBe(0);
    // Penghapusan berikutnya tidak menyentuh tepi yang lama.
    const edge = alpha(1, 1);
    softenEdge(image, alphaOf(image));
    expect(alpha(1, 1)).toBe(edge);
  });
  it('kotak isi mengikuti sisa gambar', () => {
    expect(contentBox(draw('....', '.HH.', '....'))).toEqual({
      x: 1,
      y: 1,
      width: 2,
      height: 1,
    });
    expect(contentBox(draw('..', '..'))).toBeNull();
  });
});

describe('kotak potong', () => {
  const size = { width: 200, height: 100 };
  const box = { x: 50, y: 20, width: 100, height: 60 };
  it('digeser tanpa keluar gambar', () =>
    expect(dragBox(box, 'move', 500, -500, size)).toEqual({
      x: 100,
      y: 0,
      width: 100,
      height: 60,
    }));
  it('sudut menarik dua sisi', () =>
    expect(dragBox(box, 'br', 500, 10, size)).toEqual({
      x: 50,
      y: 20,
      width: 150,
      height: 70,
    }));
  it('sisi atas tidak menggeser sisi bawah', () =>
    expect(dragBox(box, 't', 30, -10, size)).toEqual({
      x: 50,
      y: 10,
      width: 100,
      height: 70,
    }));
  it('tidak bisa lebih kecil dari batasnya', () =>
    expect(dragBox(box, 'l', 500, 0, size)).toEqual({
      x: 130,
      y: 20,
      width: 20,
      height: 60,
    }));
});
