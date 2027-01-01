import { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Loader2, Plus, Printer, Trash2 } from 'lucide-react';
import Barcode from 'react-barcode';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Disclosure } from '@/components/ui/disclosure';
import { Input } from '@/components/ui/input';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { Stepper } from '@/components/ui/stepper';
import { useDbQuery, type Product } from '@/hooks/db-hooks';
import { digits, rp } from '@/lib/money';
import { printHtml } from '@/lib/print-helper';
import { labelPrinter, printBarcodes, printImages } from '@/lib/printer';

interface Item {
  id: string;
  name: string;
  sku: string;
  price: number;
  quantity: number;
}
type Mode = 'barcode' | 'harga';
type Paper = 'a4' | 'label';

const MAX = 500;
/** Code 128 hanya menerima huruf, angka, dan tanda baca dasar. */
const valid = (code: string) => /^[\x20-\x7e]{1,40}$/.test(code);
// Gaya ditulis langsung supaya cetakan sama persis dengan pratinjau.
const CARD = {
  boxSizing: 'border-box',
  width: '46mm',
  height: '26mm',
  padding: '1.5mm',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  overflow: 'hidden',
  background: '#fff',
  color: '#000',
  fontFamily: 'Arial, Helvetica, sans-serif',
  textAlign: 'center',
  breakInside: 'avoid',
} as const;
const NAME = {
  width: '100%',
  margin: 0,
  fontSize: '3.1mm',
  lineHeight: 1.2,
  fontWeight: 700,
  overflow: 'hidden',
  maxHeight: '7.5mm',
} as const;

function LabelCard({ item, mode }: { item: Item; mode: Mode }) {
  return (
    <div className="kartu" style={CARD}>
      <p style={NAME}>{item.name}</p>
      {mode === 'harga' ? (
        <>
          <p
            style={{
              margin: '1mm 0 0',
              fontSize: '6.5mm',
              fontWeight: 700,
              lineHeight: 1.1,
            }}
          >
            {rp(item.price)}
          </p>
          <p style={{ margin: '1mm 0 0', fontSize: '2.6mm' }}>{item.sku}</p>
        </>
      ) : (
        <div
          style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
        >
          <Barcode
            value={item.sku}
            format="CODE128"
            width={1.3}
            height={38}
            fontSize={12}
            margin={4}
          />
        </div>
      )}
    </div>
  );
}

