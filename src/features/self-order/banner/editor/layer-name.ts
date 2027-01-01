import { ICONS } from '@/banner/icons';
import type { Layer } from '@/banner/model';
import { shapeOf } from '@/banner/shapes';
import { plainText } from '@/banner/text';

export function layerName(layer: Layer): string {
  if (layer.name) return layer.name;
  switch (layer.kind) {
    case 'teks':
      return plainText(layer.html) || 'Teks kosong';
    case 'tombol':
      return layer.text || 'Tombol';
    case 'bentuk':
      return shapeOf(layer.shape).label;
    case 'ikon':
      return ICONS.find((item) => item.id === layer.icon)?.label ?? 'Ikon';
    case 'gambar':
      return 'Foto';
  }
}
