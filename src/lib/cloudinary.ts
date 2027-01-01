/** Unggah langsung ke Cloudinary dengan preset unsigned, jadi tidak ada kunci rahasia di aplikasi. */
export async function uploadToCloudinary(
  folder: string,
  file: File | Blob | string,
): Promise<string> {
  const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const preset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
  if (!cloud || !preset) throw new Error('Penyimpanan gambar belum diatur.');

  const form = new FormData();
  // Cloudinary menerima data URL secara langsung.
  form.append('file', file);
  form.append('upload_preset', preset);
  form.append('folder', folder);
  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloud}/image/upload`,
      {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(60_000),
      },
    );
  } catch {
    throw new Error('Gambar gagal diunggah. Periksa koneksi internet.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.secure_url)
    throw new Error(
      result?.error?.message ?? 'Gambar gagal diunggah. Coba lagi.',
    );
  return result.secure_url;
}
