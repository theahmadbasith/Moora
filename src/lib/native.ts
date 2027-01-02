import { toast } from 'sonner';
/**
 * native.ts — Tauri-native abstraction layer.
 * Works on: Tauri Desktop (Windows/Linux/macOS), Tauri Android, and Web.
 */

export type NativePlatform =
  'android' | 'ios' | 'windows' | 'linux' | 'macos' | 'web';

export function isTauri(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

export function isNative(): boolean {
  return isTauri();
}

export function getPlatform(): NativePlatform {
  if (typeof window === 'undefined') return 'web';
  const w = window as any;
  // Tauri v2 injects __TAURI_INTERNALS__.metadata.currentWindow.label etc but platform
  // is best detected via plugin-os or UA. Use UA heuristics synchronously.
  const ua = navigator.userAgent || '';
  if (isTauri()) {
    if (/android/i.test(ua)) return 'android';
    if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
    if (/windows/i.test(ua) || /win32/i.test(navigator.platform || ''))
      return 'windows';
    if (/mac/i.test(navigator.platform || '') && !/iphone|ipad|ipod/i.test(ua))
      return 'macos';
    if (/linux/i.test(ua)) return 'linux';
    // Fallback: try tauri internals platform hint
    const p = w.__TAURI_INTERNALS__?.platform || w.__TAURI__?.platform;
    if (p) return p as NativePlatform;
    return 'linux';
  }
  return 'web';
}

export function isAndroid(): boolean {
  return getPlatform() === 'android';
}
export function isMobile(): boolean {
  const p = getPlatform();
  return p === 'android' || p === 'ios';
}

// ---- Kerangka Android: status bar, navbar, splash, tombol Back ----
interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const android = () =>
  typeof window === 'undefined' ? undefined : (window as any).MooraNative;

function applyInsets({ top, bottom, left, right }: Insets) {
  const style = document.documentElement.style;
  for (const [name, value] of [
    ['--sat', top],
    ['--sab', bottom],
    ['--sal', left],
    ['--sar', right],
  ] as const) {
    style.setProperty(name, `${value}px`);
  }
}

/** WebView lama melaporkan env(safe-area-inset-*) sebagai 0, jadi ukurannya diambil dari Android. */
export function initNativeShell(onBack: () => boolean) {
  const bridge = android();
  if (!bridge?.getInsets) return;
  (window as any).__mooraInsets = applyInsets;
  (window as any).__mooraBack = onBack;
  try {
    applyInsets(JSON.parse(bridge.getInsets()));
  } catch (e) {
    console.warn('[native] insets', e);
  }
}

/** Warna ikon status bar dan navbar mengikuti tema aplikasi. */
export function applyNativeTheme(dark: boolean) {
  android()?.setSystemBars?.(JSON.stringify({ dark }));
  if (!document.getElementById('boot')) windowBackground(dark);
}

/** Warna jendela Windows yang terlihat sesaat ketika ukurannya ditarik. */
export function windowBackground(dark: boolean) {
  if (isAndroid()) return;
  void window.__TAURI_INTERNALS__
    ?.invoke('paint_window', { color: dark ? '#0b1424' : '#f6faff' })
    .catch(() => undefined);
}

// ---- Haptics ----
export async function hapticVibrate(duration = 100): Promise<void> {
  try {
    if (isAndroid() && (window as any).MooraNative?.vibrate) {
      (window as any).MooraNative.vibrate(duration);
      return;
    }
    if (navigator.vibrate) navigator.vibrate(duration);
  } catch {}
}

// ---- Share / Save file ----
function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes('base64,')
    ? dataUrl.split('base64,')[1]
    : dataUrl;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function guessMime(name: string): string {
  const n = name.toLowerCase();
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg';
  if (n.endsWith('.pdf')) return 'application/pdf';
  if (n.endsWith('.html')) return 'text/html';
  return 'application/octet-stream';
}

export async function shareOrSaveFile(opts: {
  fileName: string;
  dataUrl?: string; // data:...;base64,...
  html?: string;
  title?: string;
  text?: string;
}): Promise<boolean> {
  const w = window as any;

  // Android native bridge (most reliable for share intent)
  if (isAndroid() && w.MooraNative?.shareFile) {
    try {
      const payload = JSON.stringify({
        fileName: opts.fileName,
        dataUrl: opts.dataUrl || '',
        html: opts.html || '',
        title: opts.title || opts.fileName,
        text: opts.text || '',
      });
      if (w.MooraNative.shareFile(payload) === 'ok') return true;
    } catch (e) {
      console.warn('[native] MooraNative.shareFile failed', e);
    }
  }

  // Tauri desktop/mobile: use dialog + fs
  if (isTauri()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeFile } = await import('@tauri-apps/plugin-fs');
      const ext = opts.fileName.includes('.')
        ? opts.fileName.split('.').pop()
        : 'png';
      const dest = await save({
        defaultPath: opts.fileName,
        filters: [{ name: 'File', extensions: [ext || 'png'] }],
      });
      if (!dest) return false;
      let bytes: Uint8Array;
      if (opts.dataUrl) {
        bytes = dataUrlToBytes(opts.dataUrl);
      } else if (opts.html) {
        bytes = new TextEncoder().encode(opts.html);
      } else {
        return false;
      }
      await writeFile(dest, bytes);
      return true;
    } catch (e) {
      throw new Error(`Berkas gagal disimpan: ${(e as Error)?.message ?? e}`);
    }
  }

  // Web fallback
  try {
    let blob: Blob;
    if (opts.dataUrl) {
      blob = new Blob([dataUrlToBytes(opts.dataUrl) as BlobPart], {
        type: guessMime(opts.fileName),
      });
    } else if (opts.html) {
      blob = new Blob([opts.html], { type: 'text/html' });
    } else {
      return false;
    }
    const file = new File([blob], opts.fileName, { type: blob.type });
    if (
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: opts.title || opts.fileName,
        text: opts.text || '',
        files: [file],
      });
      return true;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = opts.fileName;
    a.click();
    URL.revokeObjectURL(a.href);
    return true;
  } catch (e) {
    console.warn('[native] web share/save failed', e);
    return false;
  }
}

