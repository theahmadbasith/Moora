/** W dipakai self order, I dan O mudah tertukar dengan angka. */
export const QUEUE_LETTERS = [...'ABCDEFGHJKLMNPQRSTUVXYZ'];
const KEY = 'moora_device_code';
const any = <T>(list: T[]) =>
  list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length];

/** Kode perangkat di nomor struk. Huruf pertamanya menjadi awalan nomor antrian. */
export function deviceCode(): string {
  const saved = localStorage.getItem(KEY) ?? '';
  if (QUEUE_LETTERS.includes(saved[0]) && saved.length === 4) return saved;
  const code =
    any(QUEUE_LETTERS) + crypto.randomUUID().slice(0, 3).toUpperCase();
  localStorage.setItem(KEY, code);
  return code;
}
/** Bagian acak diganti juga, supaya nomor struk tidak pernah terulang. */
export const setQueueLetter = (letter: string) =>
  localStorage.setItem(
    KEY,
    letter + crypto.randomUUID().slice(0, 3).toUpperCase(),
  );
