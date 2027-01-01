import { callNative, hasNativeBridge } from './native-bridge';
import { toast } from 'sonner';
import {
  barcodeLabel,
  buildJob,
  DOTS,
  DRAWER,
  rasterize,
  textBytes,
  type PaperSize,
} from './escpos';
import { isTauri } from './native';

export interface PrinterConfig {
  id: string;
  role: string;
  name: string;
  type: 'bluetooth' | 'wifi' | 'windows' | 'usb' | 'system';
  address: string;
  port?: string;
  paperSize: string;
  copies: number;
  buzzer: boolean;
  /** Laci uang tersambung ke printer ini. */
  drawer?: boolean;
  /** Cetak struk begitu pembayaran selesai. */
  autoPrint?: boolean;
}

const PRINTERS_KEY = 'moora_printers';
export const PRINTER_ROLES = [
  {
    id: 'Struk Pembelian',
    name: 'Struk dan laporan',
    note: 'Struk pelanggan, tagihan, dan laporan shift',
  },
  {
    id: 'Tiket Dapur',
    name: 'Tiket dapur',
    note: 'Daftar pesanan untuk dapur',
  },
  {
    id: 'Label Harga & Barcode',
    name: 'Label',
    note: 'Barcode, label harga, dan label varian',
  },
] as const;
const RECEIPT_ROLE = PRINTER_ROLES[0].id;

export const savePrinters = (list: PrinterConfig[]) =>
  localStorage.setItem(PRINTERS_KEY, JSON.stringify(list));
export function readPrinters(): PrinterConfig[] {
  try {
    const list = JSON.parse(localStorage.getItem(PRINTERS_KEY) || '[]');
    // `usb_otg` dari versi lama hanya membuka dialog cetak Android.
    return Array.isArray(list)
      ? list.map((p) => (p.type === 'usb_otg' ? { ...p, type: 'system' } : p))
      : [];
  } catch {
    return [];
  }
}

/** Menerima ESC/POS langsung, tanpa dialog cetak. */
export const isDirect = (p: PrinterConfig) => p.type !== 'system';

/** Printer thermal untuk struk, atau undefined bila memakai cetak sistem. */
export const receiptPrinter = () =>
  readPrinters().find((p) => p.role === RECEIPT_ROLE && isDirect(p));

export const autoPrintReceipt = (): boolean =>
  receiptPrinter()?.autoPrint === true;

/** Printer thermal untuk tiket dapur. */
export const kitchenPrinter = () =>
  readPrinters().find((p) => p.role === 'Tiket Dapur' && isDirect(p));

export const autoKitchenPrinter = () => {
  const p = kitchenPrinter();
  return p?.autoPrint ? p : undefined;
};

/** Printer thermal untuk label harga, barcode, dan label varian. */
export const labelPrinter = () =>
  readPrinters().find(
    (p) =>
      (p.role === 'Label Harga & Barcode' || p.role === 'Label') && isDirect(p),
  );

/** Lebar label dalam titik; ukuran lain mengikuti lebar kertas struk. */
const LABEL_DOTS: Record<string, number> = {
  label_40x30: 320,
  label_30x20: 240,
};

const paperOf = (p: PrinterConfig): PaperSize =>
  p.paperSize === '80mm' ? '80mm' : '58mm';
const dotsOf = (p: PrinterConfig) =>
  LABEL_DOTS[p.paperSize] ?? DOTS[paperOf(p)];

function toBase64(data: Uint8Array): string {
  let binary = '';
  // Dipotong per blok; menyebar array besar sekaligus melebihi batas argumen.
  for (let i = 0; i < data.length; i += 8192)
    binary += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(binary);
}

