// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { barcodeLabel, buildJob, rasterize, textBytes } from './escpos';

const bitmap = (
  width: number,
  height: number,
  ink: (x: number, y: number) => boolean,
) => {
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (ink(x, y)) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return { width, height, data };
};

describe('escpos', () => {
  it('packs dots left to right, eight per byte', () => {
    const out = rasterize(bitmap(16, 1, (x) => x === 0 || x === 15));
    expect([...out]).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 1, 0, 0x80, 0x01]);
  });
  it('splits tall receipts into bands and trims blank paper', () => {
    const out = rasterize(bitmap(8, 500, (_, y) => y < 200));
    expect(out.length).toBe(2 * 8 + 200);
    expect([out[6], out[8 + 128 + 6]]).toEqual([128, 72]);
    expect(rasterize(bitmap(8, 50, () => false)).length).toBe(0);
  });
  it('repeats the whole job per copy and ends with a cut', () => {
    const job = buildJob(textBytes('Té'), { copies: 2 });
    expect(job.length % 2).toBe(0);
    expect([...job.slice(5, 7)]).toEqual([0x54, 0x65]);
    expect([...job.slice(-4)]).toEqual([0x1d, 0x56, 0x42, 0]);
  });
  it('lets the printer draw barcodes and refuses codes that do not fit', () => {
    const label = [...barcodeLabel('Teh', 'A{1', 320)!];
    const at = label.findIndex(
      (byte, i) => byte === 0x1d && label[i + 1] === 0x6b,
    );
    expect(label.slice(at)).toEqual([
      0x1d, 0x6b, 73, 6, 0x7b, 0x42, 0x41, 0x7b, 0x7b, 0x31, 0x0a,
    ]);
    expect(
      barcodeLabel('Teh', '8991234567890', 320)![label.indexOf(0x77) + 1],
    ).toBe(1);
    expect(barcodeLabel('Teh', 'X'.repeat(40), 320)).toBeNull();
    expect(barcodeLabel('Teh', 'é', 320)).toBeNull();
  });
});
