import { useState } from 'react';
import { Lightbulb, Share2 } from 'lucide-react';
import Delta from '@/components/charts/Delta';
import { Button } from '@/components/ui/button';
import { Card, SectionCard } from '@/components/ui/surface';
import type { ReportDoc, ReportTable } from '@/domain/report';
import { cn } from '@/lib/utils';
import ReportDialog from './ReportDialog';
import { cell } from './report-file';

const ROWS = 8;
/** Angka yang naiknya berarti biaya bertambah. */
const COSTS = new Set([
  'Diskon',
  'Pengeluaran',
  'Komisi ojek online',
  'Transaksi dibatalkan',
  'Nilai dibatalkan',
]);

interface ReportViewProps {
  doc: ReportDoc;
  /** Laporan periode sebelumnya untuk menunjukkan naik turunnya. */
  old?: ReportDoc;
  loading?: boolean;
  notes?: string[];
  /** Tabel yang isinya sudah tampil sebagai grafik di layar. Tetap ikut di cetakan dan Excel. */
  charted?: string[];
  children?: React.ReactNode;
}

/** Kerangka semua laporan: angka utama, rincian, tombol cetak, grafik, lalu tabelnya. */
export default function ReportView({
  doc,
  old,
  loading,
  notes = [],
  charted = [],
  children,
}: ReportViewProps) {
  const [open, setOpen] = useState(false);
  const main = doc.facts.filter((fact) => fact.main);
  const rest = doc.facts.filter((fact) => !fact.main);
  const text = (fact: ReportDoc['facts'][number]): string =>
    String(cell(fact.value, fact.money ? 'money' : 'number'));
  const before = (label: string): number | undefined =>
    old?.facts.find((fact) => fact.label === label)?.value;

  return (
    <div className="space-y-4" aria-busy={loading}>
      <dl className="grid gap-3 sm:grid-cols-2">
        {main.map((fact) => (
          <Card key={fact.label} className="p-4 sm:p-5">
            <dt className="text-sm font-medium text-muted-foreground">
              {fact.label}
            </dt>
            <dd
              className={cn(
                'mt-1.5 break-words text-2xl font-bold leading-none tracking-tight tabular-nums sm:text-3xl',
                fact.value < 0 && 'text-destructive',
              )}
            >
              {text(fact)}
            </dd>
            {old && (
              <dd className="mt-3 text-sm text-muted-foreground">
                <Delta now={fact.value} before={before(fact.label) ?? 0} />
              </dd>
            )}
          </Card>
        ))}
      </dl>
      <Card className="overflow-hidden">
        <dl className="-mb-px -mr-px grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {rest.map((fact) => (
            <div
              key={fact.label}
              className="min-w-0 border-b border-r p-3.5 sm:px-5"
            >
              <dt className="text-[13px] leading-snug text-muted-foreground">
                {fact.label}
              </dt>
              <dd
                className={cn(
                  'mt-0.5 break-words font-semibold tabular-nums',
                  fact.value < 0 && 'text-destructive',
                )}
              >
                {text(fact)}
              </dd>
              {old && (fact.value !== 0 || !!before(fact.label)) && (
                <dd className="mt-0.5 text-xs text-muted-foreground">
                  <Delta
                    now={fact.value}
                    before={before(fact.label) ?? 0}
                    lowerIsBetter={COSTS.has(fact.label)}
                    label=""
                  />
                </dd>
              )}
            </div>
          ))}
        </dl>
      </Card>
      <Button
        className="h-12 w-full text-base sm:w-auto sm:px-6"
        disabled={loading}
        onClick={() => setOpen(true)}
      >
        <Share2 />
        Cetak atau bagikan
      </Button>
      {notes.length > 0 && (
        <Card className="flex gap-3 p-4">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300"
          >
            <Lightbulb className="size-[18px]" />
          </span>
          <ul className="min-w-0 flex-1 space-y-1 self-center text-sm leading-relaxed">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Card>
      )}
      {children}
      <div className="gap-4 space-y-4 xl:columns-2 xl:[&>*]:break-inside-avoid">
        {doc.tables
          .filter((table) => !charted.includes(table.title))
          .map((table) => (
            <TableCard key={table.title} table={table} />
          ))}
      </div>
      {open && <ReportDialog doc={doc} onClose={() => setOpen(false)} />}
    </div>
  );
}

function TableCard({ table }: { table: ReportTable }) {
  const [all, setAll] = useState(false);
  const shown = all ? table.rows : table.rows.slice(0, ROWS);
  const row = (
    values: (string | number)[],
    key: React.Key,
    total?: boolean,
  ) => (
    <tr
      key={key}
      className={cn('border-t', total && 'bg-muted/50 font-semibold')}
    >
      {values.map((value, index) => (
        <td
          key={index}
          className={cn(
            'px-2 py-2.5 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5',
            table.columns[index].kind
              ? 'whitespace-nowrap text-right tabular-nums'
              : 'min-w-28',
          )}
        >
          {cell(value, table.columns[index].kind)}
        </td>
      ))}
    </tr>
  );
  return (
    <SectionCard
      title={table.title}
      // Tabel berkolom banyak memakai lebar penuh supaya angkanya tidak terpotong.
      className={cn(table.columns.length > 4 && 'md:col-span-2')}
      bodyClassName="px-0 pb-0 sm:px-0 sm:pb-0"
    >
      {!table.rows.length ? (
        <p className="px-5 pb-8 pt-4 text-center text-sm text-muted-foreground">
          {table.empty}
        </p>
      ) : (
        <div
          role="region"
          aria-label={table.title}
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground">
                {table.columns.map((column) => (
                  <th
                    key={column.label}
                    className={cn(
                      'whitespace-nowrap px-2 pb-2 font-medium first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5',
                      column.kind ? 'text-right' : 'text-left',
                    )}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((values, index) =>
                row(values, index, table.strong?.includes(index)),
              )}
              {table.total && row(table.total, 'total', true)}
            </tbody>
          </table>
        </div>
      )}
      {table.rows.length > ROWS && (
        <Button
          variant="ghost"
          className="h-12 w-full rounded-none border-t"
          onClick={() => setAll(!all)}
        >
          {all ? 'Tampilkan sedikit' : `Tampilkan semua (${table.rows.length})`}
        </Button>
      )}
    </SectionCard>
  );
}
