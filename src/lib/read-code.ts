/** Membaca barcode dan QR dari kamera atau gambar. Pustaka besar dimuat hanya saat dibutuhkan. */
export type CodeKind = 'barcode' | 'qr';
type Detector = {
  detect: (
    source: HTMLVideoElement | ImageBitmap,
  ) => Promise<{ rawValue: string }[]>;
};
type DetectorClass = {
  new (o: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};

const BARS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'itf',
  'qr_code',
];
const MAX_SIDE = 1600;

async function qrIn(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !canvas.width) return null;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return (
    jsQR(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    )?.data || null
  );
}

export async function readQrImage(file: Blob): Promise<string | null> {
  const image = await createImageBitmap(file);
  try {
    return await qrIn(image, image.width, image.height);
  } finally {
    image.close();
  }
}

/** Hasil pemeriksaan pembaca bawaan disimpan, karena jawabannya sama selama aplikasi terbuka. */
let builtIn: Promise<DetectorClass | null> | undefined;
function nativeReader(): Promise<DetectorClass | null> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass })
    .BarcodeDetector;
  builtIn ??= Native
    ? Native.getSupportedFormats().then(
        (known) =>
          BARS.every((format) => known.includes(format)) ? Native : null,
        () => null,
      )
    : Promise.resolve(null);
  return builtIn;
}

async function barcodeReader() {
  const { Html5Qrcode, Html5QrcodeSupportedFormats: F } =
    await import('html5-qrcode');
  const holder = document.createElement('div');
  holder.id = `pembaca-${crypto.randomUUID()}`;
  holder.hidden = true;
  document.body.append(holder);
  const reader = new Html5Qrcode(holder.id, {
    verbose: false,
    formatsToSupport: [
      F.EAN_13,
      F.EAN_8,
      F.UPC_A,
      F.UPC_E,
      F.CODE_128,
      F.CODE_39,
      F.ITF,
      F.QR_CODE,
    ],
  });
  return {
    read: (image: Blob) =>
      reader
        .scanFile(new File([image], 'kode.jpg', { type: 'image/jpeg' }), false)
        .catch(() => null),
    close: () => holder.remove(),
  };
}

/** Membaca barcode atau QR dari foto yang dipilih pengguna. */
export async function readCodeImage(
  file: Blob,
  kind: CodeKind,
): Promise<string | null> {
  const Native = await nativeReader();
  if (Native) {
    const image = await createImageBitmap(file);
    try {
      const found = (
        await new Native({
          formats: kind === 'qr' ? ['qr_code'] : BARS,
        }).detect(image)
      )[0]?.rawValue;
      if (found) return found;
    } finally {
      image.close();
    }
  }
  const qr = await readQrImage(file);
  if (qr || kind === 'qr') return qr;
  const reader = await barcodeReader();
  try {
    return await reader.read(file);
  } finally {
    reader.close();
  }
}

/** Pembaca bawaan browser dipakai bila ada. Di Windows dan Safari dipakai pustaka. */
export async function frameReader(
  kind: CodeKind,
): Promise<{
  read: (video: HTMLVideoElement) => Promise<string | null>;
  close: () => void;
}> {
  const Native = await nativeReader();
  const readQr = (video: HTMLVideoElement) =>
    qrIn(video, video.videoWidth, video.videoHeight);
  if (Native) {
    const detector = new Native({
      formats: kind === 'qr' ? ['qr_code'] : BARS,
    });
    let failures = 0;
    return {
      // Sebagian Chrome mengaku bisa membaca, lalu gagal karena layanan Google belum terpasang. QR tetap dibaca pustaka.
      read: async (video) => {
        if (failures > 3) return readQr(video);
        try {
          return (await detector.detect(video))[0]?.rawValue || null;
        } catch {
          failures++;
          return null;
        }
      },
      close: () => {},
    };
  }
  if (kind === 'qr') return { read: readQr, close: () => {} };

  const reader = await barcodeReader();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  return {
    read: async (video) => {
      // Bagian tengah saja, sesuai bidang bidik. Lebih cepat dan barisnya lebih besar untuk dibaca.
      const width = Math.round(video.videoWidth * 0.86);
      const height = Math.round(video.videoHeight * 0.6);
      canvas.width = width;
      canvas.height = height;
      context.drawImage(
        video,
        (video.videoWidth - width) / 2,
        (video.videoHeight - height) / 2,
        width,
        height,
        0,
        0,
        width,
        height,
      );
      const image = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, 'image/jpeg', 0.92),
      );
      return image ? reader.read(image) : null;
    },
    close: reader.close,
  };
}