export default function BarcodePrint() {
  const products = useDbQuery<Product>('products');
  const [mode, setMode] = useState<Mode>('barcode');
  const [paper, setPaper] = useState<Paper>(() =>
    labelPrinter() ? 'label' : 'a4',
  );
  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState('');
  const [custom, setCustom] = useState({ name: '', sku: '', price: '' });
  const [busy, setBusy] = useState(false);
  const cards = useRef<HTMLDivElement>(null);

  const found = useMemo(() => {
    const word = search.trim().toLowerCase();
    return products
      .filter(
        (p) =>
          !word ||
          [p.name, p.sku, p.barcode].some((v) =>
            v?.toLowerCase().includes(word),
          ),
      )
      .slice(0, 60);
  }, [products, search]);
  const total = items.reduce((n, i) => n + i.quantity, 0);

  const add = (item: Omit<Item, 'quantity'>) => {
    if (!valid(item.sku))
      return void toast.error(
        `Kode "${item.sku}" tidak bisa dijadikan barcode.`,
        {
          description:
            'Pakai huruf, angka, dan tanda baca biasa, paling banyak 40 karakter.',
        },
      );
    setItems((list) =>
      list.some((i) => i.id === item.id)
        ? list.map((i) =>
            i.id === item.id
              ? { ...i, quantity: Math.min(MAX, i.quantity + 1) }
              : i,
          )
        : [...list, { ...item, quantity: 1 }],
    );
  };
  const setQuantity = (id: string, quantity: number) =>
    setItems((list) =>
      list.map((i) =>
        i.id === id
          ? { ...i, quantity: Math.min(MAX, Math.max(1, quantity || 1)) }
          : i,
      ),
    );
  const addCustom = (e: React.FormEvent) => {
    e.preventDefault();
    add({
      id: crypto.randomUUID(),
      name: custom.name.trim(),
      sku: custom.sku.trim(),
      price: Number(custom.price) || 0,
    });
    setCustom({ name: '', sku: '', price: '' });
  };

  const systemPrint = () => {
    const nodes = [...cards.current!.querySelectorAll<HTMLElement>('.kartu')];
    const html = items
      .map((item, i) => nodes[i].outerHTML.repeat(item.quantity))
      .join('');
    return printHtml(
      `<main>${html}</main>`,
      mode === 'barcode' ? 'Barcode' : 'Label harga',
      paper === 'a4'
        ? '@page{size:A4;margin:8mm}main{display:grid;grid-template-columns:repeat(4,46mm);gap:2mm;justify-content:center}.kartu{border:1px dashed #bbb}'
        : '@page{margin:0}.kartu{margin:0 auto;break-after:page}',
    );
  };
  const print = async () => {
    setBusy(true);
    try {
      const printer = paper === 'label' ? labelPrinter() : undefined;
      if (!printer) await systemPrint();
      else {
        if (mode === 'barcode')
          await printBarcodes(
            printer,
            items.flatMap((i) => Array.from({ length: i.quantity }, () => i)),
          );
        else {
          const nodes = [
            ...cards.current!.querySelectorAll<HTMLElement>('.kartu'),
          ];
          const images: string[] = [];
          for (const [i, item] of items.entries()) {
            const image = await toPng(nodes[i], {
              fontEmbedCSS: '',
              pixelRatio: 3,
              backgroundColor: '#ffffff',
            });
            for (let n = 0; n < item.quantity; n++) images.push(image);
          }
          await printImages(printer, images);
        }
        toast.success(`${total} label dicetak.`);
      }
    } catch (e) {
      toast.error((e as Error).message || 'Label gagal dicetak.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 pb-10 lg:grid-cols-2">
      <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-card">
        <h2 className="font-semibold">Pilih barang</h2>
        <SearchField
          label="Cari barang"
          placeholder="Cari nama, SKU, atau barcode"
          value={search}
          onChange={setSearch}
        />
        {found.length ? (
          <ul className="max-h-[26rem] divide-y overflow-y-auto rounded-xl border">
            {found.map((p) => (
              <li key={String(p.id)}>
                <button
                  type="button"
                  aria-label={`Tambah ${p.name}`}
                  onClick={() =>
                    add({
                      id: String(p.id),
                      name: p.name,
                      sku: String(p.barcode || p.sku || ''),
                      price: p.price,
                    })
                  }
                  className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-accent"
                >
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm font-medium">
                      {p.name}
                    </b>
                    <span className="text-sm text-muted-foreground">
                      {p.barcode || p.sku}
                    </span>
                  </span>
                  <span className="text-sm tabular-nums">{rp(p.price)}</span>
                  <Plus className="size-5 text-primary" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            {products.length
              ? 'Barang tidak ditemukan.'
              : 'Belum ada barang. Tambahkan dulu di menu Produk.'}
          </p>
        )}
        <Disclosure title="Buat label yang tidak ada di daftar">
          <form onSubmit={addCustom} className="grid grid-cols-2 gap-2">
            <Input
              required
              aria-label="Nama label"
              placeholder="Nama"
              className="col-span-2 h-11"
              value={custom.name}
              onChange={(e) => setCustom({ ...custom, name: e.target.value })}
            />
            <Input
              required
              aria-label="Kode label"
              placeholder="Kode"
              className="h-11"
              value={custom.sku}
              onChange={(e) => setCustom({ ...custom, sku: e.target.value })}
            />
            <Input
              inputMode="numeric"
              aria-label="Harga label"
              placeholder="Harga"
              className="h-11"
              value={
                custom.price ? Number(custom.price).toLocaleString('id-ID') : ''
              }
              onChange={(e) =>
                setCustom({
                  ...custom,
                  price: String(digits(e.target.value) || ''),
                })
              }
            />
            <Button type="submit" variant="outline" className="col-span-2 h-11">
              <Plus />
              Tambah
            </Button>
          </form>
        </Disclosure>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-4 shadow-card lg:sticky lg:top-0">
        <h2 className="font-semibold">Yang dicetak</h2>
        <Segmented
          fill
          label="Jenis label"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'barcode', label: 'Barcode' },
            { value: 'harga', label: 'Label harga' },
          ]}
        />
        <Segmented
          fill
          label="Kertas"
          value={paper}
          onChange={setPaper}
          options={[
            { value: 'label', label: 'Printer label' },
            { value: 'a4', label: 'Kertas A4' },
          ]}
        />
        {paper === 'label' && !labelPrinter() && (
          <p className="text-sm text-muted-foreground">
            Belum ada printer label di perangkat ini. Cetakan dibuka lewat
            dialog cetak sistem. Printer bisa ditambah di Pengaturan, Printer.
          </p>
        )}
        {items.length ? (
          <>
            <ul className="divide-y rounded-xl border">
              {items.map((i) => (
                <li key={i.id} className="flex items-center gap-2 p-2.5">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm font-medium">
                      {i.name}
                    </b>
                    <span className="text-sm text-muted-foreground">
                      {i.sku}
                    </span>
                  </span>
                  <Stepper
                    name={i.name}
                    value={i.quantity}
                    max={MAX}
                    onChange={(quantity) => setQuantity(i.id, quantity)}
                  />
                  <Button
                    variant="ghost"
                    className="size-11 p-0 text-destructive"
                    aria-label={`Hapus ${i.name}`}
                    onClick={() =>
                      setItems((list) => list.filter((x) => x.id !== i.id))
                    }
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <div
              ref={cards}
              className="flex max-h-72 flex-wrap justify-center gap-3 overflow-auto rounded-xl bg-muted p-3"
            >
              {items.map((i) => (
                <LabelCard key={i.id} item={i} mode={mode} />
              ))}
            </div>
          </>
        ) : (
          <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            Ketuk barang di daftar untuk menambah labelnya.
          </p>
        )}
        <Button
          className="h-12 w-full text-base"
          disabled={!items.length || busy}
          onClick={() => void print()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Printer />}Cetak{' '}
          {total || ''} label
        </Button>
      </section>
    </div>
  );
}
