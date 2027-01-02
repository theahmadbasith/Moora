/** Jam WIB seperti "08.05". */
export const clockText = (iso: string): string =>
  new Date(iso).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  });
