import {
  NEW_BACKGROUND,
  NO_SHADOW,
  SOFT_SHADOW,
  linear,
  solid,
  type Background,
  type BannerDesign,
  type Layer,
  type Paint,
} from '@/banner/model';
import { make } from './ops';

export interface Template {
  id: string;
  label: string;
  group: string;
  build: () => BannerDesign;
}

const back = (
  paint: Paint,
  pattern?: Partial<Background['pattern']>,
): Background => ({
  ...NEW_BACKGROUND,
  paint,
  pattern: { ...NEW_BACKGROUND.pattern, ...pattern },
});
/** Teks rata kiri dengan tepi kiri di `left`. */
const write = (
  html: string,
  left: number,
  y: number,
  w: number,
  size: number,
  more: Parameters<typeof make<'teks'>>[1] = {},
) => make('teks', { html, x: left + w / 2, y, w, size, ...more });
const middle = (
  html: string,
  y: number,
  w: number,
  size: number,
  more: Parameters<typeof make<'teks'>>[1] = {},
) => make('teks', { html, x: 50, y, w, size, align: 'center', ...more });
const shape = (
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string | Paint,
  more: Parameters<typeof make<'bentuk'>>[1] = {},
) =>
  make('bentuk', {
    shape: name,
    x,
    y,
    w,
    h,
    fill: typeof color === 'string' ? solid(color) : color,
    ...more,
  });
const icon = (
  name: string,
  x: number,
  y: number,
  w: number,
  color: string,
  more: Parameters<typeof make<'ikon'>>[1] = {},
) => make('ikon', { icon: name, x, y, w, color, ...more });
const press = (
  text: string,
  x: number,
  y: number,
  w: number,
  fill: string,
  color: string,
  more: Parameters<typeof make<'tombol'>>[1] = {},
) => make('tombol', { text, x, y, w, fill: solid(fill), color, ...more });
const banner = (
  background: Background,
  layers: Layer[],
): Omit<BannerDesign, 'name'> => ({ ratio: '21:9', background, layers });

