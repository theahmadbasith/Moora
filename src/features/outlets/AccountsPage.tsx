import { useEffect, useState } from 'react';
import { Loader2, Pencil, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import { usePermissions } from '@/hooks/use-permissions';
import {
  listAccounts,
  saveAccount,
  type Account,
  type AccountInput,
} from '@/data/accounts';
import {
  cleanAccess,
  isOutletRole,
  ROLE_LABEL,
  type AccessMap,
  type Role,
} from '@/domain/roles';
import { cn } from '@/lib/utils';
import { initials } from '@/lib/initials';
import PinField from './PinField';
import AccessEditor from './AccessEditor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SwitchRow } from '@/components/ui/field';
import { SearchField } from '@/components/ui/search-field';
import { Segmented } from '@/components/ui/segmented';
import { SelectBox } from '@/components/ui/select-box';
import {
  Card,
  EmptyState,
  StatusPill,
  type Tone,
} from '@/components/ui/surface';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ROLE_NOTE: Record<Role, string> = {
  owner: 'Memantau semua outlet',
  admin: 'Mengatur semuanya',
  kasir: 'Melayani di outletnya',
  dapur: 'Papan pesanan dapur',
};
const ROLE_TONE: Record<Role, Tone> = {
  owner: 'ungu',
  admin: 'tema',
  kasir: 'hijau',
  dapur: 'kuning',
};

function AccountDialog({
  account,
  outlets,
  onClose,
  onSaved,
}: {
  account: Account | null;
  outlets: Outlet[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { authData } = usePermissions();
  const self = !!account && account.id === authData.uid;
  const [form, setForm] = useState<
    AccountInput & { role: Role; outletIds: string[]; access: AccessMap }
  >({
    id: account?.id,
    username: account?.username ?? '',
    name: account?.name ?? '',
    whatsapp: account?.whatsapp ?? '',
    role: account?.role ?? 'kasir',
    outletIds: account?.outletIds ?? [],
    access: account?.access ?? {},
    isActive: account?.isActive ?? true,
    password: '',
  });
  const [saving, setSaving] = useState(false);
  const kitchens = outlets.filter((o) => o.kitchenEnabled === true);
  // Peran dapur hanya ada selama fitur dapur menyala di salah satu outlet.
  const roles: Role[] = [
    'owner',
    'admin',
    'kasir',
    ...(kitchens.length || form.role === 'dapur' ? ['dapur' as const] : []),
  ];
  const choices =
    form.role === 'dapur'
      ? outlets.filter(
          (o) =>
            o.kitchenEnabled === true || form.outletIds.includes(String(o.id)),
        )
      : outlets;
  const chosen = outlets.filter((o) => form.outletIds.includes(String(o.id)));
  const toggle = (id: string) =>
    setForm({
      ...form,
      outletIds: form.outletIds.includes(id)
        ? form.outletIds.filter((x) => x !== id)
        : [...form.outletIds, id],
    });

  const save = async () => {
    if (isOutletRole(form.role) && !form.outletIds.length) {
      toast.error('Pilih minimal satu outlet untuk akun ini.');
      return;
    }
    setSaving(true);
    try {
      await saveAccount({
        ...form,
        access: cleanAccess(form.role, form.outletIds, form.access),
        password: form.password || undefined,
      });
      toast.success(
        account
          ? form.password && !self
            ? `${isOutletRole(form.role) ? 'PIN' : 'Password'} diganti. Pemilik akun perlu login ulang.`
            : 'Akun diperbarui.'
          : 'Akun dibuat.',
      );
      onSaved();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{account ? 'Ubah akun' : 'Akun baru'}</DialogTitle>
          <DialogDescription>
            Centang fitur yang boleh dipakai akun ini. Perubahan langsung
            berlaku.
          </DialogDescription>
        </DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4">
          {(
            [
              ['name', 'Nama'],
              ['username', 'Username'],
              ['whatsapp', 'WhatsApp'],
              ...(isOutletRole(form.role)
                ? []
                : [
                    [
                      'password',
                      account
                        ? 'Password baru (opsional)'
                        : 'Password (min. 8)',
                    ] as const,
                  ]),
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`acc-${key}`}>{label}</Label>
              <Input
                id={`acc-${key}`}
                className="h-11"
                autoCapitalize="none"
                autoComplete={key === 'password' ? 'new-password' : 'off'}
                value={form[key] ?? ''}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </div>
          ))}
          {isOutletRole(form.role) && (
            <PinField
              id="acc-pin"
              existing={!!account}
              value={form.password ?? ''}
              onChange={(password) => setForm({ ...form, password })}
            />
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Peran</Label>
            <SelectBox
              label="Peran"
              value={form.role}
              disabled={self}
              onChange={(role) =>
                setForm({
                  ...form,
                  role,
                  // Password dan PIN berbeda bentuk, jadi isian lama tidak ikut terbawa.
                  password:
                    isOutletRole(role) === isOutletRole(form.role)
                      ? form.password
                      : '',
                  access: role === account?.role ? account.access : {},
                })
              }
              options={roles.map((role) => ({
                value: role,
                label: ROLE_LABEL[role],
                hint: ROLE_NOTE[role],
              }))}
            />
          </div>
          {isOutletRole(form.role) && (
            <fieldset className="space-y-1.5 sm:col-span-2">
              <legend className="text-sm font-medium">Outlet</legend>
              <div className="flex flex-wrap gap-2">
                {choices.map((o) => {
                  const on = form.outletIds.includes(String(o.id));
                  return (
                    <button
                      key={String(o.id)}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(String(o.id))}
                      className={cn(
                        'h-11 max-w-full truncate rounded-lg border px-4 text-sm font-medium',
                        on
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'text-muted-foreground hover:bg-muted',
                      )}
                    >
                      {o.name}
                    </button>
                  );
                })}
                {!choices.length && (
                  <p className="text-sm text-muted-foreground">
                    Belum ada outlet. Buat dulu di Merek & Outlet.
                  </p>
                )}
              </div>
            </fieldset>
          )}
          {(form.role === 'kasir' || form.role === 'owner') && (
            <fieldset className="space-y-1.5 sm:col-span-2">
              <legend className="text-sm font-medium">
                Fitur yang bisa diakses
              </legend>
              <AccessEditor
                role={form.role}
                outlets={form.role === 'owner' ? outlets : chosen}
                value={form.access}
                onChange={(access) => setForm({ ...form, access })}
              />
            </fieldset>
          )}
          {form.role === 'admin' && (
            <p className="sm:col-span-2 rounded-xl bg-muted/60 p-3.5 text-sm text-muted-foreground">
              Admin mengakses semua fitur di semua outlet.
            </p>
          )}
          {form.role === 'dapur' && (
            <p className="sm:col-span-2 rounded-xl bg-muted/60 p-3.5 text-sm text-muted-foreground">
              Dapur hanya melihat papan pesanan outletnya dan memajukan
              tahapnya.
            </p>
          )}
          {!self && (
            <SwitchRow
              className="sm:col-span-2"
              label="Akun aktif"
              note="Jika dimatikan, akun langsung keluar dari semua perangkat."
              checked={form.isActive ?? true}
              onChange={(isActive) => setForm({ ...form, isActive })}
            />
          )}
        </div>
        <DialogFooter>
          <Button className="h-11 gap-2" onClick={save} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AccountsPage() {
  const { canEdit } = usePermissions();
  const outlets = useDbQuery<Outlet>('outlets');
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [dialog, setDialog] = useState<{ account: Account | null } | null>(
    null,
  );
  const load = () => {
    setError('');
    return listAccounts()
      .then(setAccounts)
      .catch((e) => setError(e.message));
  };
  useEffect(() => {
    void load();
  }, []);
  const editable = canEdit('accounts');

  const word = text.trim().toLowerCase();
  const placeOf = (account: Account): string =>
    account.outletIds
      .map(
        (id) =>
          outlets.find((outlet) => String(outlet.id) === id)?.name ??
          'Outlet terhapus',
      )
      .join(', ') || 'Belum ada outlet';
  const shown = (accounts ?? []).filter(
    (account) =>
      (!role || account.role === role) &&
      (!word ||
        `${account.name} ${account.username} ${placeOf(account)}`
          .toLowerCase()
          .includes(word)),
  );
  const roles = (['owner', 'admin', 'kasir', 'dapur'] as const).filter((name) =>
    accounts?.some((account) => account.role === name),
  );

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="flex min-w-0 gap-2 md:flex-1">
          <SearchField
            label="Cari akun"
            placeholder="Cari nama, username, atau outlet"
            className="flex-1"
            value={text}
            onChange={setText}
          />
          {editable && (
            <Button
              className="h-12"
              onClick={() => setDialog({ account: null })}
            >
              <Plus />
              Akun
            </Button>
          )}
        </div>
        {roles.length > 1 && (
          <Segmented
            label="Peran akun"
            value={role}
            options={[
              { value: '', label: 'Semua', count: accounts?.length },
              ...roles.map((name) => ({
                value: name,
                label: ROLE_LABEL[name],
                count: accounts?.filter((account) => account.role === name)
                  .length,
              })),
            ]}
            onChange={setRole}
          />
        )}
      </div>
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm"
        >
          {error}
          <Button variant="outline" className="h-11" onClick={load}>
            Coba lagi
          </Button>
        </div>
      )}
      {!accounts && !error && (
        <div
          role="status"
          aria-label="Memuat akun"
          className="grid place-items-center py-16"
        >
          <Loader2 className="size-7 animate-spin text-muted-foreground" />
        </div>
      )}
      {accounts && !shown.length && (
        <EmptyState
          icon={Users}
          title="Akun tidak ditemukan"
          note="Ubah kata pencarian atau pilihan peran."
        />
      )}
      {shown.length > 0 && (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {shown.map((account) => (
              <li
                key={account.id}
                className={cn(
                  'flex items-center gap-3 py-3 pl-4 pr-2',
                  !account.isActive && 'opacity-60',
                )}
              >
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-bold text-primary"
                >
                  {initials(account.name || account.username)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold leading-snug">
                    {account.name || account.username}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {account.username}
                    {isOutletRole(account.role) && `, ${placeOf(account)}`}
                  </p>
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row">
                  <StatusPill
                    tone={account.role ? ROLE_TONE[account.role] : 'merah'}
                  >
                    {account.role ? ROLE_LABEL[account.role] : 'Tidak dikenal'}
                  </StatusPill>
                  {!account.isActive && <StatusPill>Nonaktif</StatusPill>}
                </span>
                {editable && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label={`Ubah ${account.username}`}
                    onClick={() => setDialog({ account })}
                  >
                    <Pencil />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {dialog && (
        <AccountDialog
          account={dialog.account}
          outlets={outlets}
          onClose={() => setDialog(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