/**
 * Mengirim gambar langsung ke WhatsApp, ke nomor pelanggan bila diisi. Android membuka WhatsApp dengan gambarnya,
 * browser HP memakai menu bagikan, dan komputer menyalin gambar untuk ditempel di WhatsApp.
 */
export async function shareToWhatsApp({
  fileName,
  dataUrl,
  text,
  phone = '',
}: {
  fileName: string;
  dataUrl: string;
  text: string;
  phone?: string;
}): Promise<void> {
  const bridge = (window as any).MooraNative;
  if (isAndroid() && bridge?.shareFile) {
    const result = bridge.shareFile(
      JSON.stringify({
        fileName,
        dataUrl,
        title: fileName,
        text,
        app: 'whatsapp',
        phone,
      }),
    );
    if (result !== 'ok')
      throw new Error(String(result).replace(/^error: /, ''));
    return;
  }
  const blob = new Blob([dataUrlToBytes(dataUrl) as BlobPart], {
    type: 'image/png',
  });
  const file = new File([blob], fileName, { type: 'image/png' });
  if (isMobile() && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], text });
    return;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast.info('Gambar sudah disalin. Tempel (Ctrl+V) di chat WhatsApp.', {
      duration: 10_000,
    });
  } catch {
    await saveFile(fileName, dataUrl);
    toast.info('Gambar disimpan. Lampirkan di chat WhatsApp.', {
      duration: 10_000,
    });
  }
  await openExternal(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`);
}

// ---- Print ----
export function printViaIframe(html: string, _title: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (!doc) {
        iframe.remove();
        resolve(false);
        return;
      }
      let printed = false;
      const print = () => {
        if (printed) return;
        printed = true;
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          resolve(true);
        } catch {
          resolve(false);
        }
        setTimeout(() => iframe.remove(), 1000);
      };
      iframe.onload = () => setTimeout(print, 400);
      doc.open();
      doc.write(html);
      doc.close();
      // Sebagian WebView tidak mengirim onload untuk isi yang ditulis langsung.
      setTimeout(print, 1500);
    } catch (e) {
      console.warn('[native] printViaIframe failed', e);
      resolve(false);
    }
  });
}

/** Android membuka menu bagikan, Windows membuka dialog simpan, browser mengunduh. */
export async function saveFile(
  fileName: string,
  data: Blob | string,
): Promise<boolean> {
  const dataUrl =
    typeof data === 'string'
      ? data
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(data);
        });
  if (isTauri()) return shareOrSaveFile({ fileName, dataUrl });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  link.click();
  return true;
}

/** Membuka tautan di browser atau aplikasi perangkat, bukan di dalam jendela kasir. */
export async function openExternal(url: string): Promise<void> {
  if (isTauri()) await (await import('@tauri-apps/plugin-opener')).openUrl(url);
  else window.open(url, '_blank', 'noopener');
}
