export const shortDay = (iso: string): string =>
  new Date(`${iso.slice(0, 10)}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
