import { Wifi } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { readableOn } from '@/domain/color';
import { parseTable, tableLabel, TAKEAWAY } from '@/domain/tables';
import type { QrCardStyle } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';

/** Melubangi tengah QR supaya logo tidak menutup titik datanya. */
const HOLE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export interface QrCardProps {
  storeName: string;
  outletName: string;
  logo: string;
  url: string;
  table: string;
  style: QrCardStyle;
  /** Satu QR dipakai bersama karena outlet tidak memakai nomor meja. */
  single?: boolean;
}

/**
 * Kartu QR yang dicetak. Lebarnya tetap 360 piksel supaya hasil cetaknya sama di semua perangkat.
 * QR selalu hitam di atas putih, apa pun warna kartunya, agar mudah terbaca kamera.
 */
export default function QrCard({
  storeName,
  outletName,
  logo,
  url,
  table,
  style,
  single,
}: QrCardProps) {
  const { area } = parseTable(table);
  const block = style.layout === 'blok';
  const ink = readableOn(style.color);
  const place = single
    ? 'Pesan di sini'
    : table === TAKEAWAY
      ? TAKEAWAY
      : tableLabel(table);
  return (
    <div
      className={cn(
        'flex w-[360px] flex-col items-center rounded-[28px] border bg-white p-8 text-center text-slate-900',
        style.layout === 'bersih' && 'border-slate-200',
      )}
      style={{
        background: block ? style.color : '#ffffff',
        color: block ? ink : undefined,
        ...(style.layout === 'bingkai' && {
          border: `6px solid ${style.color}`,
          padding: 26,
        }),
        ...(block && { borderColor: style.color }),
      }}
    >
      <p className="w-full truncate text-xl font-extrabold">
        {style.heading || storeName}
      </p>
      <p
        className={cn(
          'w-full truncate text-sm',
          block ? 'opacity-80' : 'text-slate-500',
        )}
      >
        {outletName}
      </p>
      <div
        className={cn(
          'relative my-6 rounded-3xl bg-white p-4',
          !block && 'border-2 border-slate-100',
        )}
      >
        <QRCodeSVG
          title="QR menu self order"
          value={url}
          size={232}
          level="H"
          imageSettings={{ src: HOLE, width: 50, height: 50, excavate: true }}
        />
        <img
          src={logo}
          alt=""
          crossOrigin="anonymous"
          className="absolute left-1/2 top-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white object-contain p-1"
        />
      </div>
      {!single && table !== TAKEAWAY && (
        <p
          className={cn(
            'text-sm font-semibold',
            block ? 'opacity-80' : 'text-slate-500',
          )}
        >
          {area}
        </p>
      )}
      <p
        className="mt-1 max-w-full truncate rounded-xl px-6 py-2.5 text-2xl font-black"
        style={
          block
            ? { background: ink, color: style.color }
            : { background: style.color, color: ink }
        }
      >
        {place}
      </p>
      {style.note && (
        <p
          className={cn(
            'mt-4 text-balance text-sm',
            block ? 'opacity-85' : 'text-slate-500',
          )}
        >
          {style.note}
        </p>
      )}
      {style.wifi && (
        <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
          <Wifi className="size-4 shrink-0" />
          {style.wifi}
        </p>
      )}
    </div>
  );
}
