import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { toast } from 'sonner';
import { saveFile, shareOrSaveFile, shareToWhatsApp } from '@/lib/native';
import { printPicture } from '@/lib/print-helper';
import { printImage, type PrinterConfig } from '@/lib/printer';

/** Struk, tiket, dan laporan kertas kecil: dicetak, disimpan, atau dibagikan dari tampilan yang sama. */
export function useSlip(
  name: string,
  findPrinter: () => PrinterConfig | undefined,
  caption = '',
  phone = '',
) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<
    'cetak' | 'simpan' | 'bagikan' | 'wa' | null
  >(null);

  const capture = async (): Promise<string> => {
    if (!ref.current) throw new Error('Tampilan cetak belum siap. Coba lagi.');
    await Promise.all(
      [...ref.current.querySelectorAll('img')].map((img) =>
        img.decode().catch(() => {}),
      ),
    );
    return toPng(ref.current, {
      cacheBust: true,
      fontEmbedCSS: '',
      pixelRatio: 3,
      backgroundColor: '#ffffff',
      style: {
        margin: '0',
        borderRadius: '0',
        boxShadow: 'none',
        transform: 'none',
      },
    });
  };
  const run =
    (kind: NonNullable<typeof busy>, work: (image: string) => Promise<void>) =>
    async () => {
      if (busy) return;
      setBusy(kind);
      try {
        await work(await capture());
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError')
          toast.error(
            (e as Error)?.message || 'Gagal diproses. Coba lagi.',
            kind === 'cetak'
              ? {
                  description:
                    'Data tetap tersimpan. Periksa printer lalu cetak lagi.',
                }
              : undefined,
          );
      } finally {
        setBusy(null);
      }
    };
  const fileName = `${name}.png`;
  return {
    ref,
    busy,
    print: run('cetak', async (image) => {
      const printer = findPrinter();
      if (printer) {
        await printImage(printer, image);
        toast.success(`Dicetak di ${printer.name}.`);
      } else await printPicture(image, name);
    }),
    save: run('simpan', async (image) => {
      if (await saveFile(fileName, image)) toast.success('Gambar disimpan.');
    }),
    share: run('bagikan', async (image) => {
      await shareOrSaveFile({
        fileName,
        dataUrl: image,
        title: name,
        text: caption,
      });
    }),
    whatsapp: run('wa', async (image) => {
      await shareToWhatsApp({ fileName, dataUrl: image, text: caption, phone });
    }),
  };
}
export type Slip = ReturnType<typeof useSlip>;
