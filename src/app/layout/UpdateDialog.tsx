import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import UpdateCard from '@/features/settings/components/UpdateCard';
import { closeUpdate, useUpdates } from '@/lib/updates';

/** Terbuka dari notifikasi atau pemberitahuan versi baru, di halaman mana pun dan untuk semua peran. */
export default function UpdateDialog() {
  const { open } = useUpdates();
  return (
    <Dialog open={open} onOpenChange={(next) => !next && closeUpdate()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Perbarui Moora POS</DialogTitle>
          <DialogDescription>
            Data, login, dan pesanan yang belum terkirim tetap tersimpan.
          </DialogDescription>
        </DialogHeader>
        <UpdateCard plain />
      </DialogContent>
    </Dialog>
  );
}
