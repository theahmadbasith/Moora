import { useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { resolveMenu, type OutletProduct } from '@/domain/menu';
import { fromDb, useDbQuery, dbInsert, dbUpdate } from '@/hooks/db-hooks';
import type { Outlet, Product, StockSession, StockSessionItem } from '@/hooks/db-hooks';
import { Section, SettingCard } from '@/features/settings/Settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Building2, MapPin, Phone, QrCode, ClipboardList, PlayCircle, StopCircle, Eye } from 'lucide-react';

interface Props { hasEditAccess: boolean; }

export default function StockSessionsTab({ hasEditAccess }: Props) {
  const outlets = useDbQuery<Outlet>('outlets') || [];
  const products = useDbQuery<Product>('products') || [];
  const stockSessions = useDbQuery<StockSession>('stockSessions') || [];

  const [saving, setSaving] = useState(false);

  // Stock session dialog
  const [stockOutlet, setStockOutlet] = useState<Outlet | null>(null);
  const [stockMode, setStockMode] = useState<'open' | 'close' | 'view' | null>(null);
  const [stockItems, setStockItems] = useState<StockSessionItem[]>([]);
  const [stockNotes, setStockNotes] = useState('');
  const [activeSession, setActiveSession] = useState<StockSession | null>(null);
  const [viewSession, setViewSession] = useState<StockSession | null>(null);

  const sessionsByOutlet = useMemo(() => {
    const map = new Map<string, StockSession[]>();
    for (const s of stockSessions) {
      const k = String(s.outletId);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(s);
    }
    for (const [, arr] of map) arr.sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime());
    return map;
  }, [stockSessions]);

  // ---- Stock sessions ----
  const getOpenSession = (outletId: string | number) => {
    const list = sessionsByOutlet.get(String(outletId)) || [];
    return list.find(s => s.status === 'open') || null;
  };

  /** Stok dibaca langsung dari menu outlet, bukan stok katalog. */
  const readOutletStock = async (o: Outlet): Promise<Product[]> => {
    const snap = await getDocs(query(collection(db, 'outlet_products'), where('outlet_id', '==', String(o.id))));
    const settings = snap.docs.map(d => fromDb(d.data()) as OutletProduct);
    return resolveMenu(products as any[], settings, String(o.id), o.brandId).filter(p => p.trackStock !== false) as Product[];
  };

  const openStockSession = async (o: Outlet) => {
    const outletProducts = await readOutletStock(o).catch(() => null);
    if (!outletProducts) { toast.error('Stok outlet gagal dimuat. Periksa koneksi.'); return; }
    if (outletProducts.length === 0) {
      toast.error('Outlet ini belum punya menu. Atur lewat Merek & Outlet.');
      return;
    }
    const items: StockSessionItem[] = outletProducts.map(p => ({
      productId: p.id!,
      productName: p.name,
      sku: p.sku,
      unit: p.unit,
      openingStock: Number(p.stock) || 0,
      closingStock: null,
      soldQty: 0,
      stockInQty: 0,
      stockOutQty: 0,
      diff: 0,
    }));
    setStockOutlet(o);
    setStockItems(items);
    setStockNotes('');
    setActiveSession(null);
    setStockMode('open');
  };

  const openCloseSession = async (o: Outlet) => {
    const session = getOpenSession(o.id!);
    if (!session) { toast.error('Tidak ada sesi stok yang sedang dibuka.'); return; }
    const live = await readOutletStock(o).catch(() => null);
    if (!live) { toast.error('Stok outlet gagal dimuat. Periksa koneksi.'); return; }
    const items: StockSessionItem[] = (session.items || []).map(it => {
      const p = live.find(pp => String(pp.id) === String(it.productId));
      const current = p ? Number(p.stock) || 0 : (it.openingStock || 0);
      return {
        ...it,
        closingStock: current,
        diff: current - Number(it.openingStock || 0),
      };
    });
    setStockOutlet(o);
    setActiveSession(session);
    setStockItems(items);
    setStockNotes(session.notes || '');
    setStockMode('close');
  };

  const viewSessionDetail = (o: Outlet, s: StockSession) => {
    setStockOutlet(o);
    setViewSession(s);
    setStockItems((s.items || []) as StockSessionItem[]);
    setStockMode('view');
  };

  const saveOpenSession = async () => {
    if (!stockOutlet || !hasEditAccess) return;
    setSaving(true);
    try {
      const payload: any = {
        outletId: String(stockOutlet.id),
        outletName: stockOutlet.name,
        date: new Date().toISOString().slice(0, 10),
        status: 'open',
        openedAt: new Date().toISOString(),
        openedBy: (() => { try { return JSON.parse(localStorage.getItem('admin_auth')||'{}').name || JSON.parse(localStorage.getItem('admin_auth')||'{}').username || 'Admin'; } catch { return 'Admin'; } })(),
        items: stockItems,
        notes: stockNotes,
      };
      await dbInsert('stockSessions', payload);
      toast.success(`Sesi stok outlet "${stockOutlet.name}" dibuka`);
      setStockMode(null);
    } catch (e: any) {
      toast.error('Gagal membuka sesi stok: ' + (e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const saveCloseSession = async () => {
    if (!stockOutlet || !activeSession || !hasEditAccess) return;
    setSaving(true);
    try {
      const finalItems = stockItems.map(it => ({
        ...it,
        closingStock: Number(it.closingStock ?? 0),
        diff: Number(it.closingStock ?? 0) - Number(it.openingStock || 0),
      }));
      await dbUpdate('stockSessions', activeSession.id!, {
        status: 'closed',
        closedAt: new Date().toISOString(),
        closedBy: (() => { try { return JSON.parse(localStorage.getItem('admin_auth')||'{}').name || JSON.parse(localStorage.getItem('admin_auth')||'{}').username || 'Admin'; } catch { return 'Admin'; } })(),
        items: finalItems,
        notes: stockNotes,
      });
      toast.success(`Sesi stok outlet "${stockOutlet.name}" ditutup`);
      setStockMode(null);
    } catch (e: any) {
      toast.error('Gagal menutup sesi stok: ' + (e.message || e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!hasEditAccess && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-xs text-amber-800 dark:text-amber-300 select-none">
          <span className="text-base shrink-0">🔒</span>
          <span><strong>Mode Lihat Saja:</strong> Anda tidak memiliki izin untuk mengelola outlet.</span>
        </div>
      )}

      <Section
        hideHeader
        title="Manajemen Outlet"
      >
        <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-teal-500/5 border border-teal-500/15">
          <div className="flex items-center gap-2.5 text-xs text-teal-700 dark:text-teal-300 leading-normal min-w-0">
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Catat stok awal saat outlet buka dan hitung ulang saat tutup.</span>
          </div>
        </div>

        {!outlets.length ? (
          <SettingCard>
            <div className="flex flex-col items-center py-10 text-center text-muted-foreground gap-2">
              <Building2 className="w-8 h-8 opacity-25" />
              <p className="text-sm font-medium">Belum ada outlet</p>
              <p className="text-xs max-w-sm">Tambahkan outlet lewat menu Merek & Outlet.</p>
            </div>
          </SettingCard>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {outlets.map((o) => {
              const openSession = getOpenSession(o.id!);
              const sessions = (sessionsByOutlet.get(String(o.id)) || []).slice(0, 3);
              return (
                <div key={String(o.id)} className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-border/60 bg-muted/20">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-foreground truncate">{o.name}</h3>
                          {o.code && <Badge variant="outline" className="text-[10px]">{o.code}</Badge>}
                          <Badge className={cn('text-[10px]', o.isActive === false ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300')}>
                            {o.isActive === false ? 'Nonaktif' : 'Aktif'}
                          </Badge>
                          {openSession && <Badge className="text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Sesi Stok Dibuka</Badge>}
                        </div>
                        <div className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                          {o.address && <div className="flex items-center gap-1.5"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{o.address}</span></div>}
                          {o.phone && <div className="flex items-center gap-1.5"><Phone className="w-3 h-3 shrink-0" /><span>{o.phone}</span></div>}
                          <div className="flex items-center gap-1.5"><QrCode className="w-3 h-3 shrink-0" /><span className={o.qrisString ? 'text-emerald-600 dark:text-emerald-400' : ''}>{o.qrisString ? `QRIS manual terset (${o.qrisAccountName || 'tanpa nama'})` : 'QRIS manual belum diatur'}</span></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {hasEditAccess && !openSession && (
                        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-900" onClick={() => openStockSession(o)}>
                          <PlayCircle className="w-3.5 h-3.5" /> Buka Stok Awal
                        </Button>
                      )}
                      {hasEditAccess && openSession && (
                        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 text-amber-700 border-amber-200 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-900" onClick={() => openCloseSession(o)}>
                          <StopCircle className="w-3.5 h-3.5" /> Tutup Stok
                        </Button>
                      )}
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold text-muted-foreground mb-2 flex items-center gap-1.5"><ClipboardList className="w-3.5 h-3.5" />Riwayat Sesi Stok</p>
                      {sessions.length === 0 ? (
                        <p className="text-xs text-muted-foreground/70 italic">Belum ada sesi stok.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {sessions.map(s => (
                            <button key={String(s.id)} onClick={() => viewSessionDetail(o, s)} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-border/60 hover:bg-muted/40 text-left transition-colors">
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">{new Date(s.openedAt).toLocaleString('id-ID')}</p>
                                <p className="text-[10px] text-muted-foreground">{(s.items || []).length} produk · {s.openedBy || '-'}</p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Badge className={cn('text-[10px]', s.status === 'open' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300')}>
                                  {s.status === 'open' ? 'Dibuka' : 'Ditutup'}
                                </Badge>
                                <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>


      {/* Stock Session Dialog */}
      <Dialog open={!!stockMode} onOpenChange={(v) => { if (!v) { setStockMode(null); setActiveSession(null); setViewSession(null); } }}>
        <DialogContent className="max-w-3xl rounded-2xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4" />
              {stockMode === 'open' && `Buka Stok Awal - ${stockOutlet?.name}`}
              {stockMode === 'close' && `Tutup Stok - ${stockOutlet?.name}`}
              {stockMode === 'view' && `Detail Sesi Stok - ${stockOutlet?.name}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 overflow-hidden flex flex-col min-h-0">
            {stockMode === 'open' && (
              <p className="text-xs text-muted-foreground">Cek dan sesuaikan stok awal sebelum operasional. Nilai ini akan jadi acuan saat tutup stok.</p>
            )}
            {stockMode === 'close' && (
              <p className="text-xs text-muted-foreground">Masukkan stok akhir (sisa fisik) untuk setiap produk. Selisih dihitung otomatis dari stok awal.</p>
            )}
            {stockMode === 'view' && viewSession && (
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge className={cn(viewSession.status === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>{viewSession.status === 'open' ? 'Dibuka' : 'Ditutup'}</Badge>
                <span className="text-muted-foreground">Buka: {new Date(viewSession.openedAt).toLocaleString('id-ID')}</span>
                {viewSession.closedAt && <span className="text-muted-foreground">Tutup: {new Date(viewSession.closedAt).toLocaleString('id-ID')}</span>}
              </div>
            )}

            <div className="border border-border rounded-xl overflow-auto min-h-0 flex-1 max-h-[50vh]">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 sticky top-0">
                  <tr className="text-left">
                    <th className="px-3 py-2 font-semibold">Produk</th>
                    <th className="px-3 py-2 font-semibold text-right">Stok Awal</th>
                    <th className="px-3 py-2 font-semibold text-right">{stockMode === 'open' ? 'Stok Awal (set)' : 'Stok Akhir'}</th>
                    {stockMode !== 'open' && <th className="px-3 py-2 font-semibold text-right">Selisih</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {stockItems.map((it, idx) => {
                    const diff = Number(it.closingStock ?? 0) - Number(it.openingStock || 0);
                    return (
                      <tr key={String(it.productId)}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-foreground">{it.productName}</div>
                          <div className="text-[10px] text-muted-foreground">{it.sku || '-'} · {it.unit || 'pcs'}</div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{Number(it.openingStock || 0)}</td>
                        <td className="px-3 py-2 text-right">
                          {stockMode === 'view' ? (
                            <span className="tabular-nums">{it.closingStock ?? '-'}</span>
                          ) : stockMode === 'open' ? (
                            <Input
                              type="number"
                              className="h-8 w-24 ml-auto text-right"
                              value={it.openingStock}
                              onChange={e => {
                                const v = Number(e.target.value);
                                setStockItems(prev => prev.map((x, i) => i === idx ? { ...x, openingStock: v } : x));
                              }}
                            />
                          ) : (
                            <Input
                              type="number"
                              className="h-8 w-24 ml-auto text-right"
                              value={it.closingStock ?? 0}
                              onChange={e => {
                                const v = Number(e.target.value);
                                setStockItems(prev => prev.map((x, i) => i === idx ? { ...x, closingStock: v, diff: v - Number(x.openingStock || 0) } : x));
                              }}
                            />
                          )}
                        </td>
                        {stockMode !== 'open' && (
                          <td className={cn('px-3 py-2 text-right tabular-nums font-medium', diff < 0 ? 'text-rose-600' : diff > 0 ? 'text-emerald-600' : 'text-muted-foreground')}>
                            {stockMode === 'close' ? (Number(it.closingStock ?? 0) - Number(it.openingStock || 0)) : (it.diff ?? (Number(it.closingStock ?? 0) - Number(it.openingStock || 0)))}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Catatan</Label>
              <Textarea value={stockNotes} onChange={e => setStockNotes(e.target.value)} placeholder="Catatan sesi stok (opsional)" className="min-h-[60px]" disabled={stockMode === 'view'} />
            </div>

            {stockMode === 'open' && hasEditAccess && (
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" onClick={saveOpenSession} disabled={saving}>
                {saving ? 'Menyimpan...' : 'Buka Sesi Stok Awal'}
              </Button>
            )}
            {stockMode === 'close' && hasEditAccess && (
              <Button className="w-full bg-amber-600 hover:bg-amber-700 text-white" onClick={saveCloseSession} disabled={saving}>
                {saving ? 'Menyimpan...' : 'Tutup Sesi Stok & Simpan'}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
