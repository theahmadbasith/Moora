import { parseTable, tableAreas, tableLabel } from './tables';

interface Bill {
  id?: string | number;
  tableNumber?: string | null;
  date: string | Date;
  total: number;
  paymentAmount?: number;
  customerName?: string | null;
  queueNumber?: string | null;
}

export interface TableCell<T extends Bill> {
  table: string;
  label: string;
  /** Bill yang belum dibayar di meja ini, yang paling lama di depan. */
  bills: T[];
  due: number;
  /** Lama meja terpakai dalam menit, sejak bill pertamanya. */
  minutes: number;
}

export interface TableArea<T extends Bill> {
  area: string;
  free: number;
  tables: TableCell<T>[];
}

const collator = new Intl.Collator('id', { numeric: true });

/** Semua meja per area beserta bill yang masih terbuka di atasnya. */
export function tableBoard<T extends Bill>(
  tables: string[],
  bills: T[],
  now = Date.now(),
  savedAreas?: string[],
): TableArea<T>[] {
  const byTable = new Map<string, T[]>();
  for (const bill of bills) {
    if (!bill.tableNumber) continue;
    byTable.set(bill.tableNumber, [
      ...(byTable.get(bill.tableNumber) ?? []),
      bill,
    ]);
  }
  return tableAreas(tables, savedAreas)
    .map((area) => {
      const cells = tables
        .filter((table) => parseTable(table).area === area)
        .sort((a, b) => collator.compare(tableLabel(a), tableLabel(b)))
        .map((table) => {
          const open = [...(byTable.get(table) ?? [])].sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
          );
          return {
            table,
            label: tableLabel(table),
            bills: open,
            due: open.reduce(
              (total, bill) =>
                total + bill.total - (Number(bill.paymentAmount) || 0),
              0,
            ),
            minutes: open.length
              ? Math.max(
                  0,
                  Math.floor((now - new Date(open[0].date).getTime()) / 60_000),
                )
              : 0,
          };
        });
      return {
        area,
        tables: cells,
        free: cells.filter((cell) => !cell.bills.length).length,
      };
    })
    .filter((group) => group.tables.length);
}

export function stayText(minutes: number): string {
  if (minutes < 1) return 'Baru saja';
  if (minutes < 60) return `${minutes} menit`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} jam${rest ? ` ${rest} menit` : ''}`;
}
