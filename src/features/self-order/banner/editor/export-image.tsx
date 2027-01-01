import { toPng } from 'html-to-image';
import { createRoot } from 'react-dom/client';
import BannerView from '@/banner/BannerView';
import { heightOf, type BannerDesign } from '@/banner/model';

const WIDTH = 1680;

/** Menggambar banner menjadi PNG. Dirender ulang di luar layar supaya ukurannya tidak bergantung pada perbesaran kanvas. */
export default async function drawBanner(
  design: BannerDesign,
): Promise<string> {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${WIDTH}px`;
  document.body.append(host);
  const root = createRoot(host);
  try {
    root.render(<BannerView design={design} />);
    // Menunggu gambar dan font terpasang; tanpa ini hasilnya bisa kosong.
    await new Promise((done) => setTimeout(done, 60));
    await document.fonts.ready;
    await Promise.all(
      [...host.querySelectorAll('img')].map((image) =>
        image.decode().catch(() => {
          throw new Error(
            'Salah satu foto belum termuat. Periksa internet lalu coba lagi.',
          );
        }),
      ),
    );
    return await toPng(host.firstElementChild as HTMLElement, {
      width: WIDTH,
      height: Math.round(WIDTH * heightOf(design.ratio)),
      pixelRatio: 1,
      cacheBust: false,
    });
  } finally {
    root.unmount();
    host.remove();
  }
}
