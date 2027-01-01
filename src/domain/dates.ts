const JAKARTA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Tanggal bisnis (yyyy-mm-dd) menurut WIB, apa pun zona waktu perangkat. */
export function jakartaDate(
  value: Date | string | number = new Date(),
): string {
  return JAKARTA.format(new Date(value));
}
