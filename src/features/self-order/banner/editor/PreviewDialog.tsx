import { useState } from 'react';
import { Monitor, RefreshCw, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import BannerView from '@/banner/BannerView';
import type { BannerDesign, Target } from '@/banner/model';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';

const SAY: Record<Target['to'], string> = {
  menu: 'Pelanggan dibawa ke daftar menu.',
  produk: 'Pelanggan dibawa ke produk yang dipilih.',
  kategori: 'Pelanggan dibawa ke kategori yang dipilih.',
  web: 'Tautan dibuka di tab baru.',
};

/** Meniru halaman depan self order supaya ukuran tulisan bisa dinilai sebelum disimpan. */
export default function PreviewDialog({
  design,
  onClose,
}: {
  design: BannerDesign;
  onClose: () => void;
}) {
  const [device, setDevice] = useState<'hp' | 'komputer'>('hp');
  const [round, setRound] = useState(0);
  const banner = (
    <BannerView
      key={`${round}-${device}`}
      animate
      design={design}
      className="rounded-2xl"
      onOpen={(target) => toast.info(SAY[target.to])}
    />
  );
  return (
    <Dialog
      open
      onOpenChange={(on) => {
        if (!on) onClose();
      }}
    >
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Pratinjau</DialogTitle>
          <DialogDescription>
            Seperti yang dilihat pelanggan di halaman depan self order.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-2">
          <Segmented
            label="Perangkat"
            value={device}
            options={[
              { value: 'hp', label: 'Ponsel', icon: <Smartphone /> },
              { value: 'komputer', label: 'Komputer', icon: <Monitor /> },
            ]}
            onChange={setDevice}
          />
          <Button
            type="button"
            variant="outline"
            className="h-12"
            onClick={() => setRound((count) => count + 1)}
          >
            <RefreshCw />
            Ulangi gerak
          </Button>
        </div>
        <div className="grid place-items-center overflow-hidden rounded-2xl bg-muted p-4 sm:p-6">
          <div
            className={
              device === 'hp'
                ? 'w-full max-w-[22.5rem] overflow-hidden rounded-[2rem] border-[6px] border-slate-800 bg-background'
                : 'w-full overflow-hidden rounded-xl border bg-background'
            }
          >
            <div
              aria-hidden="true"
              className="rounded-b-3xl bg-gradient-to-br from-blue-600 to-indigo-700 px-5 pb-10 pt-6"
            >
              <span className="block h-3 w-24 rounded-full bg-white/50" />
              <span className="mt-2.5 block h-5 w-40 rounded-full bg-white/85" />
            </div>
            <div className="-mt-5 space-y-4 px-4 pb-6">
              <span
                aria-hidden="true"
                className="block h-14 rounded-2xl border bg-card shadow-sm"
              />
              <div className={device === 'komputer' ? 'max-w-xl' : undefined}>
                {banner}
              </div>
              <div
                aria-hidden="true"
                className={
                  device === 'hp'
                    ? 'grid grid-cols-4 gap-3'
                    : 'grid grid-cols-8 gap-3'
                }
              >
                {Array.from({ length: device === 'hp' ? 4 : 8 }, (_, index) => (
                  <span
                    key={index}
                    className="aspect-square rounded-2xl border bg-card"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