async function sendToPrinter(
  printer: PrinterConfig,
  job: Uint8Array,
): Promise<void> {
  if (printer.type === 'bluetooth') {
    // Waktu tunggu mengikuti ukuran data: 512 byte per 8 ms ditambah sambungan.
    await callNative(
      'bluetooth.print',
      { address: printer.address, data: toBase64(job) },
      45_000 + job.length / 10,
    );
    return;
  }
  if (printer.type === 'usb') {
    await callNative(
      'usb.print',
      { address: printer.address, data: toBase64(job) },
      45_000 + job.length / 10,
    );
    return;
  }
  if (printer.type === 'wifi') {
    if (!isTauri())
      throw new Error(
        'Printer Wi-Fi hanya bisa dipakai dari aplikasi Moora POS, bukan browser.',
      );
    if (hasNativeBridge()) await callNative('network.allow', {}, 0);
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      await invoke('print_network', {
        host: printer.address,
        port: Number(printer.port) || 9100,
        data: Array.from(job),
      });
    } catch (e) {
      throw new Error(String(e));
    }
    return;
  }
  if (printer.type === 'windows') {
    if (!isTauri())
      throw new Error(
        'Printer USB langsung hanya bisa dipakai dari aplikasi Windows.',
      );
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      await invoke('print_system', {
        name: printer.address,
        data: Array.from(job),
      });
    } catch (e) {
      throw new Error(String(e));
    }
    return;
  }
  throw new Error('Printer ini memakai cetak sistem.');
}

/** Membuka laci uang yang tersambung ke printer struk. Kegagalan tidak boleh menahan pembayaran. */
export async function openDrawer(): Promise<boolean> {
  const printer = readPrinters().find((p) => p.drawer && isDirect(p));
  if (!printer) return false;
  try {
    await sendToPrinter(printer, DRAWER);
    return true;
  } catch (e) {
    toast.error('Laci uang tidak terbuka.', {
      description: (e as Error).message,
    });
    return false;
  }
}
export const hasDrawer = (): boolean =>
  readPrinters().some((p) => p.drawer && isDirect(p));

async function imageJob(
  printer: PrinterConfig,
  dataUrl: string,
): Promise<Uint8Array> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const width = dotsOf(printer);
  const height = Math.round((image.naturalHeight / image.naturalWidth) * width);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Gambar cetak gagal disiapkan.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  const body = rasterize(ctx.getImageData(0, 0, width, height));
  if (!body.length) throw new Error('Gambar kosong, tidak ada yang dicetak.');
  return buildJob(body, { copies: printer.copies, beep: printer.buzzer });
}

export const printImage = async (printer: PrinterConfig, dataUrl: string) =>
  sendToPrinter(printer, await imageJob(printer, dataUrl));

function joinJobs(parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** Banyak label dikirim dalam satu sambungan. Gambar yang sama hanya diolah sekali. */
export async function printImages(
  printer: PrinterConfig,
  dataUrls: string[],
): Promise<void> {
  const jobs = new Map<string, Uint8Array>();
  for (const url of dataUrls)
    if (!jobs.has(url)) jobs.set(url, await imageJob(printer, url));
  await sendToPrinter(printer, joinJobs(dataUrls.map((url) => jobs.get(url)!)));
}

export async function printBarcodes(
  printer: PrinterConfig,
  items: { name: string; sku: string }[],
): Promise<void> {
  const dots = dotsOf(printer);
  await sendToPrinter(
    printer,
    joinJobs(
      items.map((item) => {
        const label = barcodeLabel(item.name, item.sku, dots);
        if (!label)
          throw new Error(
            `Kode "${item.sku}" tidak bisa dicetak sebagai barcode di kertas ini.`,
          );
        return buildJob(label, {
          copies: printer.copies,
          beep: printer.buzzer,
        });
      }),
    ),
  );
}

export function testPrint(printer: PrinterConfig): Promise<void> {
  const line = '-'.repeat(paperOf(printer) === '80mm' ? 48 : 32);
  const body = `MOORA POS\nTES PRINTER\n${line}\n${printer.name}\n${printer.type.toUpperCase()} ${printer.address}\n${printer.paperSize}\n${new Date().toLocaleString('id-ID')}\n${line}\nPrinter siap dipakai\n`;
  return sendToPrinter(
    printer,
    buildJob(textBytes(body), { beep: printer.buzzer }),
  );
}

export async function listWindowsPrinters(): Promise<string[]> {
  return (await import('@tauri-apps/api/core')).invoke<string[]>(
    'list_system_printers',
  );
}
export const listPairedPrinters = () =>
  callNative<{ name: string; address: string }[]>('bluetooth.list');
export const listUsbPrinters = () =>
  callNative<{ name: string; address: string }[]>('usb.list');
export const openBluetoothSettings = () => callNative('bluetooth.settings');
