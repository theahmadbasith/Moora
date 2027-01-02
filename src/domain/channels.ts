/** Pesanan dari aplikasi ojek online. Dibayar lewat aplikasinya, bukan ke laci kasir. */
export const CHANNELS = {
  gofood: { name: 'GoFood', color: '#00880d' },
  grabfood: { name: 'GrabFood', color: '#00b14f' },
  shopeefood: { name: 'ShopeeFood', color: '#ee4d2d' },
} as const;
export type ChannelId = keyof typeof CHANNELS;
/** markup: kenaikan harga menu (%). commission: potongan aplikasi dari penjualan (%). */
export interface ChannelSetting {
  enabled: boolean;
  markup: number;
  commission: number;
}
/** Harga satu pilihan varian di aplikasi. Disimpan sebagai daftar karena nama varian bebas ditulis. */
export interface ChannelExtra {
  group: string;
  option: string;
  price: number;
}
/** Aturan khusus satu menu. Menu tanpa aturan memakai kenaikan harga aplikasinya. */
export interface ChannelItem {
  id: string;
  price?: number | null;
  /** Tidak dijual di aplikasi ini. */ off?: boolean;
  extras?: ChannelExtra[];
}
export type ChannelSettings = Partial<
  Record<ChannelId, ChannelSetting & { items?: ChannelItem[] }>
>;

const percent = (n: unknown) => Math.min(100, Math.max(0, Number(n) || 0));
export const isChannel = (id: unknown): id is ChannelId =>
  typeof id === 'string' && id in CHANNELS;
export const channelName = (id?: string | null): string | null =>
  isChannel(id) ? CHANNELS[id].name : null;
export const channelMethodId = (id: ChannelId) => `channel:${id}`;

export function channelSetting(
  settings: ChannelSettings | undefined,
  id: ChannelId,
): ChannelSetting {
  const s = settings?.[id];
  return {
    enabled: s?.enabled === true,
    markup: Math.min(300, Math.max(0, Number(s?.markup) || 0)),
    commission: percent(s?.commission),
  };
}
export const activeChannels = (settings?: ChannelSettings): ChannelId[] =>
  (Object.keys(CHANNELS) as ChannelId[]).filter(
    (id) => settings?.[id]?.enabled === true,
  );

/** Harga di aplikasi, dibulatkan ke atas ke kelipatan Rp100. */
export const markedUp = (price: number, markup: number) =>
  markup > 0
    ? Math.ceil((price * (100 + markup)) / 10_000 - 1e-9) * 100
    : price;

/** Daftar harga yang dipakai keranjang. */
export interface PriceList {
  markup: number;
  items: ReadonlyMap<string, ChannelItem>;
}
export const NORMAL_PRICES: PriceList = { markup: 0, items: new Map() };
export const priceList = (
  settings: ChannelSettings | undefined,
  id: ChannelId | null,
): PriceList =>
  id
    ? {
        markup: channelSetting(settings, id).markup,
        items: new Map(
          (settings?.[id]?.items ?? []).map((item) => [String(item.id), item]),
        ),
      }
    : NORMAL_PRICES;

export const menuPrice = (
  product: { id?: string | number; price: number; normalPrice?: number },
  list: PriceList,
): number =>
  list.items.get(String(product.id))?.price ||
  // Harga berdasarkan waktu hanya untuk pembeli di outlet, bukan di aplikasi ojek.
  markedUp(
    Number(
      list === NORMAL_PRICES
        ? product.price
        : (product.normalPrice ?? product.price),
    ) || 0,
    list.markup,
  );
export const extraPrice = (
  productId: string | number | undefined,
  extra: { groupName: string; optionName: string; price: number },
  list: PriceList,
): number =>
  list.items
    .get(String(productId))
    ?.extras?.find(
      (row) => row.group === extra.groupName && row.option === extra.optionName,
    )?.price ?? markedUp(Number(extra.price) || 0, list.markup);
export const soldIn = (
  productId: string | number | undefined,
  list: PriceList,
): boolean => list.items.get(String(productId))?.off !== true;

/** Aturan yang tidak mengubah apa pun tidak perlu disimpan. */
export const tidyItems = (items: Iterable<ChannelItem>): ChannelItem[] =>
  [...items].flatMap(({ id, price, off, extras }) =>
    price || off || extras?.length
      ? [
          {
            id: String(id),
            ...(price ? { price } : {}),
            ...(off ? { off } : {}),
            ...(extras?.length ? { extras } : {}),
          },
        ]
      : [],
  );

export interface Preset {
  direction: 'naik' | 'turun';
  type: 'percentage' | 'nominal';
  value: number;
}
/** Harga baru dari harga outlet, dibulatkan ke atas ke kelipatan Rp100 dan paling sedikit Rp100. */
export function presetPrice(
  price: number,
  { direction, type, value }: Preset,
): number {
  const change = type === 'percentage' ? (price * value) / 100 : value;
  const next = direction === 'naik' ? price + change : price - change;
  return Math.max(100, Math.ceil(next / 100 - 1e-9) * 100);
}

/** Yang tersisa untuk outlet dari satu porsi setelah potongan aplikasi dan harga modal. */
export function channelEarning(price: number, commission: number, hpp: number) {
  const received = price - commissionOf(price, commission);
  return { received, profit: received - (Number(hpp) || 0) };
}
export const commissionOf = (total: number, rate: number) =>
  Math.round((total * percent(rate)) / 100);
