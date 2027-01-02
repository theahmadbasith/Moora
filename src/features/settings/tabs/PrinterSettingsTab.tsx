import { useState } from 'react';
import {
  Bluetooth,
  Cable,
  ChevronRight,
  Inbox,
  Loader2,
  Monitor,
  Printer,
  RefreshCw,
  Settings2,
  Trash2,
  Wifi,
} from 'lucide-react';
import { toast } from 'sonner';
import AppOnlyNote from '@/components/AppOnlyNote';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOutletFeatures } from '@/data/features';
import { getPlatform, isTauri } from '@/lib/native';
import { hasNativeBridge } from '@/lib/native-bridge';
import {
  isDirect,
  listPairedPrinters,
  listUsbPrinters,
  listWindowsPrinters,
  openBluetoothSettings,
  openDrawer,
  PRINTER_ROLES,
  readPrinters,
  savePrinters,
  testPrint,
  type PrinterConfig,
} from '@/lib/printer';
import { printHtml } from '@/lib/print-helper';
import { cn } from '@/lib/utils';

type Kind = PrinterConfig['type'];
interface Found {
  name: string;
  address: string;
}
const LABEL_ROLE = PRINTER_ROLES[2].id;
const SIZES: Record<string, string> = {
  '58mm': 'Kertas 58 mm',
  '80mm': 'Kertas 80 mm',
  label_40x30: 'Label 40 x 30 mm',
  label_30x20: 'Label 30 x 20 mm',
};
const KIND: Record<Kind, { name: string; icon: typeof Wifi; note: string }> = {
  bluetooth: {
    name: 'Bluetooth',
    icon: Bluetooth,
    note: 'Printer yang sudah disandingkan',
  },
  usb: { name: 'Kabel USB', icon: Cable, note: 'Dicolok lewat kabel atau OTG' },
  windows: {
    name: 'Terpasang di Windows',
    icon: Cable,
    note: 'USB atau Bluetooth yang terpasang di Windows',
  },
  wifi: {
    name: 'Wi-Fi atau LAN',
    icon: Wifi,
    note: 'Printer dengan alamat IP',
  },
  system: {
    name: 'Cetak sistem',
    icon: Monitor,
    note: 'Dialog cetak perangkat, untuk printer kantor atau PDF',
  },
};
const available = (): Kind[] =>
  hasNativeBridge()
    ? ['bluetooth', 'usb', 'wifi', 'system']
    : getPlatform() === 'windows'
      ? ['windows', 'wifi', 'system']
      : isTauri()
        ? ['wifi', 'system']
        : ['system'];
const FINDERS: Partial<Record<Kind, () => Promise<Found[]>>> = {
  bluetooth: listPairedPrinters,
  usb: listUsbPrinters,
  windows: async () =>
    (await listWindowsPrinters()).map((name) => ({ name, address: name })),
};
const IP = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;