const LIST: (Omit<Template, 'build'> & {
  make: () => Omit<BannerDesign, 'name'>;
})[] = [
  {
    id: 'diskon-besar',
    label: 'Diskon besar',
    group: 'Diskon',
    make: () =>
      banner(back(linear(120, '#b91c1c', '#ef4444', '#f97316')), [
        shape('ledakan-tajam', 79, 50, 36, 36, '#facc15', {
          rotate: 8,
          shadow: SOFT_SHADOW,
          motion: 'membesar',
        }),
        make('teks', {
          html: '50%',
          x: 79,
          y: 43,
          w: 30,
          size: 12,
          font: 'anton',
          weight: 400,
          align: 'center',
          rotate: -6,
          leading: 1,
          fill: solid('#7f1d1d'),
        }),
        make('teks', {
          html: 'DISKON',
          x: 79.5,
          y: 68,
          w: 26,
          size: 3.6,
          font: 'anton',
          weight: 400,
          align: 'center',
          rotate: -6,
          fill: solid('#7f1d1d'),
          spacing: 6,
        }),
        write('Pesta diskon akhir pekan', 6, 36, 50, 6.4, {
          font: 'montserrat',
          weight: 900,
          leading: 1.05,
        }),
        write('Semua minuman dingin, Sabtu dan Minggu', 6, 62, 48, 2.6, {
          weight: 500,
        }),
        press('Pesan sekarang', 15.5, 82, 19, '#ffffff', '#b91c1c', {
          radius: 3,
        }),
      ]),
  },
  {
    id: 'beli-satu',
    label: 'Beli 1 gratis 1',
    group: 'Diskon',
    make: () =>
      banner(
        back(solid('#fde68a'), {
          kind: 'titik',
          color: '#f59e0b',
          opacity: 35,
          size: 2.6,
        }),
        [
          shape('lingkaran', 82, 54, 40, 40, '#f97316'),
          icon('es', 75.5, 52, 17, '#ffffff', { thickness: 1.5 }),
          icon('es', 89, 56, 14, '#ffedd5', { thickness: 1.5 }),
          write('Beli 1', 6, 27, 50, 7, {
            font: 'baloo-2',
            weight: 800,
            leading: 1,
            fill: solid('#7c2d12'),
          }),
          write('Gratis 1', 6, 51, 56, 9.6, {
            font: 'baloo-2',
            weight: 800,
            leading: 1,
            fill: solid('#ea580c'),
            effect: 'garis',
            effectColor: '#ffffff',
            effectSize: 60,
          }),
          write('Khusus es kopi susu, setiap hari Senin', 6, 71, 50, 2.5, {
            weight: 600,
            fill: solid('#7c2d12'),
          }),
          press('Ambil promonya', 15.5, 86, 19, '#7c2d12', '#ffffff', {
            radius: 3,
          }),
        ],
      ),
  },
  {
    id: 'kupon',
    label: 'Kupon potongan',
    group: 'Diskon',
    make: () =>
      banner(back(linear(135, '#0f766e', '#14b8a6')), [
        shape('kupon', 50, 50, 86, 32, '#ffffff', { shadow: SOFT_SHADOW }),
        shape('garis', 66, 50, 24, 1, '#99f6e4', {
          rotate: 90,
          stroke: { width: 0.35, color: '#99f6e4', dash: true },
        }),
        write('Potongan Rp10.000', 14, 38, 48, 4.8, {
          font: 'poppins',
          weight: 700,
          fill: solid('#134e4a'),
          leading: 1.1,
        }),
        write('Untuk belanja minimal Rp50.000', 14, 58, 46, 2.4, {
          weight: 500,
          fill: solid('#0f766e'),
        }),
        make('teks', {
          html: 'KODE',
          x: 79,
          y: 36,
          w: 20,
          size: 1.9,
          align: 'center',
          weight: 600,
          spacing: 20,
          fill: solid('#0f766e'),
        }),
        make('teks', {
          html: 'HEMAT10',
          x: 79,
          y: 54,
          w: 22,
          size: 3.9,
          align: 'center',
          font: 'space-grotesk',
          weight: 700,
          fill: solid('#134e4a'),
        }),
      ]),
  },
  {
    id: 'kilat',
    label: 'Promo kilat',
    group: 'Diskon',
    make: () =>
      banner(back(linear(110, '#111827', '#312e81')), [
        shape('petir', 78, 50, 26, 34, linear(180, '#fde047', '#f97316'), {
          rotate: 8,
          motion: 'turun',
        }),
        write('Promo kilat', 6, 32, 58, 8.4, {
          font: 'bebas-neue',
          weight: 400,
          leading: 1,
          fill: solid('#fde047'),
          spacing: 2,
        }),
        write('Hanya 2 jam, sampai pukul 17.00', 6, 55, 56, 3, { weight: 500 }),
        icon('waktu', 8.2, 78, 4.4, '#fde047'),
        write('15.00 - 17.00', 12, 78, 30, 3, {
          font: 'space-grotesk',
          weight: 700,
        }),
      ]),
  },
  {
    id: 'menu-baru',
    label: 'Menu baru',
    group: 'Menu',
    make: () =>
      banner(back(linear(140, '#fff7ed', '#fed7aa')), [
        shape('gumpal', 78, 52, 42, 40, '#fb923c'),
        icon('burger', 78, 52, 22, '#ffffff', { thickness: 1.4 }),
        write('Menu baru', 6, 24, 22, 2.3, {
          weight: 700,
          fill: solid('#ffffff'),
          effect: 'sorot',
          effectColor: '#ea580c',
          effectSize: 75,
        }),
        write('Burger keju lumer', 6, 47, 48, 6.6, {
          font: 'fredoka',
          weight: 700,
          leading: 1.05,
          fill: solid('#431407'),
        }),
        write('Roti panggang mentega dengan dua lapis keju', 6, 70, 42, 2.4, {
          weight: 500,
          fill: solid('#7c2d12'),
        }),
        press('Coba sekarang', 14, 87, 17, '#431407', '#ffffff', {
          radius: 3,
          size: 2.3,
        }),
      ]),
  },
  {
    id: 'kopi-pagi',
    label: 'Kopi pagi',
    group: 'Menu',
    make: () =>
      banner(back(linear(120, '#2b1810', '#6f4a33')), [
        shape('lingkaran', 82, 50, 46, 46, '#ffffff14'),
        shape('lingkaran', 82, 50, 34, 34, '#ffffff1f'),
        icon('kopi', 82, 49, 19, '#fde7cf', { thickness: 1.2 }),
        write('Mulai hari dengan', 7, 28, 50, 3.2, {
          font: 'lora',
          weight: 500,
          italic: true,
          fill: solid('#f5d9bd'),
        }),
        write('Kopi hangat', 7, 48, 56, 8, {
          font: 'playfair-display',
          weight: 800,
          leading: 1,
          fill: solid('#fff7ed'),
        }),
        write(
          'Semua kopi panas hemat Rp5.000, pukul 07.00 - 10.00',
          7,
          73,
          44,
          2.4,
          { weight: 500, fill: solid('#f5d9bd') },
        ),
      ]),
  },
  {
    id: 'segar',
    label: 'Minuman segar',
    group: 'Menu',
    make: () =>
      banner(back(linear(160, '#06b6d4', '#a5f3fc')), [
        shape('gelombang', 50, 89, 100, 14, '#ffffff66'),
        shape('gelombang', 50, 94, 100, 12, '#ffffff', { flipX: true }),
        icon('jeruk', 88, 26, 11, '#fef08a', { thickness: 1.6, rotate: 18 }),
        icon('es', 75, 48, 20, '#ffffff', { thickness: 1.4, rotate: -6 }),
        write('Segarnya', 6, 30, 52, 7, {
          font: 'pacifico',
          weight: 400,
          leading: 1.2,
        }),
        write('musim buah', 6, 54, 52, 7, {
          font: 'pacifico',
          weight: 400,
          leading: 1.2,
          fill: solid('#fef9c3'),
        }),
        write('Jus dan soda buah mulai Rp15.000', 6, 74, 48, 2.5, {
          weight: 600,
          fill: solid('#164e63'),
        }),
      ]),
  },
  {
    id: 'paket',
    label: 'Paket hemat',
    group: 'Menu',
    make: () =>
      banner(
        back(solid('#14532d'), {
          kind: 'silang',
          color: '#4ade80',
          opacity: 16,
          size: 3.2,
        }),
        [
          shape('kotak', 77, 50, 34, 31, '#ffffff', {
            radius: 2,
            shadow: SOFT_SHADOW,
            rotate: 3,
          }),
          icon('burger', 68, 42, 9.5, '#15803d', { rotate: 3 }),
          shape('plus', 77, 43, 3.4, 3.4, '#86efac'),
          icon('es', 86, 44, 9.5, '#15803d', { rotate: 3 }),
          make('teks', {
            html: 'Rp35.000',
            x: 76.5,
            y: 69,
            w: 30,
            size: 4.6,
            align: 'center',
            font: 'poppins',
            weight: 700,
            rotate: 3,
            fill: solid('#14532d'),
          }),
          write('Paket makan siang', 6, 38, 48, 6.6, {
            font: 'poppins',
            weight: 700,
            leading: 1.08,
          }),
          write(
            'Burger dan minuman pilihan, Senin sampai Jumat',
            6,
            66,
            44,
            2.5,
            { weight: 500, fill: solid('#bbf7d0') },
          ),
          press('Lihat paket', 13.5, 84, 16, '#facc15', '#14532d', {
            radius: 1,
          }),
        ],
      ),
  },
  {
    id: 'buka',
    label: 'Pembukaan outlet',
    group: 'Info',
    make: () =>
      banner(
        back(linear(135, '#1e3a8a', '#2563eb'), {
          kind: 'sinar',
          color: '#ffffff',
          opacity: 7,
          size: 9,
        }),
        [
          icon('pesta', 15, 50, 14, '#fde047', { thickness: 1.5 }),
          icon('pesta', 85, 50, 14, '#fde047', { thickness: 1.5, rotate: -90 }),
          middle('Kami sudah buka', 34, 62, 3.2, {
            weight: 600,
            fill: solid('#bfdbfe'),
          }),
          middle('Outlet baru', 52, 64, 8.4, {
            font: 'righteous',
            weight: 400,
            leading: 1,
          }),
          middle(
            'Datang dan dapatkan minuman gratis untuk 50 pelanggan pertama',
            75,
            54,
            2.5,
            { weight: 500 },
          ),
        ],
      ),
  },
  {
    id: 'jam-buka',
    label: 'Jam buka',
    group: 'Info',
    make: () =>
      banner(back(solid('#f8fafc')), [
        shape('miring', 84, 50, 52, 46, '#0f172a', { rotate: 90 }),
        icon('jam', 86, 50, 16, '#38bdf8', { thickness: 1.4 }),
        write('Jam buka baru', 6, 30, 52, 6, {
          font: 'space-grotesk',
          weight: 700,
          fill: solid('#0f172a'),
        }),
        write('Senin - Jumat', 6, 54, 24, 2.6, {
          weight: 500,
          fill: solid('#475569'),
        }),
        write('08.00 - 22.00', 30, 54, 26, 2.8, {
          weight: 700,
          fill: solid('#0f172a'),
        }),
        write('Sabtu - Minggu', 6, 70, 24, 2.6, {
          weight: 500,
          fill: solid('#475569'),
        }),
        write('09.00 - 23.00', 30, 70, 26, 2.8, {
          weight: 700,
          fill: solid('#0f172a'),
        }),
      ]),
  },
  {
    id: 'antar',
    label: 'Pesan antar',
    group: 'Info',
    make: () =>
      banner(back(linear(100, '#16a34a', '#4ade80')), [
        shape('awan', 72, 26, 14, 7, '#ffffff40'),
        shape('awan', 92, 34, 11, 6, '#ffffff40'),
        icon('sepeda', 79, 58, 27, '#ffffff', {
          thickness: 1.4,
          motion: 'geser',
        }),
        shape('garis', 79, 84, 36, 1, '#ffffff', {
          stroke: { width: 0.4, color: '#ffffff', dash: true },
        }),
        write('Mager? Kami antar', 6, 40, 52, 6.6, {
          font: 'montserrat',
          weight: 800,
          leading: 1.08,
        }),
        write('Gratis ongkir untuk jarak sampai 3 km', 6, 69, 48, 2.7, {
          weight: 500,
        }),
      ]),
  },
  {
    id: 'foto',
    label: 'Foto penuh',
    group: 'Info',
    make: () =>
      banner(back(linear(90, '#0f172a', '#64748b')), [
        write('Suasana baru', 6, 40, 60, 7.4, {
          font: 'playfair-display',
          weight: 700,
          leading: 1.05,
        }),
        write('Ganti latar ini dengan foto tempat Anda', 6, 63, 50, 2.7, {
          weight: 500,
        }),
        press('Lihat menu', 13, 82, 15, '#ffffff', '#0f172a', { radius: 1 }),
      ]),
  },
  {
    id: 'ramadan',
    label: 'Ramadan',
    group: 'Hari besar',
    make: () =>
      banner(back(linear(160, '#052e2b', '#0f766e')), [
        shape('gelombang-landai', 50, 92, 100, 12, '#04201e'),
        icon('bulan', 82, 38, 18, '#fbbf24', {
          thickness: 1,
          filled: true,
          rotate: -20,
        }),
        shape('kilau', 68, 24, 4, 4, '#fde68a'),
        shape('kilau', 93, 62, 3, 3, '#fde68a'),
        shape('kilau', 72, 60, 2.4, 2.4, '#fde68a'),
        write('Buka puasa bersama', 7, 38, 56, 6.8, {
          font: 'lora',
          weight: 700,
          leading: 1.1,
          fill: solid('#fef3c7'),
        }),
        write('Paket berbuka untuk 4 orang mulai Rp120.000', 7, 66, 46, 2.6, {
          weight: 500,
          fill: solid('#ccfbf1'),
        }),
      ]),
  },
  {
    id: 'merdeka',
    label: 'Kemerdekaan',
    group: 'Hari besar',
    make: () =>
      banner(back(solid('#ffffff')), [
        shape('kotak', 50, 25, 100, 21.5, '#dc2626'),
        shape('gelombang-landai', 50, 53, 100, 9, '#ffffff'),
        middle('17 Agustus', 27, 60, 8.8, {
          font: 'anton',
          weight: 400,
          leading: 1,
          spacing: 2,
        }),
        middle('Merdeka! Harga serba Rp17.000', 68, 70, 4, {
          font: 'poppins',
          weight: 700,
          fill: solid('#b91c1c'),
        }),
        middle('Berlaku untuk semua minuman, hari ini saja', 84, 60, 2.4, {
          weight: 500,
          fill: solid('#475569'),
        }),
      ]),
  },
  {
    id: 'natal',
    label: 'Natal',
    group: 'Hari besar',
    make: () =>
      banner(back(linear(150, '#14532d', '#166534')), [
        icon('salju', 12, 26, 7, '#ffffff80'),
        icon('salju', 90, 78, 9, '#ffffff66'),
        icon('salju', 64, 16, 4.5, '#ffffff66'),
        icon('hadiah', 80, 48, 20, '#fca5a5', { thickness: 1.4 }),
        write('Selamat Natal', 7, 44, 58, 7.6, {
          font: 'dancing-script',
          weight: 700,
          leading: 1.1,
          fill: solid('#fef2f2'),
        }),
        write('Kue spesial Natal sudah tersedia', 7, 68, 48, 2.7, {
          weight: 500,
          fill: solid('#dcfce7'),
        }),
      ]),
  },
  {
    id: 'imlek',
    label: 'Imlek',
    group: 'Hari besar',
    make: () =>
      banner(
        back(solid('#991b1b'), {
          kind: 'gelombang',
          color: '#fbbf24',
          opacity: 22,
          size: 4,
        }),
        [
          shape('cincin', 80, 50, 34, 34, '#fbbf24'),
          icon('kembang', 80, 50, 17, '#fde68a', { thickness: 1.3 }),
          write('Gong Xi Fa Cai', 7, 42, 56, 7, {
            font: 'abril-fatface',
            weight: 400,
            leading: 1.05,
            fill: solid('#fde68a'),
          }),
          write(
            'Angpao potongan Rp8.888 untuk setiap transaksi',
            7,
            68,
            48,
            2.6,
            { weight: 500, fill: solid('#fef3c7') },
          ),
        ],
      ),
  },
  {
    id: 'tahun-baru',
    label: 'Tahun baru',
    group: 'Hari besar',
    make: () =>
      banner(back(linear(135, '#0b1026', '#3b0764')), [
        shape('ledakan-tajam', 84, 34, 18, 18, '#f0abfc40'),
        shape('ledakan-tajam', 72, 66, 12, 12, '#67e8f940'),
        shape('kilau', 84, 34, 9, 9, '#f5d0fe', { motion: 'berdenyut' }),
        shape('kilau', 72, 66, 6, 6, '#a5f3fc', { motion: 'berdenyut' }),
        write('Selamat tahun baru', 7, 42, 58, 7, {
          font: 'righteous',
          weight: 400,
          leading: 1.05,
          effect: 'neon',
          effectColor: '#c026d3',
          effectSize: 45,
        }),
        write('Buka sampai pukul 01.00 malam ini', 7, 70, 48, 2.7, {
          weight: 500,
          fill: solid('#f5d0fe'),
        }),
      ]),
  },
  {
    id: 'polos',
    label: 'Tulisan saja',
    group: 'Dasar',
    make: () =>
      banner(back(linear(135, '#1d4ed8', '#38bdf8')), [
        write('Promo', 7, 24, 24, 2.2, {
          weight: 600,
          effect: 'sorot',
          effectColor: '#ffffff38',
          effectSize: 75,
        }),
        write('Judul promo', 7, 45, 60, 6, { weight: 800, leading: 1.1 }),
        write('Tulis keterangan singkat di sini', 7, 65, 54, 2.7, {
          weight: 500,
        }),
        press('Lihat menu', 14.5, 84, 15, '#ffffff', '#0f172a', {
          shadow: NO_SHADOW,
        }),
      ]),
  },
];

/** Dibuat ulang setiap kali dipakai supaya tiap banner punya id lapisan sendiri. */
export const TEMPLATES: Template[] = LIST.map(({ make: build, ...info }) => ({
  ...info,
  build: () => ({ name: '', ...build() }),
}));
export const STARTER = (): BannerDesign =>
  TEMPLATES[TEMPLATES.length - 1].build();
