import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/firebase';
import { fromDb, useDbQuery, type Brand, type Outlet, type Product } from '@/hooks/db-hooks';
import { useOutletProducts } from '@/data/outlet-menu';
import { saveOutlet, type Account, type MenuRow } from '@/data/accounts';
import type { OutletProduct } from '@/domain/menu';
import { pointOf } from '@/domain/geo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import FeatureToggles, { outletFeatures } from './FeatureToggles';
import LocationField from './LocationField';
import MenuEditor from './MenuEditor';

const STEPS = ['Data', 'Layanan', 'Akun', 'Menu'] as const;
const LAST = STEPS.length - 1;

interface Props { outlet: Outlet | null; brands: Brand[]; outlets: Outlet[]; accounts: Account[]; defaultBrandId?: string; onClose: () => void; onSaved: () => void }

const toRow = (s: OutletProduct): MenuRow => ({ productId: String(s.productId), isActive: s.isActive, price: s.price ?? null, stock: s.stock ?? 0, minStock: s.minStock ?? 0 });

export default function OutletEditor({ outlet, brands, outlets, accounts, defaultBrandId, onClose, onSaved }: Props) {
  const outletId = outlet?.id ? String(outlet.id) : null;
  const linked = accounts.find(a => a.role === 'kasir' && !!outletId && a.outletIds.includes(outletId));
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    brandId: String(outlet?.brandId ?? defaultBrandId ?? brands[0]?.id ?? ''), name: outlet?.name ?? '', code: outlet?.code ?? '',
    address: outlet?.address ?? '', phone: outlet?.phone ?? '', isActive: outlet?.isActive !== false,
    ...outletFeatures(outlet), location: pointOf(outlet),
    qrisString: outlet?.qrisString ?? '', qrisAccountName: outlet?.qrisAccountName ?? '',
  });
  const [withAccount, setWithAccount] = useState(!outlet || !!linked);
  const [account, setAccount] = useState({ username: linked?.username ?? '', name: linked?.name ?? '', whatsapp: linked?.whatsapp ?? '', password: '' });

  const products = useDbQuery<Product>('products');
  const catalog = useMemo(
    () => products.filter(p => !(p as any).brandId || (p as any).brandId === form.brandId).sort((a, b) => a.name.localeCompare(b.name)),
    [products, form.brandId],
  );
  const { settings, loading } = useOutletProducts(outletId);
  const existing = useMemo(() => new Set(settings.map(s => String(s.productId))), [settings]);
  const [rows, setRows] = useState<Map<string, MenuRow> | null>(outletId ? null : new Map());
  useEffect(() => {
    if (rows || loading) return;
    // Outlet lama yang belum punya menu sendiri: mulai dari produk yang selama ini tampil.
    const start = settings.length ? settings.map(toRow) : products
      .filter(p => !p.outletIds?.length || p.outletIds.map(String).includes(outletId!))
      .map(p => ({ productId: String(p.id), isActive: true, price: null, stock: Number(p.stock) || 0, minStock: 0 }));
    if (settings.length || products.length) setRows(new Map(start.map(r => [r.productId, r])));
  }, [rows, loading, settings, products, outletId]);

  const copyFrom = async (sourceId: string) => {
    try {
      const snap = await getDocs(query(collection(db, 'outlet_products'), where('outlet_id', '==', sourceId)));
      if (snap.empty) { toast.error('Outlet itu belum punya menu sendiri.'); return; }
      const next = new Map(rows ?? []);
      const known = new Set(catalog.map(p => String(p.id)));
      snap.forEach(d => {
        const source = toRow(fromDb(d.data()) as OutletProduct);
        if (known.has(source.productId)) next.set(source.productId, { ...source, stock: rows?.get(source.productId)?.stock ?? 0 });
      });
      setRows(next);
      toast.success('Menu dan harga disalin. Stok tidak ikut disalin.');
    } catch { toast.error('Gagal menyalin menu. Coba lagi.'); }
  };

  const problem = (at: number): string | null => {
    if (at === 0) {
      if (!form.brandId) return 'Pilih merek outlet.';
      if (!form.name.trim()) return 'Nama outlet wajib diisi.';
      if (!/[a-z0-9]/i.test(form.code)) return 'Kode outlet wajib diisi, misalnya TW1.';
    }
    if (at === 2 && withAccount) {
      if (!/^[a-z0-9._-]{3,32}$/i.test(account.username.trim())) return 'Username 3-32 karakter tanpa spasi.';
      if (!account.name.trim()) return 'Nama akun wajib diisi.';
      if (!linked && !account.password) return 'Password wajib diisi.';
      if (account.password && account.password.length < 8) return 'Password minimal 8 karakter.';
    }
    if (at === LAST && !rows) return 'Menu masih dimuat.';
    return null;
  };
  const go = (to: number) => {
    for (let i = 0; i < to; i++) { const p = problem(i); if (p) { setStep(i); toast.error(p); return; } }
    setStep(to);
  };

  const save = async () => {
    for (let i = 0; i <= LAST; i++) { const p = problem(i); if (p) { setStep(i); toast.error(p); return; } }
    setSaving(true);
    try {
      await saveOutlet({
        outlet: { ...form, ...(outletId ? { id: outletId } : {}) },
        account: withAccount ? { ...account, id: linked?.id, role: 'kasir', outletIds: linked?.outletIds, isActive: linked?.isActive ?? true, password: account.password || undefined } : null,
        menu: [...rows!.values()].filter(r => r.isActive || existing.has(r.productId)),
      });
      toast.success(outlet ? 'Outlet diperbarui.' : 'Outlet, akun, dan menu berhasil dibuat.');
      onSaved();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const field = (key: 'name' | 'code' | 'phone' | 'qrisAccountName', label: string, placeholder: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`outlet-${key}`}>{label}</Label>
      <Input id={`outlet-${key}`} className="h-11" value={form[key]} placeholder={placeholder}
        onChange={e => setForm({ ...form, [key]: key === 'code' ? e.target.value.toUpperCase().slice(0, 8) : e.target.value })} />
    </div>
  );

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-w-3xl w-[calc(100vw-1.5rem)] max-h-[92dvh] p-0 gap-0 flex flex-col overflow-hidden">
        <DialogHeader className="p-5 pb-4 border-b text-left">
          <DialogTitle>{outlet ? `Atur ${outlet.name}` : 'Outlet baru'}</DialogTitle>
          <DialogDescription>Data outlet, akun login, dan menu disimpan sekaligus.</DialogDescription>
          <div className="flex gap-2 pt-2" role="tablist">
            {STEPS.map((label, i) => (
              <button key={label} type="button" role="tab" aria-selected={step === i} onClick={() => go(i)}
                className={cn('flex-1 h-10 rounded-lg text-xs sm:text-sm font-medium border transition-colors', step === i ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground hover:bg-muted')}>
                {label}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5">
          {step === 0 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Merek</Label>
                <Select value={form.brandId} onValueChange={brandId => setForm({ ...form, brandId })}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="Pilih merek" /></SelectTrigger>
                  <SelectContent>{brands.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {field('name', 'Nama outlet', 'Teh Warga - Alun-alun')}
              {field('code', 'Kode outlet (tampil di nomor struk)', 'TW1')}
              {field('phone', 'Telepon', '0812...')}
              {field('qrisAccountName', 'Nama merchant QRIS', 'Teh Warga')}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="outlet-address">Alamat</Label>
                <Textarea id="outlet-address" rows={2} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
              </div>
              <LocationField name={form.name} value={form.location} onChange={location => setForm({ ...form, location })} />
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="outlet-qris">Kode QRIS outlet</Label>
                <Textarea id="outlet-qris" rows={2} className="font-mono text-xs" placeholder="000201..." value={form.qrisString} onChange={e => setForm({ ...form, qrisString: e.target.value.trim() })} />
              </div>
              <label className="sm:col-span-2 flex items-center justify-between rounded-xl border p-3.5 text-sm">
                <span><b className="block">Outlet aktif</b><span className="text-muted-foreground">Jika dimatikan, akun kasir dan dapur outlet ini tidak bisa login.</span></span>
                <Switch checked={form.isActive} onCheckedChange={isActive => setForm({ ...form, isActive })} />
              </label>
            </div>
          )}
          {step === 1 && <FeatureToggles id="editor" value={form} onChange={patch => setForm({ ...form, ...patch })} />}
          {step === 2 && (
            <div className="space-y-4">
              {!linked && (
                <label className="flex items-center justify-between rounded-xl border p-3.5 text-sm">
                  <span><b className="block">Buat akun kasir</b><span className="text-muted-foreground">Langsung terhubung ke outlet ini. Hak aksesnya diatur di menu Akun.</span></span>
                  <Switch checked={withAccount} onCheckedChange={setWithAccount} />
                </label>
              )}
              {withAccount && (
                <div className="grid sm:grid-cols-2 gap-4">
                  {([['username', 'Username', 'tehwarga1'], ['name', 'Nama kasir', 'Kasir Teh Warga 1'], ['whatsapp', 'WhatsApp', '0812...'], ['password', linked ? 'Password baru (kosongkan jika tetap)' : 'Password', 'Minimal 8 karakter']] as const).map(([key, label, placeholder]) => (
                    <div key={key} className="space-y-1.5">
                      <Label htmlFor={`account-${key}`}>{label}</Label>
                      <Input id={`account-${key}`} className="h-11" autoComplete={key === 'password' ? 'new-password' : 'off'} autoCapitalize="none" placeholder={placeholder}
                        value={account[key]} onChange={e => setAccount({ ...account, [key]: e.target.value })} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {step === LAST && (rows
            ? <MenuEditor products={catalog} rows={rows} onChange={setRows} existing={existing} onCopy={copyFrom} copySources={outlets.filter(o => String(o.id) !== outletId)} />
            : <div className="grid place-items-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>)}
        </div>

        <div className="border-t p-4 flex gap-2 justify-end">
          <Button variant="outline" className="h-11" disabled={saving} onClick={() => (step ? setStep(step - 1) : onClose())}>{step ? 'Kembali' : 'Batal'}</Button>
          {step < LAST && <Button variant={outlet ? 'outline' : 'default'} className="h-11" onClick={() => go(step + 1)}>Lanjut</Button>}
          {(step === LAST || outlet) && (
            <Button className="h-11 min-w-32 gap-2" onClick={save} disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Simpan</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