export default function PrinterSettings({
  hasEditAccess,
}: {
  hasEditAccess: boolean;
}) {
  const [printers, setPrinters] = useState(readPrinters);
  const [adding, setAdding] = useState<string | null>(null);
  const [editing, setEditing] = useState<PrinterConfig | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const save = (list: PrinterConfig[]) => {
    savePrinters(list);
    setPrinters(list);
  };
  const put = (p: PrinterConfig) =>
    save([...printers.filter((x) => x.role !== p.role), p]);

  const test = async (p: PrinterConfig) => {
    setTesting(p.id);
    try {
      if (isDirect(p)) {
        await testPrint(p);
        toast.success(`${p.name} mencetak tes.`);
      } else
        await printHtml(
          '<div style="font-family:monospace;text-align:center"><h3>MOORA POS</h3><p>Tes cetak berhasil</p></div>',
          'Tes cetak Moora',
        );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="space-y-4">
      {!isTauri() && (
        <AppOnlyNote title="Cetak langsung butuh aplikasi">
          Di browser, struk dicetak lewat dialog sistem. Untuk printer
          Bluetooth, USB, atau Wi-Fi dan laci uang otomatis, buka Moora POS di
          aplikasi Android atau Windows.
        </AppOnlyNote>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {PRINTER_ROLES.map((role) => {
          const p = printers.find((x) => x.role === role.id);
          const Icon = p ? KIND[p.type].icon : Printer;
          return (
            <section
              key={role.id}
              aria-label={role.name}
              className="space-y-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5"
            >
              <div>
                <h3 className="font-semibold">{role.name}</h3>
                <p className="text-sm text-muted-foreground">{role.note}</p>
              </div>
              {p ? (
                <>
                  <div className="flex items-center gap-3 rounded-xl bg-muted p-3.5">
                    <Icon className="size-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{p.name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {isDirect(p)
                          ? `${SIZES[p.paperSize] ?? p.paperSize}${p.copies > 1 ? `, ${p.copies} rangkap` : ''}`
                          : 'Lewat dialog cetak'}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="h-11 flex-1"
                      disabled={!!testing}
                      onClick={() => void test(p)}
                    >
                      {testing === p.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Printer />
                      )}
                      Tes cetak
                    </Button>
                    {hasEditAccess && (
                      <>
                        <Button
                          variant="outline"
                          className="h-11 w-11 p-0"
                          aria-label={`Atur printer ${role.name}`}
                          onClick={() => setEditing(p)}
                        >
                          <Settings2 />
                        </Button>
                        <Button
                          variant="outline"
                          className="h-11 w-11 p-0 text-destructive"
                          aria-label={`Lepas printer ${role.name}`}
                          onClick={() => {
                            save(printers.filter((x) => x.id !== p.id));
                            toast(`${p.name} dilepas`, {
                              action: {
                                label: 'Urungkan',
                                onClick: () =>
                                  save([
                                    ...printers.filter((x) => x.id !== p.id),
                                    p,
                                  ]),
                              },
                            });
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <Button
                  variant="outline"
                  className="h-12 w-full"
                  disabled={!hasEditAccess}
                  onClick={() => setAdding(role.id)}
                >
                  Hubungkan printer
                </Button>
              )}
            </section>
          );
        })}
      </div>
      <section className="rounded-2xl border bg-card p-4 text-sm leading-relaxed shadow-card sm:p-5">
        <h3 className="mb-2 font-semibold">Scanner barcode</h3>
        <p className="text-muted-foreground">
          Colok scanner USB atau sandingkan scanner Bluetooth sebagai keyboard,
          lalu pindai di layar Kasir. Tidak perlu menekan kotak pencarian dulu.
          Atur scanner supaya mengirim Enter setelah kode.
        </p>
      </section>
      {adding && (
        <AddDialog
          role={adding}
          onClose={() => setAdding(null)}
          onAdd={(p) => {
            put(p);
            setAdding(null);
            toast.success(
              `${p.name} dipakai untuk ${PRINTER_ROLES.find((r) => r.id === p.role)!.name.toLowerCase()}.`,
            );
          }}
        />
      )}
      {editing && (
        <EditDialog
          printer={editing}
          onClose={() => setEditing(null)}
          onSave={(p) => {
            put(p);
            setEditing(null);
            toast.success('Pengaturan printer disimpan.');
          }}
        />
      )}
    </div>
  );
}

function AddDialog({
  role,
  onAdd,
  onClose,
}: {
  role: string;
  onAdd: (p: PrinterConfig) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [found, setFound] = useState<Found[] | null>(null);
  const [error, setError] = useState('');
  const [ip, setIp] = useState('');
  const [port, setPort] = useState('9100');
  const add = (
    type: Kind,
    name: string,
    address: string,
    extra: Partial<PrinterConfig> = {},
  ) =>
    onAdd({
      id: crypto.randomUUID(),
      role,
      name,
      type,
      address,
      paperSize: role === LABEL_ROLE ? 'label_40x30' : '58mm',
      copies: 1,
      buzzer: false,
      ...extra,
    });
  const search = async (type: Kind) => {
    setFound(null);
    setError('');
    try {
      setFound(await FINDERS[type]!());
    } catch (e) {
      setFound([]);
      setError((e as Error).message ?? String(e));
    }
  };
  const choose = (type: Kind) => {
    if (type === 'system') {
      add('system', 'Cetak sistem', '');
      return;
    }
    setKind(type);
    if (FINDERS[type]) void search(type);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>
            {kind ? KIND[kind].name : 'Hubungkan printer'}
          </DialogTitle>
          <DialogDescription>
            {kind
              ? KIND[kind].note
              : 'Pilih cara printer tersambung ke perangkat ini.'}
          </DialogDescription>
        </DialogHeader>
        {!kind && (
          <div className="grid gap-2">
            {available().map((k) => {
              const { name, note, icon: Icon } = KIND[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => choose(k)}
                  className="flex min-h-16 items-center gap-4 rounded-xl border px-4 text-left hover:bg-accent"
                >
                  <Icon className="size-5 shrink-0 text-primary" />
                  <span className="flex-1">
                    <b className="block text-sm">{name}</b>
                    <span className="text-sm text-muted-foreground">
                      {note}
                    </span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        )}
        {kind === 'wifi' && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!IP.test(ip.trim())) {
                toast.error('Alamat IP tidak valid, misalnya 192.168.1.100.');
                return;
              }
              add('wifi', `Printer ${ip.trim()}`, ip.trim(), {
                port: port || '9100',
                paperSize: role === LABEL_ROLE ? 'label_40x30' : '80mm',
              });
            }}
          >
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <div className="space-y-2">
                <Label htmlFor="printer-ip">Alamat IP</Label>
                <Input
                  id="printer-ip"
                  inputMode="decimal"
                  className="h-12 text-base"
                  placeholder="192.168.1.100"
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="printer-port">Port</Label>
                <Input
                  id="printer-port"
                  inputMode="numeric"
                  className="h-12 text-base"
                  value={port}
                  onChange={(e) =>
                    setPort(e.target.value.replace(/\D/g, '').slice(0, 5))
                  }
                />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Printer dan perangkat ini harus di jaringan yang sama. Alamat IP
              tercetak saat printer dinyalakan sambil menekan tombol FEED.
            </p>
            <Button type="submit" className="h-12 w-full">
              Simpan printer
            </Button>
          </form>
        )}
        {kind &&
          kind !== 'wifi' &&
          (found === null ? (
            <div
              role="status"
              className="grid place-items-center gap-3 py-10 text-sm text-muted-foreground"
            >
              <Loader2 className="size-7 animate-spin text-primary" />
              Mencari printer
            </div>
          ) : (
            <div className="space-y-3">
              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <ul className="max-h-72 divide-y overflow-y-auto rounded-xl border empty:hidden">
                {found.map((f) => (
                  <li key={f.address}>
                    <button
                      type="button"
                      className="flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-accent"
                      onClick={() => add(kind, f.name, f.address)}
                    >
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-sm">{f.name}</b>
                        {f.address !== f.name && (
                          <span className="text-xs text-muted-foreground">
                            {f.address}
                          </span>
                        )}
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
              {!found.length && !error && (
                <p className="rounded-xl bg-muted p-4 text-sm leading-relaxed text-muted-foreground">
                  {kind === 'bluetooth'
                    ? 'Belum ada printer yang disandingkan. Nyalakan printer, lalu sandingkan di pengaturan Bluetooth.'
                    : kind === 'usb'
                      ? 'Printer USB belum terbaca. Periksa kabel OTG dan nyalakan printer.'
                      : 'Belum ada printer terpasang di Windows.'}
                </p>
              )}
              <div className="flex gap-2">
                {kind === 'bluetooth' && (
                  <Button
                    variant="outline"
                    className="h-12 flex-1"
                    onClick={() =>
                      void openBluetoothSettings().catch((e) =>
                        toast.error(e.message),
                      )
                    }
                  >
                    <Bluetooth />
                    Sandingkan
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="h-12 flex-1"
                  onClick={() => void search(kind)}
                >
                  <RefreshCw />
                  Cari lagi
                </Button>
              </div>
            </div>
          ))}
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({
  printer,
  onSave,
  onClose,
}: {
  printer: PrinterConfig;
  onSave: (p: PrinterConfig) => void;
  onClose: () => void;
}) {
  const [p, setP] = useState(printer);
  const { selfOrder } = useOutletFeatures();
  const direct = isDirect(p);
  const receipt = p.role === PRINTER_ROLES[0].id;
  const sizes =
    p.role === LABEL_ROLE
      ? ['label_40x30', 'label_30x20', '58mm', '80mm']
      : ['58mm', '80mm'];
  const toggle = (
    key: 'autoPrint' | 'drawer' | 'buzzer',
    title: string,
    note: string,
  ) => (
    <label className="flex items-center justify-between gap-4 rounded-xl border p-3.5 text-sm">
      <span>
        <b className="block">{title}</b>
        <span className="text-muted-foreground">{note}</span>
      </span>
      <Switch
        aria-label={title}
        checked={p[key] === true}
        onCheckedChange={(on) => setP({ ...p, [key]: on })}
      />
    </label>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>Atur printer</DialogTitle>
          <DialogDescription>
            {p.address || KIND[p.type].note}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="printer-nama">Nama</Label>
          <Input
            id="printer-nama"
            className="h-12 text-base"
            maxLength={40}
            value={p.name}
            onChange={(e) => setP({ ...p, name: e.target.value })}
          />
        </div>
        {direct && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                Ukuran kertas
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={p.paperSize === s}
                    onClick={() => setP({ ...p, paperSize: s })}
                    className={cn(
                      'h-12 rounded-xl border text-sm font-medium',
                      p.paperSize === s &&
                        'border-primary bg-primary/10 text-primary',
                    )}
                  >
                    {SIZES[s]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                Jumlah rangkap
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={p.copies === n}
                    onClick={() => setP({ ...p, copies: n })}
                    className={cn(
                      'h-12 rounded-xl border text-sm font-medium',
                      p.copies === n &&
                        'border-primary bg-primary/10 text-primary',
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </fieldset>
            {receipt &&
              toggle(
                'autoPrint',
                'Cetak otomatis',
                'Struk keluar begitu pembayaran selesai',
              )}
            {p.role === PRINTER_ROLES[1].id &&
              toggle(
                'autoPrint',
                'Cetak otomatis',
                `Tiket keluar saat ada pesanan baru${selfOrder ? ', termasuk dari self order' : ''}. Nyalakan di satu perangkat saja.`,
              )}
            {receipt &&
              toggle('drawer', 'Laci uang', 'Terbuka saat menerima uang tunai')}
            {toggle(
              'buzzer',
              'Bunyi setelah cetak',
              'Hanya untuk printer yang punya bel',
            )}
            {receipt && p.drawer && (
              <Button
                variant="outline"
                className="h-12"
                onClick={() => {
                  savePrinters([
                    ...readPrinters().filter((x) => x.role !== p.role),
                    p,
                  ]);
                  void openDrawer().then(
                    (ok) => ok && toast.success('Perintah buka laci dikirim.'),
                  );
                }}
              >
                <Inbox />
                Coba buka laci
              </Button>
            )}
          </>
        )}
        <Button
          className="h-12"
          onClick={() => onSave({ ...p, name: p.name.trim() || printer.name })}
        >
          Simpan
        </Button>
      </DialogContent>
    </Dialog>
  );
}
