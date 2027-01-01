import type { CellKind, ReportDoc } from '@/domain/report';
import { saveFile } from '@/lib/native';
import { rp } from '@/lib/money';

const day = (
  d: string,
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  },
) => new Date(`${d}T12:00:00+07:00`).toLocaleDateString('id-ID', options);
export const periodText = ({ from, to }: { from: string; to: string }) =>
  from === to ? day(from) : `${day(from)} sampai ${day(to)}`;
export const cell = (value: string | number, kind?: CellKind) =>
  kind === 'money'
    ? rp(value)
    : kind === 'percent' && typeof value === 'number'
      ? `${value.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
      : typeof value === 'number'
        ? value.toLocaleString('id-ID')
        : value;
export const reportName = (d: ReportDoc) =>
  `${d.title} ${d.place} ${d.from}${d.to === d.from ? '' : ` - ${d.to}`}`.replace(
    /[\\/:*?"<>|]/g,
    '',
  );
export const reportText = (d: ReportDoc) =>
  [
    `*${d.title}*`,
    d.place,
    periodText(d),
    '',
    ...d.facts
      .filter((f) => f.value)
      .map((f) => `${f.label}: ${cell(f.value, f.money ? 'money' : 'number')}`),
  ].join('\n');

/** Angka tetap angka di Excel supaya bisa dijumlahkan lagi. */
export async function saveExcel(d: ReportDoc, store: string): Promise<boolean> {
  const XLSX = await import('xlsx-js-style');
  const book = XLSX.utils.book_new();
  const MONEY = '"Rp "#,##0;-"Rp "#,##0';
  const head = {
    font: { bold: true, color: { rgb: 'FFFFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FF1D4ED8' } },
  };
  const add = (
    name: string,
    rows: (string | number)[][],
    format: (r: number, c: number) => string | undefined,
    header: number,
  ) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    rows.forEach((row, r) =>
      row.forEach((value, c) => {
        const at = sheet[XLSX.utils.encode_cell({ r, c })];
        if (!at) return;
        if (r === header) at.s = head;
        else if (typeof value === 'number') at.z = format(r, c) ?? '#,##0';
      }),
    );
    const width = Math.max(...rows.map((r) => r.length));
    sheet['!cols'] = Array.from({ length: width }, (_, c) => ({
      wch: Math.min(
        44,
        4 + Math.max(...rows.map((r) => String(r[c] ?? '').length)),
      ),
    }));
    XLSX.utils.book_append_sheet(book, sheet, name.slice(0, 31));
  };
  const intro = [[store], [d.title], [d.place], [periodText(d)], []];
  add(
    'Ringkasan',
    [
      ...intro,
      ['Keterangan', 'Nilai'],
      ...d.facts.map((f) => [f.label, f.value]),
    ],
    (r) => (d.facts[r - intro.length - 1]?.money ? MONEY : undefined),
    intro.length,
  );
  for (const t of d.tables)
    if (t.rows.length)
      add(
        t.title,
        [
          t.columns.map((c) => c.label),
          ...t.rows,
          ...(t.total ? [t.total] : []),
        ],
        (_, c) =>
          ({ money: MONEY, percent: '0.0"%"', number: undefined })[
            t.columns[c]?.kind ?? 'number'
          ],
        0,
      );
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  return saveFile(
    `${reportName(d)}.xlsx`,
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
}
