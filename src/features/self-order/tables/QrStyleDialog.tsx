import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ColorPicker } from '@/components/ui/color-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ChoiceTiles } from '@/components/ui/segmented';
import { dbUpdate, type QrCardStyle } from '@/hooks/db-hooks';
import QrCard, { type QrCardProps } from './QrCard';
import { DEFAULT_STYLE, LAYOUTS } from './qr-style';

interface Props {
  outletId: string;
  card: QrCardProps;
  onClose: () => void;
}

/** Mengatur tampilan kartu QR. Gaya ini dipakai semua meja di outlet yang sama. */
export default function QrStyleDialog({ outletId, card, onClose }: Props) {
  const [style, setStyle] = useState(card.style);
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<QrCardStyle>) =>
    setStyle({ ...style, ...part });
  const save = async () => {
    setSaving(true);
    try {
      const text = {
        heading: style.heading.trim(),
        note: style.note.trim(),
        wifi: style.wifi.trim(),
      };
      await dbUpdate('outlets', outletId, { qrCard: { ...style, ...text } });
      toast.success('Tampilan kartu QR disimpan.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader className="text-left">
          <DialogTitle>Tampilan kartu QR</DialogTitle>
          <DialogDescription>
            Dipakai semua meja di {card.outletName}. Alamat QR tidak berubah,
            jadi kartu lama tetap bisa dipindai.
          </DialogDescription>
        </DialogHeader>
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <Field label="Bentuk">
              <ChoiceTiles
                label="Bentuk kartu"
                columns={3}
                value={style.layout}
                onChange={(layout) => change({ layout })}
                options={LAYOUTS}
              />
            </Field>
            <Field label="Warna">
              <ColorPicker
                label="Warna kartu"
                value={style.color}
                onChange={(color) => change({ color })}
              />
            </Field>
            <Field
              label="Judul"
              htmlFor="qr-judul"
              note={`Kosongkan untuk memakai ${card.storeName}.`}
            >
              <Input
                id="qr-judul"
                className="h-12"
                maxLength={40}
                placeholder={card.storeName}
                value={style.heading}
                onChange={(event) => change({ heading: event.target.value })}
              />
            </Field>
            <Field label="Ajakan" htmlFor="qr-ajakan">
              <Input
                id="qr-ajakan"
                className="h-12"
                maxLength={80}
                placeholder={DEFAULT_STYLE.note}
                value={style.note}
                onChange={(event) => change({ note: event.target.value })}
              />
            </Field>
            <Field
              label="Wi-Fi"
              htmlFor="qr-wifi"
              note="Boleh dikosongkan. Semua orang yang melihat kartu bisa membacanya."
            >
              <Input
                id="qr-wifi"
                className="h-12"
                maxLength={60}
                placeholder="Nama Wi-Fi dan kata sandinya"
                value={style.wifi}
                onChange={(event) => change({ wifi: event.target.value })}
              />
            </Field>
          </div>
          <div className="flex h-[27rem] items-center justify-center overflow-hidden rounded-2xl bg-muted/60 max-md:order-first max-md:h-64">
            <div className="shrink-0 origin-center scale-[0.72] max-md:scale-[0.45]">
              <QrCard {...card} style={style} />
            </div>
          </div>
        </div>
        <div className="flex gap-2 sm:justify-end">
          <Button
            variant="outline"
            className="h-12 max-sm:flex-1"
            onClick={() => setStyle(DEFAULT_STYLE)}
          >
            Kembali ke awal
          </Button>
          <Button
            className="h-12 max-sm:flex-1"
            disabled={saving}
            onClick={() => void save()}
          >
            Simpan
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
