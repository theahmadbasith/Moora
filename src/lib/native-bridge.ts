/** Panggilan asinkron ke kode Android (android-native/java/com/moora/pos/MooraBridge.kt). */
type Pending = {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
};
const pending = new Map<string, Pending>();

const bridge = () =>
  typeof window === 'undefined' ? undefined : (window as any).MooraNative;
export const hasNativeBridge = (): boolean =>
  typeof bridge()?.call === 'function';

export function callNative<T>(
  method: string,
  args: Record<string, unknown> = {},
  timeoutMs = 45_000,
): Promise<T> {
  if (!hasNativeBridge())
    return Promise.reject(
      new Error('Fitur ini hanya tersedia di aplikasi Android Moora POS.'),
    );
  (window as any).__mooraNative ??= (
    id: string,
    ok: boolean,
    value: unknown,
  ) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    clearTimeout(request.timer);
    if (ok) request.resolve(value);
    else request.reject(new Error(String(value)));
  };
  return new Promise<T>((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            pending.delete(id);
            reject(new Error('Perangkat tidak merespons. Coba lagi.'));
          }, timeoutMs)
        : undefined;
    pending.set(id, { resolve, reject, timer });
    bridge().call(id, method, JSON.stringify(args));
  });
}

/** Mengembalikan null bila pengguna menekan Batal. */
export const scanNative = (
  title: string,
  qrOnly = false,
): Promise<string | null> =>
  callNative<string | null>('scan', { title, qrOnly }, 0);
