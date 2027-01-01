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
export type ChannelSettings = Partial<Record<ChannelId, ChannelSetting>>;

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
export const commissionOf = (total: number, rate: number) =>
  Math.round((total * percent(rate)) / 100);
