import { useEffect, useState } from 'react';
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { friendlyError, withTimeout } from '@/features/auth/auth';
import { db } from '@/lib/firebase';

const ref = () => doc(db, 'private', 'midtrans');

/** Kunci server disimpan di Firestore, bukan di aplikasi, dan tidak pernah ditampilkan lagi. */
export default function MidtransKeyCard() {
  const [saved, setSaved] = useState<boolean | null>(null);
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    getDocFromServer(ref())
      .then((d) => setSaved(!!d.data()?.server_key))
      .catch(() => setSaved(null));
  }, []);

  const save = async () => {
    const value = key.trim();
    if (!/^(SB-)?Mid-server-\S+$/.test(value)) {
      toast.error(
        'Kunci server Midtrans diawali Mid-server- atau SB-Mid-server-.',
      );
      return;
    }
    setSaving(true);
    try {
      await withTimeout(
        setDoc(ref(), {
          server_key: value,
          updated_at: new Date().toISOString(),
        }),
      );
      setSaved(true);
      setKey('');
      toast.success('Kunci Midtrans disimpan.');
    } catch (e) {
      toast.error(friendlyError(e).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-3 rounded-2xl border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex items-start gap-3">
        <img
          src="/ico/midtrans.svg"
          alt=""
          className="size-10 shrink-0 rounded-lg border bg-white object-contain p-1"
        />
        <div>
          <Label htmlFor="midtrans-key" className="text-sm font-medium">
            Kunci server Midtrans
          </Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {saved
              ? 'Sudah tersimpan. Isi lagi hanya untuk menggantinya.'
              : 'Diperlukan untuk metode pembayaran Midtrans. Ambil dari Dashboard Midtrans > Settings > Access Keys.'}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Input
          id="midtrans-key"
          type="password"
          autoComplete="off"
          className="h-10 min-w-0 flex-1"
          placeholder={saved ? '••••••••••••' : 'Mid-server-...'}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <Button
          type="submit"
          className="h-10 shrink-0 gap-2"
          disabled={saving || !key.trim()}
        >
          {saving && <Loader2 className="size-4 animate-spin" />}Simpan
        </Button>
      </div>
    </form>
  );
}
