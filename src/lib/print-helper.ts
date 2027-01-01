import { isAndroid, printViaIframe } from './native';

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!,
  );

/** Dialog cetak perangkat. Dipakai untuk kertas A4, PDF, dan printer yang tidak tersambung langsung. */
export async function printHtml(
  body: string,
  title: string,
  css = '',
): Promise<void> {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}img{display:block;max-width:100%}${css}</style></head><body>${body}</body></html>`;
  if (isAndroid() && window.MooraNative?.printHtml) {
    window.MooraNative.printHtml(html, title);
    return;
  }
  if (!(await printViaIframe(html, title)))
    throw new Error('Dialog cetak tidak bisa dibuka di perangkat ini.');
}

/** Struk atau tiket sebagai gambar. Lebarnya mengikuti kertas printer. */
export const printPicture = (image: string, title: string) =>
  printHtml(
    `<img src="${image}" style="width:100%">`,
    title,
    '@page{margin:0}',
  );
