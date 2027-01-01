export const rp = (n: number | string | null | undefined): string => {
  const value = Math.round(Number(n) || 0);
  return `${value < 0 ? '-' : ''}Rp ${Math.abs(value).toLocaleString('id-ID')}`;
};
export const digits = (text: string): number =>
  Number(text.replace(/\D/g, '')) || 0;
