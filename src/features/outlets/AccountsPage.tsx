import { useEffect, useState } from 'react';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import { listAccounts, saveAccount, type Account, type AccountInput } from '@/data/accounts';
import { cleanAccess, isOutletRole, ROLE_LABEL, type AccessMap, type Role } from '@/domain/roles';
import { cn } from '@/lib/utils';
import AccessEditor from './AccessEditor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

function AccountDialog({ account, outlets, onClose, onSaved }: { account: Account | null; outlets: Outlet[]; onClose: () => void; onSaved: () => void }) {
  const { authData } = usePermissions();
  const self = !!account && account.id === authData.uid;
  const [form, setForm] = useState<AccountInput & { role: Role; outletIds: string[]; access: AccessMap }>({
    id: account?.id, username: account?.username ?? '', name: account?.name ?? '', whatsapp: account?.whatsapp ?? '',
    role: account?.role ?? 'kasir', outletIds: account?.outletIds ?? [], access: account?.access ?? {}, isActive: account?.isActive ?? true, password: '',
  });
  const [saving, setSaving] = useState(false);
  const kitchens = outlets.filter(o => o.kitchenEnabled === true);
  // Peran dapur hanya ada selama fitur dapur menyala di salah satu outlet.
  const roles: Role[] = ['owner', 'admin', 'kasir', ...(kitchens.length || form.role === 'dapur' ? ['dapur' as const] : [])];
  const choices = form.role === 'dapur' ? outlets.filter(o => o.kitchenEnabled === true || form.outletIds.includes(String(o.id))) : outlets;
  const chosen = outlets.filter(o => form.outletIds.includes(String(o.id)));
  const toggle = (id: string) => setForm({ ...form, outletIds: form.outletIds.includes(id) ? form.outletIds.filter(x => x !== id) : [...form.outletIds, id] });

  const save = async () => {
    if (isOutletRole(form.role) && !form.outletIds.length) { toast.error('Pilih minimal satu outlet untuk akun ini.'); return; }
    setSaving(true);
    try {
      await saveAccount({ ...form, access: cleanAccess(form.role, form.outletIds, form.access), password: form.password || undefined });
      toast.success(account ? form.password && !self ? 'Password diganti. Pemilik akun perlu login ulang.' : 'Akun diperbarui.' : 'Akun dibuat.');
      onSaved(); onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  };
  return (
    <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{account ? 'Ubah akun' : 'Akun baru'}</DialogTitle><DialogDescription>Centang fitur yang boleh dipakai akun ini. Perubahan langsung berlaku.</DialogDescription></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4">
          {([['name', 'Nama'], ['username', 'Username'], ['whatsapp', 'WhatsApp'], ['password', account ? 'Password baru (opsional)' : 'Password (min. 8)']] as const).map(([key, label]) => (
            <div key={key} className="space-y-1.5"><Label htmlFor={`acc-${key}`}>{label}</Label>
              <Input id={`acc-${key}`} className="h-11" autoCapitalize="none" autoComplete={key === 'password' ? 'new-password' : 'off'} value={form[key] ?? ''} onChange={e => setForm({ ...form, [key]: e.target.value })} /></div>
          ))}
          <div className="space-y-1.5 sm:col-span-2"><Label>Peran</Label>
            <Select value={form.role} disabled={self} onValueChange={v => setForm({ ...form, role: v as Role, access: v === account?.role ? account.access : {} })}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>{roles.map(r => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent></Select></div>
          {isOutletRole(form.role) && (
            <fieldset className="space-y-1.5 sm:col-span-2"><legend className="text-sm font-medium">Outlet</legend>
              <div className="flex flex-wrap gap-2">
                {choices.map(o => {
                  const on = form.outletIds.includes(String(o.id));
                  return <button key={String(o.id)} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(String(o.id))}
                    className={cn('h-11 max-w-full truncate rounded-lg border px-4 text-sm font-medium', on ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted')}>{o.name}</button>;
                })}
                {!choices.length && <p className="text-sm text-muted-foreground">Belum ada outlet. Buat dulu di Merek & Outlet.</p>}
              </div>
            </fieldset>
          )}
          {(form.role === 'kasir' || form.role === 'owner') && (
            <fieldset className="space-y-1.5 sm:col-span-2"><legend className="text-sm font-medium">Fitur yang bisa diakses</legend>
              <AccessEditor role={form.role} outlets={chosen} value={form.access} onChange={access => setForm({ ...form, access })} />
            </fieldset>
          )}
          {form.role === 'admin' && <p className="sm:col-span-2 rounded-xl bg-muted/60 p-3.5 text-sm text-muted-foreground">Admin mengakses semua fitur di semua outlet.</p>}
          {form.role === 'dapur' && <p className="sm:col-span-2 rounded-xl bg-muted/60 p-3.5 text-sm text-muted-foreground">Dapur hanya melihat papan pesanan outletnya dan memajukan tahapnya.</p>}
          {!self && <label className="sm:col-span-2 flex items-center justify-between rounded-xl border p-3.5 text-sm font-medium">Akun aktif<Switch checked={form.isActive} onCheckedChange={isActive => setForm({ ...form, isActive })} /></label>}
        </div>
        <DialogFooter><Button className="h-11 gap-2" onClick={save} disabled={saving}>{saving && <Loader2 className="size-4 animate-spin" />}Simpan</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AccountsPage() {
  const { canEdit } = usePermissions();
  const outlets = useDbQuery<Outlet>('outlets');
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<{ account: Account | null } | null>(null);
  const load = () => { setError(''); return listAccounts().then(setAccounts).catch(e => setError(e.message)); };
  useEffect(() => { void load(); }, []);
  const editable = canEdit('accounts');

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{accounts ? `${accounts.length} akun` : ' '}</p>
        {editable && <Button className="h-11 gap-2" onClick={() => setDialog({ account: null })}><Plus className="size-4" /> Akun</Button>}</div>
      {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm flex items-center justify-between gap-3">{error}<Button variant="outline" onClick={load}>Coba lagi</Button></div>}
      {!accounts && !error && <div className="grid place-items-center py-16"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>}
      {accounts && (
        <ul className="divide-y rounded-2xl border bg-card shadow-sm">
          {accounts.map(a => (
            <li key={a.id} className="flex items-center gap-3 p-4">
              <span className="size-10 shrink-0 rounded-full bg-primary/10 text-primary grid place-items-center font-bold">{(a.name || a.username)[0]?.toUpperCase()}</span>
              <div className="flex-1 min-w-0"><p className="font-semibold truncate">{a.name || a.username}</p>
                <p className="text-xs text-muted-foreground truncate">@{a.username}{isOutletRole(a.role) && ` · ${a.outletIds.map(id => outlets.find(o => String(o.id) === id)?.name ?? 'Outlet terhapus').join(', ') || 'Belum ada outlet'}`}</p></div>
              {!a.isActive && <Badge variant="secondary">Nonaktif</Badge>}
              <Badge variant="outline">{a.role ? ROLE_LABEL[a.role] : 'Tidak dikenal'}</Badge>
              {editable && <Button variant="ghost" size="icon" className="size-11" aria-label={`Ubah ${a.username}`} onClick={() => setDialog({ account: a })}><Pencil className="size-4" /></Button>}
            </li>
          ))}
        </ul>
      )}
      {dialog && <AccountDialog account={dialog.account} outlets={outlets} onClose={() => setDialog(null)} onSaved={load} />}
    </div>
  );
}
