/** Membaca barcode dan QR dari kamera atau gambar. Pustaka besar dimuat hanya saat dibutuhkan. */
export type CodeKind = 'barcode' | 'qr';
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };

const BARS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'];
const MAX_SIDE = 1600;

async function qrIn(source: CanvasImageSource, width: number, height: number): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !canvas.width) return null;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data || null;
}

export async function readQrImage(file: Blob): Promise<string | null> {
  const image = await createImageBitmap(file);
  try { return await qrIn(image, image.width, image.height); } finally { image.close(); }
}

/** Pembaca bawaan browser dipakai bila ada. Di Windows dan Safari dipakai pustaka. */
export async function frameReader(kind: CodeKind): Promise<{ read: (video: HTMLVideoElement) => Promise<string | null>; close: () => void }> {
  const wanted = kind === 'qr' ? ['qr_code'] : BARS;
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  const known = Native ? await Native.getSupportedFormats().catch(() => []) : [];
  const formats = wanted.filter(f => known.includes(f));
  if (Native && formats.length === wanted.length) {
    const detector = new Native({ formats });
    return { read: async video => (await detector.detect(video))[0]?.rawValue || null, close: () => {} };
  }
  if (kind === 'qr') return { read: video => qrIn(video, video.videoWidth, video.videoHeight), close: () => {} };

  const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import('html5-qrcode');
  const holder = document.createElement('div');
  holder.id = `pembaca-${crypto.randomUUID()}`;
  holder.hidden = true;
  document.body.append(holder);
  const reader = new Html5Qrcode(holder.id, { verbose: false, formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF, F.QR_CODE] });
  const canvas = document.createElement('canvas');
  return {
    read: async video => {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      canvas.getContext('2d')!.drawImage(video, 0, 0);
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.9));
      return blob ? reader.scanFile(new File([blob], 'kamera.jpg', { type: 'image/jpeg' }), false).catch(() => null) : null;
    },
    close: () => holder.remove(),
  };
}
