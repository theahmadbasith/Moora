/** PIN kasir: enam angka. Dipakai untuk masuk dan mengesahkan tindakan di laci uang. */
export const PIN_LENGTH = 6;

export const isPin = (value: string): boolean => /^\d{6}$/.test(value);

/** PIN yang pertama dicoba orang: angka kembar, berulang, atau berurutan. */
export function weakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin) || /^(\d\d)\1+$/.test(pin)) return true;
  if (/^(\d{3})\1$/.test(pin)) return true;
  return '01234567890'.includes(pin) || '09876543210'.includes(pin);
}

/** Alasan PIN ditolak, atau null bila boleh dipakai. */
export function pinProblem(pin: string): string | null {
  if (!isPin(pin)) return `PIN harus ${PIN_LENGTH} angka.`;
  if (weakPin(pin))
    return 'PIN terlalu mudah ditebak. Hindari angka kembar atau berurutan.';
  return null;
}

export function randomPin(): string {
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1));
    // Sisa pembagian yang tidak rata dibuang supaya semua PIN sama peluangnya.
    if (n >= 4_294_000_000) continue;
    const pin = String(n % 1_000_000).padStart(PIN_LENGTH, '0');
    if (!weakPin(pin)) return pin;
  }
}

/** Jeda setelah salah berkali-kali, supaya PIN tidak bisa dicoba satu per satu. */
export const MAX_TRIES = 5;
export const waitAfter = (wrong: number): number =>
  wrong < MAX_TRIES ? 0 : Math.min(15, 2 ** (wrong - MAX_TRIES)) * 60_000;
