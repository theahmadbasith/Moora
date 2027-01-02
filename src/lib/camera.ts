/** Kamera web untuk pemindai kode dan foto absen. */
/** Kamera gagal karena alasan yang hilang bila permintaannya dilonggarkan, misalnya resolusi atau sisi kamera. */
const RETRY_WITH_LESS = new Set([
  'OverconstrainedError',
  'NotReadableError',
  'AbortError',
  'NotFoundError',
  'TypeError',
]);

export function cameraError(e: unknown): string {
  if (!window.isSecureContext)
    return 'Kamera hanya bisa dibuka lewat alamat https. Buka Moora dari alamat https.';
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Izin kamera ditolak. Ketuk ikon gembok di samping alamat, izinkan kamera, lalu coba lagi.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'Kamera tidak ditemukan di perangkat ini.';
  if (name === 'NotReadableError' || name === 'AbortError')
    return 'Kamera sedang dipakai aplikasi lain. Tutup dulu aplikasinya.';
  return 'Kamera tidak bisa dibuka.';
}

export async function openCamera(
  side: 'environment' | 'user',
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new DOMException('', 'NotFoundError');
  const wishes: (MediaTrackConstraints | true)[] = [
    {
      facingMode: { ideal: side },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
    { facingMode: { ideal: side } },
    true,
  ];
  let last: unknown;
  for (const video of wishes) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video });
    } catch (e) {
      last = e;
      if (!RETRY_WITH_LESS.has((e as DOMException)?.name)) break;
    }
  }
  throw last;
}

const SIDE = 360;
/** Batas di firestore.rules 90.000 huruf. */
const MAX_LENGTH = 85_000;

/** Foto persegi kecil dari gambar kamera saat ini. Kamera yang tertutup atau gelap ditolak. */
export function takePhoto(video: HTMLVideoElement): string {
  const { videoWidth: w, videoHeight: h } = video;
  if (!w || !h) throw new Error('Kamera belum siap. Tunggu sebentar.');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const draw = canvas.getContext('2d', { willReadFrequently: true })!;
  const crop = Math.min(w, h);
  draw.drawImage(
    video,
    (w - crop) / 2,
    (h - crop) / 2,
    crop,
    crop,
    0,
    0,
    SIDE,
    SIDE,
  );
  const { data } = draw.getImageData(0, 0, SIDE, SIDE);
  let sum = 0;
  let squares = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 64) {
    const light = (data[i] + data[i + 1] * 2 + data[i + 2]) / 4;
    sum += light;
    squares += light * light;
    count++;
  }
  const mean = sum / count;
  const spread = Math.sqrt(Math.max(0, squares / count - mean * mean));
  if (mean < 18 || spread < 6)
    throw new Error(
      'Wajah tidak terlihat. Buka penutup kamera dan cari cahaya.',
    );
  for (const quality of [0.72, 0.55, 0.4, 0.25]) {
    const photo = canvas.toDataURL('image/jpeg', quality);
    if (photo.length <= MAX_LENGTH) return photo;
  }
  throw new Error('Foto terlalu besar. Coba lagi.');
}
