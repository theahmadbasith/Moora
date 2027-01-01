/** Pekerjaan piksel untuk penghapus latar. Semuanya bekerja pada larik RGBA, tanpa kanvas. */
export interface Raster {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Handle = 'move' | 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r';

const MIN_BOX = 20;
const alphaAt = ({ data, width }: Raster, x: number, y: number): number =>
  data[(y * width + x) * 4 + 3];

/**
 * Menghapus daerah sewarna yang menyambung dengan titik (x, y).
 * `tolerance` 0 sampai 100: makin besar, makin jauh beda warna yang ikut terhapus.
 * Mengembalikan jumlah piksel yang dihapus.
 */
export function clearConnected(
  image: Raster,
  x: number,
  y: number,
  tolerance: number,
): number {
  const { data, width, height } = image;
  if (x < 0 || y < 0 || x >= width || y >= height || !alphaAt(image, x, y))
    return 0;
  const start = (y * width + x) * 4;
  const [red, green, blue] = [data[start], data[start + 1], data[start + 2]];
  const limit = (tolerance / 100) * 255;
  const matches = (pixel: number): boolean => {
    const at = pixel * 4;
    return (
      data[at + 3] > 0 &&
      Math.abs(data[at] - red) <= limit &&
      Math.abs(data[at + 1] - green) <= limit &&
      Math.abs(data[at + 2] - blue) <= limit
    );
  };
  // Tumpukan sendiri, karena rekursi kehabisan ruang pada foto besar.
  const stack = [y * width + x];
  let cleared = 0;
  while (stack.length) {
    const pixel = stack.pop()!;
    if (!matches(pixel)) continue;
    const row = Math.floor(pixel / width) * width;
    let left = pixel;
    let right = pixel;
    while (left > row && matches(left - 1)) left -= 1;
    while (right < row + width - 1 && matches(right + 1)) right += 1;
    for (let at = left; at <= right; at += 1) data[at * 4 + 3] = 0;
    cleared += right - left + 1;
    for (let at = left; at <= right; at += 1) {
      if (at >= width && matches(at - width)) stack.push(at - width);
      if (at < width * (height - 1) && matches(at + width))
        stack.push(at + width);
    }
  }
  return cleared;
}

/**
 * Menghapus latar polos. Warna latar diambil dari keempat sudut, lalu dihapus dari seluruh tepi foto.
 * Benda yang menyentuh tepi tetap utuh karena warnanya berbeda dari sudut.
 */
export function clearBackdrop(image: Raster, tolerance: number): number {
  const { data, width, height } = image;
  const limit = (tolerance / 100) * 255;
  const colors = [0, width - 1, (height - 1) * width, height * width - 1]
    .filter((pixel) => data[pixel * 4 + 3] > 0)
    .map((pixel) => [...data.slice(pixel * 4, pixel * 4 + 3)]);
  let cleared = 0;
  const clear = (x: number, y: number) => {
    const at = (y * width + x) * 4;
    if (
      data[at + 3] &&
      colors.some((color) =>
        color.every(
          (value, index) => Math.abs(data[at + index] - value) <= limit,
        ),
      )
    )
      cleared += clearConnected(image, x, y, tolerance);
  };
  for (let x = 0; x < width; x += 1) {
    clear(x, 0);
    clear(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    clear(0, y);
    clear(width - 1, y);
  }
  return cleared;
}

export const alphaOf = ({ data, width, height }: Raster): Uint8ClampedArray => {
  const alpha = new Uint8ClampedArray(width * height);
  for (let pixel = 0; pixel < alpha.length; pixel += 1)
    alpha[pixel] = data[pixel * 4 + 3];
  return alpha;
};

/**
 * Melunakkan tepi hasil hapusan supaya tidak bergerigi. `old` adalah keburaman sebelum penghapusan:
 * hanya tepi yang baru terbentuk yang dilunakkan, jadi hapusan berulang tidak menggerus gambarnya.
 */
export function softenEdge(image: Raster, old: Uint8ClampedArray): void {
  const { data, width, height } = image;
  const before = alphaOf(image);
  const fresh = (pixel: number): boolean => !before[pixel] && old[pixel] > 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const pixel = y * width + x;
      if (
        !before[pixel] ||
        !(
          fresh(pixel - 1) ||
          fresh(pixel + 1) ||
          fresh(pixel - width) ||
          fresh(pixel + width)
        )
      )
        continue;
      const around =
        before[pixel - 1] +
        before[pixel + 1] +
        before[pixel - width] +
        before[pixel + width];
      data[pixel * 4 + 3] = Math.min(
        before[pixel],
        (before[pixel] * 2 + around) / 6,
      );
    }
  }
}

/** Kotak terkecil yang masih memuat seluruh gambar. `null` bila semuanya sudah terhapus. */
export function contentBox(image: Raster): Box | null {
  let [left, top, right, bottom] = [image.width, image.height, -1, -1];
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (alphaAt(image, x, y) < 8) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < 0
    ? null
    : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** Kotak potong setelah pegangannya digeser sejauh (dx, dy), tetap di dalam gambar. */
export function dragBox(
  box: Box,
  handle: Handle,
  dx: number,
  dy: number,
  size: { width: number; height: number },
): Box {
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value));
  if (handle === 'move')
    return {
      ...box,
      x: clamp(box.x + dx, 0, size.width - box.width),
      y: clamp(box.y + dy, 0, size.height - box.height),
    };
  let [left, top, right, bottom] = [
    box.x,
    box.y,
    box.x + box.width,
    box.y + box.height,
  ];
  if (handle.includes('l')) left = clamp(left + dx, 0, right - MIN_BOX);
  if (handle.includes('r'))
    right = clamp(right + dx, left + MIN_BOX, size.width);
  if (handle.includes('t')) top = clamp(top + dy, 0, bottom - MIN_BOX);
  if (handle === 'b' || handle === 'bl' || handle === 'br')
    bottom = clamp(bottom + dy, top + MIN_BOX, size.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
