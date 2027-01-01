import { forwardRef } from 'react';
import type { ReportDoc } from '@/domain/report';
import type { StoreSettings } from '@/hooks/db-hooks';
import PaperChart from './PaperChart';
import { cell, periodText } from './report-file';

/** Gambar yang dibagikan cukup memuat baris teratas. Cetakan A4 memuat semuanya. */
const PREVIEW_ROWS = 12;
// Gaya ikut di dalam dokumen karena dialog cetak tidak membawa gaya aplikasi.
const CSS = `
.lap{font:13px/1.45 Arial,Helvetica,sans-serif;color:#111;background:#fff}
.lap h1{font-size:22px;font-weight:700;margin:0}.lap h2{font-size:15px;font-weight:700;margin:22px 0 6px;break-after:avoid}.lap p{margin:0}
.lap header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #111;padding-bottom:12px}
.lap header div:last-child{text-align:right}
.lap dl{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;margin:16px 0 0;background:#ccc;border:1px solid #ccc}
.lap dl div{background:#fff;padding:9px 11px;break-inside:avoid}.lap dl .main{grid-column:span 2}.lap dt{color:#555;font-size:12px}.lap dd{margin:2px 0 0;font-weight:700}.lap .main dd{font-size:22px}
.lap table{width:100%;border-collapse:collapse}.lap th,.lap td{padding:5px 8px;text-align:left;border-bottom:1px solid #ddd;vertical-align:top}.lap th{background:#f1f1f1}.lap tr{break-inside:avoid}.lap thead{display:table-header-group}
.lap .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.lap .sum td{font-weight:700;border-top:2px solid #111}.lap .bold td{font-weight:700}.lap .chart{break-inside:avoid}.lap .chart i{display:inline-block;width:10px;height:10px;margin-right:6px;border-radius:2px}.lap svg{display:block;max-width:100%;font-family:inherit;print-color-adjust:exact;-webkit-print-color-adjust:exact}.lap .more{display:none}.lap small{color:#555}`;
export const PRINT_CSS =
  '@page{size:A4;margin:12mm}.lap .more{display:table-row}.lap .hint{display:none}';

const ReportPaper = forwardRef<
  HTMLDivElement,
  { doc: ReportDoc; store?: StoreSettings }
>(({ doc: d, store }, ref) => (
  <div ref={ref} style={{ width: 760, padding: 28, background: '#fff' }}>
    <style>{CSS}</style>
    <div className="lap">
      <header>
        <div>
          <h1>{store?.storeName || 'Moora POS'}</h1>
          <p>{d.place}</p>
        </div>
        <div>
          <h1>{d.title}</h1>
          <p>{periodText(d)}</p>
        </div>
      </header>
      <dl>
        {d.facts.map((f) => (
          <div key={f.label} className={f.main ? 'main' : undefined}>
            <dt>{f.label}</dt>
            <dd>{cell(f.value, f.money ? 'money' : 'number')}</dd>
          </div>
        ))}
      </dl>
      {d.charts?.map((c) => (
        <PaperChart key={c.title} chart={c} />
      ))}
      {d.tables
        .filter((t) => t.rows.length)
        .map((t) => (
          <section key={t.title}>
            <h2>{t.title}</h2>
            <table>
              <thead>
                <tr>
                  {t.columns.map((c) => (
                    <th key={c.label} className={c.kind && 'n'}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((r, i) => (
                  <tr
                    key={i}
                    className={
                      i >= PREVIEW_ROWS
                        ? 'more'
                        : t.strong?.includes(i)
                          ? 'bold'
                          : undefined
                    }
                  >
                    {r.map((v, c) => (
                      <td key={c} className={t.columns[c].kind && 'n'}>
                        {cell(v, t.columns[c].kind)}
                      </td>
                    ))}
                  </tr>
                ))}
                {t.total && (
                  <tr className="sum">
                    {t.total.map((v, c) => (
                      <td key={c} className={t.columns[c].kind && 'n'}>
                        {cell(v, t.columns[c].kind)}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
            {t.rows.length > PREVIEW_ROWS && (
              <small className="hint">
                dan {t.rows.length - PREVIEW_ROWS} baris lain di cetakan dan
                Excel
              </small>
            )}
          </section>
        ))}
      <p style={{ marginTop: 24 }}>
        <small>
          Dibuat{' '}
          {new Date().toLocaleString('id-ID', {
            dateStyle: 'long',
            timeStyle: 'short',
          })}
        </small>
      </p>
    </div>
  </div>
));
ReportPaper.displayName = 'ReportPaper';
export default ReportPaper;
